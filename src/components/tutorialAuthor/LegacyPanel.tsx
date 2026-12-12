import {useEffect,useRef,useState} from 'react';
import {DIAGRAM_LESSONS} from '../../app/diagramLearning';
import {commitLegacy,planLegacy,legacySource,designKey,legacyProgressKey} from '../../tutorial/library/legacy';
import {limitedJSON,packageLimit,originalText} from '../../tutorial/library/portable';
import type {Repository} from '../../tutorial/library/repository';
export function LegacyPanel({repo,committed,close,openLegacy}:{openLegacy?:()=>Promise<unknown>;repo:Repository;committed:(id:string)=>Promise<void>;close:()=>void}){
 const [rows,setRows]=useState<{title:string;raw:string;duplicate:boolean}[]>([]),[plan,setPlan]=useState<Awaited<ReturnType<typeof planLegacy>>>(),[error,say]=useState(''),[busy,setBusy]=useState(false);
 const sources=useRef<{definitions:string|null;progress:string|null}>({definitions:null,progress:null}),file=useRef<HTMLInputElement>(null);
 useEffect(()=>{let live=true;(async()=>{const [definitions,progress]=await Promise.all([legacySource(designKey),legacySource(legacyProgressKey)]);if(!live)return;sources.current={definitions,progress};if(!definitions)return;
   let values;try{values=limitedJSON(definitions,packageLimit);if(!Array.isArray(values))throw Error();}catch{setRows([{title:'损坏的旧目录',raw:definitions,duplicate:true}]);return;}
   const ids=values.map(x=>x?.id);setRows(values.map((x,i)=>({title:String(x?.title??'损坏记录 '+(i+1)),raw:JSON.stringify(x),duplicate:ids.indexOf(x?.id)!==ids.lastIndexOf(x?.id)})));
 })().catch(e=>{if(live)say(String(e));});return ()=>{live=false;};},[repo]);
 async function preview(raw:string,duplicate=false){setBusy(true);try{const next=await planLegacy(raw);if(duplicate)next.problem='源编号重复或目录损坏，请保留原文并在 V1 核对';
   const others=await repo.list();if(others.some(e=>{if(!e.origin||e.origin===next.origin)return false;try{const [id,rev]=JSON.parse(e.origin);return id===next.sourceId&&rev===next.revision;}catch{return false;}}))next.problem='同一来源修订有不同内容，请核对原始版本';
   setPlan(next);say(others.some(e=>e.origin===next.origin)?'已迁移，再次确认会打开已有记录':'');
 }catch(err){say(String(err));}finally{setBusy(false);}}
 return <fieldset disabled={busy}><legend>旧版方案与进度</legend><p>内置课保留在 V1。迁移只创建库副本，旧学习进度可在原课继续。</p><p>{DIAGRAM_LESSONS.filter(l=>!l.withdrawn).map(l=>l.title).join('、')}</p>
 <button onClick={()=>{if(openLegacy){void openLegacy().then(close).catch(e=>say(String(e)));return;}if(!window.dispatchEvent(new Event('tutorial-open-v1',{cancelable:true})))close();else say('请先打开折序工作区');}}>前往 V1 课程</button><button onClick={()=>file.current?.click()}>选择旧教学文件</button>
 <input type="file" hidden aria-label="旧教学文件" accept=".json" ref={file} onChange={ev=>{const f=ev.target.files?.[0];ev.target.value='';if(f){if(f.size>packageLimit)say('文件超过 48 MiB，请保留原文件');else void originalText(f).then(raw=>preview(raw)).catch(err=>say(String(err)));}}}/>
 {rows.map((x,i)=><button key={i} onClick={()=>void preview(x.raw,x.duplicate)}>预览迁移 · {x.title}</button>)}
 {plan&&<section aria-label="迁移预览"><h4>{plan.d.title} · 修订 {plan.revision}</h4><p>{plan.problem||'可保存为独立 V2 正式教程'}</p><ol>{plan.rows.map(row=><li key={row.id}>{row.title} · {row.rule} · {row.status}</li>)}</ol>
 <button onClick={()=>{setPlan(undefined);say('已取消迁移');}}>取消迁移</button><button onClick={async()=>{setBusy(true);try{const result=await commitLegacy(repo,plan,sources.current);await committed(result.id);setPlan(undefined);say(result.compatibility?'已保留兼容记录及原文':'已另存 V2 正式教程');}catch(err){say(String(err));}finally{setBusy(false);}}}>确认另存到教程库</button></section>}
 {error&&<p role="status">{error}</p>}</fieldset>;
}
