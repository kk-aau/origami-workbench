import assert from 'node:assert/strict';
import {test} from 'node:test';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {computeModelSurface} from '../../src/app/modelSurfaceAnalysis';
import {acquireSharedSurface} from '../../src/core/modelSurfaceCache';
import {acquireModelSurface,rememberCompletedModelSurface,startModelOverlapAnalysis,type ModelOverlapReply} from '../../src/app/modelOverlapTask';

const make=()=>computeFlatFold(blankDoc('双面观察',100,100));

function pending(){
  let resolve!:(value:ModelOverlapReply)=>void,reject!:(reason:unknown)=>void;
  const promise=new Promise<ModelOverlapReply>((ok,fail)=>{resolve=ok;reject=fail;});
  let subscriptions=0,stops=0;
  const then=promise.then.bind(promise);
  promise.then=(...args)=>{subscriptions++;return then(...args);};
  return {task:{promise,cancel(){stops++;}},resolve,reject,count:()=>subscriptions,stops:()=>stops};
}

test('holding one view while repeatedly opening and cancelling another attaches one worker observer',async()=>{
  const result=make(),work=pending(),input=structuredClone(result);
  const reply=computeModelSurface({result,side:'front',bothSides:true,shadows:true});
  assert.equal(reply.status,'complete');
  let starts=0;
  const start=()=>{starts++;return work.task;};
  const first=acquireSharedSurface(result,'front',true,start);
  for(let i=0;i<1000;i++){
    const back=acquireSharedSurface(result,'back',false,start);
    back.cancel();back.cancel();assert.equal((await back.promise).status,'cancelled');
  }
  assert.equal(work.count(),1);
  assert.equal(starts,1);
  assert.equal(work.stops(),0);
  const last=acquireSharedSurface(result,'back',true,start);
  work.resolve(reply);
  assert.equal(await first.promise,reply);
  const back=await last.promise;
  assert.equal(back.status,'complete');
  if(reply.exact)assert.equal(back.exact?.side,'back');
  first.cancel();last.cancel();
  const cached=acquireSharedSurface(result,'front',false,start);
  cached.cancel();assert.equal((await cached.promise).status,'cancelled');
  assert.equal(await acquireSharedSurface(result,'front',false,start).promise,reply);
  assert.equal(starts,1);assert.equal(work.stops(),0);
  assert.deepEqual(result,input);
});

test('last subscriber terminates immediately, a late result cannot overwrite a retry, and rejection permits another attempt',async()=>{
  const result=make(),first=pending(),retry=pending();
  const a=acquireSharedSurface(result,'front',false,()=>first.task);
  const b=acquireSharedSurface(result,'back',false,()=>first.task);
  a.cancel();assert.equal(first.stops(),0);b.cancel();b.cancel();assert.equal(first.stops(),1);
  const c=acquireSharedSurface(result,'front',false,()=>retry.task);
  first.resolve(computeModelSurface({result,side:'front',bothSides:true}));
  retry.reject(Error('测试线程失效'));
  assert.equal((await a.promise).status,'cancelled');
  assert.equal((await b.promise).status,'cancelled');
  assert.deepEqual(await c.promise,{status:'error',message:'纸面分析失败：测试线程失效'});
  const failed=acquireSharedSurface(result,'front',false,()=>{throw Error('未能启动');});
  assert.equal((await failed.promise).status,'error');
  const next=pending(),d=acquireSharedSurface(result,'front',false,()=>next.task);
  d.cancel();assert.equal(next.stops(),1);assert.equal((await d.promise).status,'cancelled');
});

test('a certified result retires an in-flight preview without dropping its other-side subscriber',async()=>{
  const result=make(),work=pending();
  const front=acquireSharedSurface(result,'front',false,()=>work.task);
  const back=acquireSharedSurface(result,'back',false,()=>work.task);
  const ready=computeModelSurface({result,side:'front',bothSides:true,shadows:true});
  assert.ok(ready.status==='complete'&&ready.exact&&ready.opposite?.exact);
  rememberCompletedModelSurface(result,ready);
  assert.equal(work.stops(),1);
  assert.equal(await front.promise,ready);
  const other=await back.promise;
  assert.ok(other.status==='complete'&&other.exact===ready.opposite.exact);
  work.resolve({status:'error',message:'迟到的旧结果'});
  assert.equal(await acquireModelSurface(result,'front',false).promise,ready);
});

test('a late completion for a different solution is never cached',async()=>{
  const result=make(),work=pending();
  const answer=computeModelSurface({result,side:'front',bothSides:true});
  const view=acquireSharedSurface(result,'front',false,()=>work.task);
  result.layers={...result.layers,solutionIndex:17};
  work.resolve(answer);
  assert.equal((await view.promise).status,'error');
  const retry=pending(),reopened=acquireSharedSurface(result,'front',false,()=>retry.task);
  reopened.cancel();assert.equal(retry.stops(),1);
});

class WorkerPort {
  static latest:WorkerPort;
  stops=0;
  onmessage!:(e:{data:unknown})=>void;
  onerror!:(e:{message:string})=>void;
  onmessageerror!:()=>void;
  constructor(){WorkerPort.latest=this;}
  postMessage(){}
  terminate(){this.stops++;}
}

test('only well-formed progress may keep an unlimited overlap analysis pending',async()=>{
  const native=globalThis.Worker;
  globalThis.Worker=WorkerPort as unknown as typeof Worker;
  try{
    for(const malformed of [null,{}, {type:'unexpected'}, {type:'progress'}, {type:'progress',progress:{stage:'layers',pass:1,epsilon:NaN}},
      {type:'progress',progress:{stage:'coverage',pass:1,epsilon:0},status:'error'},
      {status:'complete'},{status:'complete',exact:{}},{status:'partial'},{status:'error',message:null}]){
      const source=make(),task=startModelOverlapAnalysis(source),worker=WorkerPort.latest;
      const old=[worker.onmessage,worker.onerror,worker.onmessageerror];
      worker.onmessage({data:{type:'progress',progress:{stage:'boundaries',pass:2,epsilon:0}}});
      assert.equal(worker.stops,0);
      worker.onmessage({data:malformed});
      assert.equal(worker.stops,1);
      const result=await task.promise;
      assert.equal(result.status,'error');
      assert.notEqual(worker.onmessage,old[0]);assert.notEqual(worker.onerror,old[1]);assert.notEqual(worker.onmessageerror,old[2]);
      task.cancel();worker.onmessage({data:malformed});worker.onerror({message:'迟到'});worker.onmessageerror();
      assert.equal(worker.stops,1);
    }
  }finally{globalThis.Worker=native;}
});
