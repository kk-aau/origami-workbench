import {recordingGesture} from '../../tutorial/author/recording';
import {editGeometryRevision} from '../../tutorial/targets/edit';
import {overlayDrawnSegmentsWithIds} from '../../app/drawOverlay';
import type {Segment} from '../../core/types';
import {fixedEndpoints,recordedStroke} from './recordingGeometry';
import {coverWorkbench} from './PracticeContext';
import {useEffect,useLayoutEffect,useReducer,useRef,useState} from 'react';
import CreaseCanvas,{type Tool} from '../CreaseCanvas';
import {emptyEditorHistory,editorHistoryReducer} from '../../app/editorHistory';
import {prepareEditorCommit} from '../../app/editorCommit';
import {defaultDisplayLayers} from '../../app/displayLayers';
import {emptyMeasurements,setMeasurement,type LengthRegister,type measureLength} from '../../app/measurements';
import {editableCanvasSelection,deleteCanvasSelection} from '../../app/canvasSelection';
import {readToolShortcuts,matchToolShortcut} from '../../app/toolShortcuts';
import {TOOL_COMMANDS} from '../../app/toolCommands';
import {useToolCommands} from '../../app/toolCommandPreferences';
import type {Assignment,Doc} from '../../core/types';
import {useEditBusiness} from './useEditBusiness';
import {EditToolScope} from './PracticeContext';
import {useToolLayout} from '../useToolLayout';
import ToolRail from '../ToolRail';
import ConstructionRail from '../ConstructionRail';
import ToolCommandBar from '../ToolCommandBar';
import TypeButtons from '../TypeButtons';
import CanvasSettingsPanel from '../CanvasSettingsPanel';
import {readGridAppearance} from '../../app/gridAppearance';
import {clampGridDivisions} from '../../app/gridControls';
import {readCreaseDisplay} from '../../app/creaseDisplay';
import {SemanticWorkspace} from './SemanticWorkspace';
import {CanvasFocusControl} from '../CanvasFocusControl';
import {Icon} from '../Fields';
import type {ToolLayoutActions} from '../CustomToolGroups';

export function EditPractice({initial,id,onChange,record=false}:{record?:boolean;initial:Doc;id:string;onChange:(d:Doc)=>void}){
  const windowId=window.desktop?.documentId??'main';
  const [history,dispatch]=useReducer(editorHistoryReducer,initial,emptyEditorHistory),doc=history.present;
  const [tool,setTool]=useState<Tool>('select'),[preset,applyPreset]=useState<Assignment>('M');
  const [selection,select]=useState(new Set<string>()),[circles,selectCircles]=useState(new Set<string>());
  const [measurements,setMeasurements]=useState(emptyMeasurements),[lengthDetails,setLengthDetails]=useState<Partial<Record<LengthRegister,ReturnType<typeof measureLength>>>>({});
  const [gridStyle,setGridStyle]=useState(()=>readGridAppearance());
  const [grid,setGrid]=useState(true),[gridScope,setGridScope]=useState<'paper'|'canvas'|'off'>('paper');
  const [divisions,setDivisions]=useState(gridStyle.defaultDivisions),[diagonal,setDiagonal]=useState(false),[snap,setSnap]=useState(true);
  const [display,setDisplay]=useState(()=>readCreaseDisplay()),[fitToken,setFitToken]=useState(0);
  const [lockBoundary,setLockBoundary]=useState(false);
  const [focused,setFocused]=useState(false);
  const [coordinates,setCoordinates]=useState<[number,number]>([0,0]);
  const [layers,setLayers]=useState(defaultDisplayLayers),[notice,say]=useState('');
  const [bindings]=useState(readToolShortcuts),layout=useToolLayout(true),commands=useToolCommands('crease',TOOL_COMMANDS);
  function setPreset(next:Assignment){guide.assignment(next);applyPreset(next);}
  const guide=useEditBusiness(id,doc,tool,preset),section=useRef<HTMLElement>(null);
  useLayoutEffect(()=>coverWorkbench(section.current),[]);
  useLayoutEffect(()=>{onChange(doc);},[doc]);
  useEffect(()=>{const command=(ev:Event)=>{
    if(!section.current?.checkVisibility())return;
    const action=(ev as CustomEvent<string>).detail;
    if(action==='undo'||action==='redo')dispatch({type:action});else explain();
  };window.addEventListener('tutorial-practice-command',command);return ()=>window.removeEventListener('tutorial-practice-command',command);},[]);
  function activate(next:Tool){
    if(next==='localcp'||next==='regionalswap'){explain();return;}
    guide.tool(next);setTool(next);
  }
  const historyAction=useRef<{type:'undo'|'redo';before:Doc;after:Doc;send:ReturnType<typeof recordingGesture>}|undefined>(undefined);
  useLayoutEffect(()=>{const a=historyAction.current;historyAction.current=undefined;if(a&&a.after===doc)a.send?.({kind:a.type,before:editGeometryRevision(a.before),after:editGeometryRevision(doc)});},[doc]);
  function travel(type:'undo'|'redo'){
    const next=type==='undo'?history.past.at(-1):history.future[0];
    if(next&&next!==doc)historyAction.current={type,before:doc,after:next,send:recordingGesture(id,window.event,'edit-canvas')};
    dispatch({type});
  }
  function selected(ids:Set<string>){
    if(tool==='select'&&ids.size&&ids.size<=512&&[...ids].every(id=>doc.segments.some(s=>s.id===id))&&([...ids].some(id=>!selection.has(id))||selection.size!==ids.size))recordingGesture(id,window.event,'edit-canvas')?.({kind:'selection',members:[...ids]});
    select(ids);
  }
  function commit(next:Doc,selected?:Set<string>,intent?:Parameters<typeof prepareEditorCommit>[2],stroke?:{line:Segment;ids:string[]}){
    try{
      const result=prepareEditorCommit(doc,next,intent);
      const record=recordingGesture(id,window.event,'edit-canvas');if(record){const fact=tool==='line'&&stroke?recordedStroke(doc,stroke.line,stroke.ids,result.doc,result.descendants):undefined;if(fact)record(fact,fixedEndpoints(id,[fact.a as [number,number],fact.b as [number,number]]));else record({kind:'boundary',reason:'unregistered'});}
      dispatch({type:'commit',doc:result.doc});onChange(result.doc);guide.commit(doc,result.doc,result.descendants);
      if(selected)select(selected);return true;
    }catch(error){say(String(error));return false;}
  }
  function remove(){
    const editable=editableCanvasSelection(doc,layers,lockBoundary,{segments:selection,circles});
    if((editable.segments.size||editable.circles.size)&&commit(deleteCanvasSelection(doc,editable))){select(new Set());selectCircles(new Set());}
  }
  function explain(){say('练习中保留原工程与全局设置，此项操作请在日常工作区使用。');}
  const actions:ToolLayoutActions={'action:check':explain,'action:duplicates':explain,'action:merge':explain,'action:cross-merge':explain,'action:fold-conflicts':explain,'action:empty-branches':explain};
  const shared={layout,actions,bindings,tool,onTool:activate,onShortcut:explain};
  return <EditToolScope.Provider value={{documentRef:id,windowId,active:true}}>
    <SemanticWorkspace active workspaceId="edit" documentRef={id} windowId={windowId} source={doc}><main ref={section} className="tutorial-practice-workspace practice-edit" data-tutorial-practice="" aria-label="折痕编辑练习" onKeyDown={event=>{
      const target=event.target as HTMLElement;
      if(target.closest('input,textarea,select,[contenteditable=true]')||event.defaultPrevented)return;
      const key=event.key.toLowerCase();
      if((event.ctrlKey||event.metaKey)&&(key==='z'||key==='y')){event.preventDefault();travel(key==='y'||event.shiftKey?'redo':'undo');return;}
      if(key==='delete'){event.preventDefault();remove();return;}
      const action=matchToolShortcut(event.nativeEvent,bindings);if(!action)return;
      event.preventDefault();
      if(action.startsWith('tool:'))activate(action.slice(5) as Tool);else setPreset(action.slice(7) as Assignment);
    }}>
      <div className="practice-focus-control"><details className="practice-layout-help"><summary>找不到工具？</summary>
        <p>先展开工具分组或使用当前绑定的快捷键。也可以只为本次练习恢复默认工具分组。</p>
        <button onClick={()=>{layout.restorePracticeLayout();setFocused(false);say('已在练习中使用默认工具布局，请展开绘制分组。');}}>使用练习默认布局</button>
      </details><CanvasFocusControl active controlsId={id+'-canvas'} documentRef={id} windowId={windowId} revision={id} focused={focused} toggle={()=>setFocused(v=>!v)}/></div>
      <div className={'workbench-main'+(focused?' practice-focus':'')}>
        <ToolRail {...shared} width={244} onRemove={remove} canRemove={!!selection.size||!!circles.size} onLibrary={explain}
          typeControls={<TypeButtons compact value={preset} onChange={setPreset}/>}
          leading={<div className="dock-line-presets"><div className="button-pair"><button disabled={!history.past.length} onClick={()=>travel('undo')}><Icon name="undo"/>撤销</button><button disabled={!history.future.length} onClick={()=>travel('redo')}><Icon name="redo"/>重做</button></div></div>}/>
        <section id={id+'-canvas'} className="workspace"><div className="editable-cp-pane">
          <CreaseCanvas onDrawLine={record?line=>{const drawn=overlayDrawnSegmentsWithIds(doc,[line],lockBoundary);return commit(drawn.doc,undefined,undefined,{line,ids:drawn.drawnIds});}:undefined} tutorialViewport={{documentRef:id,windowId}} doc={doc} selected={selection} selectedCircles={circles} onSelect={selected} onSelectCircles={selectCircles} onChange={commit}
            tool={tool} preset={preset} grid={grid} gridScope={gridScope} divisions={divisions} diagonalGrid={diagonal}
            gridPattern={gridStyle.pattern??'square'} gridRotation={gridStyle.squareRotation??0} display={display} snap={snap} lockBoundary={lockBoundary} displayLayers={layers} onDisplayLayersChange={setLayers} fitToken={fitToken} measurements={measurements} lengthDetails={lengthDetails} onMeasurement={(key,value,detail)=>{setMeasurements(m=>setMeasurement(m,key,value));if(detail&&(key==='L1'||key==='L2'))setLengthDetails(d=>({...d,[key]:detail}));}} onPoint={p=>setCoordinates([p[0],p[1]])} onMessage={say}/>
          <ToolCommandBar floating commands={commands} tool={tool} onTool={activate}/>
        </div></section>
        <aside className="inspector practice-construction">
          <CanvasSettingsPanel practice paper={doc} onPaperMessage={say} onPaperChange={next=>{
            if(next===doc)return true;
            if(!commit(next,new Set()))return false;
            selectCircles(new Set());setFitToken(n=>n+1);return true;
          }} grid={grid} onGridChange={setGrid} gridScope={gridScope} onGridScopeChange={setGridScope}
            divisions={divisions} onDivisionsChange={n=>setDivisions(clampGridDivisions(n))} defaultDivisions={gridStyle.defaultDivisions}
            gridPattern={gridStyle.pattern??'square'} onGridPatternChange={pattern=>setGridStyle(v=>({...v,pattern}))}
            gridRotation={gridStyle.squareRotation??0} onGridRotationChange={squareRotation=>setGridStyle(v=>({...v,squareRotation}))}
            diagonalGrid={diagonal} onDiagonalGridChange={setDiagonal} snap={snap} onSnapChange={setSnap} display={display} onDisplayChange={setDisplay}/>
          <label><input type="checkbox" checked={lockBoundary} onChange={e=>setLockBoundary(e.target.checked)}/>保护边界</label>
          <ConstructionRail {...shared}/>
        </aside>
      </div>
      <output className="practice-coordinates">X {Number(coordinates[0].toFixed(2))} · Y {Number(coordinates[1].toFixed(2))} mm</output>
      {notice&&<output role="status">{notice}</output>}
    </main></SemanticWorkspace>
  </EditToolScope.Provider>;
}
