import {ModuleRegistry, TutorialError, type Completion, type Condition, type Fields, type Json,
  type ModuleSpec, type Step, type TargetKind, type TargetRef, type TutorialDocument} from './contracts';

import {acceptsSlot,checkSlots,checkProducers,slotPathDiagnostics} from './dynamicSlots';
import {parseStepWork} from './workFrames';
import {checkConditionShape,checkFlowShape,validateFlow} from './graphFlow';
function invalid(path: string, message: string): never {
  throw new TutorialError({code: 'invalid-document', path, message});
}
function object(value: unknown, path: string): Fields {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) invalid(path, '需要对象');
  return value as Fields;
}
function list(value: unknown, path: string): Json[] {
  if (!Array.isArray(value)) invalid(path, '需要数组');
  return value;
}
function id(value: unknown, path: string): string {
  if (typeof value !== 'string' || !value.trim()) invalid(path, '需要非空字符串');
  return value;
}
function strings(value: unknown, path: string) {
  return list(value === undefined ? [] : value, path).map((item,i) => id(item, path + '.' + i));
}
function choice<T extends string>(value: unknown, options: readonly T[], path: string): T {
  if (!options.includes(value as T)) invalid(path, '不支持的取值：' + String(value));
  return value as T;
}
function integer(value: unknown, path: string, min: number) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < min || value > 2147483647) invalid(path, '整数超出范围');
  return value;
}
function index<T extends {id: string}>(rows: T[], path: string) {
  const map = new Map<string,T>();
  for (const row of rows) {
    if (map.has(row.id)) invalid(path, '重复 ID：' + row.id);
    map.set(row.id,row);
  }
  return map;
}
function dependencies<T extends {id: string}>(map: Map<string,T>, edges: (row: T) => string[], path: string) {
  const done = new Set<string>(), active = new Set<string>();
  function visit(key: string) {
    if (done.has(key)) return;
    const row = map.get(key);
    if (!row || active.has(key) || active.size > 128) invalid(path, '引用缺失、过深或成环：' + key);
    active.add(key);
    for (const child of edges(row)) visit(child);
    active.delete(key);
    done.add(key);
  }
  for (const key of map.keys()) visit(key);
}
const kinds: TargetKind[] = ['point','edge','material-face','cp-region','paper','layer','region','ui','workspace','collection','image-region','mesh-face'];

// Check the wire representation before cloning. JSON.stringify alone would
// silently turn non-finite numbers into null and discard executable fields.
function checkJson(value: unknown, path: string, depth: number, budget: {nodes: number}) {
  if (++budget.nodes > 250000 || depth > 96) invalid(path, '教程结构过大或过深');
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return;
  if (typeof value !== 'object' || (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null)) invalid(path, '需要有限数值或 JSON 数据');
  for (const [key, child] of Object.entries(value)) {
    if(['__proto__','prototype','constructor'].includes(key))invalid(path+'.'+key,'保留键');
    checkJson(child, path + '.' + key, depth+1, budget);
  }
}
export function checkWireJson(value:unknown){checkJson(value,'pick',0,{nodes:0});}
import {validSemantic,compatibleUI} from './targets/semantic';
export function parseTarget(value: Json, i: number): TargetRef {
  const p='targets.'+i, t=object(value,p), kind=choice(t.kind,kinds,p+'.kind');
  const target: TargetRef = {id:id(t.id,p),kind,workspaceId:id(t.workspaceId,p+'.workspaceId'),documentRef:id(t.documentRef,p+'.documentRef'),
    viewportId:id(t.viewportId,p+'.viewportId'),locator:object(t.locator,p+'.locator')};
  if(kind==='ui'&&target.locator.locatorVersion!==undefined&&(!validSemantic(target.locator)||t.phase!=='main'||target.viewportId!==target.workspaceId+'-window'))invalid(p,'整窗语义定位版本、类型或作用域不受支持');
  for (const key of ['businessStepId','branchId','stateId'] as const) if (key in t) target[key]=id(t[key],p+'.'+key);
  if ('phase' in t) target.phase=choice(t.phase,['before','after','main'] as const,p);
  if('diagramStep' in t){
    if(typeof t.diagramStep!=='number'||!Number.isSafeInteger(t.diagramStep)||t.diagramStep<1||
      target.workspaceId!=='diagram'||target.phase!=='main'||target.viewportId!=='diagram-main'||
      target.businessStepId||target.branchId||target.stateId||
      !(kind==='region'||kind==='point'&&target.locator.drawingPoint==='model'))invalid(p,'折序步号仅用于主图模型点或区域，不能与固定步骤身份混用');
    target.diagramStep=t.diagramStep;
  }
  if ('geometryHint' in t) target.geometryHint=object(t.geometryHint,p);
  if (kind==='material-face' || kind==='cp-region') {
    const loc=target.locator;
    id(loc.materialId,p+'.locator.materialId');
    id(loc.outerSignature,p+'.locator.outerSignature');
    for (const field of ['holeSignatures','sourceIds']) {
      list(loc[field],p+'.locator.'+field).forEach(v=>id(v,p+'.locator.'+field));
    }
  }
  if (kind==='collection') {
    target.members=strings(t.members,p+'.members');
    if (!target.members.length) invalid(p,'集合为空');
  } else if ('members' in t || !Object.keys(target.locator).length) invalid(p,'目标定位信息无效');
  return target;
}
function completion(value: Json | undefined, detectors: Set<string>, p: string,graph:boolean): Completion {
  if (value === undefined) return {mode:'manual'};
  const rule=object(value,p);
  if (rule.mode==='manual') return {mode:'manual'};
  if (rule.mode==='timer') return {mode:'timer',durationMs:integer(rule.durationMs,p,1)};
  const mode=choice(rule.mode,['condition','hybrid'] as const,p);
  function parse(node: Json): Condition {
    const n=object(node,p);
    if ('comparison' in n)invalid(p,'线性 V2 不支持类型比较');
    if (n.op==='leaf') {
      const moduleId=id(n.moduleId,p);
      if (!detectors.has(moduleId)) invalid(p,'条件必须引用本步检测器：'+moduleId);
      return {op:'leaf',moduleId};
    }
    const op=choice(n.op,['all','any','sequence'] as const,p);
    const children=list(n.children,p).map(parse);
    if (!children.length) invalid(p,'条件组为空');
    return {op,children};
  }
  if(graph){checkConditionShape(rule.condition,p);return {mode,condition:rule.condition};}
  return {mode,condition:parse(rule.condition)};
}
export function assertLinear(value:object){
  for(const key of ['flow','subflows','dynamicSlots','dynamicTargets','edges','nodes','entryStepId'])if(Object.hasOwn(value,key))
    invalid(key,'线性 V2 无法执行图流程或动态目标');
}
export const tutorialByteLimit=8*1024*1024;
export function loadTutorial(input: unknown, registry: ModuleRegistry): TutorialDocument {
  checkJson(input,'$',0,{nodes:0});
  const doc=object(structuredClone(input),'$');
  const graph=doc.schemaVersion===3;
  if(graph){checkFlowShape(doc.flow);if(Object.keys(doc).some(k=>!['schemaVersion','id','title','description','assets','metadata','steps','targets','workspaceDependencies','flow','dynamicSlots'].includes(k)))invalid('$','未知的图文档字段');}
  else assertLinear(doc);
  if(new TextEncoder().encode(JSON.stringify(doc)).length>tutorialByteLimit)invalid('document','教程超过 8 MiB');
  if (!graph&&doc.schemaVersion!==2) invalid('schemaVersion','不支持此教程版本');
  const targets=list(doc.targets === undefined ? [] : doc.targets,'targets').map(parseTarget), targetMap=index(targets,'targets');
  const slots=doc.dynamicSlots??[];checkSlots(slots);const slotMap=new Map(slots.map(s=>[s.id,s]));if(graph&&targets.some(t=>t.id.startsWith('slot/')||t.id.startsWith('result/')))invalid('targets','固定目标不能占用结果身份');
  dependencies(targetMap,t=>t.members??[],'targets');
  function matches(t: TargetRef, row: {workspaceId: string; documentRef: string; viewportId: string}) {
    return t.workspaceId===row.workspaceId && t.documentRef===row.documentRef && t.viewportId===row.viewportId;
  }
  for (const t of targets) for (const member of t.members??[]) if (!matches(targetMap.get(member)!,t)) invalid(t.id,'集合成员上下文不一致');
  const steps: Step[]=list(doc.steps,'steps').map((value,i)=>{
    const p='steps.'+i, s=object(value,p), detectors=new Set<string>();
    const workspaceId=id(s.workspaceId,p), documentRef=id(s.documentRef,p), viewportId=id(s.viewportId,p);
    if(s.resetPractice!==undefined&&(s.resetPractice!==true||s.practice!=='isolated'||s.work!==undefined))invalid(p,'重置练习仅适用于未绑定操作帧的隔离步骤');
    if(graph&&Object.keys(s).some(k=>!['id','name','workspaceId','documentRef','viewportId','modules','allowSkip','desktopSurface','navigation','practice','completion','work','resetPractice'].includes(k)))invalid(p,'未知图步骤字段');
    const modules: ModuleSpec[]=list(s.modules,p+'.modules').map((raw,j)=>{
      const path=p+'.modules.'+j,m=object(raw,path),type=id(m.type,path),moduleId=id(m.id,path+'.id');
      if(graph&&Object.keys(m).some(k=>!['id','type','version','config','targetIds','lifecycle','after','delayMs','lifetime'].includes(k)))invalid(path,'未知图模块字段');
      const definition=lookup(type,path),version=integer(m.version,path+'.version',1);
      if (version!==definition.version) invalid(path,'模块版本不兼容');
      const rawConfig=object(m.config === undefined ? {} : m.config,path+'.config');
      const config={...definition.defaults?.(),...rawConfig};
      // Preserve the exact execution digest of existing lessons and saved releases.
      if(type==='core.diagramResult')for(const field of ['layerCount','requireStackTurn','requireTopLayer','foldedFaces'])if(!(field in rawConfig))delete config[field];
      if(type==='core.layerOrder'||type==='core.paperScope'||type==='core.stepAnimation'||type==='core.diagramResult'){
        if(workspaceId!=='diagram'||s.practice!=='isolated')invalid(path,'请使用折序绘图的隔离操作练习');
        if(type==='core.diagramResult'&&config.result==='drawn'&&viewportId!=='diagram-main')invalid(path,'画线结果检测需要折序主图视口');
      }
      if (definition.role==='detector') detectors.add(moduleId);
      if (m.targetIds!==undefined && rawConfig.targetIds!==undefined) invalid(path,'目标引用重复声明');
      const targetIds=strings(m.targetIds===undefined ? config.targetIds : m.targetIds,path+'.targetIds');
      if(targetIds.length<(definition.minTargets??0))invalid(path,'模块缺少必要目标');
      for (const key of targetIds) {
        const slot=slotMap.get(key);if(slot){if(!acceptsSlot(type)||!matches(slot as unknown as TargetRef,{workspaceId,documentRef,viewportId}))invalid(path,'动态槽的消费者或作用域不兼容');continue;}
        const target=targetMap.get(key);
        if (!target || !matches(target,{workspaceId,documentRef,viewportId})) invalid(path,'目标缺失或属于其他视图：'+key);
        if(!compatibleUI(type,target))invalid(path,'目标缺少此检测要求的真实业务能力');
        if(definition.targetKinds&&!definition.targetKinds.includes(target.kind))invalid(path,'模块不支持此类目标：'+key);
        const checkMember=(ref:TargetRef)=>{
          if(!compatibleUI(type,ref))invalid(path,'集合成员缺少真实业务能力');
          if(!definition.memberKinds?.includes(ref.kind))invalid(path,'模块不支持集合成员：'+ref.id);
          for(const member of ref.members??[])checkMember(targetMap.get(member)!);
        };
        if(definition.memberKinds)for(const member of target.members??[])checkMember(targetMap.get(member)!);
      }
      const lifecycle=m.lifecycle===undefined?{}:object(m.lifecycle,path+'.lifecycle');
      if ('lifecycle' in m && ('after' in m || 'delayMs' in m || 'lifetime' in m)) invalid(path,'生命周期重复声明');
      const start=choice(lifecycle.start??'onEnter',['onEnter','delay','afterModule'] as const,path);
      const end=choice(lifecycle.end??'onStepExit',['onStepExit','onTutorialExit'] as const,path);
      const after=start==='afterModule'?id(lifecycle.moduleId,path):m.after;
      if ('delayMs' in lifecycle && start!=='delay' || 'moduleId' in lifecycle && start!=='afterModule') invalid(path,'启动参数与模式不一致');
      const delayMs=integer(start==='delay'?lifecycle.delayMs:m.delayMs===undefined?0:m.delayMs,path+'.delayMs',0);
      const lifetime=m.lifetime===undefined?(end==='onTutorialExit'?'tutorial':'step'):choice(m.lifetime,['step','tutorial'] as const,path);
      if (lifetime==='tutorial' && definition.role!=='visual') invalid(path,'仅视觉模块可跨步');
      delete config.targetIds; // Canonical target references live on ModuleSpec.
      try { definition.validate(config);definition.validateBindings?.(config,targetIds.filter(id=>!slotMap.has(id)).map(id=>targetMap.get(id)!)); } catch(error) { invalid(path+'.config',String(error)); }
      return {id:moduleId,type,version,config,targetIds,lifetime,delayMs,
        ...(after!==undefined?{after:id(after,path+'.after')}:{})};
    });
    if (!modules.length) invalid(p,'步骤没有模块');
    const byId=index(modules,p);
    for(const m of modules)for(const [key,prop] of Object.entries(lookup(m.type,p).properties??{})){
      if(prop.reference==='detector'&&m.config[key]&&!detectors.has(String(m.config[key])))invalid(p,prop.label+'需要本步骤的检测模块');
    }
    dependencies(byId,m=>m.after?[m.after]:[],p);
    for (const m of modules) if (m.after && !detectors.has(m.after)) invalid(p,'启动依赖必须是检测器');
    if ('allowSkip' in s && typeof s.allowSkip!=='boolean') invalid(p,'allowSkip 需要布尔值');
    return {id:id(s.id,p),name:id(s.name,p),workspaceId,documentRef,viewportId,modules,allowSkip:s.allowSkip===true,
      ...(s.resetPractice===true?{resetPractice:true as const}:{}),
      ...(s.work===undefined?{}:{work:parseStepWork(s.work,workspaceId)}),
      ...(s.desktopSurface===undefined?{}:{desktopSurface:choice(s.desktopSurface,['independent-cp'] as const,p)}),
      ...(s.navigation===undefined?{}:{navigation:choice(s.navigation,['automatic','learner'] as const,p)}),
      practice:s.practice===undefined?'read-only':choice(s.practice,['read-only','isolated','current-document'],p),
      completion:completion(s.completion,detectors,p+'.completion',graph)};
  });
  function lookup(type:string,path:string) {try {return registry.get(type);}catch(error){return invalid(path,String(error));}}
  if (!steps.length) invalid('steps','教程没有步骤');
  index(steps,'steps'); index(steps.flatMap(s=>s.modules),'modules');
  const workspaceDependencies=list(doc.workspaceDependencies===undefined?[]:doc.workspaceDependencies,'workspaceDependencies').map(value=>{
    const d=object(value,'workspaceDependencies');
    return {workspaceId:id(d.workspaceId,'workspaceDependencies'),capabilities:strings(d.capabilities,'capabilities'),
      ...(d.documentRef!==undefined?{documentRef:id(d.documentRef,'documentRef')}:{})};
  });
  if(graph){checkFlowShape(doc.flow);const conditions=(c:Condition):number=>1+(c.op==='leaf'?0:c.children.reduce((n,k)=>n+conditions(k),0));
    const semantic=targets.length+slots.length+steps.reduce((n,s)=>n+1+s.modules.length+('condition' in s.completion?conditions(s.completion.condition):0),0)+doc.flow.transitions.reduce((n,t)=>n+(t.guard?conditions(t.guard):0),0);
    const wires=doc.flow.transitions.length+steps.reduce((n,s)=>n+s.modules.reduce((n,m)=>n+m.targetIds.length+(m.after?1:0),0),0)+targets.reduce((n,t)=>n+(t.members?.length??0),0);
    if(steps.length>500||semantic>5000||wires>10000)invalid('steps','图步骤、语义节点或连接数量超限');validateFlow(doc.flow,steps,registry);checkProducers(slots,steps,targets);const orphan=slotPathDiagnostics(doc.flow,steps,slots).find(p=>p.impossible);if(orphan)invalid(orphan.stepId,orphan.message);}
  return {...(graph?{schemaVersion:3 as const,flow:doc.flow as unknown as import('./graphFlow').GraphFlow,...slots.length?{dynamicSlots:slots}:{}}:{schemaVersion:2 as const}),id:id(doc.id,'id'),title:id(doc.title,'title'),targets,steps,workspaceDependencies,
    ...('description' in doc?{description: typeof doc.description==='string'?doc.description:invalid('description','需要文本')} : {}),
    ...('assets' in doc?{assets:list(doc.assets,'assets')}:{}),...('metadata' in doc?{metadata:object(doc.metadata,'metadata')}:{})};
}
