import {confirmWorkbench} from '../../ui/decisions';
import {useState} from 'react';
import {catalog,type Draft,type DraftStep,type DraftModule,makeModule} from '../../tutorial/author/draft';
import {presetAvailable,presetInfo} from '../../tutorial/author/presets';
import {replaceDetector,moduleUses,move,insertPreset,presets,type Preset} from '../../tutorial/author/commands';
import {labels} from '../../tutorial/author/draft';
import {enumNames} from './Properties';
import {referenced} from '../../tutorial/author/graphChanges';
import {Conditions} from './Conditions';
import {editStructure,type StructureCommand} from '../../tutorial/author/structure';
type Props={d:Draft;s:DraftStep;m?:DraftModule;change:(f:(v:Draft)=>void)=>void;select:(id:string)=>void;module:(id:string)=>void;capabilities:ReadonlySet<string>;insert:(at:number)=>void};
export function FlowFields({d,s,m,change,select,module,capabilities,insert}:Props){
  const roles:Record<string,string>={visual:'视觉',guide:'引导',detector:'检测',feedback:'反馈',action:'工作区操作'};
  const [role,setRole]=useState('');
  const [visualTargets,setVisualTargets]=useState(true);
  const [completion,setCompletion]=useState<'keep'|'replace'|'all'>('keep');
  const [rule,setRule]=useState<'manual'|'all'|'any'|'sequence'>('manual'),[preset,setPreset]=useState<Preset>('观察区域'),[type,setType]=useState('core.highlight'),[search,setSearch]=useState('');
  const i=d.steps.indexOf(s),pos=m?s.modules.indexOf(m):-1;
  const update=(f:(v:DraftStep)=>void)=>change(v=>f(v.steps[i]));
  const structure=(cmd:StructureCommand)=>change(v=>{
    const focus=editStructure(v,cmd);if(focus.stepId!==undefined)select(focus.stepId);if(focus.moduleId)module(focus.moduleId);
  });
  const defs=[...catalog.definitions,...catalog.software].filter(x=>(!role||x.role===role)&&(labels[x.type]+x.type+x.role).toLowerCase().includes(search.toLowerCase()));
  const missing=(def:typeof defs[number])=>def.capabilities.filter(c=>!capabilities.has(c));
  const selected=defs.find(x=>x.type===type)??defs[0];
  return <>
    <label>步骤名称<input value={s.name} onChange={e=>update(v=>{v.name=e.target.value;})}/></label>
    <label>练习数据<select value={s.practice} onChange={e=>update(v=>{v.practice=e.target.value as DraftStep['practice'];if(v.practice!=='isolated')delete v.resetPractice;})}><option value="read-only">只读观察</option><option value="isolated">隔离操作练习</option>{s.practice==='current-document'&&<option value="current-document">原文档</option>}</select></label>
    {s.practice==='isolated'&&<label><input type="checkbox" disabled={!!s.work} checked={!!s.resetPractice} onChange={e=>update(v=>{if(e.target.checked)v.resetPractice=true;else delete v.resetPractice;})}/>进入本步时恢复随课初始快照{s.work?'（已绑定操作帧）':''}</label>}
    <details><summary>步骤操作</summary><div className="author-actions">
      {[-1,1].map(delta=><button key={delta} disabled={!d.steps[i+delta]} onClick={()=>structure({type:'move-step',stepId:s.id,delta})}>{delta<0?'上移步骤':'下移步骤'}</button>)}
      <label>移动到<select value={i} aria-label="移动到执行位置" onChange={e=>structure({type:'move-step',stepId:s.id,delta:Number(e.target.value)-i})}>{d.steps.map((st,index)=><option key={st.id} value={index}>{index+1} · {st.name}</option>)}</select></label>
      <button onClick={()=>insert(i+1)}>在此步后插入</button>
      <button onClick={()=>structure({type:'copy-step',stepId:s.id})}>复制步骤</button>
      <button onClick={()=>insert(i)}>在此步前插入</button>
      <button disabled={s.enabled&&referenced(d,s.id)} title={referenced(d,s.id)?'请先调整引用此步的路由、模板或动态槽':undefined} onClick={()=>update(v=>{v.enabled=!v.enabled;})}>{s.enabled?'禁用步骤':'启用步骤'}</button>
      <button onClick={async()=>{if(await confirmWorkbench('删除「'+s.name+'」及其 '+s.modules.length+' 个模块？目标仍保留在目标库。',{title:'删除步骤？',accept:'删除步骤',danger:true}))structure({type:'delete-step',stepId:s.id});}}>删除步骤</button>
      <button disabled={!m||pos<1} onClick={async()=>{if(await confirmWorkbench('将从「'+m!.label+'」起的 '+(s.modules.length-pos)+' 个模块移至新步骤，新步骤手动完成。',{title:'拆分步骤？',accept:'拆分'}))structure({type:'split',stepId:s.id,moduleId:m!.id});}}>从所选模块拆分</button>
      <label>合并后的条件<select aria-label="合并后的条件" value={rule} onChange={e=>setRule(e.target.value as typeof rule)}>{(['manual','all','any','sequence'] as const).map(k=><option key={k} value={k}>{enumNames[k]}</option>)}</select></label>
      <button disabled={!d.steps[i+1]} onClick={async()=>{if(await confirmWorkbench('与「'+d.steps[i+1].name+'」合并，原完成方式将改为「'+enumNames[rule]+'」。',{title:'合并步骤？',accept:'合并'}))structure({type:'merge',stepId:s.id,rule});}}>合并下一步</button>
      <label>允许学习者跳步<input type="checkbox" checked={s.allowSkip} onChange={e=>update(v=>{v.allowSkip=e.target.checked;})}/></label>
    </div></details>
    <fieldset><legend>并行模块</legend>
    <label>模块组合<select aria-label="模块组合" value={preset} onChange={e=>setPreset(e.target.value as Preset)}>{(Object.keys(presets) as Preset[]).map(p=><option key={p} disabled={!presetAvailable(p,s,capabilities)}>{p}</option>)}</select></label>
    <label><input type="checkbox" checked={visualTargets} onChange={e=>setVisualTargets(e.target.checked)}/>加入对象高亮和鼠标引导</label>
    <small>{presetInfo(preset).targets} · {presetInfo(preset).purpose} · {presets[preset].map(k=>labels['core.'+k]).join('、')}</small>
    {s.completion.mode!=='manual'&&<label>已有条件<select value={completion} onChange={e=>setCompletion(e.target.value as typeof completion)}><option value="keep">保留原完成条件</option><option value="all">与原条件同时满足</option><option value="replace">替换原完成条件</option></select></label>}
    <button disabled={!presetAvailable(preset,s,capabilities)} onClick={()=>update(v=>module(insertPreset(v,preset,completion,visualTargets)))}>添加组合</button>
    {m?.group&&<button onClick={()=>update(v=>{for(const item of v.modules)if(item.group===m.group)delete item.group;})}>拆开模块组</button>}
    {s.authorIssue&&<p role="alert">{s.authorIssue}<button onClick={async()=>{if(s.completion.mode==='manual'&&!await confirmWorkbench('这一步将作为手动观察。',{title:'清除待配置提示？',accept:'清除提示'}))return;update(v=>{delete v.authorIssue;});}}>确认已处理待配置项</button></p>}
    <label>模块分类<select aria-label="模块分类" value={role} onChange={e=>setRole(e.target.value)}><option value="">全部</option>{Object.entries(roles).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
    <label>查找模块<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <label>模块类型<select aria-label="模块类型" value={selected?.type??''} onChange={e=>setType(e.target.value)}>{defs.map(def=><option value={def.type} key={def.type} disabled={!!missing(def).length}>{labels[def.type]} · {roles[def.role]}{missing(def).length?'（视口缺少 '+missing(def).join('、')+'）':''}</option>)}</select></label>
    <button disabled={!selected||!!missing(selected).length} onClick={()=>update(v=>{const next=makeModule(selected!.type);if(next.type==='core.layerOrder'||next.type==='core.paperScope'||next.type==='core.diagramResult'||next.type==='core.stepAnimation')v.practice='isolated';v.modules.push(next);module(next.id);})}>添加模块</button>
    <div aria-label="本步模块" className="author-actions">{s.modules.map(row=><button data-author-module={row.id} key={row.id} aria-pressed={m===row} onClick={()=>module(row.id)}>{row.label}{row.enabled?'':'（停用）'}</button>)}</div>
    </fieldset>
    {m&&<details><summary>模块操作</summary><label>模块名称<input value={m.label} onChange={e=>update(v=>{v.modules[pos].label=e.target.value;})}/></label><div className="author-actions">
    <button disabled={!pos} onClick={()=>update(v=>move(v.modules,pos,-1))}>上移模块</button><button disabled={!s.modules[pos+1]} onClick={()=>update(v=>move(v.modules,pos,1))}>下移模块</button>
    <button onClick={()=>structure({type:'copy-module',stepId:s.id,moduleId:m.id})}>复制模块</button>
    <button onClick={()=>update(v=>{v.modules[pos].enabled=!m.enabled;})}>{m.enabled?'禁用模块':'启用模块'}</button>
    {moduleUses(s,m.id).length>0&&<label>替换对此模块的引用<select aria-label="替换对此模块的引用" value="" onChange={e=>{if(e.target.value)update(v=>replaceDetector(v,m.id,e.target.value));}}><option value="">选择替代检测器</option>{s.modules.filter(x=>x.id!==m.id&&x.enabled&&catalog.registry.get(x.type).role==='detector').map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>}
    <button disabled={!!moduleUses(s,m.id).length} title={moduleUses(s,m.id).join('、')} onClick={async()=>{if(await confirmWorkbench('删除「'+m.label+'」？',{title:'删除模块？',accept:'删除模块',danger:true}))structure({type:'delete-module',stepId:s.id,moduleId:m.id});}}>删除模块</button>
    </div></details>}
    <details><summary>步骤完成与条件</summary><Conditions graph={!!d.flow} step={s} change={update}/></details>
  </>;
}
