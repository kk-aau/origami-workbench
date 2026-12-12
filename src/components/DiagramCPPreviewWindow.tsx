import {isTutorialAuthorInput} from '../tutorial/targets/authorInput';
import {DiagramCanvasStyleContext,defaultDiagramCanvasStyle,type DiagramCanvasStyle} from '../app/workspaceCanvasStyle';
import {diagramCPChanges} from '../app/diagramCPPresentation';
import {useEffect,useMemo,useRef,useState} from 'react';
import {startDiagramGeometry} from '../app/diagramGeometryTask';
import {diagnosticHighlights} from '../app/diagnosticHighlights';
import type {DiagnosticResult} from '../core/types';
import {JunctionWarningSwitch,JunctionWarnings} from './JunctionWarnings';
import {TutorialTargetLibrary} from './TutorialCPPicker';
import type {CPScope} from '../tutorial/targets/cp';
import DiagramCPInteractive,{type DiagramCPHit} from './DiagramCPInteractive';
import DiagramCPWorkspace from './DiagramCPWorkspace';
import {COLORS} from '../app/state';
import {adjustGridDivisions,clampGridDivisions} from '../app/gridControls';
import {NumberField} from './Fields';
import type {SinkCrease} from '../app/diagramSinkSelection';
import type {Assignment,Doc,Point,Segment} from '../core/types';
import {drawDiagramCPStroke} from '../app/diagramCPStroke';
import type {DiagramCPPresentationContext} from '../app/diagramCPPresentation';
import type {DiagramFaceSweep} from '../app/diagramFoldTransactions';
import './diagramCPPreview.css';

type CPOperation={type:'drawLine';stroke:Segment;previous?:string}|{type:'edit';doc:Doc}|{type:'undo'|'redo';historyVersion:number}|({type:'scope';sourceRevision:number}&({face:number|null}|DiagramFaceSweep))|{type:'sink';checked:boolean;closed?:boolean;sourceRevision:number}|{type:'sinkCrease';edge:number;connected?:boolean;sourceRevision:number}|{type:'preDraw';checked:boolean;sourceRevision:number}|{type:'applyPreDraw';sourceRevision:number}|{type:'selectAllPreDraw';sourceRevision:number};
export type CPPreviewEdit=CPOperation & {
  stepId:string;stateId:string;revision:number;documentVersion:number;generation:number;request:string;
};
const lineTypes=[['V','谷线'],['M','峰线'],['F','已有折痕'],['B','边界'],['A','辅助线']] as const;
export interface CPPreviewData {
  tutorialScope?:CPScope;
  stepId:string;stateId:string;revision:number;documentVersion:number;generation:number;reason:string;
  title:string;cpLabel:string;
  doc:Doc;
  afterDoc?:Doc;
  presentation:DiagramCPPresentationContext;
  canvasStyle?:DiagramCanvasStyle;
  adaptive:boolean;spatial?:boolean;junctions?:import('../core/editedJunctions').JunctionWarning[];
  canUndo:boolean;canRedo:boolean;historyVersion:number;
  drawingFaceRegions?:Point[][][];
  scopeReason:string;scopeFaces:number[];sourceRevision:number;sinkDrawing?:boolean;sinkCreases?:SinkCrease[];preDrawing?:boolean;preDrawPending?:boolean;preDrawCount?:number;
}

export default function DiagramCPPreviewWindow({token,verified}:{token:string;verified?:CPPreviewData}){
  return <TutorialTargetLibrary><CPPreviewContent token={token} verified={verified}/></TutorialTargetLibrary>;
}
function CPPreviewContent({token,verified}:{token:string;verified?:CPPreviewData}){
  const [data,setData]=useState<CPPreviewData|null>(null);
  const theme=data?.canvasStyle?.theme??defaultDiagramCanvasStyle.theme;
  useEffect(()=>{document.documentElement.dataset.theme=theme;},[theme]);
  const junctionWarnings=data?.junctions??[];
  const [hovered,setHovered]=useState<DiagramCPHit|null>(null),[selected,setSelected]=useState<DiagramCPHit|null>(null);
  const [editMode,setEditMode]=useState<'select'|'line'|'assign'|null>(null),[preset,setPreset]=useState<Assignment>('V');
  const connection=useRef<BroadcastChannel|null>(null),pending=useRef<{request:string;historyVersion?:number}|null>(null),latest=useRef<CPPreviewData|null>(null);
  const [waiting,setWaiting]=useState(false);
  const sinkRequests=useRef(new Set<string>());
  const strokes=useRef<{doc:Doc;last:string;requests:Set<string>;historyVersion?:number;documentVersion?:number}|null>(null);
  const [draft,setDraft]=useState<Doc|null>(null);
  function finishStrokes(){strokes.current=null;setDraft(null);}
  function confirmedPreview(next:CPPreviewData|null):CPPreviewData|null{
    const batch=strokes.current;
    if(!next||!batch||batch.requests.size||batch.historyVersion===undefined)return null;
    // Intermediate previews can trail their replies. An external undo is
    // authoritative even when it revisits an earlier CP revision.
    if(next.documentVersion!==batch.documentVersion&&next.historyVersion<=batch.historyVersion)return null;
    finishStrokes();
    if(next.documentVersion===batch.documentVersion&&JSON.stringify(next.doc.segments)===JSON.stringify(batch.doc.segments))
      return {...next,doc:{...next.doc,segments:batch.doc.segments}};
    return next;
  }
  const [showChanges,setShowChanges]=useState(false);
  const changes=useMemo(()=>showChanges&&data?.afterDoc?diagramCPChanges(data.presentation.before.doc,data.afterDoc):undefined,[showChanges,data?.presentation.before.doc,data?.afterDoc]);
  const [layerSlot,setLayerSlot]=useState<HTMLDivElement|null>(null);
  const [grid,setGrid]=useState({grid:false,snap:true,diagonalGrid:false,divisions:4});
  const [labels,setLabels]=useState({edges:false,faces:false});
  const [highlight,setHighlight]=useState({edges:true,faces:true}),[picking,setPicking]=useState(false);
  const native=window.cpWindowAction;
  const [checkResult,setCheckResult]=useState<{key:string;result:DiagnosticResult}|null>(null);
  const [focusedIssue,setFocusedIssue]=useState<string|null>(null),[checking,setChecking]=useState(false);
  const checkTask=useRef<{cancel():void}|null>(null);
  const checkKey=data?`${data.generation}:${data.stepId}:${data.stateId}:${data.revision}:${data.documentVersion}`:'';
  const freshResult=checkResult?.key===checkKey?checkResult.result:null;
  const issueMarks=diagnosticHighlights(freshResult,focusedIssue);
  useEffect(()=>{checkTask.current?.cancel();checkTask.current=null;setChecking(false);setFocusedIssue(null);},[checkKey]);
  useEffect(()=>()=>{checkTask.current?.cancel();checkTask.current=null;},[]);
  function checkCreases(){
    if(checkTask.current){checkTask.current.cancel();checkTask.current=null;setChecking(false);return;}
    if(!data)return;
    setError('');setChecking(true);setEditMode(null);setPicking(false);setCheckResult(null);setFocusedIssue(null);
    const job=startDiagramGeometry('diagnose',[data.doc]);checkTask.current=job;
    void job.promise.then(result=>{if(checkTask.current===job)setCheckResult({key:checkKey,result});})
      .catch(error=>{if(checkTask.current===job)setError(String(error));})
      .finally(()=>{if(checkTask.current===job){checkTask.current=null;setChecking(false);}});
  }
  const checkButton=<button className="cp-check-button" disabled={!data||waiting} onClick={checkCreases}>{checking?'停止检查':'检查折痕'}</button>;

  const changeButton=<button className="cp-change-button" aria-pressed={showChanges} disabled={!data?.afterDoc} title="高亮本步新增、类型或折角改变的线段；删除部分显示为橙色虚线" onClick={()=>setShowChanges(value=>!value)}>本步变化</button>;
  const [notice,setNotice]=useState('');
  const [pinned,setPinned]=useState(true),[error,setError]=useState('');
  function act(action:Parameters<NonNullable<typeof native>>[0]){
    native?.(action).then(setPinned).catch(e=>setError(String(e)));
  }
  useEffect(()=>{if(native)act('state');},[native]);
  useEffect(()=>{
    if(verified){latest.current=verified;setData(verified);document.title=verified.title;return;}
    const channel=new BroadcastChannel('diagram-cp-'+token);
    connection.current=channel;
    channel.onmessage=({data:message})=>{
      if(message.type==='drawing-face-regions'){
        const current=latest.current;
        if(current&&current.stateId===message.stateId&&current.stepId===message.stepId&&current.generation===message.generation&&current.documentVersion===message.documentVersion){
          latest.current={...current,drawingFaceRegions:message.regions};setData(latest.current);
        }
        return;
      }
      if(message==='close'){if(native)act('close');else window.close();setData(null);return;}
      if(message==='unavailable'){latest.current=null;pending.current=null;sinkRequests.current.clear();finishStrokes();setWaiting(false);setError('');setNotice('');setData(null);return;}
      if(message.type==='stroke-result'){
        const batch=strokes.current;
        if(!batch?.requests.delete(message.request))return;
        if(message.error){finishStrokes();setError(message.error);return;}
        if(message.request===batch.last){batch.historyVersion=message.historyVersion;batch.documentVersion=message.documentVersion;}
        const confirmed=confirmedPreview(latest.current);
        if(confirmed){latest.current=confirmed;setData(confirmed);}
        return;
      }
      if(message.type==='edit-result'&&sinkRequests.current.delete(message.request)){
        if(message.error)setError(message.error);
        return;
      }
      if(message.type==='edit-result'&&message.request===pending.current?.request){
        if(message.error)setError(message.error);
        if(message.error||latest.current&&latest.current.historyVersion>=message.historyVersion){pending.current=null;setWaiting(false);}
        else if(pending.current)pending.current.historyVersion=message.historyVersion;
        return;
      }
      if(message.type==='preview'){
        const next:CPPreviewData=message.data;
        const previous=latest.current;
        if(previous&&(previous.stepId!==next.stepId||previous.generation!==next.generation||previous.stateId!==next.stateId))sinkRequests.current.clear();
        if(next.sinkCreases&&!previous?.sinkCreases){setPicking(false);setEditMode(null);setSelected(null);}
        if(previous&&(previous.stepId!==next.stepId||previous.stateId!==next.stateId||previous.generation!==next.generation)){
          pending.current=null;finishStrokes();setWaiting(false);setError('');setNotice('');
        }
        if(!previous||previous.generation!==next.generation||previous.stateId!==next.stateId||previous.documentVersion!==next.documentVersion||previous.stepId!==next.stepId){
          setHovered(null);setSelected(null);
        }
        if(previous&&previous.documentVersion===next.documentVersion)
          next.doc=previous.doc;
        latest.current=confirmedPreview(next)??next;
        if(pending.current?.historyVersion!==undefined&&next.historyVersion>=pending.current.historyVersion){pending.current=null;setWaiting(false);}
        document.title=next.title;
        setData(latest.current);
      }
    };
    const leave=()=>channel.postMessage('closed');
    window.addEventListener('pagehide',leave);channel.postMessage('ready');
    return ()=>{window.removeEventListener('pagehide',leave);connection.current=null;channel.close();};
  },[token,verified]);
  function submit(operation:CPOperation){
    if(strokes.current||!data||(operation.type==='scope'||operation.type==='sink'||operation.type==='sinkCrease'||operation.type==='preDraw'||operation.type==='applyPreDraw'||operation.type==='selectAllPreDraw'?data.scopeReason:data.reason)||!connection.current||pending.current)return false;
    if(operation.type==='undo'&&!data.canUndo||operation.type==='redo'&&!data.canRedo)return false;
    const request=crypto.randomUUID();
    setNotice('');setError('');
    if(operation.type==='sink'||operation.type==='sinkCrease')sinkRequests.current.add(request);
    else {pending.current={request};setWaiting(true);}
    connection.current.postMessage({...operation,request,stepId:data.stepId,stateId:data.stateId,generation:data.generation,revision:data.revision,documentVersion:data.documentVersion});
    return true;
  }
  const visibleHover=hovered&&(hovered.kind==='face'?highlight.faces:highlight.edges)?hovered:null;
  function drawLine(stroke:Segment){
    const source=latest.current,channel=connection.current;
    if(!source||!channel||source.reason||pending.current||source.stepId!==data?.stepId||source.stateId!==data.stateId||source.generation!==data.generation)return false;
    const previous=strokes.current,request=crypto.randomUUID();
    if(!previous&&source.documentVersion!==data.documentVersion)return false;
    const doc=drawDiagramCPStroke(previous?.doc??source.doc,stroke);
    channel.postMessage({type:'drawLine',stroke,request,previous:previous?.last,stepId:source.stepId,stateId:source.stateId,generation:source.generation,revision:source.revision,documentVersion:source.documentVersion});
    const requests=previous?.requests??new Set<string>();requests.add(request);
    strokes.current={doc,last:request,requests};
    setDraft(doc);setError('');
    return true;
  }
  const linkedHover=draft?null:visibleHover;
  useEffect(()=>{setHovered(null);setSelected(null);},[editMode]);
  useEffect(()=>{
    if(!data||!linkedHover)return;
    const channel=connection.current;
    const message={type:'preview-hover',stepId:data.stepId,stateId:data.stateId,revision:data.revision,documentVersion:data.documentVersion,sourceRevision:data.sourceRevision,generation:data.generation};
    channel?.postMessage({...message,hit:linkedHover});
    return ()=>{if(connection.current===channel)channel?.postMessage({...message,hit:null});};
  },[linkedHover?.kind,linkedHover?.index,data?.stepId,data?.stateId,data?.documentVersion,data?.sourceRevision,data?.generation]);
  useEffect(()=>{
    if(!data||!selected)return;
    const channel=connection.current;
    const message={type:'preview-selection',stepId:data.stepId,stateId:data.stateId,revision:data.revision,documentVersion:data.documentVersion,sourceRevision:data.sourceRevision,generation:data.generation};
    channel?.postMessage({...message,hit:selected});
    return ()=>{if(connection.current===channel)channel?.postMessage({...message,hit:null});};
  },[selected?.kind,selected?.index,data?.stepId,data?.stateId,data?.documentVersion,data?.sourceRevision,data?.generation]);
  const locked=!!data?.reason||waiting;
  function history(action:'undo'|'redo'){
    if(data)submit({type:action,historyVersion:data.historyVersion});
  }
  useEffect(()=>{
    function keydown(e:KeyboardEvent){
      if(isTutorialAuthorInput(e))return;
      if(!(e.ctrlKey||e.metaKey)||e.altKey||e.isComposing||(e.target instanceof Element&&e.target.closest('input,textarea,[contenteditable]')))return;
      const key=e.key.toLowerCase();
      if(key==='z'||key==='y'){e.preventDefault();e.stopPropagation();history(key==='y'||e.shiftKey?'redo':'undo');}
    }
    window.addEventListener('keydown',keydown,true);
    return ()=>window.removeEventListener('keydown',keydown,true);
  },[data]);
  return <DiagramCanvasStyleContext.Provider value={data?.canvasStyle??defaultDiagramCanvasStyle}><main className="diagram-cp-detached">{native&&<header className="cp-window-titlebar">
    <span onPointerDown={e=>{if(e.button===0&&e.detail<2)act('drag');}} onDoubleClick={()=>act('maximize')}>{data?.title??'CP 预览'}</span>{checkButton}{changeButton}<div className="cp-title-spacer" onPointerDown={e=>{if(e.button===0&&e.detail<2)act('drag');}} onDoubleClick={()=>act('maximize')}/>
    <button aria-label="窗口置顶" aria-pressed={pinned} title={pinned?'取消置顶':'窗口置顶'} onClick={()=>act(pinned?'unpin':'pin')}><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" style={{transform:pinned?undefined:'rotate(38deg)'}}><path fill={pinned?'currentColor':'none'} d="M8 3h8l-1 2v5l3 3v2H6v-2l3-3V5Z"/><path d="M12 15v6"/></svg></button>
    <button aria-label="最小化" title="最小化" onClick={()=>act('minimize')}>−</button>
    <button aria-label="最大化或还原" title="最大化或还原" onClick={()=>act('maximize')}>□</button>
    <button aria-label="关闭" title="关闭" onClick={()=>act('close')}>×</button>
  </header>}{error&&<p role="alert">{error}</p>}{data?<>{!native&&<header className="cp-browser-titlebar">{data.title}{checkButton}{changeButton}</header>}
    <div className="cp-detached-body"><div className="cp-detached-surface">
    {editMode?<DiagramCPWorkspace changes={changes} junctions={junctionWarnings} key={JSON.stringify([data.generation,data.stepId,data.stateId])} detached={{onDrawLine:drawLine,mode:editMode,revisionKey:checkKey,assignment:preset,layerSlot,labels,highlight,onHover:setHovered}}
      doc={draft??data.doc} presentation={data.presentation} cpLabel={data.cpLabel}
      adaptiveLineStyle={data.adaptive} gridSettings={grid} onGridSettings={patch=>setGrid(old=>({...old,...patch}))}
      editable={!data.reason} disabled={waiting} reason={data.reason} showCursorHint={false} showToolGuide={false}
      onMessage={setNotice} onReturn={()=>setEditMode(null)} onCommit={doc=>submit({type:'edit',doc})}/> : <DiagramCPInteractive tutorialScope={data.tutorialScope} changes={changes} diagnosticHighlights={issueMarks} junctions={junctionWarnings} expanded dragToPan doc={data.doc} presentation={data.presentation} adaptiveLineStyle={data.adaptive}
      drawingFaceRegions={data.drawingFaceRegions} gridSettings={grid} labels={labels} scopeFaces={data.scopeFaces} sinkCreases={data.sinkCreases} pickSinkCrease={data.sinkCreases&&!picking&&!data.scopeReason?(edge,connected)=>submit({type:'sinkCrease',edge,connected,sourceRevision:data.sourceRevision}):undefined} scopePicking={(picking||!!data.preDrawing)&&!data.scopeReason}
      scopeRevisionKey={checkKey+':'+data.sourceRevision} disabled={waiting} onSweepScopeFaces={(faces,mode)=>submit({type:'scope',faces,mode,sourceRevision:data.sourceRevision})}
      cameraKey={data.stepId+data.stateId+data.generation} hovered={visibleHover} selected={selected}
      onHover={hit=>setHovered(old=>old?.kind===hit?.kind&&old?.index===hit?.index?old:hit)} onSelect={hit=>{
        if(!(picking||data.preDrawing)||data.scopeReason){setSelected(hit);return;}
        if(hit.kind==='face')submit({type:'scope',face:hit.index,sourceRevision:data.sourceRevision});
      }}/>}</div>
    <aside className="cp-detached-settings" aria-label="CP 视图设置"><JunctionWarnings issues={junctionWarnings}/>
      <fieldset><legend>网格设置</legend>
        <label><input type="checkbox" checked={grid.grid} onChange={e=>setGrid({...grid,grid:e.target.checked})}/>显示网格</label>
        <div className="cp-grid-count"><button title="等分减半" onClick={()=>setGrid({...grid,divisions:adjustGridDivisions(grid.divisions,-1)})}>÷2</button>
          <NumberField label="网格等分" value={grid.divisions} min={1} max={512} onChange={n=>setGrid({...grid,divisions:clampGridDivisions(n)})}/>
          <button title="等分加倍" onClick={()=>setGrid({...grid,divisions:adjustGridDivisions(grid.divisions,1)})}>×2</button></div>
        <label><input type="checkbox" checked={grid.diagonalGrid} onChange={e=>setGrid({...grid,diagonalGrid:e.target.checked})}/>对角网格</label>
        <label><input type="checkbox" checked={grid.snap} onChange={e=>setGrid({...grid,snap:e.target.checked})}/>绘图吸附</label>
      </fieldset>
      <fieldset><legend>显示</legend><JunctionWarningSwitch/>
        <label><input type="checkbox" checked={labels.edges} onChange={e=>setLabels({...labels,edges:e.target.checked})}/>线段编号</label>
        <label><input type="checkbox" checked={labels.faces} onChange={e=>setLabels({...labels,faces:e.target.checked})}/>纸面编号</label>
      </fieldset>
      <fieldset><legend>悬停高亮</legend>
        <label><input type="checkbox" checked={highlight.edges} onChange={e=>setHighlight({...highlight,edges:e.target.checked})}/>线段</label>
        <label><input type="checkbox" checked={highlight.faces} onChange={e=>setHighlight({...highlight,faces:e.target.checked})}/>纸面</label>
      </fieldset>
      {data.presentation.phase==='after'&&<fieldset><legend>精确构造</legend><button disabled={!!data.scopeReason||waiting} title={data.scopeReason||'在主图画线，预览涉及的全部纸面'} aria-pressed={!!data.preDrawing} onClick={()=>{
        if(submit({type:'preDraw',checked:!data.preDrawing,sourceRevision:data.sourceRevision})){setPicking(false);setEditMode(null);setSelected(null);}
      }}>预画线</button>{data.preDrawing&&<small role="status">{data.preDrawPending?'正在查找涉及纸面…':`涉及 ${data.preDrawCount??0} 个纸面，已选 ${data.scopeFaces.length} 层；点击纸面选择`}</small>}{data.preDrawing&&<><button disabled={waiting||data.preDrawPending||!data.preDrawCount} onClick={()=>submit({type:'selectAllPreDraw',sourceRevision:data.sourceRevision})}>全选纸面</button><button disabled={waiting||!data.scopeFaces.length} onClick={()=>submit({type:'scope',face:null,sourceRevision:data.sourceRevision})}>清空选面</button><button disabled={waiting||data.preDrawPending||!data.scopeFaces.length} onClick={()=>submit({type:'applyPreDraw',sourceRevision:data.sourceRevision})}>应用折线</button></>}</fieldset>}
      <fieldset><legend>折线作用纸层</legend>
        <button disabled={!!data.scopeReason} title={data.scopeReason||'从未选纸面拖动可连续选中，从已选纸面拖动可连续撤选'} aria-pressed={picking&&!data.scopeReason} onClick={()=>{setPicking(!picking);setEditMode(null);setSelected(null);}}>选择纸面</button>
        {data.scopeReason?<small>{data.scopeReason}</small>:<small>{data.scopeFaces.length?'已选 '+data.scopeFaces.length+' 层':picking?'单击切换，从已选纸面拖动可撤选':'用于主图后续折线'}</small>}
        <label title={data.scopeReason||(!data.scopeFaces.length?'请先选择参与开放沉折的纸面':'在主图用谷线或峰线围出沉折区域，也可沿纸边闭合。')}><input type="checkbox" checked={!!data.sinkDrawing&&!data.sinkCreases} disabled={!!data.scopeReason||!data.scopeFaces.length||waiting} onChange={event=>{
          if(submit({type:'sink',checked:event.target.checked,sourceRevision:data.sourceRevision})){setPicking(false);setEditMode(null);setSelected(null);}
        }}/>开放沉折</label>
        <label title={data.scopeReason||'选取闭合线段，沉折外圈每经过它一次就转换峰谷。'}><input type="checkbox" checked={!!data.sinkCreases} disabled={!!data.scopeReason||!data.scopeFaces.length||waiting} onChange={event=>{
          if(submit({type:'sink',checked:event.target.checked,closed:true,sourceRevision:data.sourceRevision})){setPicking(false);setEditMode(null);setSelected(null);}
        }}/>闭合沉折</label>
        {data.sinkCreases&&<small role="status">{data.sinkCreases.length?`已选 ${data.sinkCreases.length} 段闭合线，可在主图画线`:'点选闭合线段，Shift + 单击可连选同一直线'}</small>}
        {!data.preDrawing&&!!data.scopeFaces.length&&<button disabled={!!data.scopeReason||waiting} onClick={()=>submit({type:'scope',face:null,sourceRevision:data.sourceRevision})}>恢复最上层</button>}
      </fieldset>
    </aside></div>
    {(checkResult||checking)&&<section className="cp-check-results" aria-label="折痕检查结果"><div><strong>检查结果</strong><span role="status">{checking?'正在检查…':!freshResult?'结果已过期，请重新检查':`${freshResult.summary.errors} 个错误 · ${freshResult.summary.warnings} 个警告`}</span><button disabled={!freshResult} onClick={()=>{setFocusedIssue(null);setEditMode(null);}}>全部错误</button><button aria-label="关闭检查结果" onClick={()=>setCheckResult(null)}>×</button></div>{freshResult?.issues.map(issue=><button key={issue.id} className={'issue '+issue.severity} aria-pressed={focusedIssue===issue.id} onClick={()=>{setFocusedIssue(issue.id);setEditMode(null);}}>{issue.message}</button>)}{freshResult&&!freshResult.issues.length&&<p>未发现当前检查范围内的错误。局部条件通过不保证整体可折。</p>}</section>}
    <div className="cp-drawing-actions" role="toolbar" aria-label="CP 绘图工具" title={data.reason}>
      <div role="group" aria-label="线段类型">{lineTypes.map(([type,label])=><button key={type} disabled={locked} aria-pressed={preset===type} onClick={()=>setPreset(type)}>
        <i aria-hidden="true" style={{background:COLORS[type]}}/>{label}</button>)}</div>
      <div role="group" aria-label="工具">
        <button aria-pressed={!editMode&&!picking} onClick={()=>{setPicking(false);setEditMode(null);}}>查看</button>
        <button disabled={waiting} aria-pressed={editMode==='select'} title="点击选线、Shift 多选或拖框选择" onClick={()=>{setPicking(false);setEditMode('select');}}>选择</button>
        <button disabled={locked} aria-pressed={editMode==='line'} onClick={()=>{setPicking(false);setEditMode('line');}}>画线</button>
        <button disabled={locked} aria-pressed={editMode==='assign'} onClick={()=>{setPicking(false);setEditMode('assign');}}>赋型</button>
      </div>
      <div role="group" aria-label="编辑历史">
        <button disabled={!!draft||locked||!data.canUndo} title="撤销 Ctrl+Z" onClick={()=>history('undo')}>撤销</button>
        <button disabled={!!draft||locked||!data.canRedo} title="重做 Ctrl+Y" onClick={()=>history('redo')}>重做</button>
      </div>
      {editMode&&<div ref={setLayerSlot} className="cp-layer-slot"/>}
    </div>{(data.reason||editMode&&notice)&&<small role="status">{editMode&&notice||data.reason}</small>}</>:<p role="status">等待来源 CP…</p>}</main></DiagramCanvasStyleContext.Provider>;
}
