import assert from 'node:assert/strict';
import test,{type TestContext} from 'node:test';
import {readNativeLibrary,useNativeGlyphStorage,writeNativeLibrary} from '../../src/app/hanziGlyphNative';
import {
  glyphKey,serializeLibrary,HANZI_LIBRARY_CONFLICT,HANZI_LIBRARY_STORAGE,
  type LibraryEntry,type LibraryChange,
} from '../../src/app/hanziGlyphLibrary';

const key='zhezhi.hanzi-grid-library.v1';
const glyph=(char:string,updated=1):LibraryEntry=>({char,size:12,rows:Array(24).fill('0'.repeat(24)),updated});
const add=(entry:LibraryEntry):LibraryChange=>({char:entry.char,size:entry.size,entry,expected:null});
const encode=(entry:LibraryEntry)=>serializeLibrary(new Map([[glyphKey(entry.char,entry.size),entry]]));

function host(t:TestContext){
  const old=Object.getOwnPropertyDescriptor(globalThis,'window');
  const disk={raw:null as string|null,attempts:0,beforeCommit:()=>{}};
  const preferences={
    getItemAsync:async(k:string)=>{assert.equal(k,key);return disk.raw;},
    compareAndSetAsync:async(k:string,expected:string|null,next:string)=>{
      assert.equal(k,key);disk.attempts++;disk.beforeCommit();
      if(disk.raw!==expected)return false;
      disk.raw=next;return true;
    },
  };
  const setWindow=(value:unknown)=>Object.defineProperty(globalThis,'window',{value,configurable:true});
  setWindow({desktop:{isDesktop:true,preferences}});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'window',old);else Reflect.deleteProperty(globalThis,'window');});
  return {disk,setWindow};
}

test('桌面重读最新字库，其他窗口修改不同字时重新合并；按格数独立删除',async t=>{
  const {disk}=host(t);
  assert.equal(useNativeGlyphStorage(),true);
  assert.equal((await readNativeLibrary()).size,0);
  const ming=glyph('明'),jia=glyph('甲');
  const larger:LibraryEntry={...ming,size:16,rows:Array(32).fill('a'.repeat(32))};
  disk.beforeCommit=()=>{if(disk.attempts===1)disk.raw=encode(jia);};
  await writeNativeLibrary([add(ming),add(larger)]);
  assert.equal(disk.attempts,2);
  assert.equal((await readNativeLibrary()).size,3);
  await writeNativeLibrary([{...add(ming),entry:null,expected:ming}]);
  const saved=await readNativeLibrary();
  assert.equal(saved.has('12:明'),false);
  assert.deepEqual(saved.get('12:甲'),jia);
  assert.deepEqual(saved.get('16:明'),larger);
});

test('同一字被改时整批拒绝，旧窗口无法覆盖新笔画',async t=>{
  const {disk}=host(t);
  const first=glyph('明'),other=glyph('明');
  other.rows[2]='f'.repeat(24);
  disk.raw=encode(first);
  disk.beforeCommit=()=>{disk.raw=encode(other);};
  await assert.rejects(writeNativeLibrary([add(glyph('福')),{...add(glyph('明',2)),expected:first}]),{code:HANZI_LIBRARY_CONFLICT});
  assert.equal(disk.attempts,1);
  assert.equal(disk.raw,encode(other));
});

test('桌面原键升降版本，时间和网格相同但斜边不同仍拒绝过期写入',async t=>{
  const {disk}=host(t);
  const old=glyph('明'),next:LibraryEntry={...old,regions:[[[[1,1],[9,3],[2,7]]]]};
  disk.raw=encode(old);
  await writeNativeLibrary([{...add(next),expected:old}]);
  assert.equal(disk.raw,encode(next));
  assert.deepEqual((await readNativeLibrary()).get('12:明'),next);
  await assert.rejects(writeNativeLibrary([{...add(old),expected:old}]),{code:HANZI_LIBRARY_CONFLICT});
  await writeNativeLibrary([{...add(old),expected:next}]);
  assert.equal(disk.raw,encode(old));
});

test('损坏字库和缺少原生接口都不能静默当作空库',async t=>{
  const {disk,setWindow}=host(t);
  disk.raw='broken';
  await assert.rejects(readNativeLibrary(),{code:HANZI_LIBRARY_STORAGE});
  await assert.rejects(writeNativeLibrary([add(glyph('明'))]),{code:HANZI_LIBRARY_STORAGE});
  assert.equal(disk.attempts,0);
  setWindow({__TAURI_INTERNALS__:{}});
  assert.equal(useNativeGlyphStorage(),true);
  await assert.rejects(readNativeLibrary(),{code:HANZI_LIBRARY_STORAGE});
  setWindow({});
  assert.equal(useNativeGlyphStorage(),false);
});
