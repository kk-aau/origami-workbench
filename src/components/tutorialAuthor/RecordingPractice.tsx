import {lazy,Suspense,useCallback,useLayoutEffect,useRef,useState} from 'react';
import {AuthorRecording,attachRecording,recordingGesture,type RecordArea} from '../../tutorial/author/recording';
import {PracticeContext,coverWorkbench} from './PracticeContext';
import {EditPractice} from './EditPractice';
import {LiveRecordingUsage} from './RecordingUsage';
import {awaitSurface,readySurfaces} from './surfaces';
import {semanticLocator} from '../../tutorial/targets/semantic';
import {uiReference} from '../../tutorial/targets/ui';
import {Repository} from '../../tutorial/library/repository';
import type {CPReturnTarget} from '../../app/workspaceFileWindow';
import type {DiagramWorkspaceHandle} from '../DiagramWorkspace';
import type {Doc} from '../../core/types';
import {applyPracticeCP,openPracticeCP} from './practiceTransfer';
const Diagram=lazy(()=>import('../DiagramWorkspace'));
export function RecordingPractice({session,onCancel}:{session:AuthorRecording;onCancel:()=>void}){
 const root=useRef<HTMLDivElement>(null),diagram=useRef<DiagramWorkspaceHandle>(null),working=useRef<Doc|undefined>(session.edit);
 const [edit,showEdit]=useState(session.edit),[target,setTarget]=useState<CPReturnTarget>(),[area,show]=useState(session.area),[notice,say]=useState('');
 const mountDiagram=useCallback((handle:DiagramWorkspaceHandle|null)=>{const first=!diagram.current;diagram.current=handle;if(first&&handle&&session.phase==='preparing')handle.showTutorialViewport('compare-before');},[session]);
 const transfer=useRef(false),generation=useRef(0);
 useLayoutEffect(()=>{const release=coverWorkbench(root.current);const registry=(a:RecordArea)=>attachRecording(session,a,root.current!,e=>readySurfaces(a).find(s=>s.view.documentRef===session.documents[a]&&s.view.viewportId===a+'-window')?.get()?.adapter.semanticReference?.(e));
 const editOff=registry('edit'),foldOff=registry('diagram');return ()=>{generation.current++;editOff();foldOff();release?.();};},[session]);
 const active=(a:RecordArea)=>{session.activeArea=a;show(a);};
 function observe(event:Event){
  if(!event.isTrusted||session.phase!=='recording')return;
  const viewport=area+'-window',s=readySurfaces(area).find(s=>s.view.documentRef===session.documents[area]&&s.view.viewportId===viewport)?.get();
  if(!s)return;const anchor=area==='edit'?'edit.panel.tools':'diagram.cp.openInEditor';
  if(area!=='edit'){say('该折序视口请通过实际 CP 转出或求解记录业务步骤');return;}
  const ref=uiReference({...s.adapter.context(),viewportId:viewport},anchor);ref.locator=semanticLocator({anchor,role:'container',label:'编辑工具栏'});
  if(s.adapter.resolveTarget(ref,[]).status!=='resolved'){say('请先显示编辑工具栏，再添加观察说明');return;}
  session.add(area,viewport,crypto.randomUUID(),{kind:'observation'},[ref]);
 }
 async function open(doc:Doc,to?:CPReturnTarget){
  const send=recordingGesture(session.documents.diagram,window.event,'compare-before');if(!send||!to||!diagram.current||transfer.current||to.origin!==session.documents.diagram)return false;
  transfer.current=true;const version=generation.current,epoch=session.epoch;
  try{const {proof,created}=await openPracticeCP(diagram.current,to,doc),repo=await Repository.open(),hash=await repo.put(JSON.stringify(created));
   if(session.epoch!==epoch||generation.current!==version)return false;
   const prior=session.sources.find(s=>s.workspace==='edit');if(prior&&prior.hash!==hash)throw Error('同一录制暂不支持多次转入不同来源 CP');
   if(!prior)session.sources.push({workspace:'edit',document:session.sources[0].document+'-derived',from:session.sources[0].document,hash,viewports:['edit-canvas']});
   working.current=created;showEdit(created);setTarget(to);active('edit');
   await awaitSurface({documentRef:session.documents.edit,workspaceId:'edit',viewportId:'edit-canvas'},AbortSignal.any([session.signal,AbortSignal.timeout(12000)]));
   send({kind:'open',phase:proof.phase,state:proof.sourceState,revision:proof.sourceRevision,sourceHash:proof.sourceHash,destinationHash:proof.destinationHash});return true;
  }catch(err){if(generation.current===version)say(String(err));return false;}finally{transfer.current=false;}
 }
 async function apply(e:Event){
  const send=recordingGesture(session.documents.edit,e,'edit-canvas');if(!send||!target||!working.current||!diagram.current||transfer.current)return;
  transfer.current=true;const version=generation.current;
  try{const proof=await applyPracticeCP(diagram.current,target,working.current);if(generation.current!==version)return;
   active('diagram');setTarget(undefined);diagram.current.showTutorialViewport('compare-'+proof.phase);
   await awaitSurface({documentRef:session.documents.diagram,workspaceId:'diagram',viewportId:'compare-'+proof.phase},AbortSignal.any([session.signal,AbortSignal.timeout(12000)]));
   send({kind:'apply',phase:proof.phase,state:proof.destinationState,revision:proof.destinationRevision,sourceHash:proof.sourceHash,destinationHash:proof.destinationHash});
  }catch(err){if(generation.current===version)say(String(err));}finally{transfer.current=false;}
 }
 return <PracticeContext.Provider value><div className="guided-practice" onClickCapture={e=>{const event=e.nativeEvent;const source=readySurfaces(area).find(s=>s.view.documentRef===session.documents[area]&&s.view.viewportId===area+'-window');const target=source?.get()?.adapter.semanticReference?.(event);
  if(target?.locator.anchor==='command.search')recordingGesture(session.documents[area],event,source!.view.viewportId)?.({kind:'activation'});}} ref={root} aria-label="作者隔离录制练习" data-tutorial-practice="">
 <nav className="record-practice-controls" data-tutorial-author-input=""><strong>作者录制练习</strong><output>{session.phase==='paused'?'已暂停':session.phase==='preparing'?'准备中':'正在录制'}</output>
 <LiveRecordingUsage session={session}/>
 {area==='edit'&&<button disabled={session.phase!=='recording'} onClick={e=>observe(e.nativeEvent)}>记为工具栏观察</button>}<button disabled={session.phase==='preparing'||transfer.current} onClick={()=>session.phase==='paused'?session.resume():session.pause()}>{session.phase==='paused'?'继续录制':'暂停录制'}</button>
 <button disabled={session.phase==='preparing'||transfer.current} onClick={()=>session.stop()}>停止并审阅</button><button onClick={onCancel}>取消录制</button>{notice&&<output>{notice}</output>}</nav>
 {session.diagram&&<div className="guided-surface" hidden={area!=='diagram'} inert={session.phase!=='recording'}><Suspense fallback={<p>正在载入练习…</p>}><Diagram ref={mountDiagram} active={area==='diagram'} doc={session.diagram.states[0].doc} model={null} onMessage={say} onRevealCP={open} learningPractice={{authorRecording:true,initial:session.diagram,tutorial:{documentRef:session.documents.diagram,viewportId:'compare-before'},onChange:()=>{},onExit:()=>say('请从录制条结束练习')}}/></Suspense></div>}
 {edit&&<div className="guided-surface" hidden={area!=='edit'} inert={session.phase!=='recording'}>{target&&<div className="cp-return-bar"><span>{target.label}</span><button onClick={e=>void apply(e.nativeEvent)}>应用并返回</button></div>}<EditPractice recording={session} key={target?.session??session.id} id={session.documents.edit} initial={edit} onChange={d=>{if(session.phase==='paused'&&working.current&&working.current!==d)session.interrupt('暂停期间工程已改变，请重新录制');working.current=d;}}/></div>}
 </div></PracticeContext.Provider>;
}
