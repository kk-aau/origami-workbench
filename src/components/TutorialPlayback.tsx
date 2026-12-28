import {confirmWorkbench} from '../ui/decisions';
import {useEffect,useLayoutEffect,useReducer,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {type Control,type LearningGrant} from '../tutorial/runtime';
import {type Mode,type TargetRef,type TutorialDocument} from '../tutorial/contracts';
import {coreModules} from '../tutorial/modules';
import {loadTutorial} from '../tutorial/schema';
import {exampleTutorial} from '../tutorial/examples';
import {LocalPlayback,type DrawLease,type PlaybackSurface} from '../tutorial/localPlayback';
import {TutorialPlaybackOverlay} from './TutorialPlaybackOverlay';
import {useTutorialSpace} from './useTutorialSpace';

import {TutorialSession,type ActivateSurface} from '../tutorial/session';
type Session=TutorialSession;
export type PlaybackLaunch={doc:TutorialDocument;mode:Mode;initial?:string;activate?:ActivateSurface;cancelNavigation?:()=>void;learning?:LearningGrant;savePosition?:()=>Promise<void>;targetNames?:Record<string,string>;moduleNames?:Record<string,string>};
export type PlaybackExit=React.RefObject<(()=>Promise<boolean>)|undefined>;
type Props={onRuntime?:(runtime:TutorialSession['runtime'])=>void;exitControl?:PlaybackExit;launch?:PlaybackLaunch;onExit?:(record?:string)=>void;targets:TargetRef[];surface:()=>PlaybackSurface|undefined;disabled?:boolean;onOpen?:(active:boolean)=>void};
const playerIcons={
  pause:'M8 5v14M16 5v14',
  resume:'M6 4.5 19 12 6 19.5Z',
  back:'M15 5l-7 7 7 7',
  replay:'M4 4v6h6M4.3 10a8 8 0 1 1 .7 6',
  exit:'M10 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h5M10 12h11m-4-4 4 4-4 4',
  done:'M4 12l5 5L20 6',
};
function PlayerIcon({name}:{name:keyof typeof playerIcons}){
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={name==='pause'?3:2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={playerIcons[name]}/></svg>;
}
function Feedback({port,lease,entry}:{port:LocalPlayback;lease:DrawLease;entry?:string}){
  const {spec}=lease;
  const row=port.log.slice().reverse().find(r=>r.entry===entry&&(!spec.sourceModule||r.moduleId===spec.sourceModule)&&(r.type==='mismatch'||r.type==='satisfied'));
  const [visible,setVisible]=useState<typeof row>();
  useEffect(()=>{
    setVisible(row);if(!row)return;
    const timer=setTimeout(()=>setVisible(undefined),Number(spec.duration));return ()=>clearTimeout(timer);
  },[row,spec]);
  if(!visible||visible!==row)return null;
  const mismatch=row.type==='mismatch';
  return <p role="status" data-tutorial-feedback={row.type} style={{color:String(spec[mismatch?'errorColor':'successColor'])}}>{String(spec[mismatch?'errorText':'successText']||row.message)}</p>;
}
export default function TutorialPlayback({targets,surface,disabled,onOpen,launch,onExit,exitControl,onRuntime}:Props){
  const live=useRef(surface);live.current=surface;
  const [shown,setShown]=useState(false),[error,setError]=useState(''),[mode,setMode]=useState<Mode>('debug');
  const input=useRef<unknown>(undefined),fileToken=useRef(0),session=useRef<Session>(undefined),entry=useRef<HTMLButtonElement>(null);
  const [,draw]=useReducer(n=>n+1,0);
  const release=()=>{fileToken.current++;session.current?.close();session.current=undefined;};
  const controls=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{const node=controls.current;if(!launch||!node)return;const root=node.ownerDocument.documentElement;
    const measure=()=>root.style.setProperty('--tutorial-player-space',Math.ceil(node.getBoundingClientRect().height)+'px');measure();const observer=new ResizeObserver(measure);observer.observe(node);return ()=>{observer.disconnect();root.style.removeProperty('--tutorial-player-space');};
  },[launch]);
  const closing=useRef(false);
  const close=async(discard=false)=>{if(closing.current)return;closing.current=true;
    if(discard&&!await confirmWorkbench('本次未确认的操作会丢失。下次学习将从最后保存的步骤开始。',{title:'退出教学？',accept:'放弃并退出',cancel:'继续学习',danger:true})){closing.current=false;return;}
    launch?.cancelNavigation?.();
    if(launch?.learning&&!discard){const snap=session.current?.runtime.snapshot;
      if(snap?.status==='saving'||snap?.diagnostics.at(-1)?.code==='save'&&snap.status==='blocked'){closing.current=false;setError('请先确认或重试当前进度提交');return;}
      try{await launch.savePosition?.();}catch(e){closing.current=false;setError(String(e));return;}
    }
    closing.current=false;const c=session.current,record=c&&launch&&launch.mode!=='preview'?{mode:launch.mode,...c.runtime.snapshot,events:c.events,resources:c.port.resources}:undefined;release();onOpen?.(false);setShown(false);setError('');entry.current?.focus({preventScroll:true});onExit?.(record&&JSON.stringify({...record,adaptersAfterExit:c!.adapters.size}));};
  useLayoutEffect(()=>{if(!exitControl)return;exitControl.current=async()=>{await close();return !session.current;};return ()=>{exitControl.current=undefined;};});
  useEffect(()=>()=>release(),[]);
  useEffect(()=>{if(disabled&&shown)close();},[disabled,shown]);
  const currentSurface=surface(),context=currentSurface?.adapter.context();
  useEffect(()=>{session.current?.port.invalidate();},[context?.revision,context?.canvasReady,currentSurface?.selection,currentSurface?.policy]);
  useEffect(()=>{if(!launch)return;
    const c=session.current,ctx=live.current()?.adapter.context();
    if(c&&ctx&&launch.mode==='preview'&&c.ownerKey===JSON.stringify([ctx.windowId,ctx.revision])&&c.runtime.updatePreview(launch.doc))return;
    start();
  },[launch]);
  function start(){
    try{
      release();const s=live.current();if(!s)throw Error('视口尚未就绪');
      const owner=s.node.ownerDocument,{registry}=coreModules(),doc=loadTutorial(launch?.doc??input.current??exampleTutorial(targets),registry);
      const sessionOwner=new TutorialSession(doc,registry,()=>live.current(),launch?.mode??mode,launch?.learning,launch?.activate,draw,close);
      session.current=sessionOwner;onRuntime?.(sessionOwner.runtime);setError('');sessionOwner.runtime.start(launch?.initial);draw();
    }catch(e){setError(String(e));}
  }
  const current=session.current,snap=current?.runtime.snapshot;
  function control(action:Control){if(snap?.address)current?.runtime.control(action,snap.address);}
  const status=snap?.status??'idle',owner=launch?(surface()?.node.ownerDocument??document):entry.current?.ownerDocument;
  const preview=launch?.mode==='preview',visible=shown||!!launch;
  const confirmations=[...current?.port.layers??[]].filter(r=>r.spec.kind==='confirm');
  const step=snap?.stepIndex===undefined?undefined:current?.doc.steps[snap.stepIndex];
  function waiting(rule:NonNullable<NonNullable<typeof snap>['condition']>):string{
    if(rule.truth==='unknown')return '尚未确定，请检查当前工具、目标及视口';
    if(rule.op==='not')return '请使指定的实时状态不再成立';
    if(rule.op==='leaf'){
      const m=step?.modules.find(m=>m.id===rule.moduleId);if(!m)return '';
      const name=m.targetIds.map(id=>launch?.targetNames?.[id]).filter(Boolean).join('、')||'指定目标';
      if(m.type==='core.workspaceReached')return '请使用工作区或 CP 视口切换控件，到达指定视口';if(m.type==='core.cpTransfer')return m.config.direction==='apply'?'将修改应用回来源折序':'在折痕编辑中打开当前 CP';
      if(m.type==='core.layerOrder')return m.config.action==='inspectLayers'?'请在标记处悬停，观察主图右上角的纸层顺序':'请按提示操作并核对纸面编号';
      if(m.type==='core.paperScope')return m.config.action==='selectSet'?'在操作后 CP 中选中指定的纸面':m.config.action==='openScope'?'请开启操作后 CP 的选择纸面':m.config.action==='observeTop'?'移动到主图纸面，停留片刻':'在操作后 CP 里选择表层对应面';
      if(m.type==='core.stepAnimation')return '请看完本步动画，再关闭动画窗口';
      if(m.type==='core.diagramResult'){
        if(m.config.result==='drawn')return m.config.effect==='precrease'?'使用预折效果':m.config.effect==='fold'?'使用折叠效果':'核对实际折痕';
        if(m.config.result==='fixed')return '请在纸面上点选保持不动的一侧';
        if(m.config.result==='deleted')return '请删除后续步骤，返回绘线步骤';
        return m.config.result==='fixed-required'?'请点击下一步，查看选面提示':'请进入下一步，等待折图计算完成';
      }
      if(m.type==='core.diagramLineStart')return '请在线段起点单击';if(m.type==='core.diagramLine')return '按顺序连接两端，并画出指定线型';
      if(m.type==='core.assignmentState')return m.config.requireChange?'请实际切换新线类型':'请核对当前新线类型';if(m.type==='core.toolState')return '切换到指定工具';if(m.type==='core.newCrease')return '绘制符合位置与线型的折痕';if(m.type==='core.solvedCP')return '等待指定 CP 的实际计算结果';
      return m.type==='core.confirm'?String(m.config.label):m.type==='core.selectionCheck'?'选择'+name:'点击'+name;
    }
    const children=rule.children??[];
    if(rule.op==='sequence'){const next=children[rule.cursor??0];return next?'依次操作 · '+waiting(next):'已按顺序完成';}
    return children.filter(c=>!c.met).map(waiting).join(rule.op==='all'?'，并且':'，或');
  }
  const hint=status==='active'&&snap?.condition&&!snap.canConfirm?waiting(snap.condition):'';
  const importantHint=hint&&(snap?.condition?.truth==='unknown'||snap?.condition?.op!=='leaf');
  const stepTitle=current?.port.stepPrompt||current?.port.accessPrompt||(snap?.stepId&&current?.names.get(snap.stepId));
  const finished=status==='finished';
  const number=snap&&!snap.graph&&snap.stepIndex!==undefined?snap.stepIndex+1:undefined;
  const contextTitle=[current?.doc.title,hint].filter(Boolean).join('\n');
  const standardNext=!!snap?.canConfirm&&(!confirmations.length||snap.completionMode==='hybrid');
  const singleClaim=snap?.canConfirm&&snap.completionMode==='manual'&&confirmations.length===1?confirmations[0]:undefined;
  useTutorialSpace(visible&&!preview?owner:undefined,standardNext?()=>control('next'):singleClaim?
    e=>current?.port.confirm(e,singleClaim.binding.moduleId,true,()=>control('self-confirm')):undefined);
  return <>{!launch&&<button type="button" ref={entry} disabled={disabled} onClick={()=>{onOpen?.(true);setShown(true);}}>播放教学 V2</button>}
    {preview&&(error||status==='blocked')&&<p role="alert">{error||snap?.diagnostics.at(-1)?.message}</p>}
    {visible&&!preview&&owner&&createPortal(<section ref={controls} className="tutorial-play-controls tutorial-player-dock" aria-label="V2 教学播放" data-tutorial-author-input="" data-play-status={status} data-play-step={snap?.stepId??''} data-play-session={snap?.address?.sessionId} data-play-entry={snap?.address?.stepEntryId} onKeyDown={e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();close();}}}>
      <div className="tutorial-player-row">
        <div className="tutorial-player-task" aria-live="polite" aria-atomic="true" title={contextTitle} aria-description={contextTitle}>
          {finished?<span className="tutorial-player-count"><PlayerIcon name="done"/></span>:
            snap?.graph?<span className="tutorial-player-visits" aria-label="步骤进度">第 {snap.graph.visit} 次到访 · 已完成 {snap.graph.completedSteps} 步</span>:
            number!==undefined&&<span className="tutorial-player-count" aria-label="步骤进度"><b>{number}</b> / {snap?.stepCount}</span>}
          <strong>{finished?'教学已完成':stepTitle||hint||'教学播放'}</strong>
        </div>
        {number!==undefined&&snap&&!finished&&<div className="tutorial-player-track" aria-hidden="true">
          {snap.stepCount<=12?Array.from({length:snap.stepCount},(_,i)=><i key={i} data-reached={i<number}/>):<i data-reached="true" style={{flexBasis:number/snap.stepCount*100+'%'}}/>}
        </div>}
        <div className="tutorial-player-feedback">
          {status==='active'&&current&&[...current.port.layers].filter(l=>l.spec.kind==='feedback').map(l=><Feedback key={l.binding.moduleId} port={current.port} lease={l} entry={snap?.address?.stepEntryId}/>)}
        </div>
        <div className="tutorial-player-actions">
      {launch?.mode==='learn'&&!launch.learning&&<small>草稿试播 · 不记录正式进度</small>}
      {!launch&&(!current||status==='finished')&&<><label>模式<select value={mode} onChange={e=>setMode(e.target.value as Mode)}><option value="debug">本地调试</option><option value="preview">仅预览</option><option value="learn">本次学习</option></select></label>
      <label>载入教程 JSON<input type="file" accept=".json" onChange={async e=>{const f=e.target.files?.[0];if(!f)return;const token=++fileToken.current;try{const v=JSON.parse(await f.text());if(fileToken.current===token){input.current=v;setError('');draw();}}catch(err){if(token===fileToken.current)setError(String(err));}}}/></label>
      <button onClick={start}>开始播放</button></>}
      {status==='saving'&&<small role="status">正在确认本步学习进度</small>}
      {['active','paused','blocked'].includes(status)&&snap?.canBack&&<button aria-label="上一步" title="返回上一个教学步骤" onClick={()=>control('back')}><PlayerIcon name="back"/><span>上一步</span></button>}
      {['active','paused'].includes(status)&&<button aria-label="重播本步" title="重播本步" onClick={()=>control('replay')}><PlayerIcon name="replay"/><span>重播本步</span></button>}
      {status==='active'&&<button aria-label="暂停" title="暂停" onClick={()=>{control('pause');void launch?.savePosition?.().catch(e=>setError(String(e)));}}><PlayerIcon name="pause"/><span>暂停</span></button>}
      {status==='paused'&&!snap?.accessing&&<button className="tutorial-player-primary" onClick={()=>control('resume')}><PlayerIcon name="resume"/>继续播放</button>}
      {status==='blocked'&&<button className="tutorial-player-primary" onMouseDown={e=>e.preventDefault()} onClick={()=>control('retry')}>重试本步</button>}
      {status==='active'&&snap?.allowSkip&&<button onClick={()=>control('skip')}>跳过本步</button>}
      {status==='active'&&(launch?.mode??mode)==='debug'&&<button onClick={()=>control('debug-skip')}>调试跳步</button>}
      {status==='active'&&confirmations.map(row=><button className="tutorial-player-primary" key={snap?.address?.stepEntryId+'-'+row.binding.moduleId} aria-keyshortcuts={row===singleClaim?'Space':undefined} onClick={e=>current?.port.confirm(e.nativeEvent,row.binding.moduleId,snap?.completionMode==='manual',()=>control('self-confirm'))}>{String(row.spec.label)}{row===singleClaim&&<kbd aria-hidden="true">空格</kbd>}</button>)}
      {standardNext&&<button className="tutorial-player-primary" key={snap?.address?.stepEntryId} aria-keyshortcuts="Space" onClick={e=>{if(e.detail<=1)control('next');}}>确认并继续<kbd aria-hidden="true">空格</kbd></button>}
      {launch?.learning&&(error||status==='blocked')&&<button onClick={()=>void close(true)}>退出并保留上次确认进度</button>}
      <button className="tutorial-play-exit" aria-label="退出教学" title="退出教学" onClick={()=>void close()}><PlayerIcon name="exit"/><span>退出教学</span></button>
        </div>
      </div>
      {(error||status==='blocked')&&<p role="alert">{error||snap?.diagnostics.at(-1)?.message}</p>}
      {importantHint&&stepTitle&&<small role="status">{hint}</small>}
      {current?.port.restricted&&<small role="status">{current.port.policyConflict?'允许集合无交集，暂停或退出可解除':'当前仅允许选择指定目标'}</small>}
      {current&&launch?.mode==='debug'&&snap&&<details className="tutorial-debug-summary"><summary>调试状态 · {snap.modules.length} 个模块</summary>
        {launch.initial&&<p>从「{current.names.get(launch.initial)}」起步。先前步骤的动作和视觉效果从空状态开始。</p>}
        {snap.graph&&<details><summary>实际访问与路由</summary><ol>{snap.graph.transitions.slice(-20).map((t,i)=><li key={i}>{current.names.get(t.from)??t.from} · {({completed:'完成',skipped:'跳过','debug-skipped':'调试跳过',error:'业务错误',retry:'重试',back:'返回',replay:'重播'})[t.action]} → {'stepId' in t.to?current.names.get(t.to.stepId)??t.to.stepId:t.to.end==='exited'?'纠错退出':'完成'}{t.errorCode&&' · '+t.errorCode}</li>)}</ol></details>}
        <p>活动计时器 {snap.activeTimers} · 当前覆盖层 {current.port.layers.size}</p>
        {snap.condition&&<p>{snap.canConfirm?'已满足完成条件':waiting(snap.condition)}{snap.condition.cursor!==undefined?' · 顺序进度 '+snap.condition.cursor+'/'+snap.condition.children?.length:''}</p>}
        <ul>{snap.modules.map(m=><li key={m.id}>{launch.moduleNames?.[m.id]??m.type} · {m.satisfied?'检测已满足':m.state==='active'?'已激活':m.state==='starting'?'启动中':m.state==='delayed'?'延时中':'等待依赖'}</li>)}</ul>
        {snap.diagnostics.slice(-3).map((d,i)=><p key={i}>{d.message}</p>)}
      </details>}
      {current&&(launch?.mode??mode)!=='learn'&&<details><summary>运行记录</summary><pre>{JSON.stringify({layers:current.port.layers.size,resources:current.port.resources,modules:snap?.modules,condition:snap?.condition,ticket:snap?.ticket,diagnostics:snap?.diagnostics,activeTimers:snap?.activeTimers,step:snap?.stepId,events:current.port.log,outcomes:snap?.outcomes,learnerProgress:snap?.learnerProgress},null,2)}</pre></details>}
    </section>,owner.body)}
    {visible&&current&&!current.port.stepPrompt&&current.port.layers.size>0&&<TutorialPlaybackOverlay port={current.port}
      drawingStep={!preview&&status==='active'?step?.modules.find(m=>['core.diagramLineStart','core.diagramLine','core.newCrease'].includes(m.type)):undefined}/>}</>;
}
