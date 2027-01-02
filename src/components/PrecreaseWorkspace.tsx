import {CanvasGlyph} from './CanvasSectionTitle';
import {rememberNativeSave} from '../app/nativeSaveReceipt';
import {captureGesture} from '../ui/gestures';
import {forwardRef,useEffect,useImperativeHandle,useMemo,useRef,useState} from 'react';
import type {Doc,Point} from '../core/types';
import {api,safeName} from '../app/api';
import {blankDoc} from '../app/state';
import {readCreaseSource} from '../app/projectImportTask';
import {CREASE_FILE_ACCEPT} from '../app/projectFileRouting';
import {projectFileBinding,saveProjectFile,selectProjectFile} from '../app/selectProjectFile';
import {useLibraryFileIdentity,type WorkspaceFile} from '../app/workspaceFileWindow';
import {PrecreaseLibrary} from '../app/precreaseLibrary';
import {newPrecreaseProject,validatePrecreaseProject,precreaseRequest,precreaseIsCurrent,precreasePoint,precreaseSpans,precreaseInstruction,precreaseStepKey,precreaseDependencies,selectedPrecreaseWitness,precreaseReferenceName,type PrecreaseProject,type PrecreaseSheet,type PrecreaseStep,type PrecreaseEdit} from '../app/precrease';
import {reviewPrecreaseResult,preservePrecreaseOriginal,countPrecreaseSteps,type PrecreaseReview} from '../app/precreaseReplan';
import AppDialog from './AppDialog';
import {precreaseToDiagram} from '../app/precreaseDiagram';
import type {DiagramProject} from '../app/diagramProject';
import './PrecreaseWorkspace.css';

export interface PrecreaseWorkspaceHandle {
 saveOwner?():string|undefined;
 saveTarget?():import('../app/saveContext').WorkspaceFileTarget|undefined;
 startFile:(file:WorkspaceFile)=>Promise<void>;open:()=>void;save:(asCopy?:boolean)=>Promise<void>;newPlan:()=>void;library:()=>void;undo:()=>void;redo:()=>void;checkpoint:()=>Promise<boolean>;currentCP:()=>Doc|null;status:()=>{name:string|null;dirty:boolean;busy:boolean;present:boolean}}
type Props={active:boolean;doc:Doc;native:boolean;onMessage:(message:string)=>void;onDiagram:(project:DiagramProject)=>Promise<void>};
type PlanningJob={controller:AbortController;cancelled:boolean;stopping?:Promise<void>};
const message=(e:unknown)=>e instanceof Error?e.message:String(e);
const kindNames={cp:'目标折痕',aux:'辅助定位',press:'局部压痕',grid:'网格预折'};
const stopNames:Record<string,string>={complete:'已覆盖全部目标折痕',unsolved:'仍有折痕未找到构造',point_cap:'定位点数量达到引擎上限',too_many_approximations:'剩余近似折痕过多',refused_sheet:'纸张轮廓不受支持',budget:'搜索未完成'};
function PlanCanvas({project,sheet,index}:{project:PrecreaseProject;sheet:PrecreaseSheet;index:number}){
 const [zoom,setZoom]=useState(1),[pan,setPan]=useState<Point>([0,0]),drag=useRef<{id:number;x:number;y:number;pan:Point}|null>(null);
 const sequence=sheet.sequence!,step=sequence.steps[index],witness=step&&selectedPrecreaseWitness(project,sheet,step);
 const width=sequence.sheet.width,height=sequence.sheet.height,pad=.13,scale=Math.max(width,height);
 const unit=(p:Point)=>`${p[0]},${height-p[1]}`;
 const before=useMemo(()=>sequence.steps.slice(0,index).flatMap(precreaseSpans),[sequence,index]);
 const current=step?precreaseSpans(step):[];
 const refs=witness?.inputs??[],points=refs.flatMap(r=>r.kind==='point'?sequence.points.filter(p=>p.id===r.id).map(p=>({p:p.p,label:`P${p.id}`})):r.kind==='corner'?[{p:({sw:[0,0],se:[width,0],nw:[0,height],ne:[width,height]} as Record<string,Point>)[r.corner],label:precreaseReferenceName(r)}]:[]);
 const referenceLines=refs.flatMap(r=>{
  if(r.kind==='edge')return [{span:({left:[[0,0],[0,height]],right:[[width,0],[width,height]],top:[[0,height],[width,height]],bottom:[[0,0],[width,0]]} as Record<string,Point[]>)[r.side],label:precreaseReferenceName(r)}];
  if(r.kind!=='line')return [];
  const made=sequence.steps.flatMap(s=>s.kind==='grid'?s.grid!.lines:[{line_id:s.line_id,segment:s.segment}]).find(l=>l.line_id===r.id);
  return made?[{span:made.segment,label:`L${r.id}`}]:[];
 });
 useEffect(()=>{setZoom(1);setPan([0,0]);},[sheet.id]);
 return <div className="precrease-canvas"><div className="precrease-view-tools"><span>展开纸面 · {step?.side==='back'?'此步背面操作':'正面基准'}</span><button onClick={()=>{setZoom(1);setPan([0,0]);}}>适合画布</button><button aria-label="缩小预折图" onClick={()=>setZoom(v=>Math.max(.5,v/1.2))}>−</button><button aria-label="放大预折图" onClick={()=>setZoom(v=>Math.min(10,v*1.2))}>+</button></div>
  <svg aria-label="自动预折步骤图" role="img" viewBox={`${-pad-pan[0]} ${-pad-pan[1]} ${(width+2*pad)/zoom} ${(height+2*pad)/zoom}`} data-gesture="pan" onPointerDown={e=>{
    if((e.button!==0&&e.button!==1)||!e.isPrimary||drag.current)return;
    e.preventDefault();
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,pan};
    captureGesture(e,'pan',()=>{if(drag.current)setPan(drag.current.pan);drag.current=null;});
  }} onPointerMove={e=>{if(drag.current?.id!==e.pointerId)return;const box=e.currentTarget.getBoundingClientRect(),ratio=Math.max((width+pad*2)/box.width,(height+pad*2)/box.height)/zoom;setPan([drag.current.pan[0]+(e.clientX-drag.current.x)*ratio,drag.current.pan[1]+(e.clientY-drag.current.y)*ratio]);}} onPointerUp={e=>{if(drag.current?.id===e.pointerId)drag.current=null;}}>
   <rect x="0" y="0" width={width} height={height} className="precrease-paper"/>
   {before.map(({span},i)=><polyline key={i} points={span.map(unit).join(' ')} className="precrease-existing"/>)}
   {referenceLines.map(({span,label},i)=><g key={i}><polyline points={span.map(unit).join(' ')} className="precrease-reference-line"/><text x={(span[0][0]+span[1][0])/2+.012*scale} y={height-(span[0][1]+span[1][1])/2-.012*scale} fontSize={.025*scale}>{label}</text></g>)}
   {step&&<polyline points={step.segment.map(unit).join(' ')} className="precrease-axis"/>}
   {current.map(({span,direction},i)=><polyline key={i} points={span.map(unit).join(' ')} className={'precrease-current '+direction}/>)}
   {points.map((p,i)=><g key={i}><circle cx={p.p[0]} cy={height-p.p[1]} r={.007*scale} className="precrease-reference"/><text x={p.p[0]+.014*scale} y={height-p.p[1]-.014*scale} fontSize={.028*scale}>{p.label}</text></g>)}
  </svg><div className="precrease-legend"><span>灰线：已完成折痕</span><span>绿线 / 点：定位参考</span><span>蓝 / 红线：本步压折</span><span>细虚线：完整折叠轴</span></div>
 </div>;
}

export default forwardRef<PrecreaseWorkspaceHandle,Props>(function PrecreaseWorkspace({active,doc,native,onMessage,onDiagram},ref){
 const library=useMemo(()=>new PrecreaseLibrary(),[]),[project,setProject]=useState<PrecreaseProject|null>(null),current=useRef(project);current.current=project;
 const [entries,setEntries]=useState<{id:string;name:string;updated:string}[]>([]),[browsing,setBrowsing]=useState(false),[failure,setFailure]=useState(''),[notice,setNotice]=useState('');
 const [busy,setBusy]=useState(false),[saving,setSaving]=useState(false),[elapsed,setElapsed]=useState(0),[sheetIndex,setSheetIndex]=useState(0),[stepIndex,setStepIndex]=useState(0);
 const [review,setReview]=useState<PrecreaseReview|null>(null),[backingUp,setBackingUp]=useState(false);
 const committing=useRef(false),transferring=useRef(false);
 const durable=useRef<PrecreaseProject|null>(null);
 const locked=()=>!!task.current||committing.current||!!review;
 const [past,setPast]=useState<PrecreaseProject[]>([]),[future,setFuture]=useState<PrecreaseProject[]>([]),saved=useRef<PrecreaseProject|null>(null),binding=useRef<string|undefined>(undefined);
 const input=useRef<HTMLInputElement>(null),task=useRef<PlanningJob|null>(null),alive=useRef(true),autosave=useRef<ReturnType<typeof setTimeout>|null>(null),[saveEpoch,setSaveEpoch]=useState(0);
 useLibraryFileIdentity(native?'precrease':null,project?.id??null);
 const dirty=!!project&&project!==saved.current;
 async function refresh(){try{setEntries(await library.list());}catch(e){setFailure(message(e));}}
 useEffect(()=>{alive.current=true;void refresh();return()=>{alive.current=false;const job=task.current;if(job){job.cancelled=true;job.controller.abort();void api('precrease/cancel',{}).catch(()=>{});}if(autosave.current)clearTimeout(autosave.current);};},[]);
 async function persist(snapshot:PrecreaseProject){
  await library.write(snapshot);
  durable.current=snapshot;
 }
 useEffect(()=>{
  if(!project?.name.trim())return;
  const timer=setTimeout(()=>{
   autosave.current=null;
   void persist(project).then(()=>{if(alive.current)void refresh();})
     .catch(e=>{if(alive.current&&current.current===project)setFailure(message(e));});
  },300);
  autosave.current=timer;
  return()=>{clearTimeout(timer);if(autosave.current===timer)autosave.current=null;};
 },[project]);
 useEffect(()=>{
  if(native)return;
  const unload=(e:BeforeUnloadEvent)=>{
   if(task.current||committing.current||transferring.current||current.current!==durable.current){
    e.preventDefault();e.returnValue='';
   }
  };
  const hide=()=>{if(document.hidden&&current.current!==durable.current)void checkpoint();};
  window.addEventListener('beforeunload',unload);
  document.addEventListener('visibilitychange',hide);
  return()=>{window.removeEventListener('beforeunload',unload);document.removeEventListener('visibilitychange',hide);};
 },[native]);
 useEffect(()=>{if(!busy)return;const start=Date.now(),timer=setInterval(()=>setElapsed(Math.floor((Date.now()-start)/1000)),1000);return()=>clearInterval(timer);},[busy]);
 async function checkpoint(){
  const snapshot=current.current;
  try{
   if(autosave.current){clearTimeout(autosave.current);autosave.current=null;}
   if(snapshot)await persist(snapshot);
   await library.settle();
   return alive.current&&current.current===snapshot;
  }catch(e){if(alive.current)setFailure(message(e));return false;}
 }
 function change(next:PrecreaseProject){const previous=current.current;if(previous)setPast(p=>[...p,previous]);setFuture([]);current.current=next;setProject(next);setFailure('');}
 function activate(next:PrecreaseProject,fileBinding?:string,clean=false){setReview(null);current.current=next;setProject(next);saved.current=clean?next:null;binding.current=fileBinding;setPast([]);setFuture([]);setSheetIndex(0);setStepIndex(0);setBrowsing(false);setFailure('');setNotice('');}
 async function create(source:Doc=doc){if(locked()||saving||!await checkpoint())return;try{const next=newPrecreaseProject(source);precreaseRequest(next.source,next.options);activate(next);}catch(e){setFailure(message(e));}}
 async function openFile(file:File){if(locked()||saving)return;try{const text=/\.json$/i.test(file.name)?await file.text():null;let plan:PrecreaseProject;let clean=false;
  if(text&&JSON.parse(text)?.format==='zhezhi-precrease'){plan=structuredClone(validatePrecreaseProject(JSON.parse(text)));plan.id=crypto.randomUUID();clean=true;}
  else{const imported=await readCreaseSource(file);plan=newPrecreaseProject(imported.doc);precreaseRequest(plan.source,plan.options);if(imported.warnings.length)onMessage(imported.warnings.join('\n'));}
  if(!await checkpoint())return;activate(plan,clean?projectFileBinding(file):undefined,clean);
 }catch(e){setFailure(message(e));}}
 async function chooseFile(){if(locked()||saving)return;try{const file=await selectProjectFile(input.current,'project');if(file)await openFile(file);}catch(e){setFailure(message(e));}}
 async function openStored(id:string){if(locked()||saving||!await checkpoint())return;try{activate(await library.read(id));}catch(e){setFailure(message(e));}}
 async function startFile(file:WorkspaceFile){if(file.kind==='file'){await openFile(file.file);return;}if(file.kind==='stored'){await openStored(file.id);return;}if(file.kind==='cp'||file.kind==='workspace-source'){await create(file.doc??blankDoc());return;}if(file.kind==='blank'){await create(blankDoc());return;}throw Error('此内容不能在自动预折工作区打开。');}
 async function save(asCopy=false){const snapshot=current.current;if(!snapshot||saving||committing.current||task.current)return;setSaving(true);setFailure('');try{validatePrecreaseProject(snapshot);const result=await saveProjectFile(JSON.stringify(snapshot),safeName(snapshot.name)+'.precrease.json',asCopy?undefined:binding.current);if(current.current!==snapshot)return;if(result.status==='saved'){rememberNativeSave(result,'precrease-file',result.binding);binding.current=result.binding;saved.current=snapshot;setSaveEpoch(v=>v+1);setNotice('预折工程已保存为独立的 .precrease.json 文件。');}else if(result.status==='cancelled')setNotice('已取消保存，当前方案保持不变。');else setNotice('已发起预折工程下载，请确认下载结果。');}catch(e){setFailure(message(e));}finally{setSaving(false);}}
 function applyPlan(result:PrecreaseReview,backup?:PrecreaseProject){
  if(!alive.current||current.current!==result.source)return;
  const kept=Object.keys(result.next.edits).length;
  change(result.next);setReview(null);
  if(!result.source.result){setSheetIndex(0);setStepIndex(0);}
  setNotice(backup?`已采用新方案，沿用 ${kept} 步修改。请到方案库查看「${backup.name}」中的原始修改。`:
   kept?`重新规划完成，已沿用 ${kept} 步的手动修改。`:'规划结果已生成，可逐步检查和修改说明。');
 }
 async function acceptReview(){
  if(!review||committing.current||current.current!==review.source)return;
  committing.current=true;setBackingUp(true);setFailure('');
  try{
   const backup=await preservePrecreaseOriginal(review,library);
   applyPlan(review,backup);
   if(alive.current)void refresh();
  }catch(e){if(alive.current)setFailure('原方案备份未完成，未采用新方案。'+message(e));}
  finally{committing.current=false;if(alive.current)setBackingUp(false);}
 }
 function dismissReview(){
  if(committing.current)return;
  setReview(null);setFailure('');setNotice('未采用新方案，原步骤与手动修改均已保留。');
 }
 async function plan(){const source=current.current;if(!source||locked()||saving)return;setFailure('');setNotice('');setElapsed(0);setBusy(true);const job:PlanningJob={controller:new AbortController(),cancelled:false};task.current=job;
  try{
   if(Object.keys(source.edits).length&&!await checkpoint())return;
   if(job.cancelled||!alive.current||current.current!==source)return;
   const data=await api('precrease/compute',precreaseRequest(source.source,source.options),job.controller.signal);
   if(job.cancelled||!alive.current||current.current!==source)return;
   const result=reviewPrecreaseResult(source,data);
   if(result.conflicts.length)setReview(result);
   else applyPlan(result);
  }catch(e){if(!job.cancelled&&alive.current)setFailure(message(e));}finally{await job.stopping;if(task.current===job){task.current=null;if(alive.current)setBusy(false);}}
 }
 async function stop(){const job=task.current;if(!job||job.cancelled)return;job.cancelled=true;job.stopping=(async()=>{try{await api('precrease/cancel',{});job.controller.abort();if(alive.current)setNotice('已停止计算，保留上一份方案。');}catch(e){job.cancelled=false;if(alive.current)setFailure('停止未确认：'+message(e));}})();await job.stopping;}
 function undo(){const previous=current.current;if(!previous||locked()||!past.length)return;setNotice('');setFuture(f=>[previous,...f]);const next=past.at(-1)!;current.current=next;setProject(next);setPast(p=>p.slice(0,-1));}
 function redo(){const previous=current.current;if(!previous||locked()||!future.length)return;setNotice('');setPast(p=>[...p,previous]);const next=future[0];current.current=next;setProject(next);setFuture(f=>f.slice(1));}
 useImperativeHandle(ref,()=>({
  saveOwner:()=>binding.current,
  saveTarget:()=>!current.current?undefined:binding.current?'file':'library',
  startFile,open:()=>void chooseFile(),save,newPlan:()=>void create(blankDoc()),library:()=>{if(locked())return;setBrowsing(true);void refresh();},undo,redo,checkpoint,currentCP:()=>current.current?.source??null,status:()=>({name:current.current?.name??null,dirty:!!current.current&&current.current!==saved.current,busy:!!task.current||committing.current||saving,present:!!current.current})}));
 const result=project?.result?.data,sheet=result?.sheets[sheetIndex],sequence=sheet?.sequence,step=sequence?.steps[Math.min(stepIndex,sequence.steps.length-1)],currentResult=project?precreaseIsCurrent(project):false;
 useEffect(()=>{setSheetIndex(i=>Math.min(i,Math.max(0,(result?.sheets.length??0)-1)));setStepIndex(i=>Math.min(i,Math.max(0,(sequence?.steps.length??0)-1)));},[result,sequence]);
 useEffect(()=>{if(!active||native)return;const key=(e:KeyboardEvent)=>{if(e.defaultPrevented||!(e.ctrlKey||e.metaKey))return;const k=e.key.toLowerCase(),editing=e.target instanceof HTMLElement&&!!e.target.closest('input,textarea,[contenteditable=true]');if(k==='s'){e.preventDefault();void save(e.shiftKey);}else if(k==='o'){e.preventDefault();void chooseFile();}else if(!editing&&(k==='z'||k==='y')){e.preventDefault();if(k==='y'||e.shiftKey)redo();else undo();}};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);});
 const edit=project&&sheet&&step?project.edits[precreaseStepKey(sheet.id,step.id)]??{}:{};
 function editStep(patch:PrecreaseEdit){if(!project||!sheet||!step)return;const edits={...project.edits,[precreaseStepKey(sheet.id,step.id)]:{...edit,...patch}};
  if(patch.way!==undefined&&step.twin)edits[precreaseStepKey(sheet.id,step.twin)]={...edits[precreaseStepKey(sheet.id,step.twin)],way:patch.way};change({...project,edits});}
 async function convert(){
  if(!project||!sheet||locked()||transferring.current||current.current!==project)return;
  transferring.current=true;
  try{
   if(!await checkpoint()||locked()||current.current!==project)return;
   await onDiagram(precreaseToDiagram(project,sheet.id));
   onMessage('已将草稿交给折序绘图，请确认打开结果。原预折方案已保留。');
  }catch(e){setFailure(message(e));}finally{transferring.current=false;}
 }
 const witness=project&&sheet&&step?selectedPrecreaseWitness(project,sheet,step):undefined;
 const pageStart=Math.floor(stepIndex/60)*60;
 return <section className="precrease-workspace" aria-label="自动预折工作区" data-active={active} data-save-epoch={saveEpoch}>
  <input ref={input} type="file" hidden accept={CREASE_FILE_ACCEPT} onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void openFile(file);}}/>
  <header className="precrease-toolbar"><div><strong>自动预折</strong><span>从 CP 推导预折步骤</span></div><button onClick={()=>void create(doc)} disabled={busy||saving}>采用当前 CP</button><button onClick={()=>void chooseFile()} disabled={busy||saving}>打开 CP / 方案</button><button aria-pressed={browsing} disabled={busy} onClick={()=>{setBrowsing(!browsing);void refresh();}}>方案库</button><span className="spacer"/><button disabled={!past.length||busy} onClick={undo}>撤销</button><button disabled={!future.length||busy} onClick={redo}>重做</button><button title="独立保存为 .precrease.json 文件" disabled={!project||saving||busy} onClick={()=>void save()}>保存工程{dirty?' *':''}</button><button className="primary" disabled={browsing||!step||!currentResult||busy||!!review} onClick={()=>void convert()}>转为折序草稿</button></header>
  {review&&active&&<AppDialog title="核对重新规划的结果" onClose={dismissReview} closeDisabled={backingUp} busy={backingUp} bodyClassName="precrease-review"
   footer={<><button disabled={backingUp} onClick={dismissReview}>取消，保留原方案</button><button className="primary" disabled={backingUp} onClick={()=>void acceptReview()}>{backingUp?'正在备份原方案…':'备份原方案并采用新方案'}</button></>}>
   <p>原方案 {countPrecreaseSteps(review.source.result?.data)} 步，新方案 {countPrecreaseSteps(review.next.result.data)} 步。可沿用 {Object.keys(review.next.edits).length} 步修改，另有 {review.conflicts.length} 步需核对。</p>
   <p>下列修改只保留在原方案中。采用后，可在方案库打开「{review.source.name} · 重算前」。</p>
   {!review.originalOptions&&<p>原设置无法核对，备份中的结果可能需要重新规划才能转换折序。</p>}
   <ul>{review.conflicts.map(({key,edit,reason})=>{
    const [sheetId,stepId]=key.split(':').map(Number);
    const sheetNumber=review.source.result?.data.sheets.findIndex(s=>s.id===sheetId)??-1;
    return <li key={key}><strong>{sheetNumber<0?'纸张 ID '+sheetId:'纸张 '+(sheetNumber+1)} · 操作 {stepId}</strong>
     {edit.title!==undefined&&<div>标题　{edit.title||'（空）'}</div>}
     {edit.notes!==undefined&&<div>说明　{edit.notes||'（空）'}</div>}
     {edit.way!==undefined&&<div>构造方法　{edit.way+1}</div>}
     <small>{reason}</small></li>;
   })}</ul>
   {failure&&<p className="precrease-warning" role="alert">{failure}</p>}
  </AppDialog>}
  {!review&&failure&&<div className="precrease-message error" role="alert">{failure}</div>}{notice&&<div className="precrease-message" role="status">{notice}</div>}
  {browsing?<div className="precrease-library"><h2>本机预折方案</h2><p>方案库在本机暂存规划结果和修改。换机或备份时，请用“保存工程”独立保存 .precrease.json 文件。</p>{project&&<button onClick={()=>setBrowsing(false)}>继续当前方案</button>}{entries.map(e=><button className="precrease-library-item" key={e.id} onClick={()=>void openStored(e.id)}><strong>{e.name}</strong><span>{new Date(e.updated).toLocaleString()}</span></button>)}{!entries.length&&<p>尚未保存预折方案。</p>}</div>:
  !project?<div className="precrease-empty"><h2>把折痕图变成可操作的预折步骤</h2><p>选择矩形纸的 CP，计算定位折法、辅助压痕与步骤顺序，再继续制作折序图。</p><div><button className="primary" onClick={()=>void chooseFile()}>打开 CP 文件</button><button onClick={()=>void create(doc)}>采用当前 CP</button></div><p>此处规划展开纸面的预折过程；成品收拢步骤可在折序绘图中继续编排。</p></div>:
  <div className="precrease-body"><aside className="precrease-sidebar wb-fields wb-switches"><label>方案名称<input value={project.name} disabled={busy} onChange={e=>change({...project,name:e.target.value})} onBlur={()=>{if(!project.name.trim())change({...project,name:'未命名预折方案'});}}/></label><p className="precrease-source">来源：{project.source.name}<br/>{project.source.segments.length} 条线 · {project.source.paper.width} × {project.source.paper.height} mm</p>
   <fieldset disabled={busy}><legend><CanvasGlyph name="options"/>规划设置</legend><label>定位搜索深度<select value={project.options.referenceRank} onChange={e=>change({...project,options:{...project.options,referenceRank:Number(e.target.value)}})}>{[3,4,5,6].map(n=><option key={n} value={n}>{n} 层{n===6?' · 更充分':''}</option>)}</select></label><label className="checkbox"><input type="checkbox" checked={project.options.grid} onChange={e=>change({...project,options:{...project.options,grid:e.target.checked}})}/>优先预折需要的网格</label><label className="checkbox"><input type="checkbox" checked={project.options.landmarksFirst} onChange={e=>change({...project,options:{...project.options,landmarksFirst:e.target.checked}})}/>优先建立辅助定位</label><label className="checkbox"><input type="checkbox" checked={project.options.approximate} onChange={e=>change({...project,options:{...project.options,approximate:e.target.checked}})}/>允许近似定位并标明误差</label></fieldset>
   {busy?<div className="precrease-running" role="status"><span>正在规划 · {elapsed} 秒</span><button onClick={()=>void stop()}>停止计算</button></div>:<button disabled={saving} className="primary precrease-run" onClick={()=>void plan()}>{project.result?'重新规划':'开始规划'}</button>}
   <p className="precrease-source">预折方案独立保存。备份时请用“保存工程”另存 .precrease.json 文件。</p>
   {project.result&&!currentResult&&<p className="precrease-warning">设置已变化，重新规划后才能转换折序。</p>}
   {result&&<><label>纸张<select value={sheetIndex} onChange={e=>{setSheetIndex(Number(e.target.value));setStepIndex(0);}}>{result.sheets.map((s,i)=><option key={s.id} value={i}>纸张 {i+1}{s.refused?' · 不支持':''}</option>)}</select></label><p>{stopNames[sheet?.stopReason??'']??'部分结果'}</p>{result.unassignedSegments.length>0&&<p className="precrease-warning">有 {result.unassignedSegments.length} 条线未分配到矩形纸张。</p>}{result.warnings.map((w,i)=><p className="precrease-warning" key={i}>{({no_border_fallback:'没有纸边，按纸张尺寸规划。',overlapping_sheets:'纸张轮廓重叠，请检查归属。',zero_length_segments:'已忽略零长度线段。',degenerate_border_segments:'存在退化纸边。',unassigned_segments:'部分线段位于纸张外。'} as Record<string,string>)[w.kind]??'输入包含需要检查的几何信息。'}</p>)}</>}
   {!!sequence?.steps.length&&<><div className="precrease-list-heading"><strong>{sequence.steps.length} 个操作</strong><span>当前 {stepIndex+1}</span></div><ol className="precrease-step-list" start={pageStart+1}>{sequence.steps.slice(pageStart,pageStart+60).map((s,i)=><li key={s.id}><button aria-current={stepIndex===pageStart+i?'step':undefined} onClick={()=>setStepIndex(pageStart+i)}><span>{pageStart+i+1}</span><span>{project.edits[precreaseStepKey(sheet!.id,s.id)]?.title||kindNames[s.kind]}{!s.exact?' · 近似':''}</span></button></li>)}</ol><div className="precrease-paging"><button disabled={!pageStart} onClick={()=>setStepIndex(Math.max(0,pageStart-60))}>上一组</button><button disabled={pageStart+60>=sequence.steps.length} onClick={()=>setStepIndex(pageStart+60)}>下一组</button></div></>}
  </aside><main className="precrease-stage">{sheet&&sequence&&step?<><PlanCanvas project={project} sheet={sheet} index={stepIndex}/><div className="precrease-step-navigation"><button disabled={stepIndex===0} onClick={()=>setStepIndex(i=>i-1)}>上一步</button><input aria-label="当前预折步骤" type="range" min="0" max={sequence.steps.length-1} value={stepIndex} onChange={e=>setStepIndex(Number(e.target.value))}/><span>{stepIndex+1} / {sequence.steps.length}</span><button disabled={stepIndex>=sequence.steps.length-1} onClick={()=>setStepIndex(i=>i+1)}>下一步</button></div></>:<div className="precrease-empty"><h2>{sheet?.refused?'这张纸暂不能规划':busy?'正在计算预折方案':'准备开始规划'}</h2><p>{sheet?.refused?'支持矩形纸张；请检查纸边，或将矩形部分单独导出后导入。':'计算完成后，这里显示每一步的折叠轴、实际压痕及定位参考。'}</p></div>}</main>
  {sheet&&sequence&&step&&<aside className="precrease-details wb-fields"><span className="precrease-kicker">操作 {stepIndex+1} · {kindNames[step.kind]}</span><h2>{precreaseInstruction(project,sheet,step)}</h2><p>{step.side==='back'?'从纸张背面操作；图中坐标仍以正面为基准。':'从纸张正面操作。'}</p>{step.approximation!==undefined&&<p className="precrease-warning">定位误差约 {(step.approximation*Math.max(sheet.frame!.width,sheet.frame!.height)).toPrecision(4)} mm。</p>}{!step.exact&&step.approximation===undefined&&<p className="precrease-warning">使用了近似参考，误差会向本步传递。</p>}{!step.marks_exist&&<p className="precrease-warning">部分参考尚不清晰，制作图解时需核对定位。</p>}
   {witness&&<div className="precrease-references"><strong>定位参考 · 公理 {witness.axiom}</strong>{witness.inputs.map((r,i)=><span key={i}>{precreaseReferenceName(r)}</span>)}<small>依赖操作：{precreaseDependencies(sequence,step,witness).join('、')||'仅使用纸边和纸角'}</small></div>}
   {!!step.ways?.length&&<label>构造方法<select disabled={busy} value={edit.way??0} onChange={e=>editStep({way:Number(e.target.value)})}>{step.ways.map((w,i)=><option key={i} value={i}>方法 {i+1} · 公理 {w.witness.axiom}</option>)}</select></label>}
   <label>步骤标题<input disabled={busy} placeholder={kindNames[step.kind]} value={edit.title??''} onChange={e=>editStep({title:e.target.value})}/></label><label>图解说明<textarea disabled={busy} rows={5} value={edit.notes??''} onChange={e=>editStep({notes:e.target.value})} placeholder="补充操作提示，转换时保留到折序说明。"/></label>
   <p className="precrease-source">预折完成后纸面保持展开。辅助压痕和原始构造数据随工程保存。</p>{sequence.findings.length>0&&<p className="precrease-warning">还有 {sequence.findings.length} 条折痕未解出；转换后会标为部分草稿。</p>}
  </aside>}</div>}
 </section>;
});
