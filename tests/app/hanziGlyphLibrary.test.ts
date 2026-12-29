import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankRows,expandGrid,type GridSize} from '../../src/app/hanziGrid';
import {
  glyphKey,serializeLibrary,parseLibrary,mergeLibrary,readLibrary,writeLibrary,
  HANZI_LIBRARY_CONFLICT,HANZI_LIBRARY_STORAGE,GlyphLibraryError,
  type LibraryEntry,type LibraryChange,
} from '../../src/app/hanziGlyphLibrary';

function glyph(char='甲',size:GridSize=12,ink='0',updated=1):LibraryEntry{
  const rows=blankRows(size*2);
  rows[0]=ink+rows[0].slice(1);
  return {char,size,rows,updated};
}
const library=(...entries:LibraryEntry[])=>new Map(entries.map(e=>[glyphKey(e.char,e.size),e]));
const file=(entries:unknown[])=>JSON.stringify({format:'hanzi-glyph-library',version:1,entries});

test('含斜边和孔的混合字库使用 v2，导入设计和备份均保留完整轮廓',()=>{
  const a:LibraryEntry={...glyph(),regions:[[[[0,0],[12,0],[12,8],[0,12]],[[2,2],[2,4],[4,2]]]]};
  const b=glyph('乙'),entries=library(a,b);
  assert.equal(JSON.parse(serializeLibrary(library(b))).version,1);
  const text=serializeLibrary(entries);
  assert.equal(JSON.parse(text).version,2);
  assert.deepEqual(parseLibrary(text),entries);
  assert.throws(()=>parseLibrary(file([a])));
  const design=JSON.stringify({format:'hanzi-grid',version:3,size:12,
    glyphs:[{char:a.char,source:'manual',rows:a.rows,regions:a.regions}]});
  assert.deepEqual(parseLibrary(design).get('12:甲')?.regions,a.regions);
  const other:LibraryEntry={...a,regions:[[[[0,0],[12,0],[1,3]]]]};
  const backup=(entry:unknown)=>JSON.stringify({format:'hanzi-glyph-library',version:2,entries:[a,entry]});
  assert.throws(()=>parseLibrary(backup(other)),/不同字形/);
  // Half-cell shifts and clipped edges may introduce fractional intersections.
  const shifted:LibraryEntry={...b,regions:[[[[0,0],[1,0],[2.5,2]]]]};
  assert.deepEqual(parseLibrary(backup(shifted)).get('12:乙'),shifted);
  for(const regions of [null,[],[[[[0,0],[1,0],[null,2]]]],[[[[0,0],[13,0],[1,2]]]]])
    assert.throws(()=>parseLibrary(backup({...b,regions})));
  assert.equal(mergeLibrary(entries,library(other),false).conflicts,1);
  assert.equal(mergeLibrary(entries,library(other),true).replaced,1);
});

test('整库允许全空、空白格和补充平面汉字，同字不同尺寸独立往返',()=>{
  assert.deepEqual(parseLibrary(serializeLibrary(new Map())),new Map());
  const a=glyph(),b=glyph('甲',16,'a'),c=glyph('𠮷',13,'7'),d=glyph('Z',15,'3');
  const text=serializeLibrary(library(d,b,c,a));
  assert.equal(text,serializeLibrary(library(a,b,c,d)));
  assert.deepEqual(parseLibrary(text),library(a,b,c,d));
  assert.notEqual(glyphKey('甲',12),glyphKey('甲',16));
});

test('旧汉字网格按版本扩展且同字不允许出现不同字形',()=>{
  for(const version of [1,2]){
    const rows=blankRows(12*version);
    rows[2]='6f9'+rows[2].slice(3);
    const value={char:'明',rows,source:'manual'};
    const grid=(glyphs:unknown[])=>JSON.stringify({format:'hanzi-grid',version,size:12,glyphs});
    const imported=parseLibrary(grid([value,{...value,source:'pattern'}]));
    assert.equal(imported.size,1);
    assert.deepEqual(imported.get(glyphKey('明',12))?.rows,version===1?expandGrid(rows):rows);
    assert.throws(()=>parseLibrary(grid([value,{...value,rows:blankRows(12*version)}])),/明.*不同字形/);
    assert.throws(()=>parseLibrary(grid([{...value,rows:blankRows(12*version+1)}])));
  }
});

test('严格识别整库格式，拒绝 CP、非法网格、错误版本、重复冲突和键值错配',()=>{
  const entry=glyph(),rows=entry.rows;
  for(const text of ['{','null','[]','{"segments":[],"paper":{}}',
    '{"format":"hanzi-glyph-library","version":2,"entries":[]}',
    '{"format":"hanzi-glyph-library","version":1,"entries":[],"segments":[]}',
    file([entry,glyph('甲',12,'1')])])assert.throws(()=>parseLibrary(text));
  for(const patch of [{char:'甲乙'},{char:' '},{size:17},{size:'12'},{updated:-1},{updated:1.5},
    {updated:null},{updated:Number.MAX_SAFE_INTEGER},{extra:true},{rows:rows.slice(1)},
    {rows:[...rows.slice(1),null]},{rows:[...rows.slice(1),'A'.repeat(24)]},
    {rows:[...rows.slice(1),'0'.repeat(23)]}])
    assert.throws(()=>parseLibrary(file([{...entry,...patch}])));
  assert.throws(()=>serializeLibrary(new Map([['12:乙',entry]])));
  assert.deepEqual(parseLibrary(file([entry,{...entry,updated:9}])),library({...entry,updated:9}));
});

test('冲突只计入同键不同网格，时间戳变化不覆盖相同内容，两个输入均不变',()=>{
  const a=glyph(),b=glyph('乙'),c=glyph('甲',16),other=glyph('甲',12,'c');
  const current=library(a,b),incoming=library(other,{...b,updated:7},c);
  for(const overwrite of [false,true]){
    const {library:merged,...counts}=mergeLibrary(current,incoming,overwrite);
    assert.deepEqual(counts,{added:1,replaced:Number(overwrite),conflicts:1});
    assert.deepEqual(merged,library(overwrite?other:a,b,c));
    assert.equal(current.size,2);
    assert.equal(current.get('12:甲'),a);
    assert.equal(incoming.get('12:甲'),other);
  }
});

function mockStorage(descriptor:PropertyDescriptor){
  const old=Object.getOwnPropertyDescriptor(globalThis,'indexedDB');
  Object.defineProperty(globalThis,'indexedDB',{configurable:true,...descriptor});
  return ()=>{
    if(old)Object.defineProperty(globalThis,'indexedDB',old);
    else Reflect.deleteProperty(globalThis,'indexedDB');
  };
}

test('存储被禁用时返回可识别错误，批次内的重复键和错配在访问存储前被拒绝',async()=>{
  const restore=mockStorage({get(){throw new Error('denied');}});
  const change={char:'甲',size:12,entry:glyph()} as const;
  try{
    const storage=(e:unknown)=>e instanceof GlyphLibraryError&&e.code===HANZI_LIBRARY_STORAGE;
    await assert.rejects(readLibrary(),storage);
    await assert.rejects(writeLibrary([change]),storage);
    await assert.rejects(writeLibrary([change,change]),/重复/);
    await assert.rejects(writeLibrary([{...change,char:'乙'}]),/不一致/);
    await assert.rejects(writeLibrary([{...change,expected:glyph('乙')}]),/不一致/);
  }finally{restore();}
});

// Async IDB test double. Publish its transaction snapshot only at completion.
function storageFixture(){
  let records=new Map<string,LibraryEntry>();
  let failCommit=false;
  const db={close(){},transaction(){
    const staged=new Map(records);
    let aborted=false;
    const events:(()=>void)[]=[];
    const tx={
      oncomplete:()=>{},onabort:()=>{},error:new Error('commit failed'),
      abort(){aborted=true;},
      objectStore(){return {
        put(e:LibraryEntry,k:string){staged.set(k,e);},
        delete(k:string){staged.delete(k);},
        get(k:string){
          const r={result:staged.get(k),onsuccess:()=>{}};
          events.push(()=>r.onsuccess());return r;
        },
        openCursor(){
          const entries=[...staged];
          const r:{result?:unknown;onsuccess:()=>void}={onsuccess:()=>{}};
          function next(){
            const pair=entries.shift();
            r.result=pair&&{key:pair[0],value:pair[1],continue:()=>events.push(next)};
            r.onsuccess();
          }
          events.push(next);return r;
        },
      };},
    };
    queueMicrotask(()=>{
      while(!aborted&&events.length)events.shift()!();
      if(aborted||failCommit)tx.onabort();
      else{records=staged;tx.oncomplete();}
    });
    return tx;
  }};
  const restore=mockStorage({value:{open(){
    const request={result:db,onsuccess:()=>{}};
    queueMicrotask(()=>request.onsuccess());
    return request;
  }}});
  return {restore,fail(value:boolean){failCommit=value;}};
}

test('按键增删、输入快照、同毫秒并发和提交失败均遵守整批原子性',async()=>{
  const fixture=storageFixture();
  const a=glyph(),b=glyph('乙'),c=glyph('甲',16),replacement=glyph('甲',12,'8');
  const put=(entry:LibraryEntry,expected?:LibraryEntry|null):LibraryChange=>({char:entry.char,size:entry.size,entry,expected});
  try{
    const temp=glyph();
    const pending=writeLibrary([put(temp,null),put(b),put(c)]);
    temp.rows[0]='f'.repeat(24);
    await pending;
    assert.deepEqual(await readLibrary(),library(a,b,c));
    await writeLibrary([put(replacement,a)]);
    const conflict=(e:unknown)=>e instanceof GlyphLibraryError&&e.code===HANZI_LIBRARY_CONFLICT;
    await assert.rejects(writeLibrary([{...put(b),entry:null},put(a,a)]),conflict);
    await assert.rejects(writeLibrary([put(a,null)]),conflict);
    assert.deepEqual(await readLibrary(),library(replacement,b,c));
    fixture.fail(true);
    await assert.rejects(writeLibrary([put(a),{...put(c),entry:null}]),{code:HANZI_LIBRARY_STORAGE});
    fixture.fail(false);
    assert.deepEqual(await readLibrary(),library(replacement,b,c));
    await writeLibrary([{...put(replacement,replacement),entry:null}]);
    await assert.rejects(writeLibrary([put(a,replacement)]),conflict);
    assert.deepEqual(await readLibrary(),library(b,c));
  }finally{fixture.restore();}
});

test('浏览器重开字库保留写入时的斜边快照',async()=>{
  const fixture=storageFixture();
  try{
    const entry:LibraryEntry={...glyph(),regions:[[[[0,0],[6,2],[2,7]]]]};
    const pending=writeLibrary([{char:entry.char,size:entry.size,entry}]);
    entry.regions![0][0][1][0]=8;
    await pending;
    const read=await readLibrary();
    assert.deepEqual(read.get('12:甲')?.regions,[[[[0,0],[6,2],[2,7]]]]);
  }finally{fixture.restore();}
});
