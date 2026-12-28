import {AuthorRunMirror,emptyView} from '../../tutorial/author/runView';
import {AuthorRecording} from '../../tutorial/author/recording';
import {validateDoc} from '../../core/types';
import {FrameWriter,sampleWork} from '../../tutorial/workSnapshots';
import {RecordingFrames} from '../../tutorial/author/recordingFrames';
import {limitedJSON,snapshotLimit,validateSnapshot} from '../../tutorial/library/portable';
import {RecordingPractice} from './RecordingPractice';
import {awaitSurface} from './surfaces';
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import type {Doc} from '../../core/types';
import {exportDiagramProject,type DiagramProject} from '../../app/diagramProject';
import type {CPPreviewData} from '../DiagramCPPreviewWindow';
import {catalog,compile,makeStep,makeModule,previewPlan,sameView,type Draft,type Picked} from '../../tutorial/author/draft';
import {decodeDraft} from '../../tutorial/author/storage';
import {hashPattern,Repository,type Entry,type Release} from '../../tutorial/library/repository';
import {sourcePlan,type PracticeSource} from '../../tutorial/library/practice';
import {resolveTargetTree} from '../../tutorial/targets/adapter';
import {LocalPlayback} from '../../tutorial/localPlayback';
import {TutorialSession} from '../../tutorial/session';
import {pickInCPWindow} from '../../tutorial/remotePick';
import {captureAuthorInput} from '../../tutorial/targets/pickBarrier';
import {native,type Service} from '../../tutorial/author/channel';
import {readySurfaces,useDiagnosticTools,showDiagnosticTools,chooseSurface,beginPick,cancelPick,picking,type AuthorSurface} from './surfaces';
import {useAuthorWorkspace} from './useAuthorWorkspace';
import {GuidedLesson} from './GuidedLesson';
import TutorialPlayback,{type PlaybackLaunch} from '../TutorialPlayback';

export interface OwnerProps {workspace:string;captureDiagram:()=>DiagramProject|null;captureEdit:()=>Doc;captureCP:(phase:'before'|'after')=>CPPreviewData|null}
type Run={resume:boolean;repo:Repository;e:Entry;r:Release;debug?:{mode:'debug';initial?:string;trial?:boolean}};
export function useWorkbenchService(props:OwnerProps,enabled:boolean){
 const diagnostic=useDiagnosticTools();
 const [identity,setIdentity]=useState(''),[message,say]=useState(''),[busy,setBusy]=useState(false);
 const [preview,show]=useState<{s:AuthorSurface;launch:PlaybackLaunch}>(),[run,play]=useState<Run>();
 const exitControl=useRef<(()=>Promise<boolean>)|undefined>(undefined);
 const owned=useRef(false),mirror=useRef<AuthorRunMirror|undefined>(undefined),pick=useRef<AbortController|undefined>(undefined);
 const practice=useAuthorWorkspace(identity,props.workspace,enabled,'before',props.captureCP,say);
 const recording=useRef<AuthorRecording|undefined>(undefined),[,paint]=useState(0);
 const refreshRecording=()=>paint(n=>n+1);
 const cancelled=useRef<AuthorRecording|undefined>(undefined);
 function discard(){const r=recording.current;recording.current=undefined;if(r){r.cancel();cancelled.current=r;}}
 useEffect(()=>()=>{recording.current?.cancel();recording.current=undefined;},[]);
 function stop(){discard();mirror.current=undefined;owned.current=false;pick.current?.abort();show(undefined);play(undefined);chooseSurface('');setBusy(false);}
 useEffect(()=>()=>pick.current?.abort(),[]);
 async function exitPlayback(){
   if(exitControl.current&&!await exitControl.current())throw Error('请在工作台确认或重试进度保存');
   stop();
 }
 const service:Service=async(kind,input,signal,scope)=>{
   signal.throwIfAborted();
   const draftId=scope.draftId,rev=scope.revision;
   if(kind==='record'){
    const {recordId,command,epoch}=input;
    if(typeof recordId!=='string'||!/^[a-f0-9-]{36}$/i.test(recordId)||!Number.isSafeInteger(epoch))throw Error('无效的录制控制请求');
    let r=recording.current;
    if(!r&&command==='status'&&cancelled.current?.id===recordId&&cancelled.current.owns(scope))return cancelled.current.status();
    if(command==='start'&&!r){
     cancelled.current=undefined;
     if(owned.current||TutorialSession.current||pick.current||picking())throw Error('请先结束教学播放或目标拾取');
     const area=identity===draftId?practice.workspace:props.workspace;if(area!=='edit'&&area!=='diagram')throw Error('当前工作区尚未适配录制');
     if(epoch!==0)throw Error('新录制的 epoch 必须为零');
     r=new AuthorRecording(recordId,{draftId,revision:rev,session:scope.session,owner:scope.owner,generation:scope.generation},area,refreshRecording);recording.current=r;
     try{
      const origin=readySurfaces(area),surface=origin.find(s=>s.view.viewportId===area+'-window')??origin[0];
      if(!surface)throw Error('起始工作区视口尚未就绪，请返回原工程后重试');
      const current=sampleWork(surface.view.documentRef),{state}=current,viewport=state.viewportId;
      if(state.workspace!==area)throw Error('工程与当前工作区不一致，请刷新视口。');
      const repo=await Repository.open(),writer=new FrameWriter(repo),first=await writer.save(current);
      const source=await repo.raw(first.project);
      if(state.workspace==='edit'){const copy=limitedJSON(source,snapshotLimit,'edit');validateDoc(copy);r.edit=copy;
       r.initialControls={sourceTool:state.tool,sourceAssignment:state.assignment,practiceTool:state.tool,practiceAssignment:state.assignment};
      }else r.diagram=validateSnapshot(source);
      signal.throwIfAborted();if(recording.current!==r)throw Error('录制已取消');
      const session=r;
      r.workState=state;
      r.frames=new RecordingFrames(first,writer,a=>session.documents[a],reason=>session.interrupt(reason));
      r.sources.push({workspace:area,document:surface.view.documentRef,hash:first.project,viewports:[viewport]});refreshRecording();
      const timeout=AbortSignal.timeout(12000);await awaitSurface({...surface.view,viewportId:viewport,documentRef:r.documents[area]},AbortSignal.any([signal,timeout]));
      if(recording.current!==r)throw Error('录制已断开');r.resume();
     }catch(err){if(recording.current===r)discard();throw err;}
     return r.status();
    }
    if(!r||!r.owns(scope)||recordId!==r.id)throw Error('录制实例、工作台连接或草稿修订已改变');
    if(command==='status')return r.status();
    if(epoch!==r.epoch)throw Error('录制票据已过期，请刷新状态');
    if(command==='page'){await r.frames?.ready();signal.throwIfAborted();return r.page(Number(input.cursor));}
    if(command==='cancel'){discard();return r.status();}
    if(command==='pause')r.pause();else if(command==='resume')r.resume();else if(command==='stop')r.stop();else if(command!=='start')throw Error('未知录制控制');
    if(r.phase==='review')await r.frames?.ready();
    return r.status();
   }
   if(recording.current&&!['surfaces','runtime','stop'].includes(kind)&&!(kind==='pick'&&recording.current.phase==='review'&&recording.current.owns(scope)&&input.recordId===recording.current.id&&input.epoch===recording.current.epoch))throw Error('请先结束作者录制');
   if(identity!==draftId){if(owned.current||pick.current)throw Error('请先结束先前的作者事务');setIdentity(draftId);}
   // The previous draft's practice pane is about to be unmounted.
   const surfaces=()=>readySurfaces(identity===draftId?practice.workspace:props.workspace);
   if(kind==='surfaces')return surfaces().map(s=>{const p=s.get()!;return {key:s.key,view:s.view,revision:p.adapter.context().revision,capabilities:[...new LocalPlayback(()=>p,new Map()).capabilities]};});
   if(kind==='legacy'){if(props.workspace!=='diagram'||window.dispatchEvent(new Event('tutorial-open-v1',{cancelable:true})))throw Error('请先在工作台打开折序绘图');if(window.desktop?.documents)await native('focus-workbench');return true;}
   if(kind==='stop'){if(mirror.current)throw Error('请使用本次播放的停止按钮');stop();return true;}
   if(kind==='runtime'){
     const current=mirror.current;
     if(!current){if(input.control!=='stop'&&(input.control||input.run))throw Error('播放已结束，请刷新');return emptyView();}
     if(!current.owns(scope))throw Error('调试镜像的来源工作台或草稿已经切换');
     if(input.control&&current.command(input)==='stop'){await exitPlayback();return emptyView();}
     return current.read(input.control?{}:input);
   }
   if(owned.current&&kind!=='preview')throw Error('请先停止正在进行的试播');
   const repo=await Repository.open();
   if(!hashPattern.test(String(input.draft)))throw Error('作者请求缺少有效的草稿摘要');
   const d=decodeDraft(await repo.raw(String(input.draft)));if(d.id!==draftId)throw Error('草稿身份不符');signal.throwIfAborted();
   const step=d.steps.find(s=>s.id===input.stepId),mod=step?.modules.find(m=>m.id===input.moduleId);
   if(kind==='inspect'&&input.captureWork===true){
     const surface=surfaces().find(item=>item.key===input.key);
     if(!surface||!surface.get())throw Error('所选工作视口已关闭，请刷新后重试。');
     const {workspaceId,documentRef,viewportId}=surface.view;
     const current=sampleWork(documentRef);
     if(current.state.workspace!==workspaceId)throw Error('工作区与当前工程不一致。');
     const revision=surface.get()!.adapter.context().revision;
     const frame=await new FrameWriter(repo).save(current);
     signal.throwIfAborted();
     if(!surfaces().includes(surface)||surface.get()?.adapter.context().revision!==revision)
       throw Error('保存期间工程已改变，请重新记录工作状态。');
     return {workspace:workspaceId,document:documentRef,viewports:[viewportId],hash:frame.project,frame};
   }
   function getSurface(){const s=surfaces().find(s=>s.key===input.key),p=s?.get();if(!s||!p)throw Error('所选工作台视口已关闭，请刷新视口');if(!step||!sameView(s.view,step))throw Error('当前步骤属于另一文档或视口，请为该来源新建步骤');if(p.adapter.context().revision!==input.surfaceRevision)throw Error('来源工程修订已改变，请刷新视口并重新选取');return {s,p};}
   if(kind==='pick'){
     if(input.recordId){const rec=recording.current,src=rec?.sources.find(s=>s.document===step?.documentRef);if(!rec||!src||src.from||src.workspace!==props.workspace)throw Error('此来源无法在当前原始工作台重新拾取');const bytes=src.workspace==='edit'?JSON.stringify(props.captureEdit()):exportDiagramProject(props.captureDiagram()!);if(await (await import('../../tutorial/library/repository')).sha(bytes)!==src.hash)throw Error('起始来源已改变，不能重新绑定');}
     const {s,p}=getSurface(),st=step!,prior=d.targets.find(t=>t.id===input.targetId);if(!mod&&!prior&&input.intent!=='library')throw Error('请选择要绑定的模块或目标');if(prior&&!sameView(prior,s.view))throw Error('目标来自其他视口');
     const guidePoint=input.intent==='guide-point';
     if(guidePoint&&(input.targetId||input.recordId||mod?.type!=='core.mouseGuide'||!mod.targetIds.length||!p.adapter.capabilities.has('target.region')))throw Error('请在鼠标引导所在的画布上拾取路径点');
     const kinds=guidePoint?['region','guide-point']:prior?(prior.kind==='collection'?undefined:[prior.kind]):mod?catalog.registry.get(mod.type).targetKinds:undefined;
     const local=new AbortController();pick.current=local;const abort=()=>local.abort();signal.addEventListener('abort',abort,{once:true});
     setBusy(true);chooseSurface(s.key);
     try{
       let picked=s;let result:{rows:Picked[];id:string};
       if(st.desktopSurface==='independent-cp'&&window.desktop?.documents){
         const phase=st.viewportId==='card-before'?'before':'after',cp=practice.cp(phase)??props.captureCP(phase);
         if(!cp?.tutorialScope)throw Error('独立 CP 来源未就绪');
         const release=captureAuthorInput(window,{strict:()=>true,allow:()=>false,handle:event=>{if(event.type==='keydown'&&(event as KeyboardEvent).key==='Escape')local.abort();}});
         try{result=await pickInCPWindow({...cp,tutorialScope:{...cp.tutorialScope,viewportId:st.viewportId}},{...s.view,sessionId:draftId,stepEntryId:crypto.randomUUID(),generation:rev,owner:p.adapter.context().windowId},kinds,local.signal);}finally{release();}
       }else result=await new Promise((resolve,reject)=>{
         function cancel(){end();cancelPick();reject(Error('已取消选取或来源不再有效'));}
         const timer=setInterval(()=>{const source=s.get();if(!picking()||!source?.node.isConnected||!source.node.checkVisibility({checkVisibilityCSS:true})||source.adapter.context().revision!==input.surfaceRevision)cancel();},120);
         function end(){clearInterval(timer);local.signal.removeEventListener('abort',cancel);}
         local.signal.addEventListener('abort',cancel,{once:true});
         try{beginPick(s,(rows,id,actual)=>{picked=actual;end();resolve({rows,id});},kinds,Array.isArray(input.routes)&&!prior&&input.intent==='bind'&&st.viewportId.endsWith('-window')&&(mod?.type==='core.diagramResult'||st.modules.every(m=>!m.targetIds.length))?input.routes:[]);requestAnimationFrame(()=>requestAnimationFrame(()=>{if(!local.signal.aborted&&picking()&&window.desktop?.documents)void native('focus-workbench').catch(()=>{});}));}catch(e){end();reject(e);}
       });
       signal.throwIfAborted();const origin=getSurface().p,now=picked.get();if(!now||!surfaces().includes(picked)||picked.view.workspaceId!==s.view.workspaceId||picked.view.documentRef!==s.view.documentRef)throw Error('实际几何来源已失效');const refs=new Map(result.rows.map(row=>[row.ref.id,row.ref]));
       if(!refs.has(result.id)||result.rows.some(row=>!sameView(row.ref,picked.view)||resolveTargetTree(now.adapter,row.ref,refs).status!=='resolved'))throw Error('真实目标未能在来源工程确认');
       return {...result,protocol:'semantic-v2',scope:picked.view,sourceRevision:origin.adapter.context().revision,...picked===s?{}:{routeKey:picked.key,pickedRevision:now.adapter.context().revision}};
     }finally{signal.removeEventListener('abort',abort);pick.current=undefined;setBusy(false);chooseSurface('');if(window.desktop?.documents)void native('focus-author').catch(()=>{});}
   }
   if(kind==='inspect'){
     const {s,p}=getSurface(),caps=new LocalPlayback(()=>p,new Map()).capabilities;
     const steps=d.steps.filter(st=>st.enabled&&sameView(st,s.view)&&(!st.viewportId.endsWith('-window')||st.id===step?.id));if(!steps.length)throw Error('当前视口没有启用的步骤');
     const refs=new Map(d.targets.map(t=>[t.id,t]));
     for(const st of steps)for(const m of st.modules.filter(m=>m.enabled)){
       const def=catalog.registry.get(m.type);if(def.capabilities.some(c=>!caps.has(c)))throw Error(m.label+' 缺少业务能力');
       for(const id of m.targetIds){const slot=d.dynamicSlots?.find(s=>s.id===id);if(slot&&sameView(slot,st))continue;const ref=refs.get(id);if(!ref||resolveTargetTree(p.adapter,ref,refs).status!=='resolved'&&!p.adapter.semanticAccess?.(ref))throw Error(m.label+' 的目标失效');}
     }
     const area=s.view.workspaceId;if(area!=='diagram'&&area!=='edit')throw Error('该工作区没有工程适配器');
     const fold=area==='diagram'?(practice.fold()??props.captureDiagram()):null;if(area==='diagram'&&!fold)throw Error('折序工程未就绪');
     const raw=fold?exportDiagramProject(fold):JSON.stringify(practice.edit()??props.captureEdit()),hash=await repo.put(raw);signal.throwIfAborted();getSurface();
     return {workspace:area,document:s.view.documentRef,viewports:[s.view.viewportId],hash} satisfies PracticeSource;
   }
   if(kind==='preview'){
     const {s}=getSurface();let doc=previewPlan(d,step!,mod?.id);
     if(input.targetId){const t=d.targets.find(t=>t.id===input.targetId);if(!t||!sameView(t,s.view))throw Error('目标属于其他视口');const st=makeStep(s.view),m=makeModule('core.highlight');m.targetIds=[t.id];st.modules=[m];doc=previewPlan(d,st);}
    if(!doc)throw Error('此步骤或模块没有可预览的视觉效果');
     if(run||TutorialSession.current&&!preview)throw Error('当前已有教学会话');signal.throwIfAborted();mirror.current=new AuthorRunMirror({mode:'preview',scope,digest:String(input.draft)});owned.current=true;show({s,launch:{doc,mode:'preview'}});return true;
   }
   if(kind==='debug'||kind==='learn'){
     if(TutorialSession.current)throw Error('请先退出当前教学会话');
     const doc=compile(d),digest=await repo.put(JSON.stringify(doc));let e:Entry,r:Release;
     if(kind==='learn'){
       let row=(await repo.list()).find(e=>e.id===input.entry),release=row?.releases.find(r=>r.id===input.release);
       if(!row){const {builtins,builtinEntry}=await import('../../tutorial/library/builtins');const guide=builtins.find(g=>g.id===input.entry&&g.releaseId===input.release);if(guide){const saved=await builtinEntry(repo,guide);row=saved.e;release=saved.r;}}
       if(!row||!release||release.digest!==digest)throw Error('正式学习版本与当前稿不符，请重新保存学习版本');e=row;r=release;
     }else{
       if(!hashPattern.test(String(input.sources)))throw Error('练习来源无效');
       const sources=sourcePlan(doc,{sources:JSON.parse(await repo.raw(String(input.sources)))}),id=crypto.randomUUID();
       r={id,number:1,draft:String(input.draft),digest,steps:doc.steps.length,created:'',sources};e={id,rev:1,draft:r.draft,title:d.title,steps:r.steps,updated:'',tags:[],archived:false,releases:[],workspaces:sources.map(s=>s.workspace)};
     }
     const initial=kind==='debug'?doc.steps.find(st=>st.id===input.stepId):undefined;if(kind==='debug'&&!initial)throw Error('调试入口失效，请重新选择调用实例或步骤');
     signal.throwIfAborted();owned.current=true;mirror.current=new AuthorRunMirror({mode:kind==='debug'&&input.trial===true?'trial':kind,scope,digest});play({repo,e,r,resume:kind==='learn'&&input.resume===true,...kind==='debug'?{debug:{mode:'debug',initial:initial!.id,trial:input.trial===true}}:{}});return true;
   }
   throw Error('不支持该作者操作');
 };
 const controls=enabled&&!!identity&&!recording.current&&!run&&<div className="author-service-controls" data-tutorial-author-input="">{practice.controls}<label><input type="checkbox" checked={diagnostic} onChange={e=>showDiagnosticTools(e.target.checked)}/>视口诊断</label>{busy&&<button onClick={()=>pick.current?.abort()}>取消作者拾取</button>}{preview&&<button onClick={()=>void exitPlayback().catch(e=>say(String(e)))}>结束作者播放</button>}{message&&<output>{message}</output>}</div>;
 return {service,controls,stop,disconnect:()=>{stop();setIdentity('');},busy:busy||!!run||!!preview||!!recording.current&&['preparing','recording','paused'].includes(recording.current.phase),ui:<>{recording.current?.workState&&['preparing','recording','paused'].includes(recording.current.phase)&&createPortal(<RecordingPractice key={recording.current.id} session={recording.current} onCancel={discard}/>,document.body)}{enabled&&practice.surface}
   {preview&&<TutorialPlayback key={mirror.current?.id} onRuntime={r=>mirror.current?.attach(r)} exitControl={exitControl} targets={[]} surface={preview.s.get} launch={preview.launch} onExit={stop}/>}
   {run&&createPortal(<GuidedLesson {...run} onRuntime={r=>mirror.current?.attach(r)} exitControl={exitControl} onNotice={say} close={stop}/>,document.body)}</>};
}

