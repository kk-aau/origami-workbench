import {AuthorRunMirror,validateRunReply} from '../../src/tutorial/author/runView';
import test from 'node:test';
import assert from 'node:assert/strict';
import {ModuleRegistry, WorkspaceAdapterRegistry, TutorialError, type Completion, type EventEnvelope,
  type Fields, type ModuleDefinition, type ModuleSpec, type Resolution, type Step, type TargetRef,
  type Ticket, type WorkspaceAdapter, type WorkspaceContext, type WorkspaceHost} from '../../src/tutorial/contracts';
import {FlowRuntime, type Control} from '../../src/tutorial/runtime';
import {loadTutorial} from '../../src/tutorial/schema';
import {ResourceScope, type Clock} from '../../src/tutorial/resources';

const tick = () => new Promise<void>(resolve=>setImmediate(resolve));
function deferred() {
  let resolve!:()=>void;
  const promise=new Promise<void>(r=>{resolve=r;});
  return {promise,resolve};
}
class TestClock implements Clock {
  time=0;
  timers=new Map<number,{at:number; run:()=>void}>();
  cancelled:(()=>void)[]=[];
  serial=0;
  now() {return this.time;}
  schedule(delay:number,run:()=>void) {
    const key=++this.serial;
    this.timers.set(key,{at:this.time+delay,run});
    return ()=>{this.timers.delete(key);this.cancelled.push(run);};
  }
  advance(ms:number) {
    const end=this.time+ms;
    for (;;) {
      const due=[...this.timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if (!due || due[1].at>end) break;
      this.time=due[1].at;
      this.timers.delete(due[0]);
      due[1].run();
    }
    this.time=end;
  }
}
class Port implements WorkspaceAdapter {
  waitForAccess?:WorkspaceAdapter['waitForAccess'];
  capabilities=new Set(['overlay','click','command.fold']);
  viewport='cp';
  window='diagram-window';
  active=true;
  ready=true;
  state=false;
  visible=new Set<number>();
  opened=0;
  closed=0;
  commands=0;
  resolution:Resolution={status:'resolved',kind:'cp-region',identity:'cell',revision:'r1',geometry:{outer:[[0,0],[1,0],[0,1]]}};
  listeners=new Set<(event:EventEnvelope)=>void>();
  context():WorkspaceContext {return {workspaceId:'diagram',documentRef:'sheet',active:this.active,
    windowId:this.window,canvasReady:this.ready,viewportIds:[this.viewport],revision:'r1'};}
  resolveTarget(_ref:TargetRef){return this.resolution;}
  read(){return this.state;}
  async execute(){this.commands++;return true;}
  subscribe(_ticket:Readonly<Ticket>,f:(event:EventEnvelope)=>void){this.listeners.add(f);return ()=>{this.listeners.delete(f);};}
  overlay(){const handle=++this.opened;this.visible.add(handle);return ()=>{assert(this.visible.delete(handle));this.closed++;};}
}
const slot=(id:string,type='visual',extra:Partial<ModuleSpec>={}):ModuleSpec=>({
  id,type,version:1,config:{},delayMs:0,targetIds:[],lifetime:'step',...extra});
const step=(id:string,modules:ModuleSpec[],completion:Completion={mode:'manual'}):Step=>({
  id,name:id,workspaceId:'diagram',documentRef:'sheet',viewportId:'cp',allowSkip:false,practice:'read-only',modules,completion});
const leaf=(moduleId:string)=>({op:'leaf' as const,moduleId});
function fixture(steps:Step[],mode:'learn'|'preview'|'debug'='learn',extra:ModuleDefinition[]=[],targets:TargetRef[]=[]) {
  const clock=new TestClock(),port=new Port(),registry=new ModuleRegistry(),adapters=new WorkspaceAdapterRegistry();
  registry.add({type:'visual',version:1,role:'visual',capabilities:['overlay'],validate(){},
    create:ctx=>({activate(){ctx.show({outline:true});},dispose(){}})});
  registry.add({type:'click',version:1,role:'detector',detection:'latched',capabilities:['click'],
    validate(c){if(typeof c.hit!=='string')throw Error('需要目标身份');},
    create:(_ctx,c)=>({activate(){},event:e=>e.type==='click'&&e.payload.hit===c.hit,dispose(){}})});
  registry.add({type:'state',version:1,role:'detector',detection:'state',capabilities:[],validate(){},
    create:ctx=>({activate(){},current:()=>ctx.read('selected')===true,dispose(){}})});
  extra.forEach(def=>registry.add(def));
  adapters.register('diagram-window',port);
  const host:WorkspaceHost={activate:async()=> 'diagram-window'};
  const doc={schemaVersion:2,id:'tutorial',title:'练习',steps,targets};
  const run=new FlowRuntime(doc,registry,adapters,host,{owner:'shell',mode,clock,timeoutMs:100});
  const control=(action:Control)=>run.control(action,run.snapshot.address!);
  let seq=0;
  const event=(hit:string,overrides:Partial<EventEnvelope>={}):EventEnvelope=>({...run.snapshot.ticket!,
    eventId:String(++seq),type:'click',source:'learner',timestamp:clock.now(),payload:{hit},...overrides});
  const click=(hit:string,overrides:Partial<EventEnvelope>={})=>run.receive(event(hit,overrides));
  return {run,port,registry,adapters,doc,clock,host,event,click,control,start:async()=>{run.start();await tick();}};
}
const clickSlot=(id:string,hit=id)=>slot(id,'click',{config:{hit}});

test('折序切换期间不重新解析禁用按钮，失败可重试，迟到的成功回执无效',async()=>{
 const f=disclosureFixture();
 await f.start();
 const finish=f.run.beginDeparture('a',{identity:'step',activation:'pointer'})!;
 assert(finish);f.port.resolution={status:'not-ready',reason:'控件已禁用'};
 f.run.refreshTargets();assert.equal(f.run.snapshot.status,'active');
 finish(null);assert.equal(f.run.navigating,false);
 const again=f.run.beginDeparture('b',{identity:'step',activation:'pointer'})!;
 finish({});assert(f.run.navigating);
 f.run.stop();again({});assert.equal(f.run.snapshot.status,'stopped');
});

function disclosureFixture(){
  const viewportId='diagram-window',ref:TargetRef={id:'basic',kind:'ui',workspaceId:'diagram',documentRef:'sheet',viewportId,phase:'main',
    locator:{locatorVersion:2,role:'control',anchor:'diagram.project.basic',windowRole:'workbench'}};
  const row={...step('access',[slot('look','visual',{targetIds:[ref.id]}),clickSlot('right')],{mode:'condition',condition:leaf('right')}),viewportId};
  const f=fixture([row],'learn',[],[ref]);
  f.port.viewport=viewportId;
  f.port.capabilities.add('target.semantic-ui.v2');
  f.port.resolution={status:'resolved',kind:'ui',identity:'basic',revision:'r1',geometry:{space:'client',rect:[0,0,80,28]}};
  return f;
}
test('a closed menu defers activation without consuming the engine timeout or a learner click',async()=>{
  const f=disclosureFixture(),gate=deferred();
  f.port.waitForAccess=()=>gate.promise;
  await f.start();
  assert.equal(f.run.snapshot.accessing,true);assert.equal(f.port.listeners.size,0);
  f.clock.advance(90_000);f.click('right');assert.equal(f.run.snapshot.status,'entering');
  gate.resolve();await tick();
  assert.equal(f.run.snapshot.status,'active');assert.equal(f.port.listeners.size,1);
  f.click('right');await tick();assert.equal(f.run.snapshot.status,'finished');
});
test('hiding an active control pauses its overlays and invalidates earlier input tickets',async()=>{
  const f=disclosureFixture(),gate=deferred();
  await f.start();const old=f.event('right');
  f.port.waitForAccess=()=>gate.promise;f.run.refreshTargets();
  assert.equal(f.run.snapshot.accessing,true);assert.equal(f.port.visible.size,0);assert.equal(f.port.listeners.size,0);
  f.control('resume');assert.equal(f.run.snapshot.status,'paused');
  f.port.waitForAccess=undefined;gate.resolve();await tick();
  assert.equal(f.run.snapshot.status,'active');assert.equal(f.port.visible.size,1);
  f.run.receive(old);assert.equal(f.run.snapshot.status,'active');
  f.click('right');await tick();assert.equal(f.run.snapshot.status,'finished');
});
test('stopping a user disclosure releases the pending ticket and prevents late activation',async()=>{
  const f=disclosureFixture(),gate=deferred();let signal:AbortSignal|undefined;
  f.port.waitForAccess=(_refs,_ticket,cancel)=>{signal=cancel;return gate.promise;};
  await f.start();f.run.stop();gate.resolve();await tick();
  assert.equal(signal?.aborted,true);assert.equal(f.port.listeners.size,0);assert.equal(f.port.opened,0);
  assert.equal(f.run.snapshot.status,'stopped');
});
const final=()=>step('end',[slot('end-mark')]);
const cell:TargetRef={id:'cell',workspaceId:'diagram',documentRef:'sheet',viewportId:'cp',kind:'cp-region',
  phase:'after',businessStepId:'fold-1',stateId:'cp-1',locator:{outerSignature:'e1,e2,e3',holeSignatures:[],sourceIds:['e1','e2','e3'],materialId:'sheet-a'}};

test('C01 manual visuals wait; independent parallel instances and registry rejection',async()=>{
  const f=fixture([step('look',[slot('a'),slot('b')]),final()]);
  await f.start();assert.equal(f.run.snapshot.status,'active');assert.equal(f.port.visible.size,2);
  f.clock.advance(10000);assert.equal(f.run.snapshot.stepId,'look');
  assert.throws(()=>f.registry.add(f.registry.get('visual')));assert.throws(()=>f.adapters.register('diagram-window',f.port));
  f.control('next');await tick();assert.equal(f.port.closed,2);assert.equal(f.port.visible.size,1);f.run.stop();
});
test('C02 effective time starts after ready and excludes pauses and obsolete callbacks',async()=>{
  const f=fixture([step('timer',[slot('a')],{mode:'timer',durationMs:10}),final()]);
  const gate=deferred();f.host.activate=async()=>{await gate.promise;return 'diagram-window';};
  f.run.start();f.clock.advance(40);assert.equal(f.run.snapshot.status,'entering');gate.resolve();await tick();
  f.clock.advance(4);f.control('pause');f.clock.advance(100);
  f.clock.cancelled.forEach(fn=>fn());assert.equal(f.run.snapshot.status,'paused');
  f.control('resume');f.clock.advance(5);assert.equal(f.run.snapshot.stepId,'timer');
  f.clock.advance(1);await tick();assert.equal(f.run.snapshot.stepId,'end');assert.equal(f.run.snapshot.outcomes.length,1);
});
test('C03 ALL/ANY and ordered slots require distinct ordered input; hybrid follows current state',async()=>{
  const ordered={op:'sequence' as const,children:[leaf('a'),leaf('b'),leaf('b')]};
  const f=fixture([step('order',[clickSlot('a'),clickSlot('b'),clickSlot('c')],{mode:'condition',
    condition:{op:'all',children:[ordered,{op:'any',children:[leaf('c'),leaf('a')]}]}}),
    step('hybrid',[slot('live','state')],{mode:'hybrid',condition:leaf('live')})]);
  await f.start();f.click('b');f.click('a');f.click('b',{eventId:'once'});f.click('b',{eventId:'once'});
  assert.equal(f.run.snapshot.stepId,'order');f.click('b');await tick();assert.equal(f.run.snapshot.stepId,'hybrid');
  assert(!f.run.snapshot.canConfirm);f.port.state=true;f.click('changed');assert(f.run.snapshot.canConfirm);
  f.port.state=false;f.run.refreshState(f.run.snapshot.ticket!);assert(!f.run.snapshot.canConfirm);
  f.control('pause');f.port.state=true;f.control('resume');assert(f.run.snapshot.canConfirm);
  f.control('next');assert.equal(f.run.snapshot.status,'finished');
});
test('C04 only active learner input in the captured document/window/generation can succeed',async()=>{
  const f=fixture([step('input',[{...clickSlot('a'),delayMs:5}],{mode:'condition',condition:leaf('a')}),final()]);
  await f.start();const late=f.event('a',{actionId:'work-1'});f.click('a');f.clock.advance(5);await tick();
  for (const patch of [{source:'editor'},{source:'tutorial'},{source:'system'},{documentRef:'other'},{windowId:'other'},
    {stepEntryId:'old'},{owner:'other'},{workspaceId:'edit'},{generation:-1},{revision:'old'},{sessionId:'old'}] as Partial<EventEnvelope>[]) f.click('a',patch);
  f.control('pause');f.run.receive(late);f.control('resume');f.run.receive(late);assert.equal(f.run.snapshot.stepId,'input');
  f.control('replay');await tick();f.clock.advance(5);await tick();f.run.receive(late);assert.equal(f.run.snapshot.stepId,'input');
  f.click('a');await tick();assert.equal(f.run.snapshot.stepId,'end');
});
test('C05 next twice, simultaneous detectors, back, replay and explicit skip share entry locking',async()=>{
  const f=fixture([step('first',[slot('v')]),step('second',[clickSlot('x','cell'),clickSlot('y','cell')],
    {mode:'condition',condition:{op:'all',children:[leaf('x'),leaf('y')]}}),{...final(),allowSkip:true}]);
  await f.start();const before=f.run.snapshot.address!;f.control('next');f.run.control('next',before);await tick();
  const second=f.run.snapshot.address!;f.click('cell');await tick();assert.equal(f.run.snapshot.stepId,'end');
  f.run.control('next',second);assert.equal(f.run.snapshot.outcomes.length,2);
  f.control('back');await tick();assert.notEqual(f.run.snapshot.address!.stepEntryId,second.stepEntryId);
  f.control('skip');assert.equal(f.run.snapshot.stepId,'second');f.control('replay');await tick();
  f.click('cell');await tick();f.control('skip');assert.equal(f.run.snapshot.outcomes.at(-1)?.outcome,'skipped');
});
test('C06 prepare/activate failures, retry and late acquisition clean up exactly once',async()=>{
  const gate=deferred();let attempt=0,disposed=0,late=0;
  const def:ModuleDefinition={type:'unstable',version:1,role:'visual',capabilities:[],validate(){},create(ctx){
    const n=++attempt;
    return {async prepare(){if(n===1)throw Error('prepare');if(n===3){await gate.promise;ctx.scope.own(()=>late++);ctx.show({});}},
      activate(){if(n===2)throw Error('activate');},dispose(){disposed++;}};
  }};
  const f=fixture([step('one',[slot('bad','unstable')])],'learn',[def]);
  await f.start();assert.equal(f.run.snapshot.status,'blocked');assert.equal(f.run.snapshot.diagnostics.at(-1)?.moduleId,'bad');
  f.control('retry');await tick();assert.equal(f.run.snapshot.status,'blocked');assert.equal(f.run.snapshot.diagnostics.at(-1)?.code,'activate');
  f.control('retry');await tick();f.run.stop();f.run.stop();gate.resolve();await tick();
  assert.equal(disposed,3);assert.equal(late,1);assert.equal(f.port.visible.size,0);
  const errors:unknown[]=[],scope=new ResourceScope(err=>errors.push(err));let released=0;
  scope.own(()=>released++);scope.own(()=>{throw Error('cleanup');});scope.dispose();scope.dispose();
  assert.equal(released,1);assert.equal(errors.length,1);
});
test('C07 hidden workspace, missing viewport target, cancellation, timeout and owner loss',async()=>{
  const f=fixture([step('one',[slot('v','visual',{targetIds:['cell']})])],'learn',[],[cell]);
  f.port.active=false;await f.start();assert.equal(f.run.snapshot.diagnostics.at(-1)?.code,'not-ready');
  f.port.active=true;f.port.resolution={status:'missing',reason:'对象已消失'};
  f.control('retry');await tick();assert.equal(f.run.snapshot.diagnostics.at(-1)?.targetId,'cell');
  const gate=deferred();let signal:AbortSignal|undefined;
  f.host.activate=async(_,s,abort)=>{signal=abort;await gate.promise;return 'diagram-window';};
  f.control('retry');f.clock.advance(101);assert(signal?.aborted);assert.equal(f.run.snapshot.diagnostics.at(-1)?.code,'timeout');
  f.control('retry');f.run.notify({...f.run.snapshot.address!,windowId:'shell',type:'navigation-cancelled',messageId:'cancel'});
  gate.resolve();await tick();assert.equal(f.run.snapshot.status,'blocked');assert.equal(f.port.visible.size,0);
  f.port.resolution={status:'resolved',kind:'material-face',identity:'face',revision:'r1',geometry:{}};
  f.control('retry');await tick();assert.equal(f.run.snapshot.diagnostics.at(-1)?.code,'ambiguous');
  f.port.resolution={status:'resolved',kind:'cp-region',identity:'region',revision:'r1',geometry:{}};
  f.control('retry');await tick();assert.equal(f.run.snapshot.status,'active');
  f.run.notify({...f.run.snapshot.address!,windowId:'diagram-window',type:'window-closed',messageId:'close'});assert.equal(f.port.visible.size,0);
  f.run.notify({...f.run.snapshot.address!,windowId:'shell',type:'owner-lost',messageId:'lost'});assert.equal(f.run.snapshot.status,'stopped');
});
test('C08 normalize and validate document, cycles, module roles, references and finite configuration',()=>{
  const f=fixture([step('s',[clickSlot('a'),slot('b')])]);
  const base=f.doc, s=base.steps[0], a=s.modules[0];
  const invalidSteps=[
    {...s,modules:[a,a]}, {...s,modules:[{...a,after:'a'}]}, {...s,modules:[{...a,type:'unknown'}]},
    {...s,modules:[{...a,targetIds:['absent']}]},{...s,modules:[{...a,config:{hit:'x',size:Infinity}}]},
    {...s,modules:[{...a,version:7}]},{...s,modules:[{...a,lifetime:'tutorial'}]},
    ...['all','any','sequence'].map(op=>({...s,completion:{mode:'condition',condition:{op,children:[]}}})),
    ...['b','missing'].map(id=>({...s,completion:{mode:'condition',condition:leaf(id)}}))];
  for(const bad of invalidSteps) assert.throws(()=>loadTutorial({...base,steps:[bad]},f.registry),TutorialError);
  const collection={...cell,kind:'collection',members:['cell']};
  assert.throws(()=>loadTutorial({...base,targets:[collection]},f.registry),TutorialError);
  assert.throws(()=>loadTutorial({...base,steps:[s,s]},f.registry),TutorialError);
  const parsed=loadTutorial({...base,steps:[{id:'s',name:'S',workspaceId:'diagram',documentRef:'sheet',viewportId:'cp',modules:[{id:'v',type:'visual',version:1}]}],
    targets:[cell,{...cell,id:'material',kind:'material-face'}]},f.registry);
  assert.deepEqual(parsed.steps[0].completion,{mode:'manual'});assert.equal(parsed.steps[0].modules[0].delayMs,0);
  assert.deepEqual(parsed.targets.map(t=>t.kind),['cp-region','material-face']);
});
test('C09 tutorial visual leases rebuild only in their bound viewport; stop restores counters',async()=>{
  const f=fixture([step('one',[slot('lease','visual',{lifetime:'tutorial'})]),step('two',[slot('b')]),
    {...final(),viewportId:'main'}]);
  f.host.activate=async address=>{f.port.viewport=address.viewportId;return 'diagram-window';};
  await f.start();f.control('next');await tick();assert.equal(f.port.visible.size,2);assert.equal(f.port.listeners.size,1);
  f.control('next');await tick();assert.equal(f.port.visible.size,1);
  f.control('back');await tick();assert.equal(f.port.visible.size,2);
  f.control('back');await tick();assert.equal(f.port.visible.size,1);
  f.run.stop();assert.equal(f.port.visible.size,0);assert.equal(f.port.closed,f.port.opened);assert.equal(f.port.listeners.size,0);assert.equal(f.clock.timers.size,0);
});
test('C10 observation → correct click → confirmation; preview and debugger isolate progress',async()=>{
  const steps=[step('observe',[slot('v')]),step('input',[clickSlot('a')],{mode:'condition',condition:leaf('a')}),final()];
  const f=fixture(steps);await f.start();f.control('next');await tick();f.click('wrong');assert.equal(f.run.snapshot.stepId,'input');
  f.click('a');await tick();f.control('next');assert.equal(f.run.snapshot.status,'finished');assert.equal(f.run.snapshot.learnerProgress.length,3);
  const preview=fixture(steps,'preview');await preview.start();preview.control('next');await tick();preview.click('a');
  assert.equal(preview.run.snapshot.stepId,'input');assert.deepEqual(preview.run.snapshot.learnerProgress,[]);
  const debug=fixture(steps,'debug');await debug.start();debug.control('debug-skip');await tick();
  assert.deepEqual(debug.run.snapshot.outcomes,[{stepId:'observe',outcome:'debug-skipped'}]);assert.deepEqual(debug.run.snapshot.learnerProgress,[]);
});

test('C03 dependency and delay arm only after a real success; target and state are revalidated on resume',async()=>{
  const f=fixture([step('s',[clickSlot('first'),{...clickSlot('second'),after:'first',delayMs:3},
    slot('visual','visual',{targetIds:['cell']})],{mode:'condition',condition:leaf('second')}),final()],'learn',[],[cell]);
  await f.start();
  const input=(hit:string)=>{for (const send of f.port.listeners) send(f.event(hit));};
  input('second');input('first');input('second');f.clock.advance(2);
  f.control('pause');assert.equal(f.port.visible.size,0);assert.equal(f.port.listeners.size,0);
  f.clock.advance(10);f.control('resume');assert.equal(f.port.visible.size,1);
  input('second');assert.equal(f.run.snapshot.stepId,'s');f.clock.advance(1);await tick();
  input('second');await tick();assert.equal(f.run.snapshot.stepId,'end');
  f.control('back');await tick();f.control('pause');f.port.capabilities.delete('click');f.control('resume');
  assert.equal(f.run.snapshot.status,'blocked');assert.equal(f.port.visible.size,0);
});

test('C06 late asynchronous activation cannot publish into a replacement session',async()=>{
  const gate=deferred(),signals:AbortSignal[]=[];let released=0;
  const plugin:ModuleDefinition={type:'async-view',version:1,role:'visual',capabilities:[],validate(){},
    create:ctx=>({async activate(){signals.push(ctx.sessionSignal);await gate.promise;ctx.show({});ctx.scope.own(()=>released++);},dispose(){}})};
  const f=fixture([step('s',[slot('pending','async-view')])],'learn',[plugin]);
  await f.start();assert.equal(f.run.snapshot.status,'entering');
  f.run.start();await tick();assert(signals[0].aborted);assert(!signals[1].aborted);
  gate.resolve();await tick();assert.equal(f.run.snapshot.status,'active');assert.equal(f.port.visible.size,1);
  assert.equal(released,1);f.run.stop();assert(signals[1].aborted);assert.equal(released,2);
});

test('C10 isolated command uses the host transaction once across replay; preview cannot execute it',async()=>{
  const plugin:ModuleDefinition={type:'fold',version:1,role:'action',capabilities:['command.fold'],commands:['fold'],validate(){},
    create:ctx=>({async activate(){await ctx.execute('fold',{});},dispose(){}})};
  const steps=[{...step('fold',[slot('command','fold')]),practice:'isolated' as const}];
  const f=fixture(steps,'learn',[plugin]);f.port.capabilities.add('practice.isolated');
  let notices=0;const off=f.run.subscribe(()=>notices++);
  await f.start();assert.equal(f.port.commands,1);assert.equal(f.run.snapshot.status,'active');
  f.control('replay');await tick();assert.equal(f.port.commands,1);assert.equal(f.run.snapshot.status,'active');assert(notices>0);off();
  const preview=fixture(steps,'preview',[plugin]);preview.port.capabilities.add('practice.isolated');
  await preview.start();assert.equal(preview.run.snapshot.status,'active');assert.equal(preview.port.commands,0);assert.deepEqual(preview.run.snapshot.learnerProgress,[]);
});

test('8F 作者观察只推进一个真实访问，旧按钮不借用新的入口',async()=>{
 const f=fixture([step('one',[clickSlot('go')],{mode:'condition',condition:leaf('go')}),step('two',[slot('mark')],{mode:'timer',durationMs:10}),final()],'debug');
 const scope={draftId:'draft',owner:'window',session:'author',generation:2};
 const mirror=new AuthorRunMirror({mode:'debug',scope,digest:'a'.repeat(64)});
 assert(!mirror.owns({...scope,generation:1}));mirror.attach(f.run);await f.start();
 const first=mirror.read({}).header!;
 mirror.command({run:first.run,control:'observe',stamp:first.stamp});assert.equal(f.run.snapshot.stepId,'one');
 assert.throws(()=>mirror.command({run:first.run,control:'debug-skip',stamp:first.stamp}),/过期/);
 f.click('wrong');await tick();assert.equal(f.run.snapshot.stepId,'one');
 f.click('go');await tick();assert.equal(f.run.snapshot.stepId,'two');assert.equal(f.run.snapshot.status,'paused');
 f.clock.advance(1000);assert.equal(f.run.snapshot.stepId,'two');
 const paused=mirror.read({}).header!;mirror.command({run:paused.run,stamp:paused.stamp,control:'resume'});f.clock.advance(10);await tick();
 assert.equal(f.run.snapshot.stepId,'end');f.run.stop();
});
test('8F 多页回执绑定运行与修订，学习模式拒绝作者调试跳过',async()=>{
 const f=fixture([step('many',Array.from({length:90},(_,i)=>slot('v'+i))),final()],'learn');
 const mirror=new AuthorRunMirror({mode:'learn',digest:'1'.repeat(64),scope:{draftId:'d'}});
 mirror.attach(f.run);await f.start();const page=mirror.read({}),h=page.header!;
 assert.equal(page.rows.length,64);assert(h.count>=180);assert.equal(page.next,64);
 const query={run:h.run,serial:h.serial,cursor:page.next};assert.equal(mirror.read(query).cursor,64);
 assert.throws(()=>validateRunReply({...page,privateText:'x'},{}));assert(!JSON.stringify(page).includes('ticket'));
 assert.throws(()=>mirror.command({run:h.run,stamp:h.stamp,control:'debug-skip'}));assert.deepEqual(f.run.snapshot.learnerProgress,[]);
 f.control('next');await tick();assert.throws(()=>mirror.read(query),/过期/);f.run.stop();
});

test('8F 长访问记录逐页重建，过期游标拒绝，私有路径不出窗',async()=>{
 const privateId='D:/private/author/source.zcp';
 const f=fixture([step(privateId,[slot('overlay')]),final()],'debug');
 const m=new AuthorRunMirror({scope:{draftId:'d'},digest:'f'.repeat(64),mode:'debug'});
 m.attach(f.run);await f.start();
 for(let i=0;i<6000;i++){f.control('replay');await tick();}
 let page=m.read({}),rows=[...page.rows],pages=1;
 assert(Buffer.byteLength(JSON.stringify(f.run.debugSnapshot.linearVisits))>512*1024);
 while(page.next!==null){
   page=m.read({run:page.header!.run,serial:page.header!.serial,cursor:page.next});
   assert(Buffer.byteLength(JSON.stringify(page))<=128*1024);
   assert(!JSON.stringify(page).includes(privateId));rows.push(...page.rows);pages++;
 }
 assert.equal(rows.filter(r=>r.kind==='visit'&&r.state==='replay').length,6000);
 assert(pages>90);const old=page.header!;f.control('next');await tick();
 assert.throws(()=>m.read({run:old.run,serial:old.serial,cursor:0}));f.run.stop();
});
