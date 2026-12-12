import {useEffect,useState} from 'react';
import {DIAGRAM_LESSONS} from '../../app/diagramLearning';
import {Repository,type Entry,type Release} from '../../tutorial/library/repository';
import {builtins,builtinEntry,type GuideAsset} from '../../tutorial/library/builtins';
import {practiceId,progressKey,type Progress} from '../../tutorial/library/learning';
import {areaNames} from './viewNames';
export function GuideDirectory({repo,workspace,current,learn,close}:{repo:Repository;workspace:string;current:boolean;learn:(e:Entry,r:Release,resume:boolean)=>void;close:()=>void}){
 const [local,setLocal]=useState<Entry[]>([]),[q,search]=useState(''),[filter,setFilter]=useState(current?workspace:''),[error,say]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState<Record<string,{state:string;resume:boolean}>>({});
 useEffect(()=>{let live=true;(async()=>{const index=await repo.index(),entries=index.entries.filter(e=>e.releases.length&&!e.archived&&!e.compatibility);
 if(live)setLocal(entries);const status:typeof progress={};
 for(const e of entries)for(const r of e.releases.slice(0,-1).reverse()){if(await repo.head(await progressKey(e,r,practiceId(e,r)))){status[e.id]={state:'内容已更新，请从头学习',resume:false};break;}}
 for(const item of [...entries.map(e=>({id:e.id,r:e.releases.at(-1)!})),...builtins.map(g=>({id:g.id,r:{id:g.releaseId,digest:g.digest,snapshot:g.projectHash,contentRevision:g.revision,restartOnly:true} as Release,g}))]){
   const entry={id:item.id} as Entry,release=item.r,practice=practiceId(entry,release);const raw=await repo.head(await progressKey(entry,release,practice));
   if(!raw&&'g' in item){const first=index.builtinStarts?.[item.id];if(first&&await repo.head(first)!==null)status[item.id]={state:'内容已更新，请从头学习',resume:false};}
   if(raw){const p=JSON.parse(raw) as Progress;if(p.entry!==item.id||p.release!==release.id||p.digest!==release.digest)continue;status[item.id]={state:p.version===2&&p.graph?.moves.at(-1)?.to&&'end' in p.graph.moves.at(-1)!.to&&(p.graph.moves.at(-1)!.to as {end:string}).end==='exited'?'已退出本次练习':p.step?(release.restartOnly?'学习中 · 从案例起点重练':'学习中'):Object.values(p.results).some(v=>v.status==='skipped')?'已走完，含跳过步骤':'已完成',resume:!!p.step&&!release.restartOnly};}
 }if(live)setProgress(status);
 })().catch(err=>live&&say(String(err)));return ()=>{live=false;};},[repo]);
 const items=[...builtins.map(g=>({id:g.id,title:g.title,summary:g.summary,area:g.workspace,areas:[g.workspace],count:g.steps,source:'内置教程',g,e:undefined as Entry|undefined})),...local.map(e=>({id:e.id,title:e.title,summary:e.tags.join('、')||'作者保存在本机的操作引导',area:e.workspaces[0],areas:e.workspaces,count:e.releases.at(-1)!.steps,source:'本地教程',e,g:undefined as GuideAsset|undefined}))].filter(i=>(!filter||i.areas.includes(filter))&&(i.title+i.summary+i.source+(i.area==='edit'?'折痕编辑 画线 工具栏':'折序 绘图 求解 CP')).toLowerCase().includes(q.trim().toLowerCase()));
 async function open(i:typeof items[number],resume:boolean){setBusy(true);say('');try{if((await navigator.locks?.query())?.held?.some(lock=>lock.name==='zhezhi-interactive-tutorial-owner'))throw Error('其他窗口正在教学，请先结束原会话或取消启动');const {e,r}=i.g?await builtinEntry(repo,i.g):{e:i.e!,r:i.e!.releases.at(-1)!};learn(e,r,resume);}catch(err){say(String(err));}finally{setBusy(false);}}
 return <section role="dialog" aria-label="使用教程" className="tutorial-center tutorial-author-panel" data-tutorial-author-input=""><header><strong>使用教程</strong><button onClick={close}>关闭教程目录</button></header>
 <label>查找软件功能<input value={q} onChange={ev=>search(ev.target.value)} placeholder="输入工具或操作名称"/></label><label>工作区<select value={filter} onChange={ev=>setFilter(ev.target.value)}><option value="">所有工作区</option>{[...new Set(['edit','diagram',workspace])].map(w=><option key={w} value={w}>{areaNames[w]??'当前工作区'}</option>)}</select></label>
 {!items.length&&<p role="status">{q?'没有匹配的教程，请调整搜索词或工作区。':'当前工作区暂时没有已启用的使用教程，可切换到所有工作区。'}</p>}
 {items.map(i=><article key={i.id}><h3>{i.title}</h3><p>{i.summary}</p><small>{i.source} · {i.areas.map(a=>areaNames[a]??a).join('、')} · {i.count} 步 · {i.g||i.area==='diagram'||i.e?.releases.at(-1)?.isolated||i.e?.releases.at(-1)?.restartOnly?'隔离练习':'文档引导'} · {progress[i.id]?.state??'未学习'}</small><div>{progress[i.id]?.resume&&<button disabled={busy} onClick={()=>void open(i,true)}>继续学习</button>}<button disabled={busy} onClick={()=>void open(i,false)}>{progress[i.id]?'重新学习':'开始教程'}</button></div></article>)}
 {(!filter||filter==='diagram')&&(!q||('旧版教程'+DIAGRAM_LESSONS.map(l=>l.title).join('')).includes(q))&&<article><h3>旧版教程</h3><p>{DIAGRAM_LESSONS.filter(l=>!l.withdrawn).map(l=>l.title).join('、')}</p><button onClick={()=>{if(workspace==='diagram'&&!window.dispatchEvent(new Event('tutorial-open-v1',{cancelable:true})))close();else say('请先手动打开折序绘图工作区');}}>打开旧版教学</button></article>}
 {error&&<p role="alert">{error}</p>}</section>;
}
