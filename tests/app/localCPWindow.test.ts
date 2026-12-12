import assert from 'node:assert/strict';
import test from 'node:test';
import {applyLocalCPWindow,closeLocalCPWindow,listenLocalCP} from '../../src/app/localCPWindow';
import type {Doc} from '../../src/core/types';

test('local CP applies once to the matching session and keeps failed attempts editable',async()=>{
 const target={origin:crypto.randomUUID(),session:crypto.randomUUID()};
 const sibling={...target,session:crypto.randomUUID()};
 const child=crypto.randomUUID(),returnedTo:string[]=[];
 let originOpen=true;
 const desktop={documentId:child,documents:{
   list:async()=>({documents:originOpen?[{id:target.origin},{id:child}]:[{id:child}]}),
   returnLocalCP:async(origin:string)=>{returnedTo.push(origin);},
 }};
 const originalWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 Object.defineProperty(globalThis,'window',{configurable:true,value:{desktop}});
 const doc:Doc={name:'有效',paper:{width:5,height:5},segments:[]};
 const writes:string[]=[];
 const off=listenLocalCP(target,edited=>{
   if(edited.name==='有冲突')throw Error('来源已更改');
   writes.push(edited.name);
 });
 let otherWrites=0;
 const offOther=listenLocalCP(sibling,()=>{otherWrites++;});
 try{
   await assert.rejects(applyLocalCPWindow(target,{...doc,name:'有冲突'}),/来源已更改/);
   await applyLocalCPWindow(target,doc);
   await applyLocalCPWindow(target,doc);
   assert.deepEqual(writes,['有效']);
   assert.equal(otherWrites,0);
   await assert.rejects(applyLocalCPWindow(target,{...doc,name:'另一次修改'}),/已经应用/);
   originOpen=false;
   await assert.rejects(applyLocalCPWindow(target,doc),/来源折痕窗口已关闭/);
   await assert.rejects(closeLocalCPWindow(target.origin,target),/当前局部编辑窗口无效/);
   await closeLocalCPWindow(child,target);
   assert.deepEqual(returnedTo,[target.origin]);
   assert.deepEqual(writes,['有效']);
 }finally{
   off();offOther();
   if(originalWindow)Object.defineProperty(globalThis,'window',originalWindow);
   else Reflect.deleteProperty(globalThis,'window');
 }
});
