import {coordinatesFrom} from './resultCoordinates';
import type {TargetRef} from '../contracts';
import {conditionIds,mapCondition} from './conditions';
export {conditionIds,mapCondition};
import {catalog,makeModule,sameView,type Draft,type DraftStep,type DraftModule,type Picked} from './draft';
export {insertPreset,presets,type Preset} from './presets';
export function move<T>(rows:T[],index:number,delta:number){
  if(index<0||index+delta<0||index+delta>=rows.length)return;
  const [row]=rows.splice(index,1);rows.splice(index+delta,0,row);
}
export function copyStep(source:DraftStep){
  const s=structuredClone(source),ids=new Map(s.modules.map(m=>[m.id,crypto.randomUUID() as string]));
  const remap=(id:string)=>ids.get(id)??id,groups=new Map<string,string>();
  s.id=crypto.randomUUID();s.name+=' 副本';
  for(const m of s.modules){
    m.id=remap(m.id);if(m.after)m.after=remap(m.after);
    if(m.group){if(!groups.has(m.group))groups.set(m.group,crypto.randomUUID());m.group=groups.get(m.group);}
    for(const [key,p] of Object.entries(catalog.registry.get(m.type).properties??{}))if(p.reference==='detector'&&typeof m.config[key]==='string')m.config[key]=remap(m.config[key]);
  }
  if('condition'in s.completion)s.completion.condition=mapCondition(s.completion.condition,remap);
  if(s.rememberedCondition)s.rememberedCondition=mapCondition(s.rememberedCondition,remap);
  return s;
}
const usesModule=(m:DraftModule,id:string)=>m.after===id||Object.entries(catalog.registry.get(m.type).properties??{}).some(([key,p])=>p.reference==='detector'&&m.config[key]===id);
export function moduleUses(s:DraftStep,id:string){
  const uses=s.modules.filter(m=>usesModule(m,id)).map(m=>m.label);
  if('condition'in s.completion&&conditionIds(s.completion.condition).includes(id))uses.unshift('本步完成条件');
  if(s.rememberedCondition&&conditionIds(s.rememberedCondition).includes(id))uses.push('暂存完成条件');
  return uses;
}
export function replaceDetector(s:DraftStep,old:string,id:string){
  if(!s.modules.some(m=>m.id===id&&m.enabled&&catalog.registry.get(m.type).role==='detector')||id===old)throw Error('请选择本步另一个已启用的检测器');
  const byId=new Map(s.modules.map(m=>[m.id,m]));
  const visited=new Set<string>();let cursor:string|undefined=id;
  while(cursor){if(cursor===old||visited.has(cursor))throw Error('替换会引入循环依赖，请先调整启动方式');visited.add(cursor);cursor=byId.get(cursor)?.after;}
  const remap=(key:string)=>key===old?id:key;
  for(const m of s.modules){if(m.after===old)m.after=id;
    for(const [k,p] of Object.entries(catalog.registry.get(m.type).properties??{}))if(p.reference==='detector'&&m.config[k]===old)m.config[k]=id;
  }
  if('condition'in s.completion)s.completion.condition=mapCondition(s.completion.condition,remap);
  if(s.rememberedCondition)s.rememberedCondition=mapCondition(s.rememberedCondition,remap);
}
export function splitStep(d:Draft,id:string,start:string){
  const index=d.steps.findIndex(s=>s.id===id),s=d.steps[index],cut=s.modules.findIndex(m=>m.id===start);
  if(s.modules.some(m=>m.lifetime==='tutorial'))throw Error('跨步视觉租约须先改为本步结束再拆分');
  if(cut<=0)throw Error('请选择第二个或后面的模块作为新步骤起点');
  const right=s.modules.slice(cut),left=s.modules.slice(0,cut);
  if(right.some(m=>moduleUses(s,m.id).some(label=>label==='本步完成条件'||label==='暂存完成条件')||left.some(l=>usesModule(l,m.id)||usesModule(m,l.id))))throw Error('拆分将切断完成条件或模块依赖，请先调整引用');
  const next={...s,id:crypto.randomUUID(),name:s.name+'（续）',modules:right,completion:{mode:'manual' as const},rememberedCondition:undefined};
  s.modules=left;d.steps.splice(index+1,0,next);
}
export function mergeNext(d:Draft,id:string,rule:'manual'|'all'|'any'|'sequence'){
  const i=d.steps.findIndex(s=>s.id===id),a=d.steps[i],b=d.steps[i+1];
  if(!a||!b||!sameView(a,b)||a.enabled!==b.enabled||a.practice!==b.practice)throw Error('仅可合并同文档、视口、练习方式及启用状态的相邻步骤');
  if([...a.modules,...b.modules].some(m=>m.lifetime==='tutorial'))throw Error('跨步视觉租约须先改为本步结束再合并');
  if(a.navigation!==b.navigation||a.desktopSurface!==b.desktopSurface)throw Error('不同导航或窗口策略的步骤无法合并');
  if(b.rememberedCondition&&a.rememberedCondition)throw Error('两个暂存条件无法无损合并，请先处理');
  if(rule==='manual')a.completion={mode:'manual'};
  else{
    if(!('condition'in a.completion)||!('condition'in b.completion))throw Error('两步均需有条件树，或明确选择手动完成');
    a.completion={mode:'condition',condition:{op:rule,children:[a.completion.condition,b.completion.condition]}};
  }
  if(!a.rememberedCondition&&b.rememberedCondition)a.rememberedCondition=b.rememberedCondition;
  a.modules.push(...b.modules);d.steps.splice(i+1,1);
}
export function duplicateModule(s:DraftStep,id:string){
  const i=s.modules.findIndex(m=>m.id===id);if(i<0)throw Error('模块不存在');
  const next=structuredClone(s.modules[i]);next.id=crypto.randomUUID();next.label+=' 副本';s.modules.splice(i+1,0,next);
  return next.id;
}
export function removeModule(s:DraftStep,id:string){
  if(moduleUses(s,id).length)throw Error('模块仍被引用，请先重绑检测器或明确修改条件');
  const i=s.modules.findIndex(m=>m.id===id);if(i<0)throw Error('模块不存在');s.modules.splice(i,1);
}
export function removeTarget(d:Draft,id:string){
  if(targetUses(d,id).length)throw Error('目标仍被引用，请先重绑引用');
  d.targets=d.targets.filter(t=>t.id!==id);delete d.names[id];
}
export function targetUses(d:Draft,id:string){
  return [...(d.subflows?.calls.filter(c=>Object.values(c.bindings).includes(id)).map(c=>'子流程调用 '+c.id)??[]),...(d.subflows?.templates.filter(t=>t.inputs.some(p=>p.id===id)).map(t=>'模板 '+t.name)??[]),...d.steps.flatMap(s=>s.modules.filter(m=>m.targetIds.includes(id)).map(m=>s.name+' / '+m.label)),...d.targets.filter(t=>t.members?.includes(id)).map(t=>'集合 '+d.names[t.id])];
}
import {compatibleUI} from '../targets/semantic';
export function accepts(m:DraftModule,t:TargetRef){const def=catalog.registry.get(m.type);return compatibleUI(m.type,t)&&(!def.targetKinds||def.targetKinds.includes(t.kind));}
// Path stops are local to the guide. Never add them to the grouped click or stroke detector.
export function bindGuideStop(d:Draft,stepId:string,moduleId:string,rows:Picked[],selected:string,replace?:number){
  const m=d.steps.find(s=>s.id===stepId)?.modules.find(m=>m.id===moduleId);
  if(!m||m.type!=='core.mouseGuide'||!m.targetIds.length)throw Error('请先为鼠标引导选定终点');
  const index=replace??m.targetIds.length-1;
  if(!Number.isInteger(index)||index<0||index>=m.targetIds.length)throw Error('路径已变化，请重新选择');
  const before=m.targetIds.length;
  bindRows(d,stepId,moduleId,rows,selected,false);
  if(m.targetIds.length===before)throw Error('该目标已在路径中，可直接调整顺序');
  const added=m.targetIds.pop()!;
  m.targetIds.splice(index,replace===undefined?0:1,added);
}
export function diagramStepTarget(t:TargetRef,step:number):TargetRef{
  if(!Number.isSafeInteger(step)||step<1)throw Error('折序步号须为正整数');
  if(t.workspaceId!=='diagram'||t.viewportId!=='diagram-main'||t.phase!=='main')throw Error('仅支持折序主图');
  let locator=t.locator;
  if(t.kind==='point'){
    const point=coordinatesFrom(t,'side');
    if(!point)throw Error('缺少模型坐标，请重新拾取主图点');
    locator={drawingPoint:'model',x:point.x,y:point.y};
  }else if(t.kind!=='region'||!['rectangle','circle','polygon'].includes(String(locator.shape)))throw Error('请选择主图点或圈选区域');
  const {id,kind,workspaceId,viewportId,phase,documentRef}=t;
  return {id,kind,workspaceId,viewportId,phase,documentRef,locator,diagramStep:step};
}
export function setDiagramStep(d:Draft,stepId:string,id:string,step:number){
  const ref=d.targets.find(t=>t.id===id);
  if(!ref)throw Error('未找到目标');
  bindRows(d,stepId,'',[{ref,name:d.names[id]}],id,false,id,false,step);
}
export function bindRows(d:Draft,stepId:string,moduleId:string,rows:Picked[],selected:string,shared:boolean,rebind?:string,library=false,diagramStep?:number){
  if(!rebind&&rows.length===1&&rows[0].ref.locator.locatorVersion===2){
    const ref=rows[0].ref;const existing=d.targets.find(t=>t.kind===ref.kind&&sameView(t,ref)&&t.phase===ref.phase&&
      ['locatorVersion','windowRole','role','anchor','itemKey'].every(key=>ref.locator[key]===t.locator[key]));
    if(existing){rows=[{ref:existing,name:d.names[existing.id]}];selected=existing.id;}
  }
  const hit=rows.find(r=>r.ref.id===selected);if(!hit)throw Error('未取得目标');
  const s=d.steps.find(s=>s.id===stepId),m=s?.modules.find(m=>m.id===moduleId);
  if(!s||!sameView(s,hit.ref))throw Error('目标上下文已改变');
  if(rebind){
    const old=d.targets.find(t=>t.id===rebind);if(!old||old.kind!==hit.ref.kind||!sameView(old,hit.ref)||old.phase!==hit.ref.phase||
      (diagramStep===undefined&&old.diagramStep===undefined&&(hit.ref.diagramStep!==undefined||old.stateId!==hit.ref.stateId||old.businessStepId!==hit.ref.businessStepId||old.branchId!==hit.ref.branchId)))throw Error('重绑须保持目标类型、文档、折序状态及视口');
    const step=diagramStep??old.diagramStep;
    const next=step===undefined?hit.ref:diagramStepTarget(hit.ref,step);
    const usesTarget=(id:string,seen=new Set<string>()):boolean=>{
      if(id===old.id)return true;if(seen.has(id))return false;seen.add(id);
      return d.targets.find(t=>t.id===id)?.members?.some(child=>usesTarget(child,seen))??false;
    };
    if(d.steps.some(st=>st.modules.some(mod=>mod.targetIds.some(id=>usesTarget(id))&&!compatibleUI(mod.type,next))))throw Error('重绑后的目标缺少引用模块需要的业务能力');
    d.targets[d.targets.indexOf(old)]={...next,id:old.id};
  }else if(!library&&(!m||!accepts(m,hit.ref)))throw Error('当前模块不支持此目标类型');
  for(const row of rows){if(rebind&&row===hit)continue;const prior=d.targets.find(t=>t.id===row.ref.id);if(prior){if(JSON.stringify(prior)!==JSON.stringify(row.ref))throw Error('目标标识已被另一目标占用');continue;}d.targets.push(row.ref);d.names[row.ref.id]=row.name;}
  if(m&&!rebind&&!library)for(const mod of s.modules){
    if(mod!==m&&!(shared&&m.group&&m.group===mod.group&&accepts(mod,hit.ref)&&!['core.feedback','core.confirm'].includes(mod.type)))continue;
    mod.targetIds=[...new Set([...mod.targetIds,selected])];
  }
}
