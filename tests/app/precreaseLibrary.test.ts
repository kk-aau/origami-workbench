import assert from 'node:assert/strict';
import test from 'node:test';
import {PrecreaseLibrary,PRECREASE_LIBRARY_KEY} from '../../src/app/precreaseLibrary';
import {newPrecreaseProject} from '../../src/app/precrease';
import type {Preferences} from '../../src/app/preferenceStorage';
function memory(){
 const values=new Map<string,string>();
 const storage:Preferences={getItem(){throw Error('unexpected synchronous read');},setItem(){throw Error('unexpected synchronous write');},async getItemAsync(k){return values.get(k)??null;},async compareAndSetAsync(k,expected,value){if((values.get(k)??null)!==expected)return false;values.set(k,value);return true;}};
 return {storage,values};
}
const project=()=>newPrecreaseProject({name:'持久保存',paper:{width:200,height:200},segments:[]});
test('independent windows merge separate plans and reopening reads the managed disk record',async()=>{
 const {storage,values}=memory(),a=new PrecreaseLibrary(storage),b=new PrecreaseLibrary(storage),first=project(),second=project();
 await Promise.all([a.write(first),b.write(second)]);
 const reopened=new PrecreaseLibrary(storage);assert.equal((await reopened.list()).length,2);assert.deepEqual(await reopened.read(first.id),first);assert.ok(values.has(PRECREASE_LIBRARY_KEY));
});
test('a stale editor cannot overwrite another window and exporting the current plan remains possible',async()=>{
 const {storage}=memory(),a=new PrecreaseLibrary(storage),b=new PrecreaseLibrary(storage),first=project();await a.write(first);
 const stale=await b.read(first.id);first.name='新的手写说明';await a.write(first);stale.name='旧窗口修改';
 await assert.rejects(b.write(stale),/其他窗口更新/);assert.equal((await new PrecreaseLibrary(storage).read(first.id)).name,first.name);assert.equal(stale.name,'旧窗口修改');
});
test('corrupt bank is kept intact and a queued write snapshots the input before later edits',async()=>{
 const {storage,values}=memory(),a=new PrecreaseLibrary(storage),first=project();const save=a.write(first);first.name='以后才修改';await save;assert.equal((await a.read(first.id)).name,'持久保存 · 预折方案');
 values.set(PRECREASE_LIBRARY_KEY,'{invalid');await assert.rejects(a.write(first));assert.equal(values.get(PRECREASE_LIBRARY_KEY),'{invalid');
});
