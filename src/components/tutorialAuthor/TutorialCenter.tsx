import {confirmWorkbench} from '../../ui/decisions';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {blank,type Draft} from '../../tutorial/author/draft';
import {decodeDraft,fileLimit,encodeDraft} from '../../tutorial/author/storage';
import {Repository,type Entry,type Release} from '../../tutorial/library/repository';
import {limitedJSON,originalText} from '../../tutorial/library/portable';
import {progressKey,practiceId,parseProgress,type Progress} from '../../tutorial/library/learning';
import {builtins,builtinEntry} from '../../tutorial/library/builtins';
import {LegacyPanel} from './LegacyPanel';
import {saveDownload} from '../../app/api';
import {isAuthor,native} from '../../tutorial/author/channel';
export async function saveText(text:string,name:string){
 if(isAuthor())return await native('export',{name:name.replace(/[<>:"/\\|?*]/g,'_'),text})?'已写入文件':'已取消保存';
 const res=await saveDownload(new Blob([text],{type:'application/json'}),name.replace(/[<>:"/\\|?*]/g,'_'));
 return res.status==='browser'?'已发起文件下载':res.status==='cancelled'?'已取消保存':'已写入文件';
}
type Props={openLegacy?:()=>Promise<unknown>;repo:Repository;edit:(entry:Entry,d:Draft)=>void;close:()=>void;learn:(e:Entry,r:Release,resume:boolean)=>void;renderRelease?:(e:Entry,r:Release)=>ReactNode;extra?:ReactNode};
export function TutorialCenter({repo,edit,close,learn,renderRelease,extra,openLegacy}:Props){
 const [rows,setRows]=useState<Entry[]>([]),[query,search]=useState(''),[category,filter]=useState('active'),[area,setArea]=useState(''),[order,sort]=useState('recent');
 const [selected,select]=useState(''),[notice,say]=useState(''),[busy,setBusy]=useState(false),[damaged,setDamaged]=useState(false),[tags,setTags]=useState(''),[title,setTitle]=useState('');
 const [legacy,showLegacy]=useState(false);
 const file=useRef<HTMLInputElement>(null),lock=useRef(false);
 async function reload(){try{setRows(await repo.list());setDamaged(false);}catch(e){setDamaged(true);throw e;}}
 useEffect(()=>{void reload().catch(e=>say(String(e)));},[repo]);
 async function doIt(fn:()=>Promise<unknown>){if(lock.current)return;lock.current=true;setBusy(true);try{say('');await fn();await reload();}catch(e){say(String(e));}finally{lock.current=false;setBusy(false);}}
 const shown=rows.filter(e=>(category==='all'||(category==='archive'?e.archived:!e.archived))&&(category!=='released'||!!e.releases.length)&&(!area||e.workspaces.includes(area))&&(e.title+' '+e.tags.join(' ')).toLowerCase().includes(query.toLowerCase())).sort((a,b)=>order==='title'?a.title.localeCompare(b.title):b.updated.localeCompare(a.updated));
 const e=rows.find(r=>r.id===selected);
 useEffect(()=>{setTitle(e?.title??'');setTags(e?.tags.join('，')??'');},[e?.id,e?.rev]);
 return <section className="tutorial-center tutorial-author-panel" data-tutorial-author-input="" role="dialog" aria-label="教学中心">
 <header><strong>本地教程管理</strong><button onClick={close}>关闭中心</button></header>
 <fieldset disabled={busy}><div className="author-actions"><button onClick={()=>void doIt(async()=>{const d=blank();edit(await repo.save(d),d);})}>新建库草稿</button><button onClick={()=>file.current?.click()}>导入教程文件</button><button onClick={()=>void doIt(reload)}>刷新列表</button><button onClick={()=>showLegacy(!legacy)}>旧版教程</button></div>
 <input ref={file} hidden aria-label="导入库文件" type="file" accept=".json" onChange={ev=>{const f=ev.target.files?.[0];ev.target.value='';if(f)void doIt(async()=>{if(f.size>fileLimit)throw Error('教程定义超过 8 MiB，请保留原文件');const raw=await originalText(f);let d:Draft;
 let format;try{format=JSON.parse(raw.replace(/^\uFEFF/,''))?.format;}catch{/* keep damaged source below */}
 if(format==='zhezhi-tutorial-package'||format==='zhezhi-tutorial-backup')throw Error('作者入口支持单个教程定义或草稿。原文件仍可保留。');
 
 try{limitedJSON(raw,fileLimit);d=decodeDraft(raw.replace(/^\uFEFF/,''));}catch(err){const hash=await repo.put(raw);d=blank();d.title=f.name;select((await repo.save(d,undefined,{raw:hash,compatibility:'只读原文 · '+String(err)})).id);say('已保留原文，可导出检查');return;}
 const source=await repo.put(raw);d.id=crypto.randomUUID();select((await repo.save(d,undefined,{raw:source})).id);say('已作为独立草稿导入。裸文件不包含依赖工程，请定位原文档或重绑后再保存正式版本');});}}/>
 <details><summary>内置教程的作者副本</summary>{builtins.map(g=><button key={g.id} onClick={()=>void doIt(async()=>{const source=await builtinEntry(repo,g);const d=await repo.draft(source.e);d.id=crypto.randomUUID();d.title+=' 副本';const e=await repo.save(d);select(e.id);say('已另存本地草稿，请在对应案例工程核对或重绑目标');})}>复制《{g.title}》</button>)}</details>
 {legacy&&<LegacyPanel openLegacy={openLegacy} repo={repo} committed={async id=>{await reload();select(id);}} close={close}/>}
 <label>搜索名称或标签<input value={query} onChange={ev=>search(ev.target.value)}/></label><div className="author-actions">
 <select aria-label="教程状态" value={category} onChange={ev=>filter(ev.target.value)}>{[['active','我的教程'],['released','正式教程'],['archive','已归档'],['all','全部']].map(([k,v])=><option key={k} value={k}>{v}</option>)}</select>
 <select aria-label="教程工作区" value={area} onChange={ev=>setArea(ev.target.value)}><option value="">所有工作区</option><option value="diagram">折序</option><option value="edit">折痕编辑</option></select><select aria-label="排序" value={order} onChange={ev=>sort(ev.target.value)}><option value="recent">最近修改</option><option value="title">按名称</option></select></div>
 <ul>{shown.map(r=><li key={r.id}><button aria-pressed={e?.id===r.id} onClick={()=>select(r.id)}>{r.title}</button> <small>{r.archived?'归档':r.compatibility?'兼容记录':r.releases.length?'正式教程':'草稿'} · {r.steps} 步 · {r.workspaces.map(w=>w==='edit'?'折痕编辑':w==='diagram'?'折序':w).join('、')} · {r.tags.join('、')} · {r.updated.slice(0,10)}</small></li>)}</ul>
 {e&&<section><h3>{e.title}</h3>{e.compatibility&&<p>{e.compatibility}</p>}<div className="author-actions">
 <button disabled={!!e.compatibility} onClick={()=>void doIt(async()=>edit(e,await repo.draft(e)))}>编辑工作草稿</button>
 <button disabled={!!e.compatibility} onClick={()=>void doIt(async()=>{const d=await repo.draft(e);d.title+=' 副本';d.id=crypto.randomUUID();select((await repo.save(d)).id);})}>复制教程</button>
 <button onClick={()=>void doIt(()=>repo.change(e.id,e.rev,old=>({...old!,archived:!old!.archived})))}>{e.archived?'恢复归档':'归档教程'}</button>
 <button onClick={()=>void doIt(async()=>say(await saveText(await repo.raw(e.draft),e.title+'.tutorial-draft.json')))}>导出库草稿</button>
 {e.legacyEvidence&&<button onClick={()=>void doIt(async()=>say(await saveText(await repo.raw(e.legacyEvidence!),e.title+'.migration.json')))}>导出迁移记录</button>}{e.compatibility&&e.origin&&<button onClick={()=>{if(openLegacy){void openLegacy().then(close).catch(e=>say(String(e)));return;}if(!window.dispatchEvent(new Event('tutorial-open-v1',{cancelable:true})))close();else say('请先切到折序绘图，再从旧版教程兼容管理中导入原文或继续旧进度。');}}>打开旧版教程兼容管理</button>}
 {e.raw&&<button onClick={()=>void doIt(async()=>say(await saveText(await repo.raw(e.raw!),e.title+'.source.json')))}>导出原文</button>}
 {e.previous&&<button onClick={()=>void doIt(async()=>{const prior=decodeDraft(await repo.raw(e.previous!));if(await confirmWorkbench('将上次确认的草稿另存为恢复副本，保留当前草稿。',{title:'恢复上一草稿？',accept:'另存副本'})){prior.id=crypto.randomUUID();prior.title+=' 恢复副本';select((await repo.save(prior)).id);}})}>恢复上一草稿</button>}</div>
 <label>库名称<input value={title} onChange={ev=>setTitle(ev.target.value)}/></label><label>标签<input value={tags} onChange={ev=>setTags(ev.target.value)}/></label><button onClick={()=>void doIt(async()=>{if(!title.trim())throw Error('请输入名称');const d=await repo.draft(e);d.title=title.trim();const hash=await repo.put(encodeDraft(d));await repo.change(e.id,e.rev,old=>({...old!,draft:hash,previous:old!.draft,title:d.title,tags:[...new Set(tags.split(/[，,]/).map(v=>v.trim()).filter(Boolean))]}));})}>保存名称和标签</button>
 {e.releases.slice(-1).map(r=><fieldset key={r.id}><legend>可学习教程 · {r.steps} 步</legend><button onClick={()=>void doIt(async()=>say(await saveText(await repo.raw(r.digest),e.title+'-v'+r.number+'.tutorial-v2.json')))}>导出正式定义</button>
 <ReleaseProgress repo={repo} e={e} r={r} learn={learn}/>{renderRelease?.(e,r)}</fieldset>)}</section>}
 </fieldset>{damaged&&<button onClick={()=>void doIt(async()=>{if(await confirmWorkbench('损坏的索引将保留一份副本。',{title:'恢复上一目录？',accept:'恢复目录'}))await repo.recover();})}>恢复上一目录</button>}{notice&&<p role="status">{notice}</p>}{extra}</section>;
}
function ReleaseProgress({repo,e,r,learn}:Pick<Props,'repo'|'learn'>&{e:Entry;r:Release}){
 const [p,set]=useState<Progress>(),[err,say]=useState('');useEffect(()=>{let live=true;const practice=practiceId(e,r);(async()=>{const raw=await repo.head(await progressKey(e,r,practice));if(raw){const value=parseProgress(raw,e,r,practice,await repo.definition(r));if(live)set(value);}else if(live)set(undefined);})().catch(e=>{if(live)say(String(e));});return ()=>{live=false;};},[repo,e.id,r.id]);
 const results=Object.values(p?.results??{}),done=results.filter(v=>v.status==='completed').length;
 return <><small>{err||(p?(p.step?'学习中':'已走完')+' · 完成 '+done+'/'+r.steps+' · 跳过 '+(results.length-done)+' · '+new Date(p.updated).toLocaleString():'尚未学习')}</small>{p?.step&&!r.restartOnly&&<button onClick={()=>learn(e,r,true)}>继续学习</button>}<button disabled={!!err} onClick={async()=>{if(!p||await confirmWorkbench('将从头开始本次练习，保留上次学习记录。',{title:'重新学习？',accept:'重新学习'}))learn(e,r,false);}}>{p?'重新学习':'开始学习'}</button></>;
}
