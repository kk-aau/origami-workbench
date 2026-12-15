import {appAsset} from '../app/webRuntime';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import type {DiagramProject} from '../app/diagramProject';
import {diagramBranchNumbering} from '../app/diagramBranches';
import {readPaperPatterns} from '../app/paperPatterns';
import type {DiagramFullAnimationEntry} from '../app/diagramFullAnimation';
import type {DiagramStepAnimationProps} from './DiagramStepAnimation';
import {startDiagramFullAnimation} from '../app/diagramFullAnimationTask';
import {sinkMotionProgress} from '../app/diagramPlaybackProgress';
import {playbackBreak,playbackEndFailure,preparationFailure,type PlaybackFailure} from '../app/diagramPlaybackRecovery';
import {SimulatorBridge,type SimulatorStatus} from '../engine/simulator';
import AppDialog from './AppDialog';
import AnimationPreparation from './AnimationPreparation';
import BlenderAnimationExport from './BlenderAnimationExport';
import AnimationSceneControls from './AnimationSceneControls';
import {useSimulationScene} from './useSimulationScene';
import {useDiagramAnimationCaptures} from './useDiagramAnimationCaptures';
import './DiagramStepAnimation.css';
import './DiagramFullAnimation.css';

type Playback={opening:DiagramFullAnimationEntry;closing?:DiagramFullAnimationEntry;span:number;duration:number};
type Progress=(index:number,message:string)=>void;
type PlanningSession=ReturnType<typeof startDiagramFullAnimation>;
/** One worker request can move from background preparation to foreground,
 * or become the required prefix of a later seek. Only its latest viewer
 * should see progress. A failure still belongs to the same physical step. */
function requestClip(session:PlanningSession,index:number,start:number,phase=0,watcher?:Progress){
  let latest:Parameters<Progress>|undefined;
  const promise=session.prepare(index,start,(i,message)=>{
    latest=[i,message];watcher?.(i,message);
  },phase);
  const item={index,start,phase,promise,pending:true,watch(fn:Progress){watcher=fn;if(latest)fn(...latest);}};
  const settled=()=>{item.pending=false;};
  // An unused background failure is observed here, but remains rejected
  // for a seek which actually depends on this step.
  void promise.then(settled,settled);
  return item;
}
function meshProgress(bundle:Playback,value:number){
  if(!bundle.closing)return value;
  return value<.5?sinkMotionProgress(bundle.opening.sinkPoseClock,2*value)/2:
    (1+sinkMotionProgress(bundle.closing.sinkPoseClock,2*value-1))/2;
}
type SinkPlayback={first:number;last:number;step:DiagramStepAnimationProps;operationIndex?:number;entries?:DiagramFullAnimationEntry[]};

/** One persistent viewport and an isolated, cancellable planning session. */
export default function DiagramFullAnimation({project,initialIndex,onClose,onLocateStep,sink}:{project:DiagramProject;initialIndex:number;onClose:()=>void;onLocateStep?:(id:string)=>void;sink?:SinkPlayback}){
  const first=sink?.first??0,last=sink?.last??project.steps.length-1;
  const authored=sink?.step.project??project;
  const numbering=useMemo(()=>authored.branchSteps?.length?diagramBranchNumbering(authored):undefined,[authored]);
  const stepLabel=(i:number)=>numbering?.stepLabels.get(authored.steps[i]?.id)??String(i+1);
  const cpLabel=(i:number)=>numbering?.cpLabels.get(authored.states[i]?.id)??'CP'+i;
  const iframe=useRef<HTMLIFrameElement>(null),bridge=useRef<SimulatorBridge|null>(null);
  const {apply:applyScene,saveError:sceneSaveError,controls:sceneControls}=useSimulationScene('diagram',command=>bridge.current?.send(command));
  const trigger=useRef(document.activeElement instanceof HTMLElement?document.activeElement:null);
  const task=useRef<PlanningSession|null>(null),work=useRef<ReturnType<typeof requestClip>|null>(null);
  const ticket=useRef(0),alive=useRef(false),closeRef=useRef(onClose);
  const activeRevision=useRef<string|null>(null);
  const position=useRef(0),running=useRef(false),startRef=useRef(first),indexRef=useRef(first),loadingRef=useRef(false);
  const desiredProgress=useRef(0),frameRef=useRef<{center:[number,number,number];radius:number}|null>(null);
  const [index,setIndex]=useState(first),[progress,setProgress]=useState(0),[playing,setPlaying]=useState(false),[loaded,setLoaded]=useState(false);
  const [preparing,setPreparing]=useState(`正在准备第 ${stepLabel(sink?.operationIndex??first)} 步…`),[failure,setFailure]=useState<PlaybackFailure|null>(null);
  const failedButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(failure?.kind==='step')failedButton.current?.scrollIntoView({block:'nearest',inline:'nearest'});},[failure]);
  const [bundle,setBundle]=useState<Playback|null>(null),[status,setStatus]=useState<SimulatorStatus|null>(null);
  const [speed,setSpeed]=useState(1),[pauseSeconds,setPauseSeconds]=useState(sink?0:1),[waiting,setWaiting]=useState(false);
  const entry=bundle?.closing&&progress>=.5?bundle.closing:bundle?.opening;
  const [rangeStart,setRangeStart]=useState(first),[seekValue,setSeekValue]=useState<number|null>(null);
  const requestedPosition=useRef(first);
  const [coloredCreases,setColoredCreases]=useState(false),[fixedInactive,setFixedInactive]=useState(false);
  const modes=useRef({coloredCreases,fixedInactive});modes.current={coloredCreases,fixedInactive};
  const captureTask=useRef<AbortController|null>(null);
  const seekTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  closeRef.current=onClose;
  const pause=useCallback(()=>{running.current=false;setPlaying(false);setWaiting(false);bridge.current?.send({type:'zhezhi-sim-pause'});},[]);
  const clearSeek=useCallback(()=>{
    if(seekTimer.current!==null)clearTimeout(seekTimer.current);
    seekTimer.current=null;
  },[]);
  const cancelWork=useCallback(()=>{
    clearSeek();ticket.current++;activeRevision.current=null;
    task.current?.cancel();task.current=null;work.current=null;loadingRef.current=false;
  },[clearSeek]);

  const openStep=useCallback(async(target:number,play=false,at=0,start=startRef.current)=>{
    if(target<first||target>last||captureTask.current)return;
    requestedPosition.current=target+at;
    clearSeek();
    // To reach a later step on this path we need this result anyway. Wait
    // once, then let only the most recent request extend the route. Seeking
    // backwards or starting independently must not wait for distant work.
    const prefix=!sink&&work.current?.start===start&&work.current.index<=target?work.current:null;
    if(!prefix&&work.current?.pending)cancelWork();
    activeRevision.current=null;work.current=prefix;
    const current=++ticket.current;
    loadingRef.current=true;running.current=play;setPlaying(play);setLoaded(false);setWaiting(false);setFailure(null);setStatus(null);setBundle(null);
    indexRef.current=target;setIndex(target);setSeekValue(null);setProgress(0);position.current=0;
    startRef.current=start;setRangeStart(start);setPreparing(sink?'正在准备完整开放沉折动画…':`正在准备第 ${stepLabel(target)} 步…`);bridge.current?.send({type:'zhezhi-sim-pause'});
    try{
      const report:Progress=(i,message)=>{
        if(alive.current&&ticket.current===current){
          setPreparing(sink?message:`第 ${stepLabel(i)} 步 · ${message}`);
        }
      };
      const prepare=(i:number,phase=0)=>{
        const saved=sink?.entries?.[i-first];
        if(saved)return Promise.resolve(saved);
        if(task.current&&start<task.current.origin){task.current.cancel();task.current=null;}
        task.current??=startDiagramFullAnimation(project,sink?{first,last}:undefined,start);
        work.current=requestClip(task.current,i,start,phase,report);
        return work.current.promise;
      };
      let beginning=sink?first:target;
      prefix?.watch(report);
      const ready=prefix?await prefix.promise:undefined;
      if(!alive.current||ticket.current!==current)return;
      let opening=ready&&prefix?.index===beginning&&prefix.phase===0?ready:await prepare(beginning);
      if(!alive.current||ticket.current!==current)return;
      // A request for the authored second step still opens the complete sink.
      if(!sink&&opening.opensSink===false&&opening.automaticSinkPhase===undefined&&beginning>0){
        beginning--;start=Math.min(start,beginning);startRef.current=start;setRangeStart(start);opening=await prepare(beginning);
        if(!alive.current||ticket.current!==current)return;
      }
      const automatic=opening.automaticSinkPhase===0;
      const closing=sink?await prepare(last):automatic?await prepare(beginning,.5):opening.opensSink?await prepare(beginning+1):undefined;
      if(!alive.current||ticket.current!==current)return;
      const span=closing&&!automatic?2:1;
      const nextBundle={opening,closing,span,duration:opening.duration+(closing?.duration??0)};
      const local=Math.min(1,Math.max(0,(requestedPosition.current-beginning)/span));
      position.current=local;desiredProgress.current=meshProgress(nextBundle,local);setProgress(local);
      indexRef.current=beginning;setIndex(beginning);setBundle(nextBundle);setPreparing('正在载入纸面…');
      const revision=`diagram-full:${crypto.randomUUID()}`;
      activeRevision.current=revision;
      const firstCamera=!frameRef.current;frameRef.current??=opening.cameraFrame;
      const connection=bridge.current!;
      connection.send({type:'zhezhi-sim-load',revision,fold:opening.plan.fold??opening.clip.fold,animation:opening.plan.animation,
        ...(closing?{sinkContinuation:{fold:closing.plan.fold??closing.clip.fold,animation:closing.plan.animation},initialProgress:desiredProgress.current}:{})});
      applyScene();
      if(sink){
        connection.send({type:'zhezhi-sim-fixed-inactive-layers',enabled:modes.current.fixedInactive});
        connection.send({type:'zhezhi-sim-crease-style',style:modes.current.coloredCreases?'assignment':'crease'});
      }
      if(firstCamera&&opening.clip.camera)connection.send({type:'zhezhi-sim-camera-pose',view:opening.clip.camera});
      connection.send({type:'zhezhi-sim-camera-frame',revision,...frameRef.current});
      connection.send({type:'zhezhi-sim-paper-print',patterns:project.basicSettings?.paperPatterns??readPaperPatterns(project.states.find(s=>s.id===project.steps[beginning].beforeId)?.doc.metadata?.paperPatterns)});
      connection.send({type:'zhezhi-sim-colors',...opening.clip.colors});
      connection.send({type:'zhezhi-sim-view',mode:'paper'});
      const rows=opening.plan.animation.layerTimeline?.at(-1)?.faceOrders??[];
      const order=rows.length?{sourceSignature:opening.plan.animation.sourceSignature,sourceFaceCount:opening.clip.initialGeometry?.geometry.faces.length??opening.clip.fold.faces_vertices!.length,faceOrders:rows}:null;
      connection.send({type:'zhezhi-sim-layer-order',revision,state:order?'ready':'unavailable',order});
      const next=beginning+span;
      if(!sink&&task.current&&next<=last&&!playbackEndFailure(opening,closing)){
        // Keep background work silent until the player actually asks for this step.
        work.current=requestClip(task.current,next,start);
      }
    }catch(error){
      if(!alive.current||ticket.current!==current)return;
      loadingRef.current=false;activeRevision.current=null;pause();setPreparing('');
      setFailure(preparationFailure(error,target,project.steps.length));
    }
  },[project,cancelWork,clearSeek,pause,first,last,sink,applyScene,numbering,authored]);
  const openRef=useRef(openStep);openRef.current=openStep;

  useEffect(()=>{
    alive.current=true;
    const frame=iframe.current!;
    const connection=new SimulatorBridge(frame,next=>{
      if(!alive.current)return;
      if(!next.entryUnavailable&&(!activeRevision.current||next.revision!==undefined&&next.revision!==activeRevision.current))return;
      setStatus(next);
      if(next.status==='loaded'){
        loadingRef.current=false;setLoaded(true);setPreparing('');
        connection.send({type:'zhezhi-sim-progress',value:desiredProgress.current});
      }else if(next.status==='error'){
        cancelWork();
        pause();setFailure({kind:'viewport',index:indexRef.current,message:next.error??next.message});setPreparing('');
      }
    });
    bridge.current=connection;
    let frameDocument:Document|null=null;
    const key=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();closeRef.current();}
      if(event.key==='Tab'){
        const dialog=frame.closest('dialog'),controls=Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select:not(:disabled),iframe,summary')??[]),i=controls.indexOf(frame);
        if(i>=0){event.preventDefault();controls[(i+(event.shiftKey?-1:1)+controls.length)%controls.length]?.focus();}
      }
    };
    const attach=()=>{frameDocument?.removeEventListener('keydown',key,true);frameDocument=frame.contentDocument;frameDocument?.addEventListener('keydown',key,true);};
    frame.addEventListener('load',attach);attach();
    const visibility=()=>{if(document.hidden)pause();};document.addEventListener('visibilitychange',visibility);
    void openRef.current(first);
    return()=>{alive.current=false;captureTask.current?.abort();cancelWork();if(seekTimer.current)clearTimeout(seekTimer.current);frame.removeEventListener('load',attach);frameDocument?.removeEventListener('keydown',key,true);document.removeEventListener('visibilitychange',visibility);connection.dispose();bridge.current=null;requestAnimationFrame(()=>{if(!alive.current&&trigger.current?.isConnected)trigger.current.focus({preventScroll:true});});};
  },[cancelWork,pause,first]);

  useEffect(()=>{
    if(!playing||!loaded||!bundle||failure||progress>=1)return;
    let id=0,lastTick=performance.now(),sent=0;
    const tick=(now:number)=>{
      if(!running.current)return;
      position.current=Math.min(1,position.current+Math.min(100,now-lastTick)*speed/bundle.duration);lastTick=now;
      if(now-sent>=32||position.current===1){setProgress(position.current);bridge.current?.send({type:'zhezhi-sim-progress',value:meshProgress(bundle,position.current)});sent=now;}
      if(position.current<1)id=requestAnimationFrame(tick);
    };
    id=requestAnimationFrame(tick);return()=>cancelAnimationFrame(id);
  },[playing,loaded,bundle,speed,failure,progress>=1]);

  useEffect(()=>{
    if(!playing||!loaded||!bundle||progress<1||status?.status!=='paused'||(status.progress??0)<1||failure)return;
    const problem=playbackEndFailure(bundle.opening,bundle.closing,status.strain);
    if(problem){pause();setFailure(problem);return;}
    const next=index+bundle.span;
    if(next>last){pause();return;}
    setWaiting(true);
    if(pauseSeconds<0){running.current=false;setPlaying(false);return;}
    const timer=setTimeout(()=>void openRef.current(next,true),pauseSeconds*1000);
    return()=>clearTimeout(timer);
  },[playing,loaded,progress,status?.status,status?.progress,status?.strain,index,pauseSeconds,failure,bundle,pause,last,sink]);

  function showPosition(value:number){
    if(!bundle)return;
    position.current=value;setProgress(value);setSeekValue(null);
    bridge.current?.send({type:'zhezhi-sim-progress',value:meshProgress(bundle,value)});
  }
  function play(){
    if(failure)return;
    if(progress>=1&&bundle){
      if(unconfirmed&&!sink){pause();setFailure(unconfirmed);return;}
      const next=index+bundle.span;
      if(next>last&&index===startRef.current){showPosition(0);}
      else {void openStep(next>last?startRef.current:next,true);return;}
    }
    running.current=true;setPlaying(true);setWaiting(false);
    if(!loaded&&!preparing)void openStep(index,true);
  }
  function seek(value:number){
    if(running.current)pause();clearSeek();
    if(loaded&&!failure&&bundle&&value>=index&&(value<index+bundle.span||value===last+1&&index+bundle.span===value)){showPosition((value-index)/bundle.span);return;}
    setSeekValue(value);
    const target=Math.min(last,Math.floor(value)),at=value>=last+1?1:value-target;
    if(loadingRef.current&&!activeRevision.current&&target===indexRef.current){
      requestedPosition.current=value;
      setSeekValue(null);
      return;
    }
    seekTimer.current=setTimeout(()=>void openStep(target,false,at,Math.min(startRef.current,target)),180);
  }
  function restart(start:number){cancelWork();frameRef.current=null;void openStep(start,true,0,start);}
  function stop(){
    cancelWork();pause();setSeekValue(null);setPreparing('');setLoaded(false);setBundle(null);setFailure(null);
  }
  const secondHalf=!!bundle?.closing&&progress>=.5;
  const splitSteps=bundle?.span===2;
  const displayedIndex=index+(splitSteps&&secondHalf?1:0),sourceProgress=splitSteps?(progress*2-(secondHalf?1:0)):progress;
  const breakpoint=sink?undefined:playbackBreak(project,failure,stepLabel);
  const focusIndex=breakpoint?.index??displayedIndex;
  const currentStep=project.steps[focusIndex],atEnd=loaded&&progress===1&&!playing&&!failure;
  const unconfirmed=atEnd&&bundle&&playbackEndFailure(bundle.opening,bundle.closing,status?.status==='paused'&&(status.progress??0)>=1?status.strain:undefined);
  const complete=atEnd&&!unconfirmed&&index+(bundle?.span??1)>last;
  const partial=!sink&&rangeStart>first;
  const preparingText=!sink&&index>rangeStart?`正在准备连续播放（第 ${stepLabel(rangeStart)} 至第 ${stepLabel(index)} 步）`:'正在准备演示';
  const failureText=failure?.kind==='viewport'?'演示画布载入失败':failure?.kind==='preparation'?'演示准备失败':sink?'开放沉折未通过验证':'连续演示在此步中断';
  const stateText=failure?failureText:preparing?preparingText:unconfirmed?'预览已到末尾，终点未通过验证':waiting?(pauseSeconds<0?'本步完成，等待继续':'本步完成，稍后继续'):complete?(sink?'开放沉折完成':partial?'本段演示结束':'全程演示结束'):playing?'正在播放':loaded?'已暂停':'已手动停止准备';
  const warnings=failure?[]:[...(entry?.clip.warnings??[]),...(entry?.plan.warnings??[])];
  const timelineLabel=sink?'开放沉折进度':'全程折叠进度';
  const phase=progress===1?(failure||unconfirmed?'沉折终点待确认':'开放沉折完成'):progress===.5?'撑开姿态':secondHalf?'向内沉入':'撑开纸层';
  const automaticLabel=bundle?.closing&&!failure?` · ${phase}`:'';
  const displayedStep=stepLabel(sink?.operationIndex??focusIndex),fromCP=sink?.operationIndex??first,toCP=sink?.operationIndex!==undefined?fromCP+1:last+1;
  const displayPercent=Math.round(100*(sink?progress:sourceProgress));
  const independentStart=!sink&&index>rangeStart&&!status?.entryUnavailable&&
    <button type="button" title="使用本步保存的起始姿态，重新计算本步及后续动作" onClick={()=>restart(index)}>从第 {stepLabel(index)} 步独立播放</button>;
  const independentNext=breakpoint?.next;
  const showRequestedStart=!!breakpoint&&breakpoint.index<=index&&!!independentStart;
  const showInitialStart=initialIndex>0&&!(showRequestedStart&&initialIndex===index)&&initialIndex!==independentNext;
  const timelinePosition=seekValue??breakpoint?.index??index+progress*(bundle?.span??1);
  const timelineText=breakpoint?`第 ${displayedStep} 步 · 连续演示中断`:`第 ${displayedStep} 步 · ${displayPercent}%`;
  function retry(){
    cancelWork();
    if(status?.entryUnavailable)iframe.current?.contentWindow?.location.reload();
    if(breakpoint)void openStep(breakpoint.index,false,0,Math.min(rangeStart,breakpoint.index));
    else void openStep(displayedIndex,false,sourceProgress);
  }
  const {busy:capturing,error:captureError,capture,controls:figurePoints}=useDiagramAnimationCaptures({
    bridge,task:captureTask,progress,title:`开放沉折 · 第 ${displayedStep} 步`,ready:loaded&&!failure,
    pauseAtFrame:()=>{if(running.current)showPosition(progress);pause();},close:onClose,saveFigures:sink?.step.onCaptureFigures,
  });
  return <AppDialog title={sink?`步骤动画 · 开放沉折（${cpLabel(fromCP)} → ${cpLabel(toCP)}）`:`全程折叠演示 · ${project.name}`} onClose={onClose} size="workspace" className="diagram-animation-dialog diagram-full-animation" unwrapped>
    <div className="diagram-full-heading"><div><strong>{sink?`第 ${displayedStep} 步 · ${phase}`:`第 ${displayedStep} / ${project.steps.length} 步${currentStep.title?' · '+currentStep.title:''}${automaticLabel}`}</strong><p role="status" className={failure?'is-error':''}>{stateText}</p></div><div className="diagram-full-views">
      {sink&&<><button aria-pressed={coloredCreases} disabled={!loaded} onClick={()=>{setColoredCreases(!coloredCreases);bridge.current?.send({type:'zhezhi-sim-crease-style',style:coloredCreases?'crease':'assignment'});}}>折痕样式</button>
        <button aria-pressed={fixedInactive} disabled={!loaded} onClick={()=>{setFixedInactive(!fixedInactive);bridge.current?.send({type:'zhezhi-sim-fixed-inactive-layers',enabled:!fixedInactive});}}>固定未参与纸层</button></>}
      <AnimationSceneControls {...sceneControls}/>
      {(['front','back','isometric'] as const).map((preset,i)=><button key={preset} disabled={!loaded||!!failure} aria-pressed={status?.view===preset} onClick={()=>bridge.current?.send({type:'zhezhi-sim-camera',preset})}>{['正面','背面','立体'][i]}</button>)}</div></div>
    <div className="diagram-animation-stage">
      <iframe ref={iframe} src={appAsset('simulator/index.html')} title={sink?'开放沉折步骤动画画布':'全程折叠演示画布'} inert={!loaded||!!failure} tabIndex={!loaded||failure?-1:0}/>
      {preparing&&<AnimationPreparation key={rangeStart} message={preparing} stop={stop}>{independentStart}</AnimationPreparation>}
      {!loaded&&!preparing&&!failure&&<div className="diagram-animation-loading"><p>已手动停止准备。可以从原起点重新准备第 {displayedStep} 步。</p><div className="diagram-preparation-actions"><button onClick={play}>重新准备</button>{independentStart}</div></div>}
      {failure&&<div className="diagram-full-failure"><div className="diagram-animation-error">
        <div role="alert">
          <strong>{breakpoint?`第 ${breakpoint.label} 步未通过连续演示校验`:sink&&failure.kind==='step'?`第 ${stepLabel(sink.operationIndex??failure.index)} 步暂时无法继续`:failureText}</strong>
          <p>{failure.message}</p>
          {breakpoint&&<p className="diagram-full-boundary">{breakpoint.index!==displayedIndex&&`原目标为第 ${stepLabel(displayedIndex)} 步。`}{breakpoint.boundary}</p>}
        </div>
        <div className="diagram-full-error-actions">
          {breakpoint&&onLocateStep&&<button className="diagram-animation-primary" onClick={()=>{cancelWork();pause();onLocateStep(breakpoint.id);}}>回到第 {breakpoint.label} 步编辑</button>}
          <button onClick={retry}>{status?.entryUnavailable?'重新载入画布':breakpoint?`重试第 ${breakpoint.label} 步`:'重试'}</button>
          {breakpoint&&breakpoint.index!==displayedIndex&&<button onClick={()=>{cancelWork();void openStep(displayedIndex,false,sourceProgress);}}>重试至第 {stepLabel(displayedIndex)} 步</button>}
        </div>
        {(independentNext!==undefined||showRequestedStart)&&<div className="diagram-full-independent">
          <p>独立播放使用起播步保存的姿态，无法确认它与前段的衔接。</p>
          <div className="diagram-full-error-actions">
            {showRequestedStart&&independentStart}
            {independentNext!==undefined&&independentNext!==index&&<button onClick={()=>restart(independentNext)}>从第 {stepLabel(independentNext)} 步独立播放</button>}
          </div>
        </div>}
      </div></div>}
      {loaded&&!failure&&<div className="diagram-animation-viewhint">拖动旋转 · 滚轮缩放 · 切步保留视角</div>}
    </div>
    <footer className="diagram-animation-controls">
      {currentStep.description&&<p className="diagram-full-description">{currentStep.description}</p>}
      <div className="diagram-full-progress"><span>{sink?'开放沉折进度':partial?'独立播放进度':'全程进度'}</span><output>{timelineText}</output></div>
      <input className="diagram-animation-timeline" aria-label={timelineLabel} aria-valuetext={timelineText} type="range" min={first} max={last+1} step="0.001" disabled={capturing||!!sink&&!loaded} value={timelinePosition} onChange={event=>seek(Number(event.target.value))}/>
      {figurePoints}
      {sink?<nav className="diagram-full-steps" aria-label="开放沉折关键姿态">
        {[[first,'起始'],[last,'撑开姿态'],[last+1,'开放沉折完成']].map(([at,label])=><button key={at} aria-current={timelinePosition===at?'step':undefined} disabled={capturing||!loaded} onClick={()=>seek(Number(at))}>{label}</button>)}
      </nav>:<nav className="diagram-full-steps" aria-label="演示步骤">{project.steps.map((s,i)=><button key={s.id} ref={i===breakpoint?.index?failedButton:undefined} data-breakpoint={i===breakpoint?.index||undefined} aria-current={i===focusIndex?'step':undefined} title={`第 ${stepLabel(i)} 步${s.title?` · ${s.title}`:''}${i===breakpoint?.index?' · 连续演示中断':''}`} onClick={()=>i===breakpoint?.index?retry():seek(i)}>{stepLabel(i)}</button>)}</nav>}
      <div className="diagram-full-playbar">
        <div className="diagram-animation-play-buttons">
          {!sink&&<button disabled={focusIndex===first} onClick={()=>seek(focusIndex-1)}>上一步</button>}
          <button className="diagram-animation-primary" disabled={!!failure||capturing||!!sink&&!!preparing} onClick={playing?pause:play}>{playing?'暂停':waiting?'继续下一步':complete?'重播':'播放'}</button>
          {sink?<>{!complete&&<button disabled={capturing||!loaded} onClick={()=>{showPosition(0);running.current=true;setPlaying(true);}}>重播</button>}
            {sink.step.onCapture&&<button disabled={!loaded||!!failure||capturing} onClick={()=>void capture(sink.step.onCapture)}>截取本步图片</button>}
            {sink.step.onCaptureFigure&&<button disabled={!loaded||!!failure||capturing} onClick={()=>void capture(sink.step.onCaptureFigure)}>存为过程图</button>}</>
            :<button disabled={!!failure||!!unconfirmed||displayedIndex===last} onClick={()=>{if(splitSteps&&!secondHalf)showPosition(.5);else void openStep(displayedIndex+1);}}>下一步</button>}
        </div>
        <label>速度<select aria-label={sink?'开放沉折动画播放速度':'全程演示播放速度'} value={speed} onChange={e=>setSpeed(Number(e.target.value))}>{[.5,1,2].map(v=><option key={v} value={v}>{v}×</option>)}</select></label>
        {!sink&&<label>步间停顿<select aria-label="步间停顿" value={pauseSeconds} onChange={e=>setPauseSeconds(Number(e.target.value))}><option value="0">不停顿</option><option value="0.5">0.5 秒</option><option value="1">1 秒</option><option value="2">2 秒</option><option value="-1">手动继续</option></select></label>}
        {!sink&&<div className="diagram-full-start"><button onClick={()=>restart(0)}>从头播放</button>{showInitialStart&&<button onClick={()=>restart(initialIndex)}>从第 {stepLabel(initialIndex)} 步独立播放</button>}</div>}
      </div>
      <BlenderAnimationExport source={{project,speed,pauseSeconds,...(sink?{range:{first,last},viewStep:last,view:sink.entries?.[0]?.clip.camera,operationIndex:sink.operationIndex}:{})}} position={loaded&&!failure?{stepIndex:displayedIndex,progress:sourceProgress}:undefined} target={sink?{documentId:sink.step.blenderDocumentId,stepId:sink.step.stepId}:undefined}/>
      {partial&&<p className="diagram-full-note" role="status">从第 {stepLabel(rangeStart)} 步独立播放。此前的步骤未参与本段衔接校验。</p>}
      {captureError&&<p className="diagram-full-note" role="alert">{captureError}</p>}
      {sceneSaveError&&<p className="diagram-full-note" role="alert">{sceneSaveError}</p>}
      {warnings.length>0&&<details className="diagram-animation-warnings"><summary>本步提示 · {warnings.length}</summary><ul>{warnings.map((w,i)=><li key={i}>{w}</li>)}</ul></details>}
    </footer>
  </AppDialog>;
}
