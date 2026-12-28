import type {Fields,Json} from '../contracts';
import {parseStepWork} from '../workFrames';
import {assertLinear,loadTutorial,parseTarget,tutorialByteLimit} from '../schema';
import {checkBudget,catalog,labels,type Draft} from './draft';
import {emptyPresentation,isAutomatic,validatePresentation} from './presentation';
import {checkSubflows} from './subflows';
import {checkSlots} from '../dynamicSlots';
import {checkConditionShape,checkFlowShape} from '../graphFlow';
const format='zhezhi-tutorial-draft';
export const fileLimit=tutorialByteLimit;
function requireField(ok:unknown,message:string):asserts ok{if(!ok)throw Error(message);}
function obj(v:unknown):asserts v is Fields{requireField(v&&typeof v==='object'&&!Array.isArray(v),'文件结构需要对象');}
function array(v:unknown):asserts v is Json[]{requireField(Array.isArray(v),'文件结构需要列表');}
function str(v:unknown):asserts v is string{requireField(typeof v==='string','字段需要文字');}
const reserved=new Set(['__proto__','prototype','constructor']);
function tree(v:Json,depth=0){obj(v);requireField(depth<32,'条件树过深');if(v.op==='leaf'){requireField(v.comparison===undefined,'V2 不支持条件比较');str(v.moduleId);}else{requireField(['all','any','sequence'].includes(String(v.op)),'条件运算符未知');array(v.children);v.children.forEach(n=>tree(n,depth+1));}}
function inspect(v:Json,depth:number,budget:{n:number}){
  requireField(++budget.n<=250000&&depth<=96,'文件超过结构限制');
  if(typeof v==='number')requireField(Number.isFinite(v),'需要有限数值');
  if(v&&typeof v==='object')for(const [k,c] of Object.entries(v)){requireField(!reserved.has(k),'文件包含保留键');inspect(c,depth+1,budget);}
}
export function decodeDraft(raw:string):Draft{
  requireField(raw.length<=fileLimit&&new TextEncoder().encode(raw).length<=fileLimit,'教程超过大小限制');
  const value:Json=JSON.parse(raw);inspect(value,0,{n:0});obj(value);if(value.version!==3&&value.schemaVersion!==3)assertLinear(value);
  if(value.format!==format){
    requireField(value.format===undefined,'未知文件格式');
    requireField(value.schemaVersion===2||value.schemaVersion===3,'不是受支持的 V2 教程或草稿');
    const {schemaVersion,...doc}=loadTutorial(value,catalog.registry);
    const draft={...doc,names:Object.fromEntries(doc.targets.map((t,i)=>[t.id,t.kind+' '+(i+1)])),steps:doc.steps.map(s=>({...s,enabled:true,modules:s.modules.map(m=>({...m,enabled:true,label:labels[m.type]}))}))};
    checkBudget(draft);return draft;
  }
  requireField(value.version===1||value.version===2||value.version===3,'未知草稿版本');
  const typed=value.version!==1&&value.identityScope==='typed';
  if(value.version!==1){
    requireField(Object.keys(value).every(k=>['format','version','draft','presentation','identityScope'].includes(k)),'未知作者文档字段');
    requireField(value.identityScope===undefined||typed,'未知 ID 作用域');
    validatePresentation(value.presentation);
  }
  const d=value.draft;obj(d);if(value.version===3){checkFlowShape(d.flow);checkSlots(d.dynamicSlots??[]);if(d.subflows!==undefined)checkSubflows(d.subflows);requireField(Object.keys(d).every(k=>['id','title','description','targets','names','steps','workspaceDependencies','assets','metadata','flow','dynamicSlots','subflows'].includes(k)),'未知图草稿字段');}else assertLinear(d);requireField(!['schemaVersion','version','format'].some(k=>Object.hasOwn(d,k)),'草稿载荷中存在冲突版本');requireField(!Object.hasOwn(d,'presentation'),'布局必须位于作者文档外层');str(d.title);obj(d.names);array(d.steps);array(d.targets);array(d.workspaceDependencies);
  for(const dep of d.workspaceDependencies){obj(dep);str(dep.workspaceId);array(dep.capabilities);dep.capabilities.forEach(str);if(dep.documentRef!==undefined)str(dep.documentRef);}
  const ids=new Set<string>();
  function unique(id:Json,kind:string){str(id);const key=typed?JSON.stringify([kind,id]):id;requireField(id.trim()&&!reserved.has(id)&&!ids.has(key),'定义 ID 为空、重复或保留');ids.add(key);}
  unique(d.id,'document');
  for(const [i,t] of d.targets.entries()){const ref=parseTarget(t,i);unique(ref.id,'target');str(d.names[ref.id]);}
  Object.values(d.names).forEach(str);
  for(const s of d.steps){obj(s);if(s.authorIssue!==undefined)requireField(typeof s.authorIssue==='string'&&s.authorIssue.length<=512,'待配置说明无效');unique(s.id,'step');[s.name,s.workspaceId,s.documentRef,s.viewportId].forEach(str);
    if(s.resetPractice!==undefined)requireField(s.resetPractice===true&&s.practice==='isolated'&&s.work===undefined,'重置练习仅适用于未绑定操作帧的隔离步骤');
    if(s.work!==undefined)parseStepWork(s.work,String(s.workspaceId));
    requireField(typeof s.enabled==='boolean'&&typeof s.allowSkip==='boolean'&&['read-only','isolated','current-document'].includes(String(s.practice)),'步骤配置无效');
    array(s.modules);for(const m of s.modules){obj(m);unique(m.id,'module');str(m.type);str(m.label);const def=catalog.registry.get(m.type);
      requireField(m.version===def.version&&typeof m.enabled==='boolean'&&['step','tutorial'].includes(String(m.lifetime))&&typeof m.delayMs==='number','不支持的模块版本或启动配置');
      if(m.group!==undefined)str(m.group);if(m.after!==undefined)str(m.after);obj(m.config);array(m.targetIds);m.targetIds.forEach(str);
      // Incomplete parameter values are editable. Only well-shaped point lists can be indexed by the form.
      for(const [key,p] of Object.entries(def.properties??{}))if(p.type==='points'&&m.config[key]!==undefined){const pts=m.config[key];array(pts);for(const xy of pts){array(xy);requireField(xy.length===2,'路径点需要两个坐标');}}
    }
    obj(s.completion);const c=s.completion;
    if(c.mode==='condition'||c.mode==='hybrid'){if(value.version===3)checkConditionShape(c.condition,'completion');else tree(c.condition);}else requireField(c.mode==='manual'||c.mode==='timer'&&typeof c.durationMs==='number','未知步骤完成方式');
    if(s.rememberedCondition!==undefined){if(value.version===3)checkConditionShape(s.rememberedCondition,'rememberedCondition');else tree(s.rememberedCondition);}
  }
  const draft=d as unknown as Draft;
  if(value.version!==1){
    const p=value.presentation;validatePresentation(p);
    if(!isAutomatic(p))draft.presentation=p;
  }
  checkBudget(draft);return draft;
}
export function encodeDraft(d:Draft){
  const {presentation=emptyPresentation(),...draft}=d;
  validatePresentation(presentation);
  const ids=[d.id,...d.steps.map(s=>s.id),...d.targets.map(t=>t.id),...d.steps.flatMap(s=>s.modules.map(m=>m.id))];
  const scope=new Set(ids).size===ids.length?{}:{identityScope:'typed'};
  const raw=JSON.stringify({format,version:d.flow?3:2,...scope,draft,presentation},(_key,value)=>{
    if(typeof value==='number'&&!Number.isFinite(value)||typeof value==='function'||typeof value==='symbol')throw Error('作者文档包含非 JSON 值');
    return value;
  },2);
  decodeDraft(raw);return raw;
}
