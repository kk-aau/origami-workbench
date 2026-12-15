import {useCallback,useLayoutEffect,useRef,useState} from 'react';
import type {Assignment,Doc,Segment} from '../core/types';
import type {Tool} from '../app/tools';
import type {EditorMaterialIntent} from '../app/editorCommit';
import type {ToolShortcuts} from '../app/toolShortcuts';
import {
  createEditorState, editorCommand, editorShortcut,
  type EditorAccess,type EditorCommand,type EditorOptions,type EditorResult,type EditorState,
} from '../app/editorCommands';
import {isTutorialAuthorInput} from '../tutorial/targets/authorInput';
import {useEditBusiness} from './tutorialAuthor/useEditBusiness';
export {forwardPracticeCommand} from './tutorialAuthor/practiceCommand';

// The current frame advances synchronously, including within a React batch.
// Canvas callbacks can therefore return the actual result of installing history.
export function useEditorWorkspace(initial:()=>Doc,access:EditorAccess,divisions:()=>number){
  const [state,publish]=useState(()=>createEditorState(initial(),access,divisions()));
  const frame=useRef(state);
  const current=useCallback(()=>frame.current,[]);
  const install=useCallback((next:EditorState)=>{frame.current=next;publish(next);},[]);
  return {state,current,install};
}

type Controls=EditorOptions&{
  documentRef:string;
  inform:(message:string)=>void;
  error:(message:string)=>void;
  confirmBoundary?:()=>Promise<boolean>;
  onApplied?:(command:EditorCommand,before:EditorState,after:EditorState)=>void;
  onTool?:(tool:Tool,result:EditorResult)=>void;
};

export function useEditorCommands(workspace:ReturnType<typeof useEditorWorkspace>,options:Controls){
  const {state,current,install}=workspace;
  const observe=useEditBusiness(options.documentRef,current);
  const active=useRef<Controls|null>(null);
  useLayoutEffect(()=>{active.current=options;return ()=>{active.current=null;};});
  const [commandActivation,setCommandActivation]=useState(0);
  function dispatch(command:EditorCommand,event?:Event):EditorResult{
    const before=current();
    if(!active.current||event&&(!(event instanceof Event)||!event.isTrusted||isTutorialAuthorInput(event)))return {state:before,status:'denied'};
    if((command.type==='commit'||command.type==='draw')&&before.history!==state.history){
      const reason='编辑期间工程已变化，请重新操作。';
      options.error(reason);
      return {state:before,status:'error',reason};
    }
    const result=editorCommand(before,command,options);
    if(result.status==='error'){options.error(result.reason!);return result;}
    if(result.status==='denied'||result.status==='cancelled'){options.inform(result.reason!);return result;}
    if(result.status==='applied'){
      install(result.state);
      options.onApplied?.(command,before,result.state);
      try{observe(before,command,result,event);}
      catch(error){options.error('操作已生效，教学记录失败。'+(error instanceof Error?error.message:String(error)));}
    }
    return result;
  }
  function activateDrawingTool(tool:Tool,event=window.event){
    const result=dispatch({type:'tool',tool},event);
    if(result.status!=='denied'&&result.status!=='error')options.onTool?.(tool,result);
    return result;
  }
  function runToolCommand(tool:Tool){
    const result=activateDrawingTool(tool);
    if((result.status==='applied'||result.status==='unchanged')&&result.state.tool===tool)setCommandActivation(value=>value+1);
  }
  const setPreset=(assignment:Assignment)=>dispatch({type:'assignment',assignment},window.event);
  const setTool=(tool:Tool)=>dispatch({type:'tool',tool});
  const setSelected=(value:Set<string>|((current:Set<string>)=>Set<string>))=>
    dispatch({type:'select',segments:typeof value==='function'?value(current().selected):value},window.event);
  const setSelectedCircles=(circles:Set<string>)=>dispatch({type:'select',circles},window.event);
  const clearDrawingSelection=()=>dispatch({type:'clear'});
  const commit=(doc:Doc,completed?:Set<string>,intent?:EditorMaterialIntent)=>
    dispatch({type:'commit',doc,completed,intent},window.event).status==='applied';
  const drawLine=(line:Segment)=>dispatch({type:'draw',line},window.event).status==='applied';
  const travel=(type:'undo'|'redo')=>dispatch({type},window.event);
  async function remove(){
    const result=dispatch({type:'delete'},window.event);
    if(result.status!=='confirm-boundary'||!await options.confirmBoundary?.()||!active.current)return;
    if(options.layers!==active.current.layers||options.documentRef!==active.current.documentRef){
      options.inform('等待确认期间图层或工程已变化，请核对后重新操作。');return;
    }
    dispatch({type:'delete',approvedFrame:result.state});
  }
  function shortcut(event:KeyboardEvent,bindings:ToolShortcuts,commandBar:{begin:(text:string)=>void}|null){
    if(!event.isTrusted||event.keyCode===229||isTutorialAuthorInput(event))return;
    const command=editorShortcut(event,bindings,!!commandBar);
    if(!command)return;
    if(event.key!=='Escape')event.preventDefault();
    if(command.type==='command-input')commandBar?.begin(command.character);
    else if(command.type==='delete')void remove();
    else if(command.type==='tool')activateDrawingTool(command.tool,event);
    else dispatch(command,event);
  }
  const gridControls={
    grid:state.gridScope!=='off',gridScope:state.gridScope,divisions:state.divisions,diagonalGrid:state.diagonalGrid,snap:state.snap,
    onGridChange:(enabled:boolean)=>dispatch({type:'grid',enabled},window.event),
    onGridScopeChange:(scope:EditorState['gridScope'])=>dispatch({type:'scope',scope},window.event),
    onDivisionsChange:(value:number)=>dispatch({type:'divisions',value},window.event),
    onDiagonalGridChange:(enabled:boolean)=>dispatch({type:'diagonal',enabled},window.event),
    onSnapChange:(enabled:boolean)=>dispatch({type:'snap',enabled},window.event),
  };
  return {dispatch,activateDrawingTool,runToolCommand,commandActivation,setPreset,setTool,setSelected,setSelectedCircles,
    clearDrawingSelection,commit,drawLine,travel,remove,shortcut,gridControls,
    setLockBoundary:(enabled:boolean)=>dispatch({type:'lock',enabled},window.event),
    setDrawingSwap:(enabled:boolean)=>dispatch({type:'drawingSwap',enabled},window.event)};
}

