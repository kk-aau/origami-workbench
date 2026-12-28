import type {Condition,ModuleSpec,Step,TargetRef,TutorialDocument} from '../contracts';
import {expandSubflows,type Subflows} from './subflows';
import {coreModules} from '../modules';
import {loadTutorial} from '../schema';

import {emptyPresentation,validatePresentation,type Presentation} from './presentation';
import {assertLinear} from '../schema';
export const catalog=coreModules();
export type DraftModule=ModuleSpec&{label:string;enabled:boolean;group?:string};
export type DraftStep=Omit<Step,'modules'>&{modules:DraftModule[];enabled:boolean;rememberedCondition?:Condition;timerMs?:number;authorIssue?:string};
export type Draft=Omit<TutorialDocument,'steps'|'schemaVersion'>&{steps:DraftStep[];names:Record<string,string>;presentation?:Presentation;subflows?:Subflows};
export type View=Pick<Step,'documentRef'|'workspaceId'|'viewportId'>;
export const labels:Record<string,string>={'core.creaseCount':'实际山谷折线数','core.activeTool':'当前工具状态','core.assignmentState':'新线山谷折状态','core.workspaceReached':'到达工作视口','core.cpTransfer':'练习 CP 传递检测','core.toolState':'工具切换检测','core.diagramLineStart':'折序线段起笔检测','core.diagramLine':'折序画线结果检测','core.newCrease':'新增折痕检测','core.solvedCP':'折图计算检测','core.highlight':'高亮','core.mask':'蒙版','core.text':'文字','core.marker':'标记','core.foldGuide':'折叠方向','core.mouseGuide':'鼠标引导','core.clickCheck':'点击检测','core.selectionCheck':'选择检测','core.confirm':'实体确认','core.feedback':'反馈','core.view':'视图定位','core.interactionPolicy':'交互限制'};
labels['core.diagramResult']='折序结果检测';
labels['core.paperScope']='表层观察与选面检测';
labels['core.layerOrder']='局部纸层与层序调整检测';
labels['core.stepAnimation']='观看步骤动画';
export function blank():Draft{return {id:crypto.randomUUID(),title:'未命名教程',steps:[],targets:[],names:{},workspaceDependencies:[]};}
export function makeStep(view:View):DraftStep{return {workspaceId:view.workspaceId,documentRef:view.documentRef,viewportId:view.viewportId,id:crypto.randomUUID(),name:'观察',enabled:true,practice:'read-only',allowSkip:false,modules:[],completion:{mode:'manual'}};}
export function makeModule(type:string):DraftModule{
  const def=catalog.registry.get(type);
  return {id:crypto.randomUUID(),label:labels[type],enabled:true,type,version:def.version,targetIds:[],config:def.defaults!(),delayMs:0,lifetime:'step'};
}
export const sameView=(a:View,b:View)=>a.workspaceId===b.workspaceId&&a.documentRef===b.documentRef&&a.viewportId===b.viewportId;
export function checkBudget(d:Draft){
  let nodes=d.steps.length+d.targets.length,edges=d.flow?.transitions.length??d.steps.length+1;
  function count(c:Condition,depth:number){
    if(depth>16)throw Error('条件嵌套超过 16 层');
    nodes++;edges++;if(c.op==='leaf')edges++;else c.children.forEach(child=>count(child,depth+1));
  }
  for(const edge of d.flow?.transitions??[])if(edge.guard)count(edge.guard,1);
  for(const t of d.targets)edges+=t.members?.length??0;
  for(const s of d.steps){
    nodes+=s.modules.length;
    for(const m of s.modules)edges+=m.targetIds.length+Number(!!m.after)+Object.entries(catalog.registry.get(m.type).properties??{}).filter(([key,p])=>p.reference==='detector'&&!!m.config[key]).length;
    if('condition' in s.completion)count(s.completion.condition,1);
    if(s.rememberedCondition)count(s.rememberedCondition,1);
  }
  if(d.steps.length>500||nodes>5000||edges>10000)throw Error('作者文档的步骤、节点或连线超限');
}
export function compile(draft:Draft){
  const issue=draft.steps.find(s=>s.enabled&&s.authorIssue);if(issue)throw Error(issue.name+' · '+issue.authorIssue);
  if(!draft.flow)assertLinear(draft);checkBudget(draft);draft=expandSubflows(draft);checkBudget(draft);
  const {names,steps,presentation,...doc}=draft;
  const deps=doc.workspaceDependencies.map(dep=>({...dep,capabilities:[...dep.capabilities]}));
  for(const t of draft.targets.filter(t=>t.kind==='ui'&&t.locator.locatorVersion===2)){
    let dep=deps.find(row=>row.workspaceId===t.workspaceId&&row.documentRef===t.documentRef);
    if(!dep){dep={workspaceId:t.workspaceId,documentRef:t.documentRef,capabilities:[]};deps.push(dep);}
    if(!dep.capabilities.includes('target.semantic-ui.v2'))dep.capabilities.push('target.semantic-ui.v2');
  }
  return loadTutorial({...doc,workspaceDependencies:deps,schemaVersion:draft.flow?3:2,steps:steps.filter(s=>s.enabled).map(({enabled,rememberedCondition,timerMs,authorIssue,modules,...s})=>({...Object.fromEntries(Object.entries(s).filter(([key])=>!['revision','windowId'].includes(key))),modules:modules.filter(m=>m.enabled).map(({enabled,label,group,...m})=>m)}))},catalog.registry);
}
export function previewPlan(d:Draft,s:DraftStep,moduleId?:string){
  const byId=new Map(d.targets.map(t=>[t.id,t]));
  function visualDoc(modules:DraftModule[]){
    const used=new Set<string>(),todo=modules.flatMap(m=>m.targetIds);
    while(todo.length){const id=todo.pop()!;if(used.has(id))continue;used.add(id);todo.push(...byId.get(id)?.members??[]);}
    const {resetPractice,...previewStep}=s;const {flow,dynamicSlots,subflows,...visual}=d;return compile({...visual,targets:d.targets.filter(t=>used.has(t.id)),steps:[{...previewStep,practice:'read-only',completion:{mode:'manual'},modules:modules.map(({after,...m})=>({...m,delayMs:0,lifetime:'step'}))}]});
  }
  const good=s.modules.filter(m=>{
    if(!s.enabled||!m.enabled||moduleId&&m.id!==moduleId)return false;
    const def=catalog.registry.get(m.type);
    if(!['visual','guide'].includes(def.role))return false;
    try{visualDoc([m]);return true;}catch{return false;}
  });
  if(!good.length)return;
  return visualDoc(good);
}
export class AuthorHistory{
  current=blank();
  saved=this.current;
  revision=0;
  private grouping='';
  group='';
  endGroup(){this.group='';this.grouping='';}
  private past:Draft[]=[];
  private future:Draft[]=[];
  get dirty(){return this.current!==this.saved;}
  get undoable(){return !!this.past.length;}
  get redoable(){return !!this.future.length;}
  selection={stepId:'',moduleId:''};
  private listeners=new Set<()=>void>();
  private epoch=0;
  subscribe=(fn:()=>void)=>{this.listeners.add(fn);return ()=>{this.listeners.delete(fn);};};
  snapshot=()=>this.epoch;
  private notify(){this.epoch++;for(const listener of this.listeners)listener();}
  private stagedSelection?:typeof this.selection;
  select(part:Partial<typeof this.selection>){
    if(this.stagedSelection){Object.assign(this.stagedSelection,part);return;}
    this.selection={...this.selection,...part};this.notify();
  }
  private check(expected:number){if(expected!==this.revision)throw Error('作者草稿已变动，请重新读取当前修订');}
  change(update:(d:Draft)=>void,expected=this.revision){
    this.check(expected);
    if(this.stagedSelection)throw Error('不能嵌套作者事务');
    const d=structuredClone(this.current),selection={...this.selection};
    this.stagedSelection=selection;
    try{update(d);this.check(expected);}finally{this.stagedSelection=undefined;}
    const selected=selection.stepId!==this.selection.stepId||selection.moduleId!==this.selection.moduleId;
    this.selection=selection;
    if(JSON.stringify(d)===JSON.stringify(this.current)){if(selected)this.notify();return;}
    this.commit(d);
  }
  // Call once at the end of a drag/zoom gesture. Semantic arrays retain identity.
  layout(expected:number,update:(p:Presentation)=>void){
    this.check(expected);
    const prior=this.current.presentation??emptyPresentation(),next=structuredClone(prior);
    update(next);validatePresentation(next);this.check(expected);
    if(JSON.stringify(prior)===JSON.stringify(next))return;
    this.endGroup();this.commit({...this.current,presentation:next});
  }
  private commit(d:Draft){
    if(!this.group||this.group!==this.grouping)this.past.push(this.current);
    this.grouping=this.group;
    if(this.past.length>60)this.past.shift();
    this.future=[];this.current=d;this.revision++;this.notify();
  }
  undo(){this.endGroup();const d=this.past.pop();if(d){this.future.push(this.current);this.current=d;this.revision++;this.notify();}}
  redo(){this.endGroup();const d=this.future.pop();if(d){this.past.push(this.current);this.current=d;this.revision++;this.notify();}}
  replace(d:Draft){this.endGroup();this.current=this.saved=d;this.past=[];this.future=[];this.selection={stepId:'',moduleId:''};this.revision++;this.notify();}
}
export type Picked={ref:TargetRef;name:string};
