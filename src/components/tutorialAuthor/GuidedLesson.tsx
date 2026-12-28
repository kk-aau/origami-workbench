import type {DiagramLessonResults} from '../../app/tutorialResults';
import {adaptPlaybackCards,cardViewport} from '../../tutorial/cardViews';
import {initialStep} from '../../tutorial/routePolicy';
import {expectsFixedPrompt} from '../../tutorial/stepCommand';
import {workStateHost,restoreWorkState,type WorkState} from '../../tutorial/workState';
import {sameFrame} from '../../tutorial/workFrames';
import {practiceRecovery} from './practiceRecovery';
import {PracticeHistory,capturePracticeFrame,type PracticeFrame} from './practiceHistory';
import {controlledValues,expectedChange} from '../../tutorial/workResults';
import {loadControls} from '../../tutorial/workSnapshots';
import {adaptLegacyControlViews} from '../../tutorial/library/controlViews';
import {coverWorkbench} from './PracticeContext';
import {lazy,Suspense,useEffect,useRef,useState} from 'react';
import type {DiagramWorkspaceHandle} from '../DiagramWorkspace';
import type {DiagramProject} from '../../app/diagramProject';
import {openPracticeCP,applyPracticeCP} from './practiceTransfer';
import type {CPReturnTarget} from '../../app/workspaceFileWindow';
import {validateDoc,type Doc} from '../../core/types';
import {type TutorialDocument,type Fields,type Address} from '../../tutorial/contracts';
import {Repository,sha,type Entry,type Release} from '../../tutorial/library/repository';
import {practiceId,progressKey,parseProgress,beginLearning} from '../../tutorial/library/learning';
import {sourcePlan,type PracticeSource} from '../../tutorial/library/practice';
import {validateSnapshot,limitedJSON,snapshotLimit} from '../../tutorial/library/portable';
import {useTutorialOwner} from './useTutorialOwner';
import {LocalPlayback} from '../../tutorial/localPlayback';
import {RemoteChannel} from '../../tutorial/remoteChannel';
import {openRemote} from '../../tutorial/remotePlayback';
import {TutorialSession} from '../../tutorial/session';
import {awaitSurface,readySurfaces,surfaceVersion} from './surfaces';
import {PracticeContext} from './PracticeContext';
import {EditPractice} from './EditPractice';
import TutorialPlayback,{type PlaybackLaunch,type PlaybackExit} from '../TutorialPlayback';
import {ChromeIcon} from '../HeaderMenu';

const Diagram=lazy(()=>import('../DiagramWorkspace'));
type Instance=PracticeSource&{id:string;edit?:Doc;diagram?:DiagramProject;controls?:WorkState;generation?:number;results?:DiagramLessonResults};
async function loadBefore(repo:Repository,item:Instance,hash:string){
  const raw=await repo.raw(hash);
  if(item.workspace==='diagram'){
    item.diagram=validateSnapshot(raw);
    if(hash===item.hash)item.results?.restore(item.diagram);
  }
  else {const doc=limitedJSON(raw,snapshotLimit,'edit');validateDoc(doc);if(!item.from)item.edit=doc;}
}
type Bundle={trial?:{doc:TutorialDocument;sources:PracticeSource[]};doc:TutorialDocument;instances:Instance[];head:string|null;first:number;history:PracticeHistory};
type Props={onRuntime?:(runtime:TutorialSession['runtime'])=>void;exitControl?:PlaybackExit;onNotice?:(message:string)=>void;repo:Repository;e:Entry;r:Release;resume:boolean;close:()=>void;debug?:{mode:'debug'|'learn';initial?:string;trial?:boolean}};
const keyFor=(e:Entry,r:Release)=>practiceId(e,r);
export function GuidedLesson({repo,e,r,resume,close,debug,exitControl,onNotice,onRuntime}:Props){
 const [fromBeginning,restart]=useState(false);
 const [bundle,setBundle]=useState<Bundle>(),[active,show]=useState(''),[launch,play]=useState<PlaybackLaunch>();
 const [message,say]=useState(''),[busy,setBusy]=useState(false),[returnTo,setReturn]=useState<CPReturnTarget>(),[editVersion,remount]=useState(0);
 const diagram=useRef<DiagramWorkspaceHandle>(null),activeId=useRef(''),editDoc=useRef<Doc|undefined>(undefined);
 useEffect(()=>{onNotice?.(message);},[message,onNotice]);
 const control=useRef(new AbortController()),navigation=useRef<AbortController|undefined>(undefined),starting=useRef(false);
 const previous=useRef<TutorialDocument['steps'][number]|undefined>(undefined);
 const owner=useTutorialOwner();
 const [trace]=useState<{action:string;workspace:string;viewport:string;elapsed:number;at:number;details?:Fields}[]>([]);
 const practice=keyFor(e,r);surfaceVersion();
 const first=bundle?.doc.steps[bundle.first],instances=bundle?.instances??[],edit=instances.find(v=>v.workspace==='edit'),fold=instances.find(v=>v.workspace==='diagram');
 function setActive(id:string,restoring=false){
   const old=activeId.current;
   if(!restoring&&bundle&&old&&old!==id){
     const host=workStateHost(old);
     if(host)bundle.history.inactive.set(old,capturePracticeFrame(host));
   }
   activeId.current=id;show(id);
 }
 function changeReturn(target?:CPReturnTarget){
   bundle!.history.returnTo=target;setReturn(target);
 }
 useEffect(()=>{
   const abort=new AbortController();control.current=abort;
   (async()=>{
     const doc=await repo.definition(r),sources=sourcePlan(doc,r),instances:Instance[]=[];
     const trial=debug?.trial&&sources.length===1&&sources[0].workspace==='diagram'&&!doc.flow&&!doc.steps.some(s=>s.work)
       ?{doc:structuredClone(doc),sources:structuredClone(sources)}:undefined;
     const head=await repo.head(await progressKey(e,r,practice));
     const old=resume&&head?parseProgress(head,e,r,practice,doc):undefined;
     if(resume&&(r.restartOnly||!old?.step||old.project!==(r.snapshot??sources[0].hash)))throw Error('请从案例起点重新学习');
     for(const source of sources){
       const item:Instance={...source,viewports:source.viewports.map(cardViewport),id:'practice-'+crypto.randomUUID()};
       if(source.workspace==='diagram'){
         const raw=r.baked?await repo.raw(r.baked):r.contentRevision||trial?
           await (await import('../../tutorial/library/builtins')).builtinResults(source.hash):undefined;
         if(raw||trial){
           const {DiagramLessonResults,parseTutorialResults}=await import('../../app/tutorialResults');
           item.results=new DiagramLessonResults(source.hash,raw?parseTutorialResults(raw,source.hash):undefined,!!trial);
         }
       }
       await loadBefore(repo,item,source.hash);
       instances.push(item);
     }
     const logical=new Map(instances.map(i=>[i.document,i]));
     for(const row of [...doc.steps,...doc.targets,...doc.dynamicSlots??[],...doc.workspaceDependencies]){
       if(!row.documentRef)continue;const instance=logical.get(row.documentRef);if(!instance||instance.workspace!==row.workspaceId)throw Error('找不到声明的练习工程');
       row.documentRef=instance.id;
       if('locator' in row&&row.kind==='ui'&&row.locator.locatorVersion===undefined)row.locator.windowId=window.desktop?.documentId??'main';
     }
     adaptPlaybackCards(doc);
     adaptLegacyControlViews(doc,instances);
     const position=fromBeginning?initialStep(doc).id:debug?.initial??old?.step??initialStep(doc).id,first=doc.steps.findIndex(s=>s.id===position);
     if(first<0)throw Error('起始步骤无效');
     const current=instances.find(i=>i.id===doc.steps[first].documentRef)!;
     const frame=doc.steps[first].work?.before;
     if(debug&&position!==initialStep(doc).id&&(current.from||!frame&&!doc.steps[first].resetPractice&&!doc.flow&&doc.steps.slice(0,first).some(st=>st.modules.some(m=>
        st.documentRef===current.id&&['core.diagramLineStart','core.diagramLine','core.diagramResult','core.newCrease','core.solvedCP'].includes(m.type)||
        m.type==='core.cpTransfer'&&m.config.direction==='apply'&&instances.find(i=>i.id===st.documentRef)?.from===current.document
     ))))throw Error('本步依赖前序实际操作产生的 CP，请从案例起点试播');
     if(frame){
       if(frame.project!==current.hash)await loadBefore(repo,current,frame.project);
       current.controls=await loadControls(repo,frame);
     }
     if(abort.signal.aborted)return;
     previous.current=undefined;
     editDoc.current=instances.find(i=>i.workspace==='edit')?.edit;
     setBundle({instances,doc,head,first,trial,history:new PracticeHistory()});setActive(doc.steps[first].documentRef,true);
   })().catch(err=>{if(!abort.signal.aborted)say(String(err));});
   return ()=>{abort.abort();navigation.current?.abort();};
 },[r.id,resume,debug?.initial,fromBeginning]);
 const get=(id:string,view:string)=>readySurfaces(instances.find(i=>i.id===id)?.workspace??'').find(s=>s.view.documentRef===id&&s.view.viewportId===view)?.get();
 function position(id:string,view:string){setActive(id);if(id===fold?.id)diagram.current?.showTutorialViewport(view);}
 async function resetPractice(item:Instance,frame:WorkState|undefined,hash:string,signal:AbortSignal){
   const fresh={...item,controls:frame,generation:(item.generation??0)+1};
   await loadBefore(repo,fresh,hash);signal.throwIfAborted();
   Object.assign(item,fresh);
   if(item.workspace==='edit')editDoc.current=item.edit;
   await remountPractice(item,signal);
 }
 async function remountPractice(item:Instance,signal:AbortSignal){
   signal.throwIfAborted();
   const old=workStateHost(item.id);
   say('');
   setBundle({...bundle!});
   await new Promise<void>((resolve,reject)=>{
     let token=0;
     const cancel=()=>{cancelAnimationFrame(token);reject(Error('已取消步骤重播'));};
     function check(){
       const current=workStateHost(item.id);
       if(current&&current!==old){signal.removeEventListener('abort',cancel);resolve();}
       else token=requestAnimationFrame(check);
     }
     signal.addEventListener('abort',cancel,{once:true});check();
   });
 }
 const activate:NonNullable<PlaybackLaunch['activate']>=async(address,signal)=>{
   const started=performance.now(),state=TutorialSession.current!.runtime.snapshot;
   const step=bundle!.doc.steps.find(s=>s.id===state.stepId)!;
   const i=instances.find(v=>v.id===address.documentRef);
   if(!i||!i.viewports.includes(address.viewportId))throw Error('步骤的练习视口未登记');
   const history=bundle!.history,entry=history.enter(state);
   const work=step.work,last=previous.current,arrival=state.arrival;
   const bound=work?await loadControls(repo,work.before):undefined;
   const check=bound&&work?.after&&step.modules.some(m=>m.type==='core.clickCheck')?
     expectedChange(bound,await loadControls(repo,work.after)):undefined;
   signal.throwIfAborted();
   if(entry.saved){
     // Restore both ends of a CP transfer together. An in-memory project
     // retains the actual step IDs, solved poses and learner-created lines.
     const {documents,returnTo}=structuredClone(entry.saved);
     history.inactive.clear();
     for(const item of instances){
       const frame=documents.get(item.id)!;
       item.diagram=frame.diagram;item.edit=frame.edit;item.controls=frame.controls;
       item.generation=(item.generation??0)+1;
       if(item!==i)history.inactive.set(item.id,frame);
     }
     editDoc.current=edit?.edit;
     changeReturn(returnTo);setActive(i.id,true);
     await remountPractice(i,signal);
   }else if(i.from&&!i.edit)throw Error('请先在折序工作区实际转入 CP');
   else if(step.navigation==='learner'&&activeId.current!==i.id)throw Error('请先使用工作区导航进入本步');
   else if(!bound||!work){
     if(practiceRecovery(step,last,arrival,false,false)==='snapshot'){
       setActive(i.id);
       await resetPractice(i,undefined,i.hash,signal);
     }
     if(step.navigation!=='learner')position(i.id,address.viewportId);
   }else{
     setActive(i.id);
     const host=workStateHost(i.id);
     const sameBusinessStep=bound.workspace==='edit'||host?.workspace==='diagram'&&host.project().activeStepId===bound.stepId;
     const recovery=practiceRecovery(step,last,arrival,!bundle!.doc.flow&&instances.length===1&&!i.from,sameBusinessStep);
     if(recovery==='before'){
       await resetPractice(i,bound,work.before.project,signal);
     }else if(recovery==='controls'&&host?.restore&&!(last&&expectsFixedPrompt(bundle!.doc,last.id))){
       const actual=host.capture();
       if(!sameFrame(last?.work?.after,work.before)||actual.viewportId!==bound.viewportId||
          JSON.stringify(controlledValues(actual))!==JSON.stringify(controlledValues(bound)))restoreWorkState(i.id,bound);
     }
   }
   // The triggering event can precede the React commit of a tool or paper
   // selection. Read the committed controls before arming any new detector.
   await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
   signal.throwIfAborted();
   const s=await awaitSurface(address,signal);
   signal.throwIfAborted();
   if(!entry.saved){
     const host=workStateHost(i.id);
     if(!host||host.workspace!==i.workspace)throw Error('未找到本步的练习工作区，请重试本步。');
     const documents=new Map<string,PracticeFrame>();
     for(const item of instances)documents.set(item.id,item===i?capturePracticeFrame(host):
       history.inactive.get(item.id)??{diagram:item.diagram,edit:item.edit,controls:item.controls});
     entry.remember(documents);
   }
   previous.current=step;
   trace.push({action:step.navigation==='learner'?'learner-ready':'automatic-ready',workspace:i.workspace,viewport:address.viewportId,elapsed:performance.now()-started,at:Date.now()});
   if(step.desktopSurface==='independent-cp'&&window.desktop?.documents){
     const phase=address.viewportId==='card-before'?'before':address.viewportId==='card-after'?'after':undefined;
     const data=phase&&diagram.current?.tutorialCP(phase);
     if(!data?.tutorialScope)throw Error('独立 CP 必须来自已打开的折序 CP 卡片');
     const preview={...data,tutorialScope:{...data.tutorialScope,viewportId:address.viewportId},reason:'本视口用于教程中的观察和选择',scopeReason:'本视口用于观察和选择'};
     const refs=bundle!.doc.targets.filter(t=>t.documentRef===address.documentRef&&t.viewportId===address.viewportId);
     const remote=await openRemote({address,preview,refs},signal,TutorialSession.current!.runtime,step.name,()=>document.querySelector<HTMLButtonElement>('.tutorial-play-exit')?.click(),()=>{
       const source=s.get();return !!source?.node.isConnected&&source.adapter.context().revision===preview.tutorialScope.revision&&activeId.current===i.id;
     });
     trace.push({action:'independent-ready',workspace:i.workspace,viewport:address.viewportId,at:Date.now(),elapsed:performance.now()-started,details:{window:remote.adapter.context().windowId,owner:address.owner,entry:address.stepEntryId,generation:address.generation,revision:remote.adapter.context().revision}});return remote;
   }
   if(!check)return s.get;
   return ()=>{
     const surface=s.get();
     return surface&&{...surface,activationResult:()=>{
       const actual=workStateHost(i.id)?.capture();
       return !!actual&&check(actual);
     }};
   };
 };
 const stopWatching=useRef<(()=>void)|undefined>(undefined);
 useEffect(()=>()=>stopWatching.current?.(),[]);
 function watchRuntime(runtime:TutorialSession['runtime']){
   onRuntime?.(runtime);stopWatching.current?.();
   const trial=bundle?.trial,results=fold?.results;
   if(!trial||!results?.recording)return;
   const off=runtime.subscribe(()=>{
     const state=runtime.snapshot;
     if(state.status!=='finished')return;
     off();
     if(state.outcomes.length!==trial.doc.steps.length||state.outcomes.some(o=>o.outcome!=='completed')){
       say('本次有跳过的操作，未记录随课结果。');return;
     }
     void (async()=>{
       const raw=results.encode();
       const {saveTrialBake}=await import('../../tutorial/library/trialBake');
       await saveTrialBake(repo,trial.doc,trial.sources,raw);
       if(!control.current.signal.aborted)say('已保存随课结果，可在编排器中启用。');
     })().catch(error=>say('随课结果未保存：'+String(error)));
   });
   stopWatching.current=off;
 }
 async function start(){
   if(starting.current||!bundle||!first)return;starting.current=true;setBusy(true);say('');
   try{
     if(!get(first.documentRef,first.viewportId))throw Error('等待实际工作区和视口就绪');
     await owner.acquire();
     const baselineEdit=edit?.edit,baselineDiagram=fold?.diagram;
     const capture=async()=>{
       if(!r.restartOnly&&!debug){
         if(baselineEdit&&JSON.stringify(baselineEdit)!==JSON.stringify(editDoc.current))throw Error('只读练习的折痕已发生修改。请撤销修改后再保存');
         if(baselineDiagram){
           const current=diagram.current?.capture({flush:false});
           if(!current)throw Error('无法确认练习折序，请重试');
           const material=(p:DiagramProject)=>JSON.stringify(p.states.map(s=>[s.id,s.doc]));
           if(material(current)!==material(baselineDiagram))throw Error('只读练习的 CP 已发生修改。请撤销修改后再保存');
         }
       }
       return r.snapshot??instances[0].hash;
     };
     const grant=debug?undefined:await beginLearning(repo,e,r,practice,bundle.doc,resume,capture,()=>{},bundle.head);
     if(control.current.signal.aborted)return;
     play({doc:bundle.doc,mode:debug?.mode??'learn',initial:fromBeginning?undefined:debug?.initial,activate,cancelNavigation:()=>navigation.current?.abort(),learning:grant?.grant,savePosition:grant?.savePosition});
   }catch(err){owner.relinquish();say(String(err));}
   finally{starting.current=false;setBusy(false);}
 }
 async function userMove(id:string,viewport:string,ev:Event|undefined,operation:((signal:AbortSignal)=>Promise<Fields>|Fields),navigate=true){
   const session=TutorialSession.current,ticket=session?.runtime.snapshot.ticket;
   if(!ev?.isTrusted||!session||!ticket||ticket.documentRef!==activeId.current||navigation.current)return false;
   const source=get(ticket.documentRef,ticket.viewportId);if(!source||source.adapter.context().windowId!==ticket.windowId)return false;
   const done=session.runtime.beginDeparture(crypto.randomUUID());if(!done)return false;
   const request=new AbortController();navigation.current=request;const deadline=setTimeout(()=>request.abort(),15000);
   const cancelIfObsolete=()=>{const current=session.runtime.snapshot;if(current.status!=='active'||current.address?.stepEntryId!==ticket.stepEntryId||current.address.generation!==ticket.generation)request.abort();};
   const unwatch=session.runtime.subscribe(cancelIfObsolete);
   try{
     const start=performance.now();await launch?.savePosition?.();cancelIfObsolete();request.signal.throwIfAborted();
     const details=await operation(request.signal);request.signal.throwIfAborted();if(navigate)position(id,viewport);
     const item=instances.find(i=>i.id===id)!;
     await awaitSurface({workspaceId:item.workspace,documentRef:id,viewportId:viewport},request.signal);
     if(activeId.current!==id)throw Error('当前练习已切换');
     const payload={...details,workspace:item.workspace,viewport};trace.push({action:'learner-ready',workspace:item.workspace,viewport,elapsed:performance.now()-start,at:Date.now(),details});
     done(payload);return true;
   }catch(err){done(null);if(!control.current.signal.aborted)say(String(err));return false;}
   finally{unwatch();clearTimeout(deadline);if(navigation.current===request)navigation.current=undefined;}
 }
 const phaseOf=(p:DiagramProject,target:CPReturnTarget)=>{const step=p.steps.find(s=>s.id===target.stepId);return step?.beforeId===target.stateId?'before':step?.afterId===target.stateId?'after':undefined;};
 async function reveal(source:Doc,target?:CPReturnTarget){
   if(!fold||!edit||edit.from&&edit.from!==fold.document||!target||target.origin!==fold.id)return false;
   const p=diagram.current?.capture({flush:false}),phase=p&&phaseOf(p,target),state=p?.states.find(s=>s.id===target.stateId);
   if(!phase||!state||state.revision!==target.revision)return false;
   const destination=edit.viewports.includes('edit-canvas')?'edit-canvas':edit.viewports[0];
   return userMove(edit.id,destination,window.event,async signal=>{
     const {created,proof}=await openPracticeCP(diagram.current!,target,source);
     signal.throwIfAborted();edit.edit=created;edit.controls=undefined;editDoc.current=created;remount(n=>n+1);changeReturn(target);
     return proof;
   });
 }
 async function apply(ev:Event){
   if(!returnTo||!editDoc.current||!fold||!diagram.current)return;
   const target=returnTo,source=editDoc.current,before=diagram.current.capture({flush:false}),phase=before&&phaseOf(before,target);
   if(!phase)return;
   const work=bundle?.doc.steps.find(st=>st.id===TutorialSession.current?.runtime.snapshot.stepId)?.work;
   await userMove(fold.id,work?'diagram-window':'card-'+phase,ev,async()=>{
     if(work)setActive(fold.id);
     const proof=await applyPracticeCP(diagram.current!,target,source);changeReturn();return proof;
   },!work);
 }
 const initialPort=()=>first?get(first.documentRef,first.viewportId):undefined;
 function leave(record?:string){if(record)window.dispatchEvent(new CustomEvent('tutorial-session-ended',{detail:{runtime:JSON.parse(record),navigation:trace,released:{...LocalPlayback.resourceCounts(),channels:RemoteChannel.leases,owner:!!TutorialSession.current}}}));navigation.current?.abort();owner.relinquish();close();}
 return <PracticeContext.Provider value>
 {bundle&&<div className="guided-practice" ref={coverWorkbench} data-tutorial-practice="" aria-label="隔离练习工程">
 {instances.length>1&&<nav className="guided-workspaces" aria-label="练习工作区">{instances.map(i=><button key={i.id} aria-pressed={i.id===active} onClick={ev=>{
   if(active===i.id)return;if(i.from&&!i.edit){say('请先从折序实际打开练习 CP');return;}
   const step=bundle.doc.steps.find(st=>st.id===TutorialSession.current?.runtime.snapshot.stepId);
   const view=step?.modules.find(m=>m.type==='core.workspaceReached'&&m.config.workspace===i.workspace)?.config.viewport;
   void userMove(i.id,typeof view==='string'&&i.viewports.includes(view)?view:i.viewports[0],ev.nativeEvent,()=>({operation:'navigate'}));
 }}><ChromeIcon name={i.workspace}/>{i.workspace==='edit'?'折痕编辑':'折序绘图'}</button>)}</nav>}
 {fold&&<div hidden={active!==fold.id} className="guided-surface" onClickCapture={ev=>{
   const phase=(ev.target as Element).closest('[data-teach=cp-before],[data-teach=cp-after]')?.getAttribute('data-teach')?.slice(3);
   const ticket=TutorialSession.current?.runtime.snapshot.ticket;
   const navigation=previous.current?.modules.some(m=>m.type==='core.workspaceReached'&&m.config.workspace==='diagram'&&m.config.viewport==='card-'+phase);
   if(phase&&launch&&navigation&&ev.nativeEvent.isTrusted&&ticket?.documentRef===fold.id&&ticket.windowId===get(fold.id,ticket.viewportId)?.adapter.context().windowId&&ticket.viewportId!=='card-'+phase){
     ev.stopPropagation();ev.preventDefault();void userMove(fold.id,'card-'+phase,ev.nativeEvent,()=>({operation:'navigate'}));
   }
 }}><Suspense fallback={<p>正在加载折序工程…</p>}><Diagram key={fold.generation??0} ref={diagram} active={active===fold.id} doc={fold.diagram!.states[0].doc} model={null} onMessage={say} onRevealCP={edit?reveal:undefined}
   learningPractice={{initial:fold.diagram!,tutorial:{documentRef:fold.id,results:fold.results,viewportId:fold.controls?.viewportId??(first?.workspaceId==='diagram'?first.viewportId:fold.viewports[0]),workState:fold.controls?.workspace==='diagram'?fold.controls:undefined},onChange:project=>fold.results?.rememberStart(project),onExit:()=>say('请从教学播放栏退出')}}/></Suspense></div>}
 {edit?.edit&&<div hidden={active!==edit.id} className="guided-surface">{returnTo&&<div className="cp-return-bar"><span>{returnTo.label}</span><button className="primary" onClick={ev=>void apply(ev.nativeEvent)}>应用并返回</button></div>}
   <EditPractice workState={edit.controls?.workspace==='edit'?edit.controls:undefined} key={editVersion+'-'+(edit.generation??0)} id={edit.id} initial={edit.edit} onChange={d=>{editDoc.current=d;}}/></div>}
 </div>}
 {!launch?<section className="tutorial-center tutorial-author-panel" role="dialog" aria-label="正式学习准备" data-tutorial-author-input=""><h3>{e.title}</h3><p>{debug?'作者试播 · 不记录正式进度':resume?'从上次已确认的步骤继续':'将在独立案例工程中开始操作'}</p>{first&&!initialPort()&&<p>请展开本步对应的真实工具分类或视口。</p>}{message&&<p role="alert">{message}</p>}{debug&&message.includes('依赖前序')&&<button onClick={()=>{say('');restart(true);}}>从案例起点试播</button>}<button disabled={busy||!initialPort()} onClick={()=>void start()}>{debug?'开始独立试播':'进入正式学习'}</button><button onClick={()=>leave()}>返回教学中心</button></section>:
 <><TutorialPlayback onRuntime={watchRuntime} exitControl={exitControl} launch={launch} surface={()=>{const address=TutorialSession.current?.runtime.snapshot.address;return address?get(address.documentRef,address.viewportId):initialPort();}} targets={[]} onExit={leave}/>
 {message&&<p className="guided-notice" role="status">{message}</p>}</>}
 </PracticeContext.Provider>;
}
