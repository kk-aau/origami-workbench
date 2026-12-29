import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankRows,type GridSize} from '../../src/app/hanziGrid';
import {
  checkLibraryExpected,glyphKey,prepareLibraryChanges,
  type LibraryChange,type LibraryEntry,
} from '../../src/app/hanziGlyphLibrary';
import {HanziLibrarySession,type LibraryStorage} from '../../src/app/hanziLibrarySession';

function rows(mark:string,size:GridSize=12){
  const result=blankRows(size*2);
  result[0]=mark+result[0].slice(1);
  return result;
}
const glyph=(char:string,mark:string,size:GridSize=12,updated=1):LibraryEntry=>({char,size,rows:rows(mark,size),updated});
const key=(char:string,size:GridSize=12)=>glyphKey(char,size);
const library=(...entries:LibraryEntry[])=>new Map(entries.map(e=>[key(e.char,e.size),e]));
const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
function gate(){
  let release!:()=>void;
  const wait=new Promise<void>(resolve=>{release=resolve;});
  return {wait,release};
}

// The read snapshot is taken on entry. A delayed read can therefore finish
// after a newer read or write. Check the whole batch before publishing any key.
class Storage implements LibraryStorage {
  data=library();
  batches:LibraryChange[][]=[];
  readGate?:ReturnType<typeof gate>;
  writeGate?:ReturnType<typeof gate>;
  readFailure='';
  writeFailure='';
  async read(){
    const result=new Map(this.data),failure=this.readFailure;
    if(this.readGate)await this.readGate.wait;
    if(failure)throw Error(failure);
    return result;
  }
  async write(changes:readonly LibraryChange[]){
    const batch=prepareLibraryChanges(changes);
    this.batches.push(batch);
    if(this.writeGate)await this.writeGate.wait;
    if(this.writeFailure)throw Error(this.writeFailure);
    for(const item of batch)checkLibraryExpected(item,this.data.get(item.key));
    for(const {key,entry} of batch){
      if(entry)this.data.set(key,entry);else this.data.delete(key);
    }
  }
}

test('首次读取未结束时拒绝修改；后发读取优先，迟到的成功或失败都不回滚编辑',async()=>{
  const db=new Storage(),s=new HanziLibrarySession(db);
  const first=db.readGate=gate();
  const waiting=s.refresh();
  assert.throws(()=>s.put('入',12,rows('a')),/读取/);
  assert.equal(s.get().pending,0);
  db.data=library(glyph('入','1'));
  db.readGate=undefined;
  await s.refresh();
  first.release();await waiting;
  assert.deepEqual(s.get().entries,db.data);
  for(const failure of ['','晚到的读取失败']){
    const stale=db.readGate=gate();
    db.readFailure=failure;
    const late=s.refresh();
    const mark=failure?'3':'2';
    s.put('入',12,rows(mark));await tick();
    stale.release();await late;
    assert.equal(s.get().error,'');
    assert.equal(s.get().entries.get(key('入'))?.rows[0][0],mark);
    assert.deepEqual(s.get().entries,db.data);
  }
});

test('写入延迟时快速连画、撤销和重做只提交首尾两版，第二批以首批提交值为基线',async()=>{
  const db=new Storage(),s=new HanziLibrarySession(db);
  await s.refresh();
  const held=db.writeGate=gate(),events:number[]=[];
  const unsubscribe=s.subscribe(()=>events.push(s.get().pending));
  const first=rows('1');
  s.put('甲',12,first);
  first[0]='f'.repeat(24);
  s.put('甲',12,rows('2'));
  s.put('甲',12,rows('3'));
  s.put('甲',12,rows('2'));
  s.put('甲',12,rows('3'));
  await s.refresh();await s.retry();
  assert.equal(db.batches.length,1);
  assert.equal(db.data.size,0);
  assert.equal(s.get().pending,1);
  assert.deepEqual(s.get().entries.get(key('甲'))?.rows,rows('3'));
  assert.deepEqual(db.batches[0][0].entry?.rows,rows('1'));
  assert.equal(db.batches[0][0].expected,null);
  held.release();await tick();
  assert.equal(db.batches.length,2);
  assert.deepEqual(db.batches[1][0].expected,db.batches[0][0].entry);
  assert.deepEqual(db.data.get(key('甲'))?.rows,rows('3'));
  assert.deepEqual(s.get().entries,db.data);
  assert.equal(events.at(-1),0);
  unsubscribe();
  const count=events.length;
  s.put('甲',12,rows('4'));await tick();
  assert.equal(events.length,count);
});

test('首批新增尚未提交即删除，首批删除尚未提交即恢复，均以真实提交状态补写',async()=>{
  for(const exists of [false,true]){
    const db=new Storage(),s=new HanziLibrarySession(db);
    if(exists)db.data=library(glyph('太','c'));
    await s.refresh();
    const held=db.writeGate=gate();
    s.put('太',12,exists?null:rows('c'));
    s.put('太',12,exists?rows('c'):null);
    held.release();await tick();
    assert.equal(db.batches.length,2);
    assert.deepEqual(db.batches[1][0].expected,db.batches[0][0].entry);
    assert.equal(db.data.has(key('太')),exists);
    assert.deepEqual(s.get().entries,db.data);
    assert.equal(s.get().pending,0);
    s.put('太',12,exists?rows('c'):null);
    assert.equal(db.batches.length,2);
  }
});

test('写入过程中合并多键、同字不同尺寸与手动修改，以最新内容提交单个后续批次',async()=>{
  const db=new Storage(),s=new HanziLibrarySession(db);
  db.data=library(glyph('甲','1'),glyph('乙','2'));
  await s.refresh();
  const held=db.writeGate=gate();
  s.put('甲',12,rows('3'));
  const incoming=library(glyph('甲','4'),glyph('乙','2'),glyph('甲','5',16),glyph('犬','6'));
  const {added,replaced,conflicts}=s.merge(incoming,true);
  assert.deepEqual({added,replaced,conflicts},{added:2,replaced:1,conflicts:1});
  s.put('犬',12,rows('7'));
  assert.equal(s.get().pending,3);
  held.release();await tick();
  assert.equal(db.batches.length,2);
  assert.deepEqual(db.batches[1].map(q=>key(q.char,q.size)).sort(),[key('甲'),key('甲',16),key('犬')].sort());
  assert.deepEqual(db.data.get(key('犬'))?.rows,rows('7'));
  assert.deepEqual(db.data.get(key('甲'))?.rows,rows('4'));
  assert.deepEqual(db.data.get(key('甲',16))?.rows,rows('5',16));
  assert.equal(s.get().pending,0);
  s.merge(incoming,false);
  assert.equal(db.batches.length,2);
});

test('首次读取失败后允许编辑，重试保留本地修改并取回原有字库',async()=>{
  const db=new Storage(),s=new HanziLibrarySession(db);
  db.data=library(glyph('明','a'));db.readFailure='存储被禁用';
  await s.refresh();
  assert.equal(s.get().error,db.readFailure);
  assert.equal(s.get().loading,false);
  s.put('犬',12,rows('3'));
  assert.equal(db.batches.length,0);
  await s.retry();
  assert.equal(s.get().pending,1);
  db.readFailure='';
  await s.retry();
  assert.equal(s.get().error,'');
  assert.deepEqual(s.get().entries,db.data);
  assert.deepEqual(db.data.get(key('明')),glyph('明','a'));
  assert.equal(db.batches[0][0].expected,null);
});

test('写失败后继续手改和删除，不自动冲掉错误或丢掉最新画面，重试按旧基线提交',async()=>{
  const db=new Storage(),s=new HanziLibrarySession(db);
  db.data=library(glyph('太','1'),glyph('犬','2'));
  await s.refresh();
  db.writeFailure='配额不足';
  s.put('太',12,rows('3'));await tick();
  assert.equal(s.get().error,db.writeFailure);
  assert.equal(s.get().conflict,false);
  s.put('太',12,rows('4'));s.put('犬',12,null);
  await s.refresh();
  assert.equal(db.batches.length,1);
  assert.equal(s.get().pending,2);
  assert.equal(s.get().entries.has(key('犬')),false);
  db.writeFailure='';
  await s.retry();
  assert.equal(db.batches.length,2);
  assert.deepEqual(db.batches[1].map(q=>q.expected),[glyph('太','1'),glyph('犬','2')]);
  assert.equal(db.data.size,1);
  assert.deepEqual(db.data.get(key('太'))?.rows,rows('4'));
  assert.deepEqual(s.get().entries,db.data);
  assert.equal(s.get().pending,0);
});

test('仅斜边变化也保存，合并跳过相同字形，重试保留外部未冲突字形',async()=>{
  const db=new Storage(),s=new HanziLibrarySession(db);
  const shape=(x:number):LibraryEntry=>({...glyph('甲','0'),regions:[[[[1,1],[x,3],[1,8]]]]});
  db.data=library(shape(6),glyph('乙','1'));
  await s.refresh();
  const next=shape(7);
  s.put('甲',12,next);
  next.regions![0][0][1][0]=9;
  await tick();
  assert.deepEqual(s.get().entries.get(key('甲'))?.regions,shape(7).regions);
  s.put('甲',12,shape(7));
  assert.equal(db.batches.length,1);
  db.data=library(shape(8),glyph('乙','2'));
  s.merge(library(shape(9),glyph('乙','1')),true);
  await tick();
  assert.deepEqual(db.batches[1].map(q=>q.char),['甲']);
  await s.retry();
  assert.equal(s.get().conflict,true);
  await s.retry('local');
  assert.deepEqual(db.data.get(key('甲'))?.regions,shape(9).regions);
  assert.deepEqual(db.data.get(key('乙')),glyph('乙','2'));
  const reopened=new HanziLibrarySession(db);
  await reopened.refresh();
  assert.deepEqual(reopened.get().entries,db.data);
});

test('只加新字保留已有的个人字形和修改时间，只提交新增项',async()=>{
  const db=new Storage(),s=new HanziLibrarySession(db);
  const old=glyph('甲','1',12,7),other=glyph('乙','2',12,8);
  db.data=library(old,other);
  await s.refresh();
  const incoming:LibraryEntry={...old,regions:[[[[1,1],[7,3],[1,8]]]]};
  const added:LibraryEntry={...incoming,char:'丙'};
  const result=s.merge(library(incoming,{...other,updated:10},added),false);
  await tick();
  assert.equal(result.conflicts,1);
  assert.deepEqual(db.batches.map(batch=>batch.map(q=>q.char)),[['丙']]);
  assert.deepEqual(db.data,library(old,other,added));
});

test('多窗口编辑不同键互不覆盖，刷新后能同时看到两边的版本',async()=>{
  const db=new Storage(),a=new HanziLibrarySession(db),b=new HanziLibrarySession(db);
  await Promise.all([a.refresh(),b.refresh()]);
  a.put('甲',12,rows('a'));b.put('乙',12,rows('b'));await tick();
  assert.equal(db.data.size,2);
  await Promise.all([a.refresh(),b.refresh()]);
  assert.deepEqual(a.get().entries,db.data);
  assert.deepEqual(b.get().entries,db.data);
});

for(const beforeFailure of [true,false]){
  test('写入失败'+(beforeFailure?'前':'后')+'撤销至旧基线，不把撤销当作覆盖其他窗口的修改',async()=>{
    const db=new Storage(),s=new HanziLibrarySession(db);
    db.data=library(glyph('甲','1'));
    await s.refresh();
    const held=db.writeGate=gate();
    db.writeFailure='保存中断';
    s.put('甲',12,rows('2'));
    if(beforeFailure)s.put('甲',12,rows('1'));
    db.data=library(glyph('甲','3'));
    held.release();await tick();
    db.writeFailure='';
    if(!beforeFailure)s.put('甲',12,rows('1'));
    await tick();
    assert.equal(s.get().pending,0);
    await s.retry('check');
    assert.equal(db.batches.length,1);
    assert.equal(s.get().conflict,false);
    assert.equal(s.get().error,'');
    assert.deepEqual(s.get().entries,library(glyph('甲','3')));
  });
}

test('两窗口写入同一内容时重试认领已保存版本，不制造额外版本或重复写入',async()=>{
  const db=new Storage(),s=new HanziLibrarySession(db);
  await s.refresh();
  db.data=library(glyph('乙','a',12,73));
  s.put('乙',12,rows('a'));await tick();
  assert.equal(s.get().conflict,true);
  await s.retry();
  assert.equal(s.get().pending,0);
  assert.equal(s.get().conflict,false);
  assert.equal(db.batches.length,1);
  assert.deepEqual(s.get().entries.get(key('乙')),glyph('乙','a',12,73));
});

test('冲突重试读完到真正写入之间对方再次修改，旧的确认不得绕过存储层比较',async()=>{
  const db=new Storage(),s=new HanziLibrarySession(db);
  await s.refresh();
  db.data=library(glyph('犬','1'));
  s.put('犬',12,rows('2'));await tick();
  assert.equal(s.get().conflict,true);
  await s.retry('check');
  const held=db.writeGate=gate();
  const pending=s.retry('local');await tick();
  assert.deepEqual(db.batches.at(-1)?.[0].expected,glyph('犬','1'));
  db.data=library(glyph('犬','3'));
  held.release();await pending;
  assert.equal(s.get().conflict,true);
  assert.equal(s.get().pending,1);
  assert.deepEqual(db.data.get(key('犬')),glyph('犬','3'));
  assert.deepEqual(s.get().entries.get(key('犬'))?.rows,rows('2'));
});

for(const choice of ['local','remote'] as const){
  test('同字并发冲突时整批不落盘，选择 '+choice+' 只处理冲突键并保留其他本地和外部修改',async()=>{
    const db=new Storage(),a=new HanziLibrarySession(db),b=new HanziLibrarySession(db);
    db.data=library(glyph('甲','1'));
    await Promise.all([a.refresh(),b.refresh()]);
    a.merge(library(glyph('甲','2'),glyph('乙','3')),true);await tick();
    b.merge(library(glyph('甲','4'),glyph('丙','5')),true);await tick();
    assert.equal(b.get().pending,2);
    assert.equal(b.get().conflict,true);
    assert.equal(db.data.has(key('丙')),false);
    await b.retry('check');
    assert.equal(b.get().conflict,true);
    assert.equal(db.batches.length,2);
    assert.deepEqual(b.get().entries.get(key('甲'))?.rows,rows('4'));
    await b.retry(choice);
    assert.equal(b.get().conflict,false);
    assert.equal(b.get().pending,0);
    assert.deepEqual(b.get().entries,db.data);
    assert.deepEqual(db.data.get(key('甲'))?.rows,rows(choice==='local'?'4':'2'));
    assert.deepEqual(db.data.get(key('乙'))?.rows,rows('3'));
    assert.deepEqual(db.data.get(key('丙'))?.rows,rows('5'));
  });
}
