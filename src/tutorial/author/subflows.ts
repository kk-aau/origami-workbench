import type {TargetKind} from '../contracts';
import {type Destination,type Transition} from '../graphFlow';
import {mapCondition} from './conditions';
import type {Draft,DraftStep} from './draft';

export interface Parameter {id:string;kind:TargetKind;scope:{workspaceId:string;documentRef:string;viewportId:string}}
export interface Template {id:string;name:string;entry:string;steps:string[];inputs:Parameter[];outputs:string[]}
export interface Call {id:string;template:string;owner?:string;next:Destination;bindings:Record<string,string>}
export interface Subflows {templates:Template[];calls:Call[]}
const key=(path:string[],kind:string,id:string)=>'instance/'+JSON.stringify([...path,kind,id]);
function assert(ok:unknown,msg:string):asserts ok{if(!ok)throw Error('子流程 · '+msg);}
export function checkSubflows(raw:unknown):asserts raw is Subflows{
 const obj=(v:unknown,keys:string[])=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>keys.includes(k));
 const id=(v:unknown)=>typeof v==='string'&&v.trim().length>0&&v.length<=512;
 assert(obj(raw,['templates','calls']),'声明无效');const x=raw as Subflows;
 assert(Array.isArray(x.templates)&&Array.isArray(x.calls)&&x.templates.length<=100&&x.calls.length<=500,'模板或调用数量超限');
 const ids=new Set<string>(),members=new Set<string>();
 for(const t of x.templates){assert(obj(t,['id','name','entry','steps','inputs','outputs'])&&id(t.id)&&!ids.has(t.id)&&id(t.name)&&id(t.entry)&&Array.isArray(t.steps)&&t.steps.length&&t.steps.length<=500&&t.steps.every(s=>id(s)&&!members.has(s))&&new Set(t.steps).size===t.steps.length,'模板或步骤归属无效');ids.add(t.id);t.steps.forEach(s=>members.add(s));
  assert(Array.isArray(t.inputs)&&t.inputs.length<=256&&t.inputs.every(p=>obj(p,['id','kind','scope'])&&id(p.id)&&id(p.kind)&&obj(p.scope,['documentRef','workspaceId','viewportId'])&&Object.values(p.scope).every(id))&&Array.isArray(t.outputs)&&t.outputs.every(id)&&new Set(t.outputs).size===t.outputs.length,'输入或结果端口无效');}
 for(const c of x.calls){assert(obj(c,['id','template','owner','next','bindings'])&&id(c.id)&&!ids.has(c.id)&&id(c.template)&&(c.owner===undefined||id(c.owner))&&obj(c.next,['stepId','end'])&&Object.keys(c.next).length===1&&('stepId' in c.next?id(c.next.stepId):['completed','exited'].includes(c.next.end))&&c.bindings&&typeof c.bindings==='object'&&!Array.isArray(c.bindings)&&Object.entries(c.bindings).every(([k,v])=>id(k)&&id(v)),'调用身份或返回口错误');ids.add(c.id);}
}
export function extractTemplate(d:Draft,stepIds:string[],name:string){
 assert(d.flow&&stepIds.length>=2&&stepIds.length===new Set(stepIds).size,'请至少选择两个不同步骤');
 const owned=new Set(d.subflows?.templates.flatMap(t=>t.steps)),rows=stepIds.map(id=>d.steps.find(s=>s.id===id));assert(rows.every(s=>s?.enabled&&!owned.has(s.id)),'该步骤已在模板内或未启用');
 const ids=new Set(stepIds),edges=d.flow.transitions,first=stepIds[0],last=stepIds.at(-1)!;
 const departure=edges.filter(t=>ids.has(t.fromStepId)&&(!('stepId' in t.to)||!ids.has(t.to.stepId)));
 assert(departure.length===1&&departure[0].fromStepId===last&&departure[0].trigger==='completed'&&!departure[0].guard,'选区需要单一明确的返回边');
 const mapsInto=(v:Destination)=>'stepId' in v&&ids.has(v.stepId);
 assert(!edges.some(t=>!ids.has(t.fromStepId)&&(mapsInto(t.to)&&'stepId' in t.to&&t.to.stepId!==first||t.onExhausted&&mapsInto(t.onExhausted))),'外部路由进入模板中段');
 const sub=d.subflows??={templates:[],calls:[]},tid=crypto.randomUUID(),cid=crypto.randomUUID(),next=departure[0].to;
 const used=new Set(rows.flatMap(s=>s!.modules.flatMap(m=>m.targetIds)));
 const inputs=[...used].filter(id=>!d.dynamicSlots?.some(s=>s.id===id&&ids.has(s.stepId))).map(id=>{const t=d.targets.find(t=>t.id===id)??d.dynamicSlots?.find(t=>t.id===id);assert(t,'输入缺少目标');return {id,kind:t.kind,scope:{workspaceId:t.workspaceId,documentRef:t.documentRef,viewportId:t.viewportId}};});
 const outputs=d.dynamicSlots?.filter(s=>ids.has(s.stepId)&&d.steps.some(st=>!ids.has(st.id)&&st.modules.some(m=>m.targetIds.includes(s.id)))).map(s=>s.id)??[];
 assert(!outputs.length,'先解除外部模块的局部槽引用，再通过调用的结果端口绑定');
 sub.templates.push({id:tid,name:name.trim()||'观察并确认',entry:first,steps:[...stepIds],inputs,outputs:[]});
 sub.calls.push({id:cid,template:tid,next,bindings:Object.fromEntries(inputs.map(p=>[p.id,p.id]))});departure[0].to={end:'completed'};
 for(const t of edges)if(!ids.has(t.fromStepId)&&'stepId' in t.to&&t.to.stepId===first)t.to={stepId:cid};if(d.flow.entryStepId===first)d.flow.entryStepId=cid;
 return cid;
}
export function repeatCall(d:Draft,id:string){
 const c=d.subflows?.calls.find(c=>c.id===id);assert(c,'找不到调用');const next={...structuredClone(c),id:crypto.randomUUID()};c.next={stepId:next.id};d.subflows!.calls.push(next);return next.id;
}
export const outputOf=(call:string,slot:string)=>'slot/'+key([call],'export',slot);
/** Only local results, declared inputs and sibling call outputs can be wired in this scope. */
export function scopedSlots(d:Draft,owner?:string,excludeCall?:string){
 const slots=d.dynamicSlots??[],templates=d.subflows?.templates??[],template=templates.find(t=>t.id===owner);
 const visible=slots.filter(slot=>templates.find(t=>t.steps.includes(slot.stepId))?.id===owner||template?.inputs.some(p=>p.id===slot.id));
 for(const call of d.subflows?.calls??[]){
   if(call.owner!==owner||call.id===excludeCall)continue;
   const source=templates.find(t=>t.id===call.template);if(!source)continue;
   for(const id of source.outputs){const slot=slots.find(s=>s.id===id);if(slot)visible.push({...slot,id:outputOf(call.id,id),name:source.name+' / '+slot.name,stepId:call.id});}
 }
 return visible;
}
export function expandSubflows(d:Draft):Draft{
 if(!d.subflows)return d;
 const {subflows:sub,...base}=d;checkSubflows(sub);assert(d.flow,'只有图稿可调用模板');
 const templates=new Map(sub.templates.map(t=>[t.id,t])),calls=new Map(sub.calls.map(c=>[c.id,c])),byStep=new Map(d.steps.map(s=>[s.id,s]));
 assert(sub.calls.every(c=>templates.has(c.template)&&!byStep.has(c.id)&&(!c.owner||templates.has(c.owner))),'调用模板、身份或命名空间无效');
 const owners=new Map(sub.templates.flatMap(t=>t.steps.map(s=>[s,t.id] as const))),steps:DraftStep[]=[],transitions:Transition[]=[],slots:NonNullable<Draft['dynamicSlots']>=[],sourceMap:Record<string,string[]>={};
 let expandedNodes=0;const active=new Set<string>(),used=new Set<string>();
 function build(owner:string|undefined,path:string[],returnTo:Destination|undefined,inputs:Map<string,string>,exports:Map<string,string>):Destination{
  assert(path.length<=4&&(!owner||!active.has(owner)),'模板递归或嵌套超过 4 层');if(owner){active.add(owner);used.add(owner);}
  const template=owner?templates.get(owner):undefined,local=d.steps.filter(s=>owners.get(s.id)===owner),localCalls=sub.calls.filter(c=>c.owner===owner);
  if(template)assert(template.steps.every(s=>local.some(row=>row.id===s&&row.enabled)),'模板含缺失或禁用步骤');
  const subIds=new Map(localCalls.map(c=>[c.id,c])),localIds=new Set(local.map(s=>s.id)),mapped=(kind:string,id:string)=>path.length?key(path,kind,id):id;
  const slotsHere=(d.dynamicSlots??[]).filter(s=>localIds.has(s.stepId)),moduleId=(id:string)=>mapped('module',id);
  const target=(id:string):string=>{if(inputs.has(id))return inputs.get(id)!;if(slotsHere.some(s=>s.id===id))return exports.get(id)??(path.length?'slot/'+key(path,'slot',id):id);
    if(localCalls.some(c=>templates.get(c.template)!.outputs.some(o=>outputOf(c.id,o)===id)))return path.length?'slot/'+key(path,'output',id):id;
    assert(!owner,'模板未声明目标输入 '+id);return id;};
  const entered=new Map<string,Destination>(),resolving=new Set<string>();
  function mapDest(v:Destination):Destination{
   if('end' in v)return v.end==='completed'&&returnTo?returnTo:v;
   if(localIds.has(v.stepId))return {stepId:mapped('step',v.stepId)};
   const c=subIds.get(v.stepId);assert(c,'连线越出模板或目的不存在');const known=entered.get(c.id);if(known)return known;
   assert(!resolving.has(c.id),'调用间存在无操作循环');resolving.add(c.id);
   const t=templates.get(c.template)!;assert(Object.keys(c.bindings).length===t.inputs.length,'调用需要绑定全部输入');
   const args=new Map<string,string>();for(const p of t.inputs){const arg=c.bindings[p.id],ref=d.targets.find(t=>t.id===arg)??scopedSlots(d,c.owner,c.id).find(s=>s.id===arg);assert(ref&&ref.kind===p.kind&&ref.documentRef===p.scope.documentRef&&ref.workspaceId===p.scope.workspaceId&&ref.viewportId===p.scope.viewportId,'输入类型或视口不符');args.set(p.id,target(arg));}
   const result=build(t.id,[...path,c.id],mapDest(c.next),args,new Map(t.outputs.map(o=>[o,target(outputOf(c.id,o))])));entered.set(c.id,result);resolving.delete(c.id);return result;
  }
  for(const s of local){expandedNodes+=1+s.modules.length;assert(expandedNodes<=5000,'展开超过节点上限');assert(steps.length<500,'展开超过 500 步');const row=structuredClone(s);row.id=mapped('step',s.id);
   if(owner)sourceMap[row.id]=[...path,owner,s.id];
   for(const m of row.modules){m.id=moduleId(m.id);if(m.after)m.after=moduleId(m.after);if(m.group)m.group=mapped('group',m.group);if(m.config.sourceModule)m.config.sourceModule=moduleId(String(m.config.sourceModule));m.targetIds=m.targetIds.map(target);}
   if('condition' in row.completion)row.completion.condition=mapCondition(row.completion.condition,moduleId);steps.push(row);
  }
  for(const s of slotsHere)slots.push({...s,id:target(s.id),stepId:mapped('step',s.stepId),moduleId:moduleId(s.moduleId)});
  const edges=d.flow!.transitions.filter(t=>localIds.has(t.fromStepId));if(template)assert(edges.some(t=>'end' in t.to&&t.to.end==='completed'),'模板缺少返回出口');
  for(const t of edges){assert(transitions.length<10000,'展开边超限');transitions.push({...t,id:mapped('edge',t.id),fromStepId:mapped('step',t.fromStepId),to:mapDest(t.to),...t.onExhausted?{onExhausted:mapDest(t.onExhausted)}:{},...t.detectorId?{detectorId:moduleId(t.detectorId)}:{},...t.guard?{guard:mapCondition(t.guard,moduleId)}:{}});}
  const entry=mapDest({stepId:template?.entry??d.flow!.entryStepId});for(const c of localCalls)assert(entered.has(c.id),'调用不可达或未连线');if(owner)active.delete(owner);return entry;
 }
 const entry=build(undefined,[],undefined,new Map(),new Map());assert('stepId' in entry&&used.size===templates.size,'入口或未调用的模板无效');
 return {...base,steps,flow:{...d.flow,entryStepId:entry.stepId,transitions},dynamicSlots:slots,metadata:{...base.metadata,graphSourceMap:sourceMap}};
}
