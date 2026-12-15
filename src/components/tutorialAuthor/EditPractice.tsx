import {useEditorWorkspace,useEditorCommands} from '../useEditorCommands';
import {applyPracticeCommand} from './practiceCommand';
import type {AuthorRecording} from '../../tutorial/author/recording';
import {practiceRestriction} from '../../app/editorCommands';
import {authorCaptureActive} from '../../tutorial/targets/pickBarrier';
import {coverWorkbench} from './PracticeContext';
import {useEffect,useEffectEvent,useLayoutEffect,useRef,useState} from 'react';
import CreaseCanvas from '../CreaseCanvas';
import {defaultDisplayLayers} from '../../app/displayLayers';
import {emptyMeasurements,setMeasurement,type LengthRegister,type measureLength} from '../../app/measurements';
import {readToolShortcuts} from '../../app/toolShortcuts';
import {readToolCommandInput} from '../../app/toolCommandInput';
import {TOOL_COMMANDS} from '../../app/toolCommands';
import {useToolCommands} from '../../app/toolCommandPreferences';
import type {Doc} from '../../core/types';
import {EditToolScope} from './PracticeContext';
import {useToolLayout} from '../useToolLayout';
import ToolRail from '../ToolRail';
import ConstructionRail from '../ConstructionRail';
import ToolCommandBar,{type ToolCommandBarHandle} from '../ToolCommandBar';
import TypeButtons from '../TypeButtons';
import CanvasSettingsPanel from '../CanvasSettingsPanel';
import {readGridAppearance} from '../../app/gridAppearance';
import {readCreaseDisplay} from '../../app/creaseDisplay';
import {SemanticWorkspace} from './SemanticWorkspace';
import {CanvasFocusControl} from '../CanvasFocusControl';
import {Icon} from '../Fields';
import type {ToolLayoutActions} from '../CustomToolGroups';

export function EditPractice({initial,id,onChange,recording}:{recording?:AuthorRecording;initial:Doc;id:string;onChange:(d:Doc)=>void}){
  const windowId=window.desktop?.documentId??'main';
  const [measurements,setMeasurements]=useState(emptyMeasurements),[lengthDetails,setLengthDetails]=useState<Partial<Record<LengthRegister,ReturnType<typeof measureLength>>>>({});
  const [gridStyle,setGridStyle]=useState(()=>readGridAppearance());
  const [display,setDisplay]=useState(()=>readCreaseDisplay()),[fitToken,setFitToken]=useState(0);
  const [focused,setFocused]=useState(false);
  const [coordinates,setCoordinates]=useState<[number,number]>([0,0]);
  const [layers,setLayers]=useState(defaultDisplayLayers),[notice,say]=useState('');
  const [bindings]=useState(readToolShortcuts),layout=useToolLayout(true),commands=useToolCommands('crease',TOOL_COMMANDS);
  const [directCommands]=useState(readToolCommandInput),commandBar=useRef<ToolCommandBarHandle>(null);
  const workspace=useEditorWorkspace(()=>initial,{scope:'practice'},()=>gridStyle.defaultDivisions);
  const {history,tool,preset,selected:selection,selectedCircles:circles,gridScope,divisions,diagonalGrid:diagonal,snap,lockBoundary}=workspace.state;
  const doc=history.present,grid=gridScope!=='off',section=useRef<HTMLElement>(null);
  const {dispatch,commit,drawLine,activateDrawingTool:activate,runToolCommand,commandActivation,travel,remove,shortcut,gridControls,
    setPreset,setSelected:selected,setSelectedCircles:selectCircles,setLockBoundary}=useEditorCommands(workspace,{
      documentRef:id,layers,keepSelection:true,inform:say,error:say,
    });
  useLayoutEffect(()=>coverWorkbench(section.current),[]);
  useLayoutEffect(()=>{onChange(doc);},[doc]);
  const receiveCommand=useEffectEvent((ev:Event)=>{
    if(!section.current?.checkVisibility()||section.current.closest('[inert]')||authorCaptureActive(window))return;
    applyPracticeCommand(ev,{id,recording,current:workspace.current,dispatch,explain});
  });
  useEffect(()=>{
    window.addEventListener('tutorial-practice-command',receiveCommand);
    return ()=>window.removeEventListener('tutorial-practice-command',receiveCommand);
  },[]);
  function explain(){say(practiceRestriction);}
  const actions:ToolLayoutActions={'action:check':explain,'action:duplicates':explain,'action:merge':explain,'action:cross-merge':explain,'action:fold-conflicts':explain,'action:empty-branches':explain};
  const shared={layout,actions,bindings,tool,onTool:activate,onShortcut:explain};
  return <EditToolScope.Provider value={{documentRef:id,windowId,active:true}}>
    <SemanticWorkspace active workspaceId="edit" documentRef={id} windowId={windowId} source={doc}><main ref={section} className="tutorial-practice-workspace practice-edit" data-tutorial-practice="" aria-label="折痕编辑练习" onKeyDown={event=>{
      const target=event.target as HTMLElement;
      if(target.closest('input,textarea,select,[contenteditable]')||event.defaultPrevented)return;
      shortcut(event.nativeEvent,bindings,directCommands?commandBar.current:null);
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
          <CreaseCanvas onDrawLine={drawLine} allowLocalDrawing={!!recording} commandToken={commandActivation} tutorialViewport={{documentRef:id,windowId}} doc={doc} selected={selection} selectedCircles={circles} onSelect={selected} onSelectCircles={selectCircles} onChange={commit}
            tool={tool} preset={preset} grid={grid} gridScope={gridScope} divisions={divisions} diagonalGrid={diagonal}
            gridPattern={gridStyle.pattern??'square'} gridRotation={gridStyle.squareRotation??0} display={display} snap={snap} lockBoundary={lockBoundary} displayLayers={layers} onDisplayLayersChange={setLayers} fitToken={fitToken} measurements={measurements} lengthDetails={lengthDetails} onMeasurement={(key,value,detail)=>{setMeasurements(m=>setMeasurement(m,key,value));if(detail&&(key==='L1'||key==='L2'))setLengthDetails(d=>({...d,[key]:detail}));}} onPoint={p=>setCoordinates([p[0],p[1]])} onMessage={say}/>
          <ToolCommandBar floating ref={commandBar} commands={commands} tool={tool} onTool={runToolCommand}
            onFocusCanvas={()=>section.current?.querySelector<SVGElement>('.crease-canvas')?.focus({preventScroll:true})}/>
        </div></section>
        <aside className="inspector practice-construction">
          <CanvasSettingsPanel practice paper={doc} onPaperMessage={say} onPaperChange={next=>{
            if(next===doc)return true;
            if(!commit(next,new Set()))return false;
            selectCircles(new Set());setFitToken(n=>n+1);return true;
          }} {...gridControls} defaultDivisions={gridStyle.defaultDivisions}
            gridPattern={gridStyle.pattern??'square'} onGridPatternChange={pattern=>setGridStyle(v=>({...v,pattern}))}
            gridRotation={gridStyle.squareRotation??0} onGridRotationChange={squareRotation=>setGridStyle(v=>({...v,squareRotation}))}
            display={display} onDisplayChange={setDisplay}/>
          <label><input type="checkbox" checked={lockBoundary} onChange={e=>setLockBoundary(e.target.checked)}/>保护边界</label>
          <ConstructionRail {...shared}/>
        </aside>
      </div>
      <output className="practice-coordinates">X {Number(coordinates[0].toFixed(2))} · Y {Number(coordinates[1].toFixed(2))} mm</output>
      {notice&&<output role="status">{notice}</output>}
    </main></SemanticWorkspace>
  </EditToolScope.Provider>;
}
