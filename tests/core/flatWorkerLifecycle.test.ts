import assert from 'node:assert/strict';
import test from 'node:test';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {startFlatFold} from '../../src/core/workerClient';
import {
  REGION_CONTROL as C,RegionParallelPoolOwner,type RegionParallelPoolData,
} from '../../src/core/regionParallelProtocol';

class Thread {
  onmessage?:(event:{data:unknown})=>void;
  onerror?:(event:{message:string})=>void;
  onmessageerror?:()=>void;
  stops=0;
  postMessage(){}
  terminate(){this.stops++;}
  send(data:unknown){this.onmessage?.({data});}
}

async function withThreads(run:(threads:Thread[])=>Promise<void>){
  const original=globalThis.Worker,threads:Thread[]=[];
  globalThis.Worker=class extends Thread {
    constructor(){super();threads.push(this);}
  } as unknown as typeof Worker;
  try{await run(threads);}finally{globalThis.Worker=original;}
}

function pool(){
  const workers=3;
  const control=new Int32Array(new SharedArrayBuffer((C.slots+C.stride*workers)*4));
  // Only the main-thread supervisor runs in this fixture.
  return {id:1,workers,control} as RegionParallelPoolData;
}

test('无效回复不会留下已停线程和未结算任务，旧处理器及取消句柄不能重启任务',()=>withThreads(async threads=>{
  const doc=blankDoc();
  for(const packet of [null,{type:'unrecognized'},{type:'result'},{type:'result',result:{}}]){
    const task=startFlatFold(doc);
    const worker=threads.at(-1)!;
    const late=worker.onmessage!,oldError=worker.onerror!,oldReadError=worker.onmessageerror!;
    worker.send(packet);
    const result=await task.promise;
    assert.equal(result.geometry.status,'error');
    assert.equal(result.layers.status,'unknown');
    assert.match(result.geometry.message,/回复|结果/);
    assert.notEqual(worker.onmessage,late);
    assert.notEqual(worker.onerror,oldError);
    assert.notEqual(worker.onmessageerror,oldReadError);
    const count=threads.length;
    late({data:{type:'region-pool-init',pool:pool()}});
    oldError({message:'late'});
    oldReadError();
    task.cancel();
    assert.equal(threads.length,count);
    assert.equal(worker.stops,1);
    assert.equal(await task.promise,result);
  }
}));

test('源图、几何、阶段及并行通知的异常均可见，回收线程且保留可用几何',()=>withThreads(async threads=>{
  const doc=blankDoc(),result=computeFlatFold(doc);
  const packets=[
    {type:'source',graph:result.geometry.graph},
    {type:'geometry',result},
    {type:'computation-progress',progress:{stage:'search',label:'search'}},
    {type:'region-parallel-status',status:'enabled',workers:3},
    {type:'region-pool-init',pool:pool()},
  ];
  for(const packet of packets){
    const fail=()=>{throw Error('observer failed');};
    const task=startFlatFold(doc,{
      onSource:fail,onProgress:fail,onComputationProgress:fail,onParallelStatus:fail,
    });
    const worker=threads.at(-1)!;
    worker.send(packet);
    if(packet.type==='region-pool-init'){
      threads.at(-1)!.onerror!({message:'child failed'});
      assert.ok(threads.slice(-3).every(w=>w.stops===1));
    }
    const reply=await task.promise;
    const failed=packet.type==='geometry'?reply.layers:reply.geometry;
    assert.equal(failed.status,'error');
    assert.match(failed.message,/observer failed/);
    if(packet.type==='geometry')assert.deepEqual(reply.geometry,result.geometry);
    assert.equal(result.layers.status,'solved');
    assert.equal(worker.stops,1);
  }
}));

test('重设预算后过期计时器不会抢先结束任务，终态可重复取消',context=>withThreads(async threads=>{
  const doc=blankDoc(),result=computeFlatFold(doc);
  let now=0;
  const timers:(()=>void)[]=[],cleared:number[]=[];
  context.mock.method(performance,'now',()=>now);
  context.mock.method(globalThis,'setTimeout',(run:()=>void)=>{timers.push(run);return timers.length-1;});
  context.mock.method(globalThis,'clearTimeout',(id:number)=>cleared.push(id));
  const task=startFlatFold(doc,{timeoutMs:25,timeoutForFaces:()=>100});
  const worker=threads[0];
  worker.send({type:'source',graph:result.geometry.graph});
  now=30;
  timers[0]();
  assert.equal(worker.stops,0);
  worker.send({type:'result',result});
  assert.equal((await task.promise).layers.status,'solved');
  task.cancel();
  timers[1]();
  assert.equal(worker.stops,1);
  assert.deepEqual(cleared,[0,1]);
}));

test('子线程启动期间同步失败即停止创建，复用池编号时旧事件不波及新池',()=>{
  const threads:Thread[]=[],failures:string[]=[];
  const owner=new RegionParallelPoolOwner(()=>{
    const thread=new Thread();
    threads.push(thread);
    if(threads.length===1)thread.postMessage=()=>thread.onmessageerror!();
    return thread as unknown as Worker;
  },reason=>failures.push(reason));
  const first=pool();
  owner.start(first);
  assert.equal(threads.length,1);
  assert.equal(threads[0].stops,1);
  assert.equal(first.control[C.error],1);
  assert.equal(first.control[C.cancelled],1);
  assert.equal(failures.length,1);
  const second=pool(),third=pool();
  owner.start(second);
  const late=threads[1].onerror!;
  owner.dispose(second.id);
  assert.notEqual(threads[1].onerror,late);
  owner.start(third);
  late({message:'stale'});
  assert.equal(third.control[C.error],0);
  assert.equal(third.control[C.cancelled],0);
  owner.disposeAll();
  owner.disposeAll();
  assert.equal(threads.length,7);
  assert.ok(threads.every(thread=>thread.stops===1));
  assert.equal(failures.length,1);
});

test('异步通知拒绝会结束活动任务，较晚的拒绝不能改写已经取消的任务',()=>withThreads(async threads=>{
  const doc=blankDoc(),result=computeFlatFold(doc);
  for(const cancel of [false,true]){
    const task=startFlatFold(doc,{onProgress:async()=>{throw Error('async observer');}});
    const worker=threads.at(-1)!;
    worker.send({type:'geometry',result});
    if(cancel)task.cancel();
    const reply=await task.promise;
    assert.equal(reply.layers.status,cancel?'cancelled':'error');
    if(!cancel)assert.match(reply.layers.message,/async observer/);
    assert.equal(worker.stops,1);
    assert.equal(result.layers.status,'solved');
  }
}));

test('部分子线程释放抛错时仍逐一终止其余线程，并让调用方得到明确错误',()=>withThreads(async threads=>{
  const task=startFlatFold(blankDoc()),solver=threads[0];
  const data=pool();
  solver.send({type:'region-pool-init',pool:data});
  assert.equal(threads.length,4);
  threads[1].terminate=function(){this.stops++;throw Error('child cleanup');};
  task.cancel();
  const reply=await task.promise;
  assert.equal(reply.geometry.status,'error');
  assert.match(reply.geometry.message,/child cleanup/);
  assert.equal(data.control[C.cancelled],1);
  task.cancel();
  assert.ok(threads.every(thread=>thread.stops===1));
}));
