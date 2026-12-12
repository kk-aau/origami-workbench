import {viewName} from './viewNames';
import {useState} from 'react';
import type {TargetRef} from '../../tutorial/contracts';
import {resolveTargetTree} from '../../tutorial/targets/adapter';
import {removeTarget,targetUses} from '../../tutorial/author/commands';
import {sameView,type View,type Draft} from '../../tutorial/author/draft';
import type {AuthorSurface} from './surfaces';
export function targetStatus(d:Draft,t:TargetRef,s?:AuthorSurface){
  const port=s?.get();if(!port||!s||!sameView(t,s.view))return '等待对应文档及视口';
  try{const r=resolveTargetTree(port.adapter,t,new Map(d.targets.map(t=>[t.id,t])));return r.status==='resolved'?'可用':r.status+' · '+r.reason;}catch(e){return String(e);}
}
export default function TargetLibrary({d,s,change,rebind,preview,connected,add,picking=false}:{picking?:boolean;add?:()=>void;d:Draft;s?:AuthorSurface;connected?:View;change:(f:(v:Draft)=>void)=>void;rebind:(id:string)=>void;preview:(id:string)=>void}){
  const [filter,setFilter]=useState('');
  const groups=new Map<string,TargetRef[]>();
  for(const t of d.targets.filter(t=>(d.names[t.id]+t.kind+t.viewportId+viewName(t.workspaceId,t.viewportId)).includes(filter))){
    const key=JSON.stringify([t.workspaceId,t.documentRef,t.viewportId]),rows=groups.get(key)??[];rows.push(t);groups.set(key,rows);
  }
  return <section aria-label="统一目标库"><h3>目标库 · {d.targets.length}</h3>{add&&<button disabled={picking||!connected} onClick={add}>在工作台拾取新目标</button>}<label>查找目标<input value={filter} onChange={e=>setFilter(e.target.value)}/></label>
    {d.dynamicSlots?.filter(t=>(t.name+'动态').includes(filter)).map(t=>{const used=d.steps.flatMap(s=>s.modules.filter(m=>m.targetIds.includes(t.id)).map(m=>s.name+' / '+m.label));for(const template of d.subflows?.templates??[])if(template.outputs.includes(t.id)||template.inputs.some(i=>i.id===t.id))used.push('子流程 '+template.name);for(const call of d.subflows?.calls??[])if(Object.values(call.bindings).includes(t.id))used.push('调用 '+call.id);return <fieldset key={t.id}><legend>动态 · {t.name}</legend><label>结果槽名称<input value={t.name} onChange={e=>change(v=>{v.dynamicSlots!.find(x=>x.id===t.id)!.name=e.target.value;})}/></label><label>结果来源<select value={t.moduleId} onChange={e=>change(v=>{const step=v.steps.find(st=>st.modules.some(m=>m.id===e.target.value));if(!step||!sameView(t,step))throw Error('动态结果来源视口不符');const slot=v.dynamicSlots!.find(x=>x.id===t.id)!;slot.moduleId=e.target.value;slot.stepId=step.id;})}>{d.steps.filter(s=>sameView(t,s)).flatMap(s=>s.modules.filter(m=>m.type==='core.newCrease').map(m=><option key={m.id} value={m.id}>{s.name} / {m.label}</option>))}</select></label><small>由 {d.steps.find(s=>s.id===t.stepId)?.name} 实际提交后产生 · 编辑时尚未产生 · {used.length} 处引用</small><p>{used.join('、')}</p><button disabled={!!used.length} onClick={()=>change(v=>{v.dynamicSlots=v.dynamicSlots?.filter(x=>x.id!==t.id);})}>删除结果槽</button></fieldset>;})}
    {[...groups].map(([key,refs])=><section key={key}><h4>{viewName(refs[0].workspaceId,refs[0].viewportId)} · 工程 {1+[...new Set(d.targets.map(t=>t.documentRef))].indexOf(refs[0].documentRef)}</h4>{refs.map(t=>{const uses=targetUses(d,t.id),inScope=connected&&sameView(t,connected),status=inScope?'可在工作台验证':targetStatus(d,t,s);return <fieldset key={t.id}><legend>{d.names[t.id]}</legend>
      <label>目标名称<input value={d.names[t.id]} onChange={e=>change(v=>{v.names[t.id]=e.target.value;})}/></label>
      <small>{t.kind} · {status} · {uses.length} 处引用</small><p>{uses.join('、')}</p><div className="author-actions">
      <button disabled={picking||!inScope&&status!=='可用'} onClick={()=>preview(t.id)}>预览目标</button><button disabled={picking||!inScope&&(!s||!sameView(t,s.view))} onClick={()=>rebind(t.id)}>重绑目标</button>
      <button disabled={!!uses.length} title={uses.join('、')} onClick={()=>change(v=>{removeTarget(v,t.id);})}>删除目标</button></div></fieldset>;})}<details><summary>工程及视口标识</summary><code>{refs[0].documentRef} / {refs[0].viewportId}</code></details></section>)}
    <button onClick={()=>change(v=>{let removed;do{removed=v.targets.filter(t=>!targetUses(v,t.id).length);const ids=new Set(removed.map(t=>t.id));v.targets=v.targets.filter(t=>!ids.has(t.id));for(const id of ids)delete v.names[id];}while(removed.length);})}>清理未引用目标</button>
  </section>;
}
