import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as nextTurn} from 'node:timers/promises';
import {CoEngine} from '../../src/app/corigami/client';
import {meshFold} from '../../src/app/corigami/mesh';
import {PreviewQueue} from '../../src/app/corigami/preview';
import {
  operationKey,sourceKey,type CoInput,type CoMesh,type CoRawResult,type CoReply,type CoRequest,
} from '../../src/app/corigami/protocol';

function input(angle:number):CoInput {
  return {
    tree:{root:0,nextId:2,nodes:[{id:0,x:0,y:0,z:0,name:'根'},{id:1,x:1,y:1,z:0,name:'尖'}],
      edges:[{n1:0,n2:1,length:2,width:1}]},
    strategy:'pack',operations:[{id:'op1',kind:'bend',target:'s0_1',at:.5,angle,enabled:true}],
    options:{'task.extra_grid_size':1,'shaping.cp_tolerance':.001},
  };
}

// A square hinged at the diagonal, with a distinct valid folded frame per
// request. Use the production FOLD decoder for every completed preview.
function answer(angle:number):CoRawResult {
  function fold(degrees:number){
    const rad=degrees*Math.PI/180,c=Math.cos(rad);
    const mesh:CoMesh={
      grid:4,xy:[[0,0],[1,0],[1,1],[0,1]],
      xyz:[[0,1,0],[1,1,0],[1,0,0],[(1-c)/2,(1-c)/2,Math.sin(rad)/Math.SQRT2]],
      edges:[[0,1],[1,2],[2,3],[3,0],[0,2]],assignments:['B','B','B','B','V'],
      angles:[0,0,0,0,degrees],faces:[[0,1,2],[0,2,3]],faceRegions:[0,0],
      regions:[{kind:'flap',sticks:['s0_1'],rects:[[0,0,4,4]]}],
    };
    return meshFold(mesh,'预览');
  }
  return {base:fold(180),shaped:fold(angle),strategy:'pack',global:null,warnings:[]};
}

// Keep CoEngine's actual job IDs, cancellation and shutdown handling. Only
// the worker transport is substituted so tests control reply order exactly.
class ControlledWorker extends EventTarget implements Worker {
  onmessage:Worker['onmessage']=null;
  onmessageerror:Worker['onmessageerror']=null;
  onerror:Worker['onerror']=null;
  calls:CoRequest[]=[];
  terminated=false;
  postMessage(request:CoRequest){
    assert.equal(this.terminated,false);
    this.calls.push(structuredClone(request));
  }
  terminate(){this.terminated=true;}
  capture(){
    const listener=this.onmessage,request=this.calls.at(-1);
    assert.ok(listener&&request);
    return (result=answer(request.input.operations[0].angle))=>{
      const data:CoReply={type:'result',id:request.id,result};
      listener.call(this,new MessageEvent('message',{data}));
    };
  }
  reply(result?:CoRawResult){this.capture()(result);}
  progress(detail:string){
    const id=this.calls.at(-1)!.id;
    const data:CoReply={type:'progress',stage:'shape',id,detail};
    this.onmessage?.(new MessageEvent('message',{data}));
  }
}

function setup(){
  const workers:ControlledWorker[]=[];
  const engine=new CoEngine(()=>{
    assert.ok(workers.every(w=>w.terminated),'前一个 Worker 释放后才能创建下一个');
    const worker=new ControlledWorker();
    workers.push(worker);
    return worker;
  });
  return {queue:new PreviewQueue(engine,50),workers};
}
const abort={name:'AbortError'};
const silent=()=>{};

test('同值拖动、松手晋升共享单次请求和结果，进度切换到正式任务且不会限时中断',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {queue,workers}=setup(),progress:string[]=[];
  const preview=queue.preview(input(35));
  assert.equal(queue.preview(input(35)),preview);
  const worker=workers[0];
  worker.progress('试算中');
  const accepted=queue.accept(input(35),new AbortController().signal,s=>progress.push(s));
  worker.progress('整形中');
  await assert.rejects(queue.preview(input(75)),abort);
  await assert.rejects(queue.accept(input(75),new AbortController().signal,silent),/进行/);
  t.mock.timers.tick(100_000);
  assert.equal(worker.terminated,false);
  assert.equal(worker.calls.length,1);
  worker.reply();
  const result=await accepted;
  assert.equal(result,await preview);
  assert.deepEqual(progress,['整形中']);
  assert.equal(result.base.angles[4],180);
  assert.equal(result.shaped?.angles[4],35);
  assert.equal(workers.length,1);
});

test('旧结果在松手后才完成，等待区只提交最后一个值，过期中间值不送 Worker',async()=>{
  const {queue,workers}=setup(),progress:string[]=[];
  const first=queue.preview(input(15)),worker=workers[0];
  const obsolete=assert.rejects(queue.preview(input(25)),abort);
  const latest=queue.preview(input(45));
  const accepted=queue.accept(input(45),new AbortController().signal,s=>progress.push(s));
  await obsolete;
  assert.equal(worker.calls.length,1);
  worker.progress('旧进度');
  worker.reply();
  assert.equal((await first).shaped?.angles[4],15);
  await nextTurn();
  assert.deepEqual(worker.calls.map(c=>c.input.operations[0].angle),[15,45]);
  worker.progress('最终进度');
  worker.reply();
  const result=await accepted;
  assert.equal(result,await latest);
  assert.equal(result.shaped?.angles[4],45);
  assert.deepEqual(progress,['最终进度']);
  assert.equal(workers.length,1);
});

test('回到正在试算的旧值保留原请求，回到已显示的旧值立即复用并取消新试算',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {queue,workers}=setup();
  const old=queue.preview(input(10)),worker=workers[0];
  const waiting=assert.rejects(queue.preview(input(20)),abort);
  assert.equal(queue.preview(input(10)),old);
  await waiting;
  t.mock.timers.tick(500);
  assert.equal(worker.terminated,false);
  worker.reply();
  const shown=await old;
  await nextTurn();
  const cancelled=assert.rejects(queue.preview(input(30)),abort);
  const late=worker.capture();
  const pending=assert.rejects(queue.preview(input(40)),abort);
  const accepted=queue.accept(input(10),new AbortController().signal,silent);
  assert.equal(await accepted,shown);
  await Promise.all([pending,cancelled]);
  assert.equal(worker.terminated,true);
  late();
  assert.deepEqual(worker.calls.map(c=>c.input.operations[0].angle),[10,30]);
});

test('松手值与现有请求都不同，只抢占已被替代的任务，等待期间继续更新不会推迟抢占',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const {queue,workers}=setup();
  const running=assert.rejects(queue.preview(input(11)),abort);
  const stale=workers[0].capture();
  const skipped=assert.rejects(queue.preview(input(22)),abort);
  t.mock.timers.tick(45);
  assert.equal(workers[0].terminated,false);
  const accepted=queue.accept(input(33),new AbortController().signal,silent);
  t.mock.timers.tick(5);
  await Promise.all([skipped,running]);
  await nextTurn();
  assert.equal(workers.length,2);
  const worker=workers[1];
  stale();
  t.mock.timers.tick(100_000);
  assert.equal(worker.terminated,false);
  assert.deepEqual(worker.calls.map(c=>c.input.operations[0].angle),[33]);
  worker.reply();
  assert.equal((await accepted).shaped?.angles[4],33);
});

test('取消等待中的提交、清空试算、延迟消息和停止后立即重试不会串到下一次手势',async()=>{
  const {queue,workers}=setup(),controller=new AbortController();
  const running=assert.rejects(queue.preview(input(20)),abort);
  const stale=workers[0].capture();
  const waiting=assert.rejects(queue.accept(input(40),controller.signal,silent),abort);
  controller.abort();
  await Promise.all([running,waiting]);
  assert.equal(workers[0].terminated,true);
  await assert.rejects(queue.accept(input(40),controller.signal,silent),abort);
  const stopped=assert.rejects(queue.preview(input(40)),abort);
  await nextTurn();
  assert.equal(workers.length,2);
  queue.clear();
  await stopped;
  const retry=queue.accept(input(40),new AbortController().signal,silent);
  await nextTurn();
  assert.equal(workers.length,3);
  stale();
  workers[2].reply();
  assert.equal((await retry).shaped?.angles[4],40);
  assert.ok(workers.every(w=>w.calls.length===1));
});

test('解码出错后可在失败回调里立即重试同值，不复用已拒绝的请求',async()=>{
  const {queue,workers}=setup();
  const first=queue.preview(input(65)),worker=workers[0];
  const retried=first.catch(error=>{
    assert.match(error.message,/整形/);
    return queue.preview(input(65));
  });
  // Observe a premature rejection too, before yielding to the next tick.
  const outcome=retried.then(result=>result.shaped?.angles[4],err=>err);
  worker.reply({...answer(65),shaped:null});
  await nextTurn();
  assert.equal(worker.calls.length,2);
  worker.reply();
  assert.equal(await outcome,65);
});

test('松手后停止已晋升的任务，试算和提交一起取消，旧回调不能替代同值的新结果',async()=>{
  const {queue,workers}=setup(),controller=new AbortController();
  const preview=assert.rejects(queue.preview(input(60)),abort);
  const committed=assert.rejects(queue.accept(input(60),controller.signal,silent),abort);
  const stale=workers[0].capture();
  controller.abort();
  await Promise.all([preview,committed]);
  assert.equal(workers[0].terminated,true);
  const retry=queue.accept(input(60),new AbortController().signal,silent);
  stale({...answer(60),warnings:['旧回复']});
  workers[1].reply({...answer(60),warnings:['新回复']});
  assert.deepEqual((await retry).warnings,['新回复']);
});

test('Worker 已返回但还未解码时停止，不缓存未采用的结果',async()=>{
  const {queue,workers}=setup(),controller=new AbortController();
  const stopped=assert.rejects(queue.accept(input(42),controller.signal,silent),abort);
  workers[0].reply();
  controller.abort();
  await stopped;
  const retry=queue.accept(input(42),new AbortController().signal,silent);
  assert.equal(workers[0].calls.length,2);
  workers[0].reply();
  assert.equal((await retry).shaped?.angles[4],42);
});

test('线程通信错误释放故障 Worker，等待的最终提交自动在新线程继续',async()=>{
  const {queue,workers}=setup();
  const failure=assert.rejects(queue.preview(input(35)),/无法读取计算结果/);
  const accepted=queue.accept(input(50),new AbortController().signal,silent);
  workers[0].onmessageerror?.(new MessageEvent('messageerror'));
  await failure;
  assert.equal(workers[0].terminated,true);
  assert.equal(workers.length,2);
  assert.deepEqual(workers[1].calls[0].input,input(50));
  workers[1].reply();
  assert.equal((await accepted).shaped?.angles[4],50);
});

test('骨长与高级选项改变时不晋升旧帧，计算成功后淘汰缓存',async()=>{
  const {queue,workers}=setup();
  const first=queue.preview(input(35)),worker=workers[0];
  worker.reply();
  await first;
  await nextTurn();
  const next=input(35);
  next.tree.edges[0].length=4;
  next.options={'task.extra_grid_size':2,'shaping.cp_tolerance':.002};
  const accepted=queue.accept(next,new AbortController().signal,silent);
  assert.equal(worker.calls.length,2);
  worker.reply();
  const result=await accepted;
  assert.equal(result.sourceKey,sourceKey(next.tree,next.strategy,next.options));
  assert.equal(result.operationKey,operationKey(next.operations,next.options));
  await nextTurn();
  const retry=queue.preview(next);
  assert.equal(worker.calls.length,3);
  worker.reply();
  assert.notEqual(await retry,result);
});
