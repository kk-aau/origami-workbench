import {businessHost,subscribeBusiness} from './business';
import {isStepCommand,observeStepCommand,stepCommandTarget,type StepOutcome} from './stepCommand';
import type {ModuleRegistry} from './contracts';
import type {AccessPrompt} from './targets/controlAccess';
import type {EventEnvelope,Fields,OverlayBinding,Resolution,TargetKind,TargetRef,Ticket,WorkspaceAdapter} from './contracts';
import type {TargetAdapter} from './targets/adapter';
import {resolveTargetTree} from './targets/adapter';
import {inside} from './targets/cp';
import type {Point} from '../core/types';
import {matchesLearningGuide} from '../app/learningDesignDom';
import {isTutorialAuthorInput} from './targets/authorInput';

export type Resolved=Extract<Resolution,{status:'resolved'}>;
export interface DrawLease {guideOrigin?:Point;spec:Fields;targets:readonly Resolution[];binding:OverlayBinding}
export interface PlaybackSurface {
  /** Live model coordinates for visual feedback only. */
  strokeStart?:()=>Point|null;
  strokeCursor?:()=>Point|null;
  /** Present only for a recorded control with a committed state change. */
  activationResult?:()=>boolean;
  drawing?:{
  start:()=>Point|null;
  line:(id:string)=>{a:Point;b:Point;style:string;foldAction?:'fold'|'precrease'}|null;
};adapter:TargetAdapter;node:Element;bounds?:Element;selection?:boolean;policy?:boolean;focusView?:(targets:readonly Resolved[],zoom:number,restore:boolean)=>()=>void}
type Sender={ticket:Readonly<Ticket>;receive:(event:EventEnvelope)=>void};
const buttons=['primary','middle','secondary'];
const lastToolClick=new WeakMap<Document,{ticket:Readonly<Ticket>;point:Point}>();
const ports=new WeakMap<Element,LocalPlayback>();
export const playbackAt=(node:Element|null)=>node?ports.get(node):undefined;

export class LocalPlayback implements WorkspaceAdapter{
  private static mounted=new Map<LocalPlayback,number>();
  static resourceCounts(){
    const ports=[...this.mounted.keys()];
    return {ports:ports.length,listeners:[...this.mounted.values()].reduce((a,b)=>a+b,0),observers:ports.length*2,
      subscriptions:ports.filter(p=>!!p.sender).length,frames:ports.filter(p=>!!p.frame).length,
      policies:ports.reduce((n,p)=>n+p.policies.size,0),layers:ports.reduce((n,p)=>n+p.layers.size,0)};
  }
  readonly layers=new Set<DrawLease>();
  readonly log:{type:string;message:string;entry:string;moduleId?:string}[]=[];
  private listeners=new Set<()=>void>();
  private sender?:Sender;
  private origins=new WeakMap<Event,Sender>();
  private actionIds=new WeakMap<Event,string>();
  private policies=new Set<ReadonlySet<string>>();
  get restricted(){return this.policies.size>0;}
  get policyConflict(){const [first]=this.policies;return !!first&&![...first].some(id=>[...this.policies].every(p=>p.has(id)));}
  private frame=0;
  private node?:Element;
  private owner?:Window;
  private refresh?:()=>void;
  readonly refs:Map<string,TargetRef>;
  constructor(private surface:()=>PlaybackSurface,refs:ReadonlyMap<string,TargetRef>,private modules?:ModuleRegistry,
    private stepTransition?:(identity:string,activation:string,action:string,anchor:string)=>((ok:StepOutcome)=>void)|undefined){this.refs=new Map(refs);}
  stepPrompt?:string;
  private switchingStep=false;
  accessPrompt?:string;
  waitForAccess(refs:readonly TargetRef[],ticket:Readonly<Ticket>,signal:AbortSignal){
    const registry=this.modules,win=this.element.ownerDocument.defaultView;
    if(!registry||!win||signal.aborted||!this.surface().adapter.semanticAccess)return;
    const next=()=>{
      const adapter=this.surface().adapter;
      for(const ref of refs){
        const prompt=adapter.semanticAccess?.(ref);
        if(prompt)return prompt;
      }
    };
    const first=next();
    if(!first)return;
    return new Promise<void>((resolve,reject)=>{
      let frame=0,last='',track:HTMLElement|undefined,off:(()=>void)[]=[];
      const clear=()=>{for(const remove of off)remove();off=[];};
      const finish=(error?:unknown)=>{
        win.cancelAnimationFrame(frame);signal.removeEventListener('abort',abort);
        this.accessPrompt=undefined;clear();this.changed();
        if(error)reject(error);else resolve();
      };
      const abort=()=>finish(new Error('已停止查找控件'));
      const present=(hint:AccessPrompt)=>{
        const signature=JSON.stringify([hint.message,...hint.rect,hint.drag?.to]);
        if(signature===last&&track===hint.drag?.track)return;
        last=signature;track=hint.drag?.track;clear();
        this.accessPrompt=hint.message;
        // Access aids are temporary overlay leases only. They are never in
        // the target table, and no learner detector subscribes to them.
        const region=(rect:number[]):Resolved=>({status:'resolved',kind:'region',identity:'access-guide',
          revision:ticket.revision,geometry:{space:'client',rect,toClient:[1,0,0,1,0,0]}});
        const box=region(hint.rect);
        const show=(kind:string,config:Fields,targets=[box])=>{
          const spec={...registry.get('core.'+kind).defaults!(),kind,...config};
          off.push(this.overlay(spec,targets,ticket,{moduleId:'access-'+kind,targetIds:[],order:off.length}));
        };
        show('highlight',{animation:'breathe',fill:true,color:'#087458',width:3,mask:'off',padding:3});
        show('text',{body:hint.message});
        if(hint.kind==='open')show('mouseGuide',{gesture:'click'});
        else if(hint.drag){
          const {track:bar,x,from,to}=hint.drag;
          bar.setAttribute('data-guide-scroll','');
          off.push(()=>bar.removeAttribute('data-guide-scroll'));
          show('mouseGuide',{gesture:'drag'},[region([x-1,from-1,2,2]),region([x-1,to-1,2,2])]);
        }
      };
      const poll=()=>{
        try{
          const context=this.context();
          if(!context.active||!context.canvasReady)throw Error('工作区已隐藏，请打开对应工作区后重试。');
          if(context.documentRef!==ticket.documentRef||context.windowId!==ticket.windowId||
             context.workspaceId!==ticket.workspaceId||!context.viewportIds.includes(ticket.viewportId))
            throw Error('工作窗口或练习文档已切换，请重新进入本步。');
          const hint=next();
          if(!hint){finish();return;}
          present(hint);frame=win.requestAnimationFrame(poll);
        }catch(error){finish(error);}
      };
      signal.addEventListener('abort',abort,{once:true});
      try{present(first);frame=win.requestAnimationFrame(poll);}catch(error){finish(error);}
    });
  }
  mountResults(rows:readonly TargetRef[]){for(const r of rows)if(this.refs.has(r.id))throw Error('动态结果身份冲突');for(const r of rows)this.refs.set(r.id,r);return ()=>{for(const r of rows)if(this.refs.get(r.id)===r)this.refs.delete(r.id);};}
  get capabilities(){
    const s=this.surface();
    return new Set([...s.adapter.capabilities,...['diagram','edit'].includes(s.adapter.context().workspaceId)?['navigation.workspace','practice.transfer','target.semantic-ui.v2']:[],'overlay.local','input.click',...(businessHost(s.adapter.context().documentRef)?.capabilities??[]),...s.node.closest('[data-tutorial-practice]')?['practice.isolated']:[],...s.selection?['input.selection']:[],...s.drawing?['business.diagramLine']:[],
      ...s.policy?['presentation.policy']:[],...s.focusView?['presentation.view']:[]]);
  }
  presentation(kind:'view'|'policy',spec:Fields,targets:readonly Resolution[],ticket:Readonly<Ticket>){
    const surface=this.surface(),resolved=targets.filter((r):r is Resolved=>r.status==='resolved');
    if(!resolved.length||surface.adapter.context().revision!==ticket.revision)throw Error('目标已失效');
    if(kind==='view'){
      if(!surface.focusView)throw Error('该视口不支持教学定位');
      return surface.focusView(resolved,Number(spec.zoom),!!spec.restore);
    }
    if(!surface.policy)throw Error('当前业务工具不支持选择限制');
    if(spec.mode==='off')return ()=>{};
    const allowed=new Set(resolved.flatMap(r=>[r.identity,...Array.isArray(r.geometry.selectionIdentities)?r.geometry.selectionIdentities.map(String):[]]));
    this.policies.add(allowed);this.changed();return ()=>{this.policies.delete(allowed);this.changed();};
  }
  allowAt(x:number,y:number){
    if(!this.restricted)return true;
    const ids=this.identities(x,y);
    return ids.some(id=>[...this.policies].every(p=>p.has(id)));
  }
  selectedAt(e:Event,x:number,y:number,kind:TargetKind){
    const origin=this.origins.get(e);if(!origin)return;
    const adapter=this.surface().adapter;
    const hits=adapter.hitTest?.(origin.ticket.viewportId,[x,y],[kind])?.filter(r=>r.locator.grain!=='source')??[];
    const r=hits.length===1?adapter.resolveTarget(hits[0],[]):undefined;
    const id=r?.status==='resolved'?r.identity:'unresolved-business-selection';
    this.send(origin,'selection.changed',{identities:[id],added:[id],ordered:true},this.actionIds.get(e));
  }
  selectedLines(e:Event,ids:ReadonlySet<string>,previous:ReadonlySet<string>,circles:ReadonlySet<string>,oldCircles:ReadonlySet<string>,ordered:boolean,vertex?:{point:Point;changed:boolean}){
    const s=this.origins.get(e);if(!s)return;
    if(!vertex?.changed&&ids.size===previous.size&&circles.size===oldCircles.size&&[...ids].every(i=>previous.has(i))&&[...circles].every(i=>oldCircles.has(i)))return;
    const bySource=new Map<string,string>(),adapter=this.surface().adapter;
    for(const ref of this.refs.values())if(ref.kind==='edge'&&typeof ref.locator.segmentId==='string'){
      const r=adapter.resolveTarget(ref,[]);if(r.status==='resolved')bySource.set(ref.locator.segmentId,r.identity);
    }
    const key=(id:string)=>bySource.get(id)??'source:'+id;
    const identities=[...[...ids].map(key),...[...circles].map(id=>'circle:'+id)],added=[...ids].filter(id=>!previous.has(id)).map(key);
    if(vertex){
      const hits=adapter.hitTest?.(s.ticket.viewportId,vertex.point,['point'])??[];
      const r=hits.length===1?adapter.resolveTarget(hits[0],[]):undefined;
      const id=r?.status==='resolved'?r.identity:'unresolved-business-vertex';
      identities.push(id);if(vertex.changed)added.push(id);
    }
    this.send(s,'selection.changed',{identities,added,ordered:ordered&&added.length<=1},this.actionIds.get(e));
  }
  uiActivated(event:MouseEvent,anchor:string){
    const s=this.origins.get(event);if(!s)return;
    const adapter=this.surface().adapter,ctx=adapter.context();
    if(!event.composedPath().includes(this.element)||!ctx.viewportIds.length)return;
    const r=adapter.resolveTarget({id:'activated',kind:'ui',workspaceId:ctx.workspaceId,documentRef:ctx.documentRef,viewportId:ctx.viewportIds[0],phase:'main',locator:{anchor,windowId:ctx.windowId}},[]);
    if(r.status==='resolved'&&[...this.refs.values()].some(ref=>{const hit=ref.kind==='ui'&&adapter.resolveTarget(ref,[]);return hit&&hit.status==='resolved'&&hit.identity===r.identity;})){
      if(event.detail>0)lastToolClick.set(this.element.ownerDocument,{ticket:s.ticket,point:[event.clientX,event.clientY]});
      else lastToolClick.delete(this.element.ownerDocument);
      this.send(s,'ui.activated',{identities:[r.identity],button:'primary',activation:event.detail?'pointer':'keyboard'},this.actionIds.get(event));
    }
  }
  confirm(event:MouseEvent|KeyboardEvent,moduleId:string,manual:boolean,next:()=>void){
    const s=this.sender;if(!s||!event.isTrusted||event.detail>1)return;
    if(manual){this.record('self-confirmed',moduleId+' · 学习者自述完成',s.ticket);next();}
    else this.send(s,'tutorial.confirmed',{moduleId,claim:'self-reported'});
  }
  drawingEvent(event:PointerEvent,type:'diagram.lineStarted'|'diagram.lineCommitted',payload:Fields){
    const origin=this.origins.get(event);
    if(!event.isTrusted||event.button!==0||!origin||!this.surface().drawing)return;
    this.send(origin,type,payload,this.actionIds.get(event));
  }
  read(key:string,config?:Fields){
    const drawing=this.surface().drawing;
    if(key==='drawing.start')return drawing?.start()??null;
    if(key.startsWith('drawing.line/'))return drawing?.line(key.slice('drawing.line/'.length))??null;
    return businessHost(this.context().documentRef)?.read(key,config)??null;
  }
  context(){const s=this.surface(),c=s.adapter.context();return {...c,active:c.active&&s.node.isConnected&&s.node.checkVisibility({checkVisibilityCSS:true,checkOpacity:true})&&s.node.getClientRects().length>0};}
  resolveTarget(ref:TargetRef,members:readonly Resolution[]){return this.surface().adapter.resolveTarget(ref,members);}
  observe(f:()=>void){this.listeners.add(f);return ()=>{this.listeners.delete(f);};}
  changed(){for(const f of this.listeners)f();}
  get resources(){return {mounted:!!this.node,framePending:!!this.frame,policies:this.policies.size,leases:this.layers.size,subscribed:!!this.sender};}
  get element(){return this.surface().node;}
  private readonly strokeListeners=new Set<()=>void>();
  watchStroke(listener:()=>void){
    this.strokeListeners.add(listener);
    return ()=>{this.strokeListeners.delete(listener);};
  }
  strokeRendered(){for(const listener of this.strokeListeners)listener();}
  strokePreview(){
    const s=this.surface();
    return {start:s.strokeStart?s.strokeStart():s.drawing?.start()??null,cursor:s.strokeCursor?.()??null};
  }
  get bounds(){return (this.surface().bounds??this.element).getBoundingClientRect();}
  overlay(spec:Fields,targets:readonly Resolution[],ticket:Readonly<Ticket>,binding?:OverlayBinding){
    if(!binding)throw Error('模块租约缺少绑定');
    const last=lastToolClick.get(this.element.ownerDocument);
    const approach=spec.kind==='mouseGuide'&&targets.length===1&&last&&last.ticket.sessionId===ticket.sessionId
      &&last.ticket.owner===ticket.owner&&last.ticket.documentRef===ticket.documentRef&&last.ticket.windowId===ticket.windowId
      &&last.ticket.stepEntryId!==ticket.stepEntryId&&last.ticket.viewportId==='diagram-line-tool'&&ticket.viewportId==='diagram-main';
    const lease={spec,targets,binding,guideOrigin:approach?last.point:undefined};this.layers.add(lease);this.changed();
    return ()=>{this.layers.delete(lease);this.changed();};
  }
  subscribe(ticket:Readonly<Ticket>,receive:Sender['receive']){
    const s={ticket,receive};this.sender=s;const cancel=subscribeBusiness(ticket.documentRef,(kind,data,action)=>this.send(s,kind,data,action));return ()=>{cancel();if(this.sender===s)this.sender=undefined;};
  }
  feedback(ticket:Readonly<Ticket>,moduleId:string,state:string,message:string){
    if(this.sender?.ticket!==ticket)return;
    this.record(state,message,ticket,moduleId);
  }
  private record(type:string,message:string,ticket:Readonly<Ticket>,moduleId?:string){
    this.log.push({type,message,entry:ticket.stepEntryId,...moduleId?{moduleId}:{}});if(this.log.length>100)this.log.shift();this.changed();
  }
  private send(s:Sender|undefined,type:string,payload:Fields,actionId=crypto.randomUUID() as string){
    if(!s||this.sender!==s)return;
    this.record(type,JSON.stringify(payload),s.ticket);
    s.receive({...s.ticket,eventId:crypto.randomUUID(),actionId,source:'learner',type,payload,timestamp:performance.now()});
  }
  invalidate(){
    if(!this.owner||this.frame)return;
    this.frame=this.owner.requestAnimationFrame(()=>{this.frame=0;this.refresh?.();this.changed();});
  }
  private identities(x:number,y:number){
    const {adapter}=this.surface(),viewport=this.context().viewportIds[0],result=new Set<string>();
    const resolved=(ref:TargetRef)=>resolveTargetTree(adapter,ref,this.refs);
    const kinds=new Set([...this.refs.values()].map(r=>r.kind));
    for(const kind of kinds){
      const hits=adapter.hitTest?.(viewport,[x,y],[kind])??[];
      const groups=new Map<string,Set<string>>();
      for(const hit of hits){
        const r=adapter.resolveTarget(hit,[]);if(r.status!=='resolved')continue;
        const grain=String(hit.locator.grain??kind),unique=groups.get(grain)??new Set();
        unique.add(r.identity);groups.set(grain,unique);
      }
      for(const unique of groups.values())if(unique.size===1)result.add([...unique][0]);
    }
    for(const ref of this.refs.values())if(ref.kind==='region'&&ref.locator.shape!=='guide-point'){
      const r=resolved(ref);if(r.status!=='resolved')continue;
      const [a,b,c,d,e,f]=r.geometry.toClient as number[],det=a*d-b*c;
      if(!det)continue;
      const p:Point=[((x-e)*d-(y-f)*c)/det,((y-f)*a-(x-e)*b)/det];
      if(ref.locator.shape==='circle'){
        const [o,edge]=ref.locator.points as Point[];
        if(Math.hypot(p[0]-o[0],p[1]-o[1])<=Math.hypot(edge[0]-o[0],edge[1]-o[1]))result.add(r.identity);
      }else if(inside(p,r.geometry.rings as Point[][]))result.add(r.identity);
    }
    const includes=(ref:TargetRef):boolean=>{
      const r=resolved(ref);if(r.status!=='resolved')return false;
      if(ref.kind!=='collection')return result.has(r.identity);
      if(ref.members?.some(id=>this.refs.has(id)&&includes(this.refs.get(id)!))){result.add(r.identity);return true;}
      return false;
    };
    for(const ref of this.refs.values())if(ref.kind==='collection')includes(ref);
    return [...result];
  }
  mount(refresh:()=>void,escape?:()=>void,visualOnly=false){
    const surface=this.surface(),node=surface.node,owner=node.ownerDocument,win=owner.defaultView!;
    this.node=node;this.owner=win;this.refresh=refresh;ports.set(node,this);
    const semantic=this.context().viewportIds[0]?.endsWith('-window');
    let keyboard:{sender?:Sender;identity?:string}|undefined;
    let press:{s:Sender;actionId:string;id:number;x:number;y:number;button:number;drag:boolean;identity?:string}|undefined;
    const down=(e:PointerEvent)=>{
      press=undefined;
      if(!e.isTrusted||isTutorialAuthorInput(e)||!this.sender)return;
      lastToolClick.delete(owner);
      const actionId=crypto.randomUUID();
      this.actionIds.set(e,actionId);this.origins.set(e,this.sender);
      press={s:this.sender,actionId,id:e.pointerId,x:e.clientX,y:e.clientY,button:e.button,drag:false,identity:semantic&&e.button===0?surface.adapter.semanticActivation?.(e):undefined};
    };
    const move=(e:PointerEvent)=>{if(press&&press.id===e.pointerId&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>4)press.drag=true;};
    const cancel=()=>{press=undefined;keyboard=undefined;};
    const click=(e:MouseEvent)=>{
      const p=press;press=undefined;
      if(!e.isTrusted||e.detail>1||isTutorialAuthorInput(e))return;
      if(semantic){
        const key=keyboard;keyboard=undefined;if(e.button!==0)return;
        const origin=p&&!p.drag&&p.button===0&&Math.hypot(e.clientX-p.x,e.clientY-p.y)<=4?p.s:(!p&&e.detail===0?key?.sender:undefined);
        if(!origin||origin!==this.sender)return;
        const hit=surface.adapter.semanticActivation?.(e);if(!hit||hit!==(p?.identity??key?.identity))return;
        this.origins.set(e,origin);
        const activation=e.detail?'pointer':'keyboard',result=surface.activationResult;
        const target=surface.adapter.semanticReference?.(e);
        if(this.stepTransition&&target&&isStepCommand(target.locator.anchor)){
          const alias=stepCommandTarget(target);
          const primary=alias!==target?surface.adapter.resolveTarget(alias,[]):undefined;
          const identity=primary?.status==='resolved'?primary.identity:hit;
          observeStepCommand(origin.ticket.documentRef,e,()=>{
            const finish=this.stepTransition?.(identity,activation,p?.actionId??crypto.randomUUID(),String(alias.locator.anchor));
            if(!finish)return;
            this.switchingStep=true;this.stepPrompt='正在切换折序，请等待计算完成…';this.changed();
            return outcome=>{
              this.switchingStep=false;this.stepPrompt=undefined;this.changed();
              finish(outcome);
            };
          });
          return;
        }
        const submit=(ok=true)=>this.send(origin,'ui.activated',{identities:[hit],button:'primary',activation,...ok?{}:{result:false}},p?.actionId);
        if(!result)submit();
        else {
          // The capture listener runs before the button command. Check the
          // real committed state once React has finished that same input.
          setTimeout(()=>{
            if(this.sender!==origin)return;
            let ok=false;try{ok=result();}catch{/* A closed document cannot confirm a change. */}
            submit(ok);
          },0);
        }
        return;
      }
      if(node.localName==='button'){
        const sender=p&&!p.drag?p.s:!p&&e.detail===0?(keyboard?keyboard.sender:this.sender):undefined;
        keyboard=undefined;
        if(sender&&sender===this.sender){this.origins.set(e,sender);if(p)this.actionIds.set(e,p.actionId);}
        return;
      }
      if(!p||p.drag||p.s!==this.sender||p.button!==e.button||Math.hypot(e.clientX-p.x,e.clientY-p.y)>4)return;
      if(this.restricted&&!this.allowAt(e.clientX,e.clientY))return;
      this.origins.set(e,p.s);this.actionIds.set(e,p.actionId);
      let identities=this.identities(e.clientX,e.clientY);
      for(const ref of this.refs.values())if(ref.kind==='material-face'&&typeof ref.geometryHint?.legacyFace==='number'&&ref.phase&&ref.phase!=='main'){
        if(!matchesLearningGuide(node,{kind:'cp-face',phase:ref.phase,face:ref.geometryHint.legacyFace},e,'')){
          const hit=this.surface().adapter.resolveTarget(ref,[]);if(hit.status==='resolved')identities=identities.filter(id=>id!==hit.identity);
        }
      }
      this.send(p.s,'pointer.click',{button:buttons[e.button]??'other',identities},p.actionId);
    };
    const on=<K extends keyof WindowEventMap>(target:EventTarget,name:K,f:(event:WindowEventMap[K])=>void)=>{
      target.addEventListener(name,f as EventListener,true);return ()=>target.removeEventListener(name,f as EventListener,true);
    };
    const input=semantic?owner:node;
    const clean=visualOnly?[on(node,'keydown',e=>{if(e.isTrusted&&e.key==='Escape')escape?.();})]:[on(input,'pointerdown',down),on(win,'pointermove',move),on(win,'pointercancel',cancel),on(win,'blur',e=>{if(e.target===win)cancel();}),
      on(input,'pointerup',e=>{if(press&&press.id===e.pointerId){this.origins.set(e,press.s);this.actionIds.set(e,press.actionId);}}),
      on(input,'keydown',e=>{if(!e.isTrusted||isTutorialAuthorInput(e))return;if(e.key==='Escape'){e.stopPropagation();escape?.();}else if(!e.repeat){if(e.key==='Enter'||e.key===' ')keyboard={sender:this.sender,identity:semantic?surface.adapter.semanticActivation?.(e):undefined};if(this.sender)this.origins.set(e,this.sender);}}),
      on(input,'click',click),on(input,'auxclick',click)];
    clean.push(on(win,'resize',()=>this.invalidate()),on(owner,'scroll',()=>this.invalidate()));
    const observer=new ResizeObserver(()=>this.invalidate());observer.observe(node);if(surface.bounds)observer.observe(surface.bounds);
    const mutation=new MutationObserver(()=>this.invalidate());
    for(let el:Element|null=node;el;el=el.parentElement)mutation.observe(el,{childList:true,attributes:true,attributeFilter:['viewBox','transform','style','class','hidden','disabled','aria-disabled']});
    if(semantic&&surface.adapter.semanticNodes){
      // Track only referenced controls while a lesson or preview is mounted.
      let frame=0,signature='',visibility='',checkedAt=-Infinity;const nodes=surface.adapter.semanticNodes;
      const track=(time:number)=>{const active=new Set<string>(),targets:TargetRef[]=[];
        const visit=(id:string)=>{if(active.has(id))return;active.add(id);const ref=this.refs.get(id);if(ref?.kind==='ui')targets.push(ref);else ref?.members?.forEach(visit);};
        for(const layer of this.layers)layer.binding.targetIds.forEach(visit);
        if(!this.switchingStep){
          const mode=targets.some(ref=>ref.locator.anchor==='diagram.step.next')&&node.querySelector('[data-fixed-guide]')?.getAttribute('data-fixed-guide');
          const prompt=mode==='paper'?'请在主图点击保持不动的纸面':mode==='cp'?'请在操作后 CP 选择并确认固定纸面':undefined;
          if(this.stepPrompt!==prompt){this.stepPrompt=prompt;this.changed();}
        }
        const next=targets.flatMap(ref=>nodes(ref).map(el=>{const r=el.getBoundingClientRect();return [el.checkVisibility(),!!el.closest('[hidden],[inert],[aria-hidden="true"]'),el.matches(':disabled,[aria-disabled="true"]'),r.x,r.y,r.width,r.height];}));
        if(time-checkedAt>=120){visibility=targets.map(ref=>surface.adapter.resolveTarget(ref,[]).status).join(',');checkedAt=time;}
        const value=JSON.stringify(next)+visibility;if(value!==signature){signature=value;this.invalidate();}frame=win.requestAnimationFrame(track);};
      frame=win.requestAnimationFrame(track);clean.push(()=>win.cancelAnimationFrame(frame));
    }
    LocalPlayback.mounted.set(this,clean.length);
    return ()=>{LocalPlayback.mounted.delete(this);if(ports.get(node)===this)ports.delete(node);for(const close of clean)close();mutation.disconnect();observer.disconnect();
      if(this.frame)win.cancelAnimationFrame(this.frame);this.frame=0;this.sender=undefined;this.node=this.owner=this.refresh=undefined;};
  }
}
