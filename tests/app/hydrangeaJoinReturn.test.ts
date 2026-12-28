import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {openJoinCopy,takeJoinReturn,openGardenCopy,takeGardenReturn} from '../../src/app/hydrangeaJoinReturn';

const second={id:'second',revision:3,updated:'2026-12-28T01:33:00.000Z'};
function disk(){
  let value:string|null=null;
  return {
    async getItemAsync(){return value;},
    async compareAndSetAsync(_key:string,prev:string|null,next:string){
      if(prev!==value)return false;
      value=next;
      return true;
    }
  };
}
test('从另一工作区返回只恢复一次连接版本，不写源折痕或路径',async()=>{
 const port=disk();
 await openJoinCopy({...second,...{title:'不保存的内容',cp:'不保存的内容'}},async()=>{},port);
 assert.equal((await port.getItemAsync())!.includes('不保存的内容'),false);
 assert.deepEqual(await takeJoinReturn({...port}),second);
 assert.equal(await takeJoinReturn(port),undefined);
});
test('副本打开失败时恢复之前的选择，不撤销另一窗口刚写的新选择',async()=>{
 const port=disk(),old={...second,id:'first'},another={...second,id:'third'};
 await openJoinCopy(old,async()=>{},port);
 await assert.rejects(openJoinCopy(second,async()=>{throw Error('中断');},port),/中断/);
 assert.deepEqual(await takeJoinReturn(port),old);
 await assert.rejects(openJoinCopy(second,async()=>{await openJoinCopy(another,async()=>{},port);throw Error('失败');},port),/失败/);
 assert.deepEqual(await takeJoinReturn(port),another);
});
test('同时打开两个连接窗口时只有一个取到返回记录',async()=>{
 const port=disk();
 await openJoinCopy(second,async()=>{},port);
 const results=await Promise.all([takeJoinReturn(port),takeJoinReturn(port)]);
 assert.deepEqual(results.filter(Boolean),[second]);
});
test('花阵与连接的返回定位互不影响。花阵打开失败保留旧定位，并发返回只读一次',async()=>{
 const values=new Map<string,string>();
 const port={
   async getItemAsync(key:string){return values.get(key)??null;},
   async compareAndSetAsync(key:string,prev:string|null,next:string){
     if((values.get(key)??null)!==prev)return false;
     values.set(key,next);return true;
   }
 };
 const garden={...second,id:'garden'};
 await openJoinCopy(second,async()=>{},port);
 await openGardenCopy({...garden,...{cp:'无关的内容'}},async()=>{},port);
 assert.equal(values.size,2);
 assert.ok(!Array.from(values.values()).join().includes('无关的内容'));
 await assert.rejects(openGardenCopy(second,async()=>{throw Error('中断');},port),/中断/);
 assert.deepEqual(await takeJoinReturn(port),second);
 const results=await Promise.all([takeGardenReturn(port),takeGardenReturn(port)]);
 assert.deepEqual(results.filter(Boolean),[garden]);
 assert.equal(await takeGardenReturn(port),undefined);
});
