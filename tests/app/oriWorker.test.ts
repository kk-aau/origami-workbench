import test from 'node:test';
import assert from 'node:assert/strict';
import {OriWorker,type OriRequest,type OriReply,type OriTask,type NativeCompute} from '../../src/app/oriWorker';
import {computeNative} from '../../src/workers/oriKernelHost';

// Deterministic transport tests. The WASM test and Edge suites execute the kernels.
class Port {
  onmessage:((event:{data:OriReply})=>void)|null=null;
  onmessageerror:(()=>void)|null=null;
  onerror:((event:{preventDefault:()=>void})=>void)|null=null;
  messages:OriRequest[]=[];
  disposed=false;
  postMessage(data:OriRequest){this.messages.push(structuredClone(data));}
  terminate(){this.disposed=true;}
  get last(){return this.messages.at(-1)!;}
  reply(result:object,id=this.last.id){this.onmessage?.({data:{id,ok:true,result}});}
}
function harness(task:OriTask='design',stopHost?:(name:OriTask,host:NativeCompute)=>Promise<void>){
  const ports:Port[]=[];
  const lane=new OriWorker(task,kind=>{
    assert.equal(kind,task);
    const port=new Port();ports.push(port);return port as unknown as Worker;
  },stopHost);
  return {lane,ports};
}
const cancelled={name:'AbortError'};
const host={token:'test-session',owner:'20000000-0000-4000-8000-000000000002'};

test('设计与预折分别占用线程，同类重入不覆盖正在计算的工作',async()=>{
  const a=harness(),b=harness('precrease');
  try{
    const x=a.lane.compute({kind:'tree'}),y=b.lane.compute({segments:[]});
    await assert.rejects(a.lane.compute({kind:'box'}),{status:429});
    a.ports[0].reply({kind:'tree'});
    b.ports[0].reply({sheets:[]});
    assert.deepEqual(await x,{kind:'tree'});assert.deepEqual(await y,{sheets:[]});
    const next=a.lane.compute({kind:'box'});
    assert.equal(a.ports.length,1);
    a.ports[0].reply({kind:'tree'},1);
    a.ports[0].reply({kind:'box'});
    assert.deepEqual(await next,{kind:'box'});
  }finally{a.lane.close();b.lane.close();}
});

test('终止后忽略旧线程在途结果，旧 signal 不会杀死新任务',async()=>{
  const {lane,ports}=harness('precrease');
  try{
    const stopped=new AbortController();
    stopped.abort();await assert.rejects(lane.compute({},stopped.signal),cancelled);assert.equal(ports.length,0);
    const s=new AbortController(),pending=lane.compute({id:1},s.signal);
    const delayed=ports[0].onmessage!;
    const rejection=assert.rejects(pending,cancelled);
    s.abort();await rejection;
    assert(ports[0].disposed);
    const completed=new AbortController();
    const next=lane.compute({id:2},completed.signal);
    delayed({data:{id:2,ok:true,result:{stale:true}}});
    ports[1].reply({stale:false});
    assert.deepEqual(await next,{stale:false});
    const final=lane.compute({id:3});
    completed.abort();assert(!ports[1].disposed);
    ports[1].reply({id:3});assert.deepEqual(await final,{id:3});
  }finally{lane.close();}
});

test('等待同文档原生停止确认，取消只送达一次并保留原归属',async()=>{
  let unblock!:()=>void;
  const ack=new Promise<void>(r=>{unblock=r;});
  const calls:unknown[]=[];
  const {lane,ports}=harness('design',async(kind,h)=>{calls.push([kind,h]);await ack;});
  try{
    const req=lane.compute({kind:'tree'},undefined,host);
    const refused=assert.rejects(req,cancelled);
    const stop=lane.cancel();
    assert.equal(lane.cancel(),stop);await refused;
    const again=lane.compute({kind:'tree'},undefined,host);
    await Promise.resolve();
    assert.deepEqual(calls,[['design',host]]);assert.equal(ports.length,1);assert(ports[0].disposed);
    unblock();await stop;await Promise.resolve();assert.equal(ports.length,2);
    ports[1].reply({ok:true});
    assert.deepEqual(await again,{ok:true});
  }finally{lane.close();}
});

test('关闭工作区时连同停止期间等待的任务一起作废，避免后台重启',async()=>{
  let unblock!:()=>void;
  const {lane,ports}=harness('design',()=>new Promise<void>(r=>{unblock=r;}));
  const first=assert.rejects(lane.compute({},undefined,host),cancelled);
  const stop=lane.cancel();const reentry=assert.rejects(lane.compute({},undefined,host),cancelled);
  lane.close();unblock();await Promise.all([stop,first,reentry]);
  assert.equal(ports.length,1);assert(ports[0].disposed);
  await assert.rejects(lane.compute({}),cancelled);
});

test('停止应答失败时反馈失败，再次计算可建立新线程',async()=>{
  const {lane,ports}=harness('design',async()=>{throw Error('host stop failed');});
  try{
    const cancelledTask=assert.rejects(lane.compute({},undefined,host),cancelled);
    await assert.rejects(lane.cancel(),/host stop failed/);await cancelledTask;
    const next=lane.compute({},undefined,host);ports[1].reply({value:1});
    assert.deepEqual(await next,{value:1});
  }finally{lane.close();}
});

test('不可序列化输入、坏帧及加载错误不会让后续计算卡在忙状态',async()=>{
  const {lane,ports}=harness();
  try{
    await assert.rejects(lane.compute({fn(){}}),{name:'DataCloneError'});assert(ports[0].disposed);
    const bad=lane.compute({});ports[1].reply([]);await assert.rejects(bad,/不完整/);
    const error=lane.compute({});const p=ports[2];
    p.onmessage?.({data:{id:p.last.id,ok:false,message:'资源未就绪',status:503}});
    await assert.rejects(error,{status:503});assert(p.disposed);
    const io=lane.compute({});ports[3].onmessageerror!();await assert.rejects(io,/读取/);
    const recovery=lane.compute({});ports[4].reply({done:true});assert.deepEqual(await recovery,{done:true});
  }finally{lane.close();}
});

test('桌面请求只访问本机的业务端点，携带会话与文档，保留原生错误状态',async t=>{
  const calls:{url:RequestInfo|URL;init?:RequestInit}[]=[];
  t.mock.method(globalThis,'fetch',async(url:RequestInfo|URL,init?:RequestInit)=>{
    calls.push({url,init});
    return calls.length===1?Response.json({kind:'tree'}):Response.json({error:'未收敛',code:'no_solution'},{status:422});
  });
  await assert.rejects(computeNative('precrease',{}),/未连接/);assert.equal(calls.length,0);
  assert.deepEqual(await computeNative('design',{kind:'tree'},host),{kind:'tree'});
  await assert.rejects(computeNative('precrease',{},host),{message:'未收敛',status:422,code:'no_solution'});
  assert.deepEqual(calls.map(c=>c.url),['/api/design/compute','/api/precrease/compute']);
  for(const {init} of calls){
    const h=new Headers(init?.headers);
    assert.equal(h.get('X-Zhezhi-Document'),host.owner);assert.equal(h.get('X-Zhezhi-Token'),host.token);
    assert.equal(init?.method,'POST');assert.equal(init?.redirect,'error');assert.equal(init?.signal,undefined);
  }
});

