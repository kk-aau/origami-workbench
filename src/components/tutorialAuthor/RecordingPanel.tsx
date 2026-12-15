import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import type {AuthorClient} from '../../tutorial/author/channel';
import {RecordingReview} from './RecordingReview';
import {RecordingUsage} from './RecordingUsage';
import {recordingLimits,requireSameReview,type RecordingStatus,type RecordingFact} from '../../tutorial/author/recording';
import {generateRecording,recordingCandidates,type Candidate} from '../../tutorial/author/recordingCandidates';
import {signature,type Verified} from '../../tutorial/author/sources';
import {Repository} from '../../tutorial/library/repository';
import {blank,makeStep,makeModule,type AuthorHistory,type Picked} from '../../tutorial/author/draft';
import type {SurfaceInfo} from '../../tutorial/author/channel';
import {encodeDraft} from '../../tutorial/author/storage';
type Props={history:AuthorHistory;client:AuthorClient;proofs:{current:Verified};close:()=>void;done:()=>void};
export function RecordingPanel({history,client,proofs,close,done}:Props){
 const [status,setStatus]=useState<RecordingStatus>(),[busy,setBusy]=useState(false),[message,say]=useState('');
 const [rows,setRows]=useState<Candidate[]>([]),[edge,setEdge]=useState('');
 const [id]=useState(()=>crypto.randomUUID()),[start]=useState(()=>({draft:history.current.id,rev:history.revision}));
 const dialog=useRef<HTMLDialogElement>(null),pending=useRef(false),life=useRef(new AbortController());
 useLayoutEffect(()=>{const node=dialog.current;if(!node?.parentElement)return;const peers=Array.from(node.parentElement.children).filter((p):p is HTMLElement=>p instanceof HTMLElement&&p!==node&&!p.inert);for(const p of peers)p.inert=true;return ()=>{for(const p of peers)p.inert=false;};},[]);
 useEffect(()=>{life.current=new AbortController();return ()=>life.current.abort();},[]);
 async function send(command:string,epoch:number,cursor?:number){
  if(history.revision!==start.rev||history.current.id!==start.draft)throw Error('草稿已改变，请重新开始录制');
  return await client.request('record',{recordId:id,command,epoch,...cursor===undefined?{}:{cursor}},start.draft,start.rev,life.current.signal) as RecordingStatus&{next:number;rows:RecordingFact[]};
 }
 async function command(kind:string){
  if(pending.current)return;pending.current=true;setBusy(true);
  try{const result=await send(kind,status?.epoch??0);say('');
    if(result.phase==='review'){
     const rows:RecordingFact[]=[];
     while(rows.length<result.count){
      const page=await send('page',result.epoch,rows.length);requireSameReview(result,page);
      if(page.next<=rows.length||page.next!==rows.length+page.rows.length||page.next>result.count)throw Error('事实页不连续');
      rows.push(...page.rows);
     }
     setRows(recordingCandidates(rows,result.sources));
    }
    setStatus(result);if(result.phase==='cancelled')close();
  }catch(err){say(String(err));}finally{pending.current=false;setBusy(false);}
 }
 useEffect(()=>{if(!status||!['preparing','recording','paused'].includes(status.phase))return;
   const timer=setInterval(()=>{if(!pending.current)void command('status');},1200);return ()=>clearInterval(timer);
 },[status?.phase,status?.epoch]);
 async function repick(row:Candidate){
  if(!status||status.phase!=='review'||pending.current||row.producer)throw Error('当前候选不能静态重新拾取');
  const source=status.sources.find(s=>s.workspace===row.fact.area);if(!source||source.from)throw Error('派生来源请使用受证实的业务结果');
  pending.current=true;setBusy(true);
  try{const views=await client.request('surfaces',{},start.draft,start.rev,life.current.signal) as SurfaceInfo[];
   const surface=views.find(v=>v.view.documentRef===source.document&&v.view.viewportId===(row.targets[0]?.viewportId??row.fact.viewport));
   if(!surface)throw Error('原工作视口未就绪');
   const probe=blank();probe.id=start.draft;const step=makeStep(surface.view),m=makeModule(row.detector==='core.selectionCheck'?row.detector:'core.highlight');step.modules.push(m);probe.steps.push(step);
   const draft=await (await Repository.open()).put(encodeDraft(probe));await client.focus();
   const result=await client.request('pick',{recordId:id,epoch:status.epoch,draft,stepId:step.id,moduleId:m.id,key:surface.key,surfaceRevision:surface.revision,protocol:'semantic-v2',intent:'bind'},start.draft,start.rev,life.current.signal) as {id:string;rows:Picked[]};
   const hit=result.rows.find(r=>r.ref.id===result.id);if(!hit||hit.ref.kind==='collection')throw Error('请在此候选中逐一绑定独立目标');
   setRows(prev=>prev.map(v=>v.key===row.key?{...v,targets:[hit.ref],issue:v.fact.action.kind==='selection'?'':v.issue}:v));
  }finally{pending.current=false;setBusy(false);}
 }
 async function generate(graph:boolean){
  if(!status||busy||pending.current)return;setBusy(true);pending.current=true;
  try{requireSameReview(status,await send('status',status.epoch));
   const original=history.current,draft=structuredClone(original),known={...proofs.current},repo=await Repository.open();
   for(const source of status.sources){await repo.raw(source.hash);if(original.steps.some(s=>known[s.id]?.source.document===source.document&&known[s.id]?.source.hash!==source.hash))throw Error('录制起始来源与当前草稿不同，请在新草稿中录制');}
   const generated=generateRecording(draft,rows,status,graph,edge);
   for(const step of draft.steps){const source=generated.get(step.id);if(source&&!step.authorIssue)known[step.id]={signature:await signature(draft,step),source};}
   if(history.current!==original||history.revision!==start.rev)throw Error('草稿已改变，请重新录制');
   const released=await send('cancel',status.epoch);
   if(released.recordId!==status.recordId||released.phase!=='cancelled'||released.epoch!==status.epoch+1)throw Error('未能确认录制已结束，草稿未修改');
   life.current.signal.throwIfAborted();
   if(history.current!==original||history.revision!==start.rev)throw Error('草稿已改变，请重新录制');
   history.endGroup();history.change(v=>{Object.assign(v,draft);history.select({stepId:[...generated.keys()][0],moduleId:''});},start.rev);
   proofs.current=known;done();close();
  }finally{pending.current=false;setBusy(false);}
 }
 return <dialog ref={dialog} open aria-label="录制操作" className="record-author"><h2>录制操作</h2>{!status?<><p>从当前工作区复制未保存的工程状态，在独立练习中演示。折痕练习从选择工具、山折开始，正式学习使用相同初始设置。停止后可审阅操作并决定是否生成草稿。</p>
 <p>一次最多录制 {recordingLimits.activeMs/60000} 分钟、{recordingLimits.facts} 条操作、{recordingLimits.bytes/1048576} MiB。暂停不计时，达到上限后可审阅已录入的完整操作。</p>
 <button disabled={busy} onClick={()=>void command('start')}>开始录制</button><button disabled={busy} onClick={close}>关闭</button></>:<>
 {status.phase!=='review'&&<p data-record-summary={JSON.stringify(status)}>{({preparing:'准备中',recording:'正在录制',paused:'已暂停',interrupted:'录制已中断',cancelled:'已取消'})[status.phase]} · {status.count} 条事实 · {status.area==='edit'?'折痕编辑':'折序绘图'}</p>}
 {status.reason&&<p role="alert">{status.reason}</p>}
 {['recording','paused'].includes(status.phase)&&<RecordingUsage usage={status}/>}
 {status.phase==='interrupted'&&status.limit&&(status.count>0?<div>
  <p>已保留 {status.count} 条完整记录。请在本次会话中审阅，确认后才会生成草稿。</p>
  <button disabled={busy} onClick={()=>void command('stop')}>审阅已录制的部分</button>
 </div>:<p>没有可审阅的完整操作，请缩短单次操作后重新录制。</p>)}
 {status.phase==='recording'&&<button disabled={busy} onClick={()=>void command('pause')}>暂停录制</button>}
 {status.phase==='paused'&&<button disabled={busy} onClick={()=>void command('resume')}>继续录制</button>}
 {['recording','paused'].includes(status.phase)&&<button disabled={busy} onClick={()=>void command('stop')}>停止并审阅</button>}
 {status.phase==='review'&&<RecordingReview rows={rows} set={setRows} status={status} confirm={generate} repick={repick} busy={busy}>
   {history.current.flow&&<label>追加到正常出口<select value={edge} onChange={e=>setEdge(e.target.value)}><option value="">选择工作流出口</option>{history.current.flow.transitions.filter(t=>t.trigger==='completed'&&!t.guard&&'end'in t.to&&t.to.end==='completed').map(t=><option key={t.id} value={t.id}>{history.current.steps.find(s=>s.id===t.fromStepId)?.name}</option>)}</select></label>}
 </RecordingReview>}
 <button disabled={busy} onClick={()=>void command('cancel')}>放弃录制</button></>}
 {message&&<p role="alert">{message} <button onClick={close}>返回编排器</button></p>}</dialog>;
}
