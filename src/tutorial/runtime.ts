import {ModuleRegistry, WorkspaceAdapterRegistry, TutorialError, type Address, type Diagnostic, type EventEnvelope,
  type Json, type Mode, type ModuleContext, type ModuleDefinition, type ModuleInstance, type ModuleSpec, type Resolution,
  type Step, type Ticket, type TutorialDocument, type WorkspaceAdapter, type WorkspaceHost} from './contracts';
import {GraphRoutePolicy,initialStep,linearRoutePolicy,type GraphJournal,type RouteAction} from './routePolicy';
import {slotOutput,type SlotValue} from './dynamicSlots';
import {type Condition,type TargetRef} from './contracts';
import {type Truth} from './graphFlow';
import {ConditionProgress} from './conditions';
import {Countdown, monotonicClock, ResourceScope, type Clock} from './resources';
import {loadTutorial} from './schema';

export type Status = 'idle' | 'entering' | 'saving' | 'active' | 'paused' | 'blocked' | 'finished' | 'stopped';
export type Control = 'next' | 'self-confirm' | 'pause' | 'resume' | 'back' | 'replay' | 'retry' | 'skip' | 'debug-skip';
export interface HostNotice extends Address {
  messageId: string;
  windowId: string;
  type: 'owner-lost' | 'window-closed' | 'navigation-cancelled';
}
interface Binding {
  spec: ModuleSpec; definition: ModuleDefinition; instance: ModuleInstance;
  matched?:boolean; activated: boolean; started: boolean; armed: boolean; targets: Resolution[];
  overlays: Set<{hide():void; display():void}>;
}
interface Entry {
  arrival?:'completed'|'skipped'|'debug-skipped'|'back'|'replay'|'retry';
  address: Address; scope: ResourceScope; release: () => void; step: Step; index: number;
  departing?:string;
  accessing?:boolean;
  adapter?: WorkspaceAdapter; ticket?: Ticket; unsubscribe?: () => void;
  bindings: Binding[]; timers: Countdown[]; seen: Set<string>; states: Map<string, boolean>;
  condition?: ConditionProgress; satisfied: boolean;
}
interface Lease {spec: ModuleSpec; origin: number; ticket: Ticket}
function sameView(a: Address, b: Pick<Address,'workspaceId'|'documentRef'|'viewportId'>) {
  return a.workspaceId===b.workspaceId && a.documentRef===b.documentRef && a.viewportId===b.viewportId;
}
function sameAddress(a: Address, b: Address) {
  return a.sessionId===b.sessionId && a.owner===b.owner && a.stepEntryId===b.stepEntryId &&
    a.generation===b.generation && sameView(a,b);
}
function issue(code: string, message: string, details: Partial<Diagnostic> = {}): never {
  throw new TutorialError({code,message,...details});
}
export interface CheckpointMark {graph?:GraphJournal;stepId:string|null;leases:string[];outcome?:{stepId:string;status:'completed'|'skipped';method:string}}
export interface LearningGrant {graph?:GraphJournal;position:string;leases:string[];commit(mark:CheckpointMark):Promise<void>}
export interface RuntimeOptions {
  learning?:LearningGrant;
  owner: string;
  mode: Mode;
  clock?: Clock;
  timeoutMs?: number;
  // Explicit user authorization, held by the host, never supplied by tutorial JSON.
  allowCurrentDocument?: (ticket: Readonly<Ticket>) => boolean;
}
export class FlowRuntime {
  private readonly doc: TutorialDocument;
  private resultRefs=new Map<string,TargetRef>();
  private route?:GraphRoutePolicy;
  private readonly clock: Clock;
  private readonly timeout: number;
  private session = '';
  private sessionScope?: ResourceScope;
  private serial = 0;
  private revision = 0;
  private observed=false;
  observeForAuthor(){this.observed=true;}
  get debugSnapshot(){return {...this.snapshot,linearVisits:this.route?undefined:this.linearVisits.map(v=>({...v}))};}
  private observeFrom?:string;
  private deferredStart?:Entry;
  get debugRevision(){return this.revision;}
  observeNext(address:Address){
    const entry=this.entry;
    if(this.options.mode!=='debug'||!entry||!sameAddress(entry.address,address)||!['active','paused'].includes(this.status))throw Error('单步观察要求当前有效调试访问');
    this.observeFrom=entry.address.stepEntryId;
    if(this.status==='paused')this.control('resume',address);
    this.changed();
  }
  private entry?: Entry;
  private status: Status = 'idle';
  private leases = new Map<string,Lease>();
  private commands = new Map<string,{result?:Json}>();
  private diagnostics: Diagnostic[] = [];
  private addDiagnostic(value:Diagnostic){
    if(this.diagnostics.length>=100)this.diagnostics.shift();
    this.diagnostics.push(value);
  }
  private pendingSave?:()=>void;
  private restored:string[]=[];
  private linearVisits:{from:string;to:string;action:'completed'|'skipped'|'debug-skipped'|'back'|'replay'|'retry'}[]=[];
  private history: {stepId:string; outcome:'completed'|'skipped'|'debug-skipped'}[] = [];
  private events: EventEnvelope[] = [];
  private delivering = false;
  private listeners = new Set<() => void>();
  private pendingNotification = false;
  constructor(input: unknown, private modules: ModuleRegistry, private adapters: WorkspaceAdapterRegistry,
    private host: WorkspaceHost, private readonly options: RuntimeOptions) {
    this.doc=loadTutorial(input,modules);
    this.clock=options.clock??monotonicClock;
    this.timeout=options.timeoutMs??15000;
    if (!options.owner || !Number.isSafeInteger(this.timeout) || this.timeout<1 || this.timeout>2147483647) throw Error('协调者或超时参数无效');
    this.options={...options};
  }
  get snapshot() {
    const e=this.entry;
    return {status:this.status,stepIndex:e?.index,stepCount:this.doc.steps.length,allowSkip:e?.step.allowSkip===true,canBack:this.route?this.route.canBack:(e?.index??0)>0,graph:this.route?{visit:this.route.current.id,path:this.route.path.map(v=>v.step),terminal:this.route.terminal,completedSteps:new Set(this.route.journal.moves.filter(v=>v.action==='completed').map(v=>v.from)).size,edgeCounts:Object.fromEntries(this.route.counts),outputs:this.route.path.flatMap(v=>v.outputs??[]).map(v=>({slot:v.slotId,visit:v.visit,action:v.action,before:v.before,after:v.after,segments:v.rows.filter(r=>r.kind==='edge').map(r=>r.locator.segmentId)})),transitions:this.route.journal.moves.map(m=>({from:m.from,to:m.to,edge:m.edge,action:m.action,guards:m.guards,errorCode:m.errorCode}))}:undefined,
      condition:e?.condition?.snapshot(e.states),modules:e?.bindings.map(b=>({id:b.spec.id,type:b.spec.type,state:b.activated?'active':b.started?'starting':b.armed?'delayed':'waiting',targets:b.spec.targetIds.filter((_,i)=>b.targets[i]?.status==='resolved'),satisfied:b.definition.detection==='state'?e.states.get(b.spec.id)===true:b.matched===true,leases:b.overlays.size}))??[],stepId:e?.step.id,completionMode:e?.step.completion.mode,activeTimers:e?.timers.filter(t=>t.scheduled).length??0, address:e ? {...e.address} : undefined,
      arrival:e?.arrival,accessing:!!e?.accessing,ticket:e?.ticket ? {...e.ticket} : undefined, canConfirm:this.status==='active' && !!e &&
        (e.step.completion.mode==='manual' || e.step.completion.mode==='hybrid' && e.satisfied),
      diagnostics:this.diagnostics.map(d=>({...d})), outcomes:this.history.map(h=>({...h})),
      learnerProgress:this.options.mode==='learn'?this.history.filter(h=>h.outcome!=='debug-skipped').map(h=>({...h})):[]};
  }
  subscribe(listener:()=>void) {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  }
  private changed() {
    this.revision++;
    if (!this.listeners.size || this.pendingNotification) return;
    this.pendingNotification=true;
    queueMicrotask(()=>{
      this.pendingNotification=false;
      for (const listener of [...this.listeners]) {
        try { listener(); } catch (error) {this.addDiagnostic({code:'observer',message:String(error)});}
      }
    });
  }
  start(stepId?:string) {
    const first=initialStep(this.doc).id,index=this.doc.steps.findIndex(s=>s.id===(stepId??first));
    if(index<0||stepId!==undefined&&stepId!==first&&this.options.mode!=='debug')throw Error('仅调试可从已启用的指定步骤开始');
    this.stop();
    this.session=crypto.randomUUID();
    this.sessionScope=new ResourceScope(error=>this.addDiagnostic({code:'session-cleanup',message:String(error)}));
    this.linearVisits=[];this.history=[]; this.diagnostics=[]; this.commands=new Map();
    const grant=this.options.mode==='learn'?this.options.learning:undefined;
    if(this.doc.schemaVersion===3){this.route=new GraphRoutePolicy(this.doc.flow,this.doc.steps,grant?.graph,stepId??first);if(grant&&(this.route.terminal||grant.position!==this.route.current.step))throw Error('图进度和启动位置不一致');}
    if(grant){const pos=this.doc.steps.findIndex(s=>s.id===grant.position);if(pos<0)throw Error('已确认学习位置不存在');this.restored=grant.leases.slice();this.enter(pos);}
    else this.enter(index);
  }
  updatePreview(input:TutorialDocument){
    const e=this.entry;if(this.options.mode!=='preview'||this.status!=='active'||!e||input.steps.length!==1)return false;
    const next=loadTutorial(input,this.modules),step=next.steps[0];
    const shape=(s:Step)=>JSON.stringify({...s,name:'',modules:s.modules.map(({config,...m})=>m)});
    if(shape(e.step)!==shape(step)||JSON.stringify(this.doc.targets)!==JSON.stringify(next.targets)||JSON.stringify(this.doc.workspaceDependencies)!==JSON.stringify(next.workspaceDependencies))return false;
    const changed=e.bindings.filter((b,i)=>JSON.stringify(b.spec.config)!==JSON.stringify(step.modules[i].config));
    if(changed.some(b=>!b.activated||!b.instance.updatePreview))return false;
    for(const b of changed){const config=step.modules.find(m=>m.id===b.spec.id)!.config;b.instance.updatePreview!(structuredClone(config));b.spec.config=config;}
    this.changed();return true;
  }
  private leave() {
    const old=this.entry;
    this.entry=undefined;
    this.events=[];
    old?.release();
  }
  stop() { this.observeFrom=undefined;this.deferredStart=undefined;this.resultRefs.clear();this.route=undefined;this.pendingSave=undefined;this.restored=[];this.leave(); this.sessionScope?.dispose(); this.leases.clear(); this.status='stopped'; this.changed(); }
  private valid(e:Entry) { return this.entry===e && !e.scope.signal.aborted; }
  private fail(e:Entry,error:unknown,code='module-failed',moduleId?:string) {
    if (!this.valid(e)) return;
    this.status='blocked';
    this.addDiagnostic({code,message:String(error),stepId:e.step.id,moduleId,...(error instanceof TutorialError?error.issue:{})});
    e.scope.dispose();
    this.events=[];
    this.changed();
  }
  private enter(index:number,action?:'completed'|'skipped'|'debug-skipped'|'back'|'replay'|'retry') {
    if(this.observed&&!this.route&&action&&this.entry)this.linearVisits.push({from:this.entry.step.id,to:this.doc.steps[index]?.id??'',action});
    this.deferredStart=undefined;
    this.leave();
    this.changed();
    if (index>=this.doc.steps.length) {this.resultRefs.clear();this.status='finished';this.sessionScope?.dispose();this.leases.clear();return;}
    const step=this.doc.steps[index];
    if(this.route){this.leases.clear();this.restored=[...new Set(this.route.path.slice(0,-1).flatMap(v=>v.leases))].filter(id=>!step.modules.some(m=>m.id===id));}
    else for (const [key,lease] of this.leases) if (lease.origin>=index) this.leases.delete(key);
    const address: Address={owner:this.options.owner,sessionId:this.session,stepEntryId:String(++this.serial),
      generation:0,workspaceId:step.workspaceId,documentRef:step.documentRef,viewportId:step.viewportId};
    const scope=new ResourceScope(error=>this.addDiagnostic({code:'cleanup',message:String(error),stepId:step.id}));
    const release=this.sessionScope!.own(()=>scope.dispose());
    const e: Entry={index,step,address,arrival:action,scope,release,bindings:[],timers:[],seen:new Set(),states:new Map(),satisfied:false};
    this.entry=e;this.status='entering';
    const deadline=new Countdown(this.timeout,this.clock,()=>{
      if (this.status==='entering') this.fail(e,'工作区或模块准备超时','timeout');
    });
    const cancel=scope.own(()=>deadline.dispose());deadline.resume();
    void this.prepare(e,deadline).then(cancel,error=>{cancel();this.fail(e,error,'prepare');});
  }
  private verify(e:Entry) {
    const c=e.adapter!.context();
    if (!c.active || !c.canvasReady || c.workspaceId!==e.step.workspaceId || c.documentRef!==e.step.documentRef ||
      !c.viewportIds.includes(e.step.viewportId) || !c.windowId || (e.ticket && c.windowId!==e.ticket.windowId))
      issue('not-ready','活动文档、窗口或视口尚未就绪');
    return c;
  }
  private checkCapabilities(e:Entry) {
    const required=this.doc.workspaceDependencies.filter(d=>d.workspaceId===e.step.workspaceId &&
      (!d.documentRef || d.documentRef===e.step.documentRef)).flatMap(d=>d.capabilities);
    required.push(...e.bindings.flatMap(b=>b.definition.capabilities));
    if (e.step.practice==='isolated') required.push('practice.isolated');
    const missing=required.find(capability=>!e.adapter!.capabilities.has(capability));
    if (missing) issue('unsupported','缺少工作区能力：'+missing);
  }
  private resolve(e:Entry,spec:ModuleSpec,resolved=new Map<string,Resolution>()): Resolution[] {
    const resolve=(id:string):Resolution=>{
      const cached=resolved.get(id);
      if (cached) return cached;
      const t=this.resultRefs.get(id)??this.doc.targets.find(t=>t.id===id);if(!t)issue('missing','本路径尚未产生所需的新折痕，请返回生成步骤',{targetId:id,moduleId:spec.id});
      const result=e.adapter!.resolveTarget(t,(t.members??[]).map(resolve));
      if (result.status!=='resolved') issue(result.status,result.reason,{targetId:id,moduleId:spec.id});
      if (!result.identity || result.kind!==t.kind) issue('ambiguous','适配器返回的目标语义或身份不匹配',{targetId:id,moduleId:spec.id});
      if (result.revision!==e.ticket!.revision) issue('not-ready','目标版本已改变',{targetId:id});
      resolved.set(id,result);
      return result;
    };
    return spec.targetIds.map(resolve);
  }
  private access(e:Entry,specs:readonly ModuleSpec[]){
    if(!e.ticket||!e.adapter?.waitForAccess||!e.step.viewportId.endsWith('-window'))return;
    const ids=new Set(specs.flatMap(m=>m.targetIds));
    for(const ref of this.doc.targets)if(ids.has(ref.id))for(const child of ref.members??[])ids.add(child);
    const refs=this.doc.targets.filter(t=>ids.has(t.id)&&t.kind==='ui'&&t.locator.locatorVersion===2);
    if(refs.length)return e.adapter.waitForAccess(refs,e.ticket,e.scope.signal);
  }
  private async prepare(e:Entry,deadline:Countdown) {
    const key=await this.host.activate(Object.freeze({...e.address}),e.step.practice,e.scope.signal);
    if (!this.valid(e)) return;
    e.adapter=this.adapters.get(key);
    const c=this.verify(e);
    e.ticket=Object.freeze({...e.address,windowId:c.windowId,revision:c.revision});
    this.checkCapabilities(e);
    this.resultRefs.clear();
    if(this.route&&this.doc.dynamicSlots){const values=new Map<string,SlotValue>();for(const visit of this.route.path){for(const slot of this.doc.dynamicSlots)if(slot.stepId===visit.step)values.delete(slot.id);for(const v of visit.outputs??[])values.set(v.slotId,v);}
      for(const v of values.values())for(const ref of v.rows)if(ref.documentRef===e.step.documentRef&&ref.viewportId===e.step.viewportId)this.resultRefs.set(ref.id,ref);
      if(this.resultRefs.size&&e.adapter.mountResults)e.scope.own(e.adapter.mountResults([...this.resultRefs.values()]));
    }
    for(const id of this.restored){
      const origin=this.doc.steps.findIndex(s=>s.modules.some(m=>m.id===id)),prior=this.doc.steps[origin],spec=prior?.modules.find(m=>m.id===id);
      if(this.route&&prior&&!sameView(e.address,prior))continue;
      if(!spec||!this.route&&origin>=e.index||spec.lifetime!=='tutorial'||this.modules.get(spec.type).role!=='visual'||!sameView(e.address,prior))throw Error('跨步视觉检查点无效');
      this.leases.set(id,{spec,origin,ticket:e.ticket!});
    }
    this.restored=[];
    const carried=[...this.leases.values()].filter(l=>sameView(l.ticket,e.step) && l.ticket.windowId===c.windowId);
    const specs=[...carried.map(l=>l.spec),...e.step.modules];
    const access=this.access(e,specs);
    if(access){
      // Finding a toolbar item is user time, not a slow workspace startup.
      deadline.pause();e.accessing=true;this.changed();
      await access;
      if(!this.valid(e))return;
      e.accessing=false;deadline.resume();
      const context=this.verify(e);
      // No input or detector was armed during disclosure. A background CP
      // solve may have completed while the menu was shut. Issue the first
      // usable ticket only after re-checking the exact document/window, and
      // resolve every target against its current revision below.
      e.ticket=Object.freeze({...e.address,windowId:context.windowId,revision:context.revision});
      this.checkCapabilities(e);
    }
    const live=new Set<string>(),resolved=new Map<string,Resolution>();
    for (const spec of specs) {
      const def=this.modules.get(spec.type);
      if (this.options.mode==='preview' && def.role==='action') continue;
      if (def.version!==spec.version || !this.adapters.supports(key,def.capabilities)) issue('unsupported','模块版本或工作区能力不匹配',{moduleId:spec.id});
      if (def.detection==='state') live.add(spec.id);
      const targets=this.resolve(e,spec,resolved);
      const moduleScope=new ResourceScope(error=>this.addDiagnostic({code:'cleanup',stepId:e.step.id,moduleId:spec.id,message:String(error)}));
      e.scope.own(()=>moduleScope.dispose());
      const lease=(mount:()=>()=>void)=>{
        if (!this.valid(e) || moduleScope.signal.aborted) return ()=>{};
        if (!binding.started) throw Error('模块尚未激活');
        let close:(()=>void)|undefined;
        const overlay={display:()=>{close??=mount();},hide:()=>{const release=close;close=undefined;release?.();}};
        binding.overlays.add(overlay);
        const release=moduleScope.own(()=>{binding.overlays.delete(overlay);overlay.hide();});
        if(this.status!=='paused')overlay.display();
        return release;
      };
      const context: ModuleContext={
        stepId:e.step.id,moduleId:spec.id,mode:this.options.mode,work:e.step.work,
        scope:moduleScope,sessionSignal:this.sessionScope!.signal,get ticket(){return e.ticket!;},targets:()=>targets,
        read:(key,config)=>e.adapter!.read?.(key,config),
        feedback:(state,message)=>{if(this.valid(e)&&this.status==='active')e.adapter!.feedback?.(e.ticket!,spec.id,state,message);},
        show:style=>lease(()=>e.adapter!.overlay(style,targets,e.ticket!,{moduleId:spec.id,targetIds:spec.targetIds,order:specs.indexOf(spec)})),
        present:(kind,params)=>{
          if(def.role!=='action'||!def.capabilities.includes('presentation.'+kind)||this.options.mode==='preview'||!e.adapter!.presentation)throw Error('未获准调整工作区视图或输入策略');
          return lease(()=>e.adapter!.presentation!(kind,params,targets,e.ticket!));
        },
        execute:async(command,args)=>{
          if (!this.valid(e) || moduleScope.signal.aborted || this.status!=='active' || this.options.mode==='preview' ||
            def.role!=='action' || !def.commands?.includes(command) || !e.adapter!.capabilities.has('command.'+command) ||
            !e.adapter!.execute || e.step.practice==='read-only' ||
            (e.step.practice==='current-document' && !this.options.allowCurrentDocument?.(e.ticket!))) throw Error('未获准执行操作');
          const current=this.verify(e);
          if (current.revision!==e.ticket!.revision) throw Error('业务命令的文档版本已过期');
          const actionKey=JSON.stringify([spec.id,command]);
          const previous=this.commands.get(actionKey);
          if (previous) {
            if (previous.result!==undefined) return structuredClone(previous.result);
            throw Error('先前操作结果尚未确认，请核实业务状态');
          }
          const record:{result?:Json}={};
          this.commands.set(actionKey,record);
          const result=await e.adapter!.execute(command,args,e.ticket!,moduleScope.signal);
          record.result=structuredClone(result);
          return result;
        },
      };
      const binding: Binding={spec,definition:def,targets,started:false,activated:false,armed:false,overlays:new Set(),
        instance:def.create(context,structuredClone(spec.config))};
      e.bindings.push(binding);
      moduleScope.own(()=>binding.instance.dispose());
      if (def.detection==='state' && !binding.instance.current) issue('invalid-module','状态检测器缺少读取方法',{moduleId:spec.id});
    }
    const rule=e.step.completion;
    if ('condition' in rule) e.condition=new ConditionProgress(rule.condition,live,this.doc.schemaVersion===3,id=>e.bindings.find(b=>b.activated&&b.spec.id===id)?.instance.value?.());
    await Promise.all(e.bindings.map(async b=>{
      try {await b.instance.prepare?.();} catch(error){issue('prepare',String(error),{moduleId:b.spec.id});}
    }));
    if (!this.valid(e)) return;
    if (this.verify(e).revision!==e.ticket.revision) issue('stale','准备期间文档修订已改变');
    this.subscribeAdapter(e);
    // Start immediate modules in document order; async activation may overlap.
    // No input or effective step time is accepted until all are installed.
    const immediate=e.bindings.filter(b=>carried.some(l=>l.spec===b.spec) ||
      (!b.spec.after && !b.spec.delayMs && b.definition.role!=='action'));
    await Promise.all(immediate.map(b=>this.activate(e,b)));
    if (!this.valid(e)) return;
    if (this.verify(e).revision!==e.ticket.revision) issue('stale','激活期间文档修订已改变');
    this.status='active';
    this.changed();
    if(this.observeFrom&&this.observeFrom!==e.address.stepEntryId){
      this.observeFrom=undefined;this.deferredStart=e;this.control('pause',e.address);return;
    }
    this.startEntryTasks(e);
  }
  private startEntryTasks(e:Entry){
    const rule=e.step.completion;
    for (const b of e.bindings) if (!b.started && !b.spec.after) this.arm(e,b);
    if (rule.mode==='timer' && this.options.mode!=='preview') this.timer(e,rule.durationMs,()=>this.advance(e,'completed'));
    this.evaluate(e,new Map(),false);
  }
  private subscribeAdapter(e:Entry) {
    e.unsubscribe?.();
    if(this.options.mode==='preview')return;
    const ticket=e.ticket!;
    e.unsubscribe=e.scope.own(e.adapter!.subscribe(ticket,event=>this.receive(event)));
  }
  private async activate(e:Entry,b:Binding) {
    if (b.started || !this.valid(e)) return;
    b.started=true;
    try {
      const pending=b.instance.activate();
      if (pending) {
        const cancelDeadline=this.status==='active'
          ? this.timer(e,this.timeout,()=>this.fail(e,'异步模块激活超时','timeout',b.spec.id))
          : undefined;
        try { await pending; } finally { cancelDeadline?.(); }
      }
      if (!this.valid(e)) return;
      b.activated=true;this.changed();
      if (this.status==='paused') b.instance.pause?.();
      if (b.spec.lifetime==='tutorial' && !this.leases.has(b.spec.id)) this.leases.set(b.spec.id,{spec:b.spec,origin:e.index,ticket:e.ticket!});
      if (this.status==='active') this.evaluate(e,new Map(),false);
    } catch(error) {this.fail(e,error,'activate',b.spec.id);}
  }
  private timer(e:Entry,ms:number,callback:()=>void) {
    const t=new Countdown(ms,this.clock,()=>{if(this.valid(e)&&this.status==='active') callback();});
    e.timers.push(t);
    const cancel=e.scope.own(()=>t.dispose());
    t.resume();
    return cancel;
  }
  private arm(e:Entry,b:Binding) {
    if (b.armed || b.started || !this.valid(e)) return;
    b.armed=true;this.changed();
    if (b.spec.delayMs) this.timer(e,b.spec.delayMs,()=>void this.activate(e,b));
    else void this.activate(e,b);
  }
  private evaluate(e:Entry,changes:Map<string,boolean>,consume:boolean) {
    if (!this.valid(e)||this.status!=='active') return;
    for (const b of e.bindings) if (b.activated && b.definition.detection==='state') {
      const value=b.instance.current!();
      if(value===undefined){e.states.delete(b.spec.id);continue;}
      if (consume && (!this.route||changes.has(b.spec.id)) && value!==e.states.get(b.spec.id)) changes.set(b.spec.id,value);
      e.states.set(b.spec.id,value);
    }
    const satisfied=e.condition?.update(changes,e.states,consume)??false;
    if (e.satisfied!==satisfied) this.changed();
    e.satisfied=satisfied;
    for (const b of e.bindings) if (b.spec.after && (changes.get(b.spec.after)||e.states.get(b.spec.after))) this.arm(e,b);
    if (this.options.mode!=='preview' && e.satisfied && e.step.completion.mode==='condition') this.advance(e,'completed');
  }
  private advance(e:Entry,outcome:'completed'|'skipped'|'debug-skipped',selfConfirmed=false) {
    if (!this.valid(e)||this.status!=='active') return;
    if(this.route){this.graphMove(e,outcome);return;}
    const next=linearRoutePolicy.next(e.index);
    const method=selfConfirmed||e.bindings.some(b=>b.spec.type==='core.confirm'&&b.matched)?'self-confirmed':e.step.completion.mode;
    this.persistMove(e,next,()=>{this.history.push({stepId:e.step.id,outcome});this.enter(next,outcome);},outcome==='debug-skipped'?undefined:{stepId:e.step.id,status:outcome,method});
  }
  private graphMove(e:Entry,action:RouteAction,errorCode?:string,detectorId?:string){
    const route=this.route!;
    const read=(condition:Condition):Truth=>{
      const live=new Set(e.bindings.map(b=>b.spec.id)),states=new Map<string,boolean>();
      for(const b of e.bindings)if(b.activated&&b.definition.role==='detector'){
        const value=b.definition.detection==='state'?b.instance.current?.():b.matched;if(typeof value==='boolean')states.set(b.spec.id,value);
      }
      return new ConditionProgress(condition,live,true,id=>e.bindings.find(b=>b.activated&&b.spec.id===id)?.instance.value?.()).evaluate(new Map(),states,false);
    };
    try{
      const leases=e.step.modules.filter(m=>this.leases.has(m.id)).map(m=>m.id);
      const move=route.plan(action,leases,read,errorCode,detectorId);if(!move)return;
      if(action==='completed'){const produced:SlotValue[]=[];for(const slot of this.doc.dynamicSlots??[])if(slot.stepId===e.step.id){const producer=e.bindings.find(b=>b.spec.id===slot.moduleId&&b.activated);const receipt=producer?.instance.strokeReceipt?.();if(!receipt||!producer?.instance.current?.())throw Error('本步缺少实际绘图提交或原折痕已失效');produced.push(slotOutput(slot,receipt,e.ticket!,route.current.id));}if(produced.length)move.outputs=produced;}
      const dest=move.to,next='stepId' in dest?this.doc.steps.findIndex(s=>s.id===dest.stepId):this.doc.steps.length;
      const outcome:CheckpointMark['outcome']=action==='completed'||action==='skipped'?{stepId:e.step.id,status:action,method:e.step.completion.mode}:undefined;
      this.persistMove(e,next,()=>{route.apply(move);if(outcome)this.history.push({stepId:e.step.id,outcome:outcome.status});
        this.enter(next);if('end' in dest&&dest.end==='exited'){this.status='stopped';this.addDiagnostic({code:'exited',message:'本次学习已从纠错出口退出'});this.changed();}
      },outcome,route.pending(move));
    }catch(error){if(this.valid(e))this.fail(e,error,'route');else throw error;}
  }
  private persistMove(e:Entry,next:number,apply:()=>void,outcome?:CheckpointMark['outcome'],graph?:GraphJournal){
    const grant=this.options.mode==='learn'?this.options.learning:undefined;if(!grant){apply();return;}
    const mark:CheckpointMark={...(graph?{graph}:{}),stepId:this.doc.steps[next]?.id??null,leases:graph?[]:[...this.leases.values()].filter(l=>l.origin<next&&next<this.doc.steps.length).map(l=>l.spec.id),outcome};
    const save=()=>{this.status='saving';this.changed();void grant.commit(mark).then(()=>{
      if(this.entry!==e)return;this.pendingSave=undefined;apply();
    },err=>{if(this.entry!==e)return;this.status='blocked';this.addDiagnostic({code:'save',message:String(err),stepId:e.step.id});this.changed();});};
    this.pendingSave=save;save();
  }
  /** Revalidate mounted targets after a layout/document notification, without
   * consuming a condition slot or recapturing an in-flight input ticket. */
  refreshTargets() {
    const e=this.entry;if(e?.departing)return;
    if(!e?.ticket||this.status!=='active')return;
    try {
      const context=this.verify(e);
      if(context.revision!==e.ticket.revision)issue('stale','文档修订已改变，请重试以重新绑定目标');
      this.checkCapabilities(e);
      const access=this.access(e,e.bindings.map(b=>b.spec));
      if(access){
        e.accessing=true;
        this.control('pause',e.address);
        void access.then(()=>{
          if(!this.valid(e))return;
          e.accessing=false;
          if(this.verify(e).revision!==e.ticket?.revision)issue('stale','查找控件期间工程已改变，请重试本步');
          this.control('resume',e.address);
        }).catch(error=>this.fail(e,error,'targets'));
        return;
      }
      const resolved=new Map<string,Resolution>();
      for(const b of e.bindings)b.targets.splice(0,b.targets.length,...this.resolve(e,b.spec,resolved));
    } catch(error){this.fail(e,error,'targets');}
  }
  // A committed state invalidation can update a live condition without
  // fabricating a learner click or consuming an ordered event slot.
  refreshState(ticket:Readonly<Ticket>) {
    const e=this.entry;
    if (!e?.ticket || this.status!=='active' || !sameAddress(e.address,ticket) ||
      e.ticket.windowId!==ticket.windowId || e.ticket.revision!==ticket.revision) return;
    try {
      if (this.verify(e).revision!==ticket.revision) issue('stale','文档修订已改变，请重新解析目标');
      this.evaluate(e,new Map(),false);
    } catch(error) { this.fail(e,error,'state'); }
  }
  /** Complete a verified navigation using the source ticket captured before leaving its surface. */
  get navigating(){return !!this.entry?.departing;}
  beginDeparture(actionId:string,control?:{identity?:string;activation:string}) {
    const entry=this.entry;
    if(!entry?.ticket||this.status!=='active'||this.options.mode==='preview'||entry.departing)return;
    try{if(this.verify(entry).revision!==entry.ticket.revision)return;}catch(err){this.fail(entry,err,'navigation');return;}
    const ticket=entry.ticket;
    entry.departing=actionId;entry.timers.forEach(timer=>timer.pause());
    return (payload:EventEnvelope['payload']|null)=>{
      if(!this.valid(entry)||entry.ticket!==ticket||entry.departing!==actionId||this.status!=='active')return;
      if(!payload&&control){
        entry.departing=undefined;
        entry.timers.forEach(timer=>timer.resume());
        this.changed();return;
      }
      if(!payload){this.fail(entry,'导航已取消或目的视口未就绪，可重试本步','navigation');return;}
      const event:EventEnvelope={...ticket,eventId:crypto.randomUUID(),actionId,type:control?'ui.activated':'workspace.arrived',source:'learner',timestamp:this.clock.now(),
        payload:control?{...payload,identities:control.identity?[control.identity]:[],button:'primary',activation:control.activation}:payload};
      const changes=new Map<string,boolean>();
      for(const binding of entry.bindings)if(binding.activated&&binding.definition.role==='detector'){
        const value=binding.instance.event?.(event);
        if(typeof value==='boolean'){changes.set(binding.spec.id,value);binding.matched=value;}
      }
      this.evaluate(entry,changes,true);
      if(this.entry===entry&&this.status==='active'&&!entry.satisfied)this.fail(entry,'已离开本步要求的操作界面，请返回并重试','navigation');
    };
  }
  receive(event:EventEnvelope) {
    const entry=this.entry;
    if (!entry?.ticket || entry.departing || !this.valid(entry) || this.status!=='active' || this.options.mode==='preview' ||
      event.type==='workspace.arrived' || event.source!=='learner' || !event.eventId || !sameAddress(entry.address,event) ||
      event.windowId!==entry.ticket.windowId || event.revision!==entry.ticket.revision || entry.seen.has(event.eventId)) return;
    const actionKey=this.route&&event.actionId?JSON.stringify([event.type,event.actionId]):undefined;
    if(actionKey&&entry.seen.has(actionKey))return;
    if(entry.seen.size>=16384){this.fail(entry,Error('本步输入次数已到上限，请重试本步'),'event-budget');return;}
    entry.seen.add(event.eventId);if(actionKey)entry.seen.add(actionKey);
    this.events.push(event);
    if (this.delivering) return;
    this.delivering=true;
    try {
      while (this.events.length && this.entry===entry && this.status==='active') {
        const current=this.events.shift()!, changes=new Map<string,boolean>();
        if (this.verify(entry).revision!==entry.ticket.revision) issue('stale','文档修订已改变，请重新解析目标');
        for (const b of entry.bindings) if (b.activated && b.definition.role==='detector') {
          const value=b.instance.event?.(current);
          if (typeof value==='boolean'){changes.set(b.spec.id,value);b.matched=value;this.changed();}
        }
        this.evaluate(entry,changes,true);
        if(this.route&&this.entry===entry&&this.status==='active'&&!entry.satisfied&&current.actionId&&current.type==='business.draw'){
          const errors=entry.bindings.filter(b=>changes.get(b.spec.id)===false&&b.instance.businessError?.());
          if(errors.length===1)this.graphMove(entry,'error',errors[0].instance.businessError!(),errors[0].spec.id);
          else if(errors.length>1)this.fail(entry,'多个检测器同时报告业务错误，需区分来源','ambiguous-error');
        }
      }
    } catch(error) {this.fail(entry,error,'event');} finally {this.delivering=false;}
  }
  // Render controls with their entry token. Repeated dispatch from an obsolete
  // button cannot consume the next step or act on a replacement session.
  control(action:Control,address:Address) {
    const e=this.entry;
    if (!e || !sameAddress(e.address,address)) return;
    try {
      if(this.pendingSave){if(action==='retry'&&this.status==='blocked')this.pendingSave();return;}
      if(this.route&&((action==='back'&&(this.status==='active'||this.status==='paused'||this.status==='blocked'))||(action==='replay'&&(this.status==='active'||this.status==='paused'))||(action==='retry'&&this.status==='blocked'))){this.graphMove(e,action);return;}
      if (action==='retry' && this.status==='blocked') {this.enter(e.index,'retry');return;}
      if (action==='back' && this.status==='blocked' && e.index>0) {this.persistMove(e,e.index-1,()=>this.enter(e.index-1,'back'));return;}
      if (!this.valid(e)) return;
      if(e.departing&&action==='pause')return;
      if (action==='resume' && this.status==='paused') {
        if(e.accessing)return;
        const c=this.verify(e);
        this.checkCapabilities(e);
        e.ticket=Object.freeze({...e.address,windowId:c.windowId,revision:c.revision});
        for (const b of e.bindings) b.targets.splice(0,b.targets.length,...this.resolve(e,b.spec));
        this.subscribeAdapter(e);
        for (const b of e.bindings) {
          for (const overlay of b.overlays) overlay.display();
          if (b.activated) b.instance.resume?.();
        }
        this.status='active';this.changed();
        for (const t of e.timers) t.resume();
        if(this.deferredStart===e){this.deferredStart=undefined;this.startEntryTasks(e);return;}
        this.evaluate(e,new Map(),false);
        return;
      }
      if (this.status!=='active' && this.status!=='paused') return;
      if (action==='back' && e.index>0) {this.persistMove(e,e.index-1,()=>this.enter(e.index-1,'back'));return;}
      if (action==='replay') {this.enter(e.index,'replay');return;}
      if (this.status!=='active') return;
      if (action==='pause') {
        this.status='paused';e.address={...e.address,generation:e.address.generation+1};this.changed();
        e.unsubscribe?.();
        for (const timer of e.timers) timer.pause();
        for (const b of e.bindings) {
          if (b.started) b.instance.pause?.();
          for (const overlay of b.overlays) overlay.hide();
        }
      } else if (action==='skip' && e.step.allowSkip) this.advance(e,'skipped');
      else if (action==='debug-skip' && this.options.mode==='debug') this.advance(e,'debug-skipped');
      else if ((action==='next'||action==='self-confirm')) {
        if (!e.departing&&this.verify(e).revision!==e.ticket!.revision) issue('stale','文档修订已改变，请重新解析目标');
        if (e.step.completion.mode==='hybrid'&&!e.departing) this.evaluate(e,new Map(),false);
        if (this.snapshot.canConfirm) this.advance(e,'completed',action==='self-confirm');
      }
    } catch(error) {this.fail(e,error,'control');}
  }
  notify(message:HostNotice) {
    const e=this.entry;
    if (!e || !sameAddress(e.address,message) || !message.messageId) return;
    if (message.type==='owner-lost' && message.windowId===e.address.owner) this.stop();
    else if (message.type==='navigation-cancelled' && message.windowId===e.address.owner ||
      message.type==='window-closed' && message.windowId===e.ticket?.windowId) this.fail(e,'宿主导航取消或工作窗口关闭',message.type);
  }
}
