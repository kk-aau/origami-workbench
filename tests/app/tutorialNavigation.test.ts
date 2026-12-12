import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,compile,makeModule,makeStep} from '../../src/tutorial/author/draft';
import {WorkspaceAdapterRegistry,type WorkspaceAdapter} from '../../src/tutorial/contracts';
import {coreModules} from '../../src/tutorial/modules';
import {FlowRuntime} from '../../src/tutorial/runtime';
import {sourcePlan} from '../../src/tutorial/library/practice';

const before={workspaceId:'diagram',documentRef:'fold',viewportId:'compare-before'};
const edit={workspaceId:'edit',documentRef:'paper',viewportId:'edit-canvas'};
const tick=()=>new Promise<void>(ok=>setImmediate(ok));
function scenario(){
 const d=blank(),a=makeStep(before),b=makeStep(edit),arrival=makeModule('core.workspaceReached');
 a.modules=[arrival];a.completion={mode:'condition',condition:{op:'leaf',moduleId:arrival.id}};b.modules=[makeModule('core.text')];d.steps=[a,b];
 const registry=new WorkspaceAdapterRegistry();let area=before;
 const adapter:WorkspaceAdapter={capabilities:new Set(['navigation.workspace','overlay.local']),context:()=>({...area,windowId:'native',revision:'1',active:true,canvasReady:true,viewportIds:[area.viewportId]}),
  resolveTarget:()=>({status:'missing',reason:'无目标'}),subscribe:()=>()=>{},overlay:()=>()=>{}};
 registry.register('port',adapter);const doc=compile(d);
 const runtime=new FlowRuntime(doc,coreModules().registry,registry,{activate:async a=>{area=a;return 'port';}},{owner:'native',mode:'debug'});
 return {runtime,doc};
}
test('只有当前真实导航请求的到达确认可以完成步骤，同一确认不能进入两步',async()=>{
 const {runtime}=scenario();try{
  runtime.start();await tick();const at=runtime.snapshot.ticket!;assert(at);
  const payload={workspace:'edit',viewport:'edit-canvas'};
  runtime.receive({...at,eventId:'outside',type:'workspace.arrived',source:'learner',timestamp:0,payload});
  assert.equal(runtime.snapshot.stepIndex,0);const first=runtime.beginDeparture('initiator')!;assert.equal(runtime.beginDeparture('duplicate'),undefined);
  first(null);assert.equal(runtime.snapshot.status,'blocked');runtime.control('retry',at);await tick();
  first(payload);assert.equal(runtime.snapshot.stepIndex,0);const done=runtime.beginDeparture('new-input')!;done(payload);done(payload);await tick();
  assert.equal(runtime.snapshot.stepIndex,1);assert.equal(runtime.snapshot.address?.sessionId,at.sessionId);assert.notEqual(runtime.snapshot.address?.stepEntryId,at.stepEntryId);
 }finally{runtime.stop();}
});
test('真实到达错误工作区或视口会阻塞，暂停前的票据不能恢复或推进',async()=>{
 const {runtime}=scenario();try{
  runtime.start();await tick();const first=runtime.snapshot.address!;runtime.control('pause',first);
  runtime.control('resume',first);assert.equal(runtime.snapshot.status,'paused');runtime.control('resume',runtime.snapshot.address!);
  runtime.beginDeparture('wrong')!({workspace:'diagram',viewport:'compare-after'});assert.equal(runtime.snapshot.status,'blocked');assert.equal(runtime.snapshot.stepIndex,0);
 }finally{runtime.stop();}
});
test('缺少视口、伪造派生关系及重复工程依赖不能开始学习',()=>{
 const {doc}=scenario(),sources=[{workspace:'diagram' as const,document:'fold',viewports:['compare-before'],hash:'a'.repeat(64)},{workspace:'edit' as const,document:'paper',viewports:['edit-canvas'],hash:'b'.repeat(64)}];
 assert.deepEqual(sourcePlan(doc,{sources}),sources);
 assert.throws(()=>sourcePlan(doc,{sources:[sources[0]]}),/缺少/);
 assert.throws(()=>sourcePlan(doc,{sources:[sources[0],{...sources[1],from:'fold'}]}),/前置/);
 assert.throws(()=>sourcePlan(doc,{sources:[sources[0],sources[0]]}),/重复/);
});
