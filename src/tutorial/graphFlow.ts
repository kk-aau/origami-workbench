import {TutorialError,type Comparison,type Condition,type ModuleRegistry,type Step,type ValueDescriptor} from './contracts';

export type Trigger='completed'|'error'|'skipped';
export type Destination={stepId:string}|{end:'completed'|'exited'};
export interface Transition {
  id:string; fromStepId:string; to:Destination; trigger:Trigger; priority:number; guard?:Condition;
  errorCode?:'wrong-assignment'|'wrong-position'; detectorId?:string; maxTraversals?:number; onExhausted?:Destination;
}
export interface GraphFlow {entryStepId:string; transitions:Transition[]; maxTotalVisits:number}
export type Truth=boolean|'unknown';
export function invalidGraph(path:string,message:string,stepId?:string):never {
  throw new TutorialError({code:'invalid-graph',path,message,stepId});
}
function requireValue(test:unknown,path:string,message:string):asserts test {if(!test)invalidGraph(path,message);}
function record(v:unknown,fields:string[],path:string):asserts v is Record<string,unknown>{
  requireValue(v!==null&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).every(k=>fields.includes(k)),path,'字段不受支持');
}
const nonempty=(v:unknown):v is string=>typeof v==='string'&&!!v.trim()&&v.length<=512;
const integer=(v:unknown,min:number,max:number)=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=min&&v<=max;
function dest(v:unknown,p:string):asserts v is Destination{
  record(v,['stepId','end'],p);requireValue(Object.keys(v).length===1&&(nonempty(v.stepId)||v.end==='completed'||v.end==='exited'),p,'路由终点无效');
}
export function checkConditionShape(v:unknown,p:string,depth=1):asserts v is Condition{
  requireValue(depth<=16,p,'条件超过 16 层');record(v,['op','moduleId','comparison','children'],p);
  if(v.op==='leaf'){
    requireValue(nonempty(v.moduleId)&&!('children' in v),p,'检测器引用无效');
    if(v.comparison!==undefined){
      const c=v.comparison;record(c,['operator','value','upper','unit'],p);
      requireValue(['eq','ne','lt','lte','gt','gte','between','near'].includes(String(c.operator))&&(['boolean','string'].includes(typeof c.value)||Number.isFinite(c.value))&&(c.unit===undefined||typeof c.unit==='string'),p,'比较运算或值无效');
      requireValue(['between','near'].includes(String(c.operator))?Number.isFinite(c.upper):c.upper===undefined,p,'比较边界无效');
    }
  }else{
    requireValue(['not','all','any','sequence'].includes(String(v.op))&&Array.isArray(v.children)&&v.children.length>0&&v.children.length<=128&&!('comparison' in v)&&!('moduleId' in v),p,'条件组无效');
    requireValue(v.op!=='not'||v.children.length===1,p,'NOT 只接受一个状态条件');v.children.forEach((c,i)=>checkConditionShape(c,p+'.'+i,depth+1));
  }
}
export function checkComparison(c:Comparison,d:ValueDescriptor|undefined,p:string){
  requireValue(d&&d.unit===c.unit,p,'缺少兼容的读数或单位不同');
  if(d.type==='number'){
    requireValue(typeof c.value==='number'&&Number.isFinite(c.value),p,'需要有限数值');
    if(c.operator==='between')requireValue(c.upper!>=c.value,p,'区间上下界颠倒');
    if(c.operator==='near')requireValue(c.upper!>=0,p,'容差不能为负');
  }else requireValue((c.operator==='eq'||c.operator==='ne')&&(d.type==='boolean'?typeof c.value==='boolean':typeof c.value==='string'&&d.options?.includes(c.value)),p,'操作符或枚举选项与读数类型不符');
}
export function compareValue(c:Comparison,v:unknown):Truth{
  if(v===undefined||v===null||typeof v!==typeof c.value||typeof v==='number'&&!Number.isFinite(v))return 'unknown';
  if(c.operator==='eq')return v===c.value;if(c.operator==='ne')return v!==c.value;
  if(typeof v!=='number'||typeof c.value!=='number')return 'unknown';
  switch(c.operator){case 'lt':return v<c.value;case 'lte':return v<=c.value;case 'gt':return v>c.value;case 'gte':return v>=c.value;case 'between':return v>=c.value&&v<=c.upper!;case 'near':return Math.abs(v-c.value)<=c.upper!;}
}
export function checkCondition(c:Condition,step:Step,registry:ModuleRegistry,p:string,pure=false,guard=false){
  if(c.op==='leaf'){
    const m=step.modules.find(m=>m.id===c.moduleId),def=m&&registry.get(m.type);
    requireValue(m&&def?.role==='detector',p,'条件必须引用本步检测器');
    if(pure||c.comparison)requireValue(def.pureState?.(m.config),p,'需要可直接读取的纯状态，不能对尚未发生的事件取反或作比较');
    if(c.comparison)checkComparison(c.comparison,def.stateValue,p);
  }else{
    requireValue(c.op!=='sequence'||!pure&&!guard,p,'此处不能消费顺序条件');
    c.children.forEach((child,i)=>checkCondition(child,step,registry,p+'.'+i,pure||c.op==='not',guard));
  }
}
export function checkFlowShape(v:unknown):asserts v is GraphFlow{
  record(v,['entryStepId','maxTotalVisits','transitions'],'flow');
  requireValue(typeof v.entryStepId==='string'&&integer(v.maxTotalVisits,1,2000)&&Array.isArray(v.transitions)&&v.transitions.length<=10000,'flow','入口、访问预算或边数量无效');
  const ids=new Set();for(const [i,t] of v.transitions.entries()){
    const p='flow.transitions.'+i;record(t,['id','fromStepId','to','trigger','priority','guard','errorCode','detectorId','maxTraversals','onExhausted'],p);
    requireValue(nonempty(t.id)&&!ids.has(t.id)&&nonempty(t.fromStepId)&&integer(t.priority,0,10000),p,'边身份、源或优先级无效');ids.add(t.id);
    requireValue(['completed','error','skipped'].includes(String(t.trigger)),p,'未知路由原因');dest(t.to,p);
    if(t.guard!==undefined)checkConditionShape(t.guard,p+'.guard');
    if(t.trigger==='error')requireValue(nonempty(t.detectorId)&&['wrong-assignment','wrong-position'].includes(String(t.errorCode)),p,'错误出口需要具体业务错误及检测器');
    else requireValue(t.errorCode===undefined&&t.detectorId===undefined,p,'只有业务错误出口可绑定错误码');
    if(t.maxTraversals!==undefined)requireValue(integer(t.maxTraversals,1,20),p,'边预算必须为 1 至 20 次');
    if(t.onExhausted!==undefined){requireValue(t.maxTraversals!==undefined,p,'超限出口缺少预算');dest(t.onExhausted,p);requireValue(!('end' in t.onExhausted)||t.onExhausted.end!=='completed',p,'超限不能声明完成');}
  }
}
export function validateFlow(flow:GraphFlow,steps:Step[],registry:ModuleRegistry){
  checkFlowShape(flow);const byId=new Map(steps.map(s=>[s.id,s])),edges=new Map<string,Transition[]>(),adj=new Map<string,string[]>(),unbounded=new Map<string,string[]>();
  requireValue(byId.has(flow.entryStepId),'flow.entryStepId','图入口缺失');
  for(const s of steps){edges.set(s.id,[]);adj.set(s.id,[]);unbounded.set(s.id,[]);}
  for(const t of flow.transitions){
    const p='flow.transitions.'+t.id,s=byId.get(t.fromStepId);requireValue(s,p,'路由来源已删除或禁用');
    for(const [target,limited] of [[t.to,!!t.maxTraversals],[t.onExhausted,false]] as const)if(target&&'stepId' in target){
      requireValue(byId.has(target.stepId),p,'路由目的已删除或禁用');adj.get(s.id)!.push(target.stepId);if(!limited)unbounded.get(s.id)!.push(target.stepId);
    }
    if(t.trigger==='skipped')requireValue(s.allowSkip,p,'此步未允许跳过');
    if(t.trigger==='error')requireValue(s.modules.some(m=>m.id===t.detectorId&&m.type==='core.newCrease'),p,'错误来源必须是本步新增折痕检测器');
    if(t.guard)checkCondition(t.guard,s,registry,p+'.guard',false,true);edges.get(s.id)!.push(t);
  }
  const seen=new Set<string>(),visiting=new Set<string>();
  function visit(id:string,graph:Map<string,string[]>,cycles:boolean){
    if(cycles&&visiting.has(id))invalidGraph('flow','存在不消耗预算的循环',id);if(seen.has(id))return;
    seen.add(id);visiting.add(id);for(const next of graph.get(id)!)visit(next,graph,cycles);visiting.delete(id);
  }
  visit(flow.entryStepId,adj,false);
  requireValue(flow.transitions.some(t=>seen.has(t.fromStepId)&&t.trigger==='completed'&&'end' in t.to&&t.to.end==='completed'),'flow','需要至少一个通过正常完成可到达的终点');
  for(const s of steps){
    if(!seen.has(s.id))invalidGraph('flow','启用步骤不可达',s.id);
    const groups=new Map<string,Transition[]>();for(const t of edges.get(s.id)!){const k=JSON.stringify([t.trigger,t.detectorId,t.errorCode]);groups.set(k,[...groups.get(k)??[],t]);}
    const rows=edges.get(s.id)!;if(new Set(rows.map(t=>JSON.stringify([t.trigger,t.priority]))).size!==rows.length)invalidGraph('flow','同一触发原因的优先级重复',s.id);if(!rows.some(t=>t.trigger==='completed'&&!t.guard)||s.allowSkip&&!rows.some(t=>t.trigger==='skipped'&&!t.guard))invalidGraph('flow','缺少完成或跳过的默认出口',s.id);
    for(const ts of groups.values())if(ts.filter(t=>!t.guard).length>1||new Set(ts.map(t=>t.priority)).size!==ts.length)invalidGraph('flow','同一出口默认边或优先级重复',s.id);
    if('condition' in s.completion)checkCondition(s.completion.condition,s,registry,'completion.'+s.id);
  }
  seen.clear();for(const s of steps)visit(s.id,unbounded,true);
}
export function linearFlow(steps:readonly Pick<Step,'id'|'allowSkip'>[]):GraphFlow{
  return {entryStepId:steps[0]?.id??'',maxTotalVisits:500,transitions:steps.flatMap((s,i)=>{
    const to:Destination=steps[i+1]?{stepId:steps[i+1].id}:{end:'completed'};
    return (s.allowSkip?['completed','skipped'] as const:['completed'] as const).map(trigger=>({id:crypto.randomUUID(),fromStepId:s.id,to,trigger,priority:100}));
  })};
}
