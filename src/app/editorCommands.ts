import type {Assignment,Doc,Segment} from '../core/types';
import {editorHistoryReducer,emptyEditorHistory,type EditorHistory,type EditorAction} from './editorHistory';
import {prepareEditorCommit,type EditorMaterialIntent} from './editorCommit';
import {overlayDrawnSegmentsWithMap} from './drawOverlay';
import {curveDesignFromDocument} from './curveDesignProject';
import {deleteCanvasSelection,editableCanvasSelection} from './canvasSelection';
import {selectionAfterCommit} from './selectionPersistence';
import type {DisplayLayers} from './displayLayers';
import {clampGridDivisions} from './gridControls';
import {canSwapGeneratedLines,generatedAssignment} from './drawingSwap';
import {matchToolShortcut,type ShortcutKeyEvent,type ToolShortcuts} from './toolShortcuts';
import {toolCommandCharacter} from './toolCommandInput';
import {TOOL_NAMES,type Tool} from './tools';

export type EditorAccess={scope:'editor';localCP:boolean}|{scope:'practice'};
export interface EditorOptions {layers:DisplayLayers;keepSelection:boolean}
export interface EditorState {
  access:EditorAccess;
  history:EditorHistory;
  tool:Tool;
  preset:Assignment;
  drawingSwap:boolean;
  selected:Set<string>;
  selectedCircles:Set<string>;
  lockBoundary:boolean;
  gridScope:'paper'|'canvas'|'off';
  divisions:number;
  diagonalGrid:boolean;
  snap:boolean;
}
export function createEditorState(doc:Doc,access:EditorAccess,divisions:number):EditorState{
  return {access,history:emptyEditorHistory(doc),tool:'select',preset:'M',drawingSwap:false,
    selected:new Set(),selectedCircles:new Set(),lockBoundary:false,
    gridScope:'paper',divisions:clampGridDivisions(divisions),diagonalGrid:false,snap:true};
}

type Selection={segments?:ReadonlySet<string>;circles?:ReadonlySet<string>};
export type EditorCommand=
  | {type:'tool';tool:Tool}
  | {type:'assignment';assignment:Assignment}
  | {type:'draw';line:Segment}
  | {type:'commit';doc:Doc;completed?:Set<string>;intent?:EditorMaterialIntent}
  // Document lifecycle and worker-prepared frames are exclusive to the ordinary editor.
  | {type:'replace';doc:Doc}
  | {type:'adopt';doc:Doc;descendants?:ReadonlyMap<string,readonly string[]>}
  | {type:'undo'|'redo'|'markundo'|'markredo'}
  | ({type:'select'}&Selection)
  | {type:'all'|'clear'}
  | {type:'delete';approvedFrame?:EditorState}
  | {type:'lock'|'diagonal'|'snap'|'grid'|'drawingSwap';enabled:boolean}
  | {type:'scope';scope:EditorState['gridScope']}
  | {type:'divisions';value:number};
export interface EditorResult {
  state:EditorState;
  status:'applied'|'unchanged'|'denied'|'error'|'confirm-boundary'|'cancelled'|'swap-selection';
  reason?:string;
  stroke?:{line:Segment;members:string[]};
}

export const practiceRestriction='练习中保留原工程与全局设置，此项操作请在日常工作区使用。';
const circleTools=new Set<Tool>(['select','unselect','circleedit','moveselection','copyselection','rotatecopyselection','movefour','copyfour']);
const sameIds=(a:ReadonlySet<string>,b:ReadonlySet<string>)=>a.size===b.size&&[...a].every(id=>b.has(id));
function validSelection(doc:Doc,locked:boolean,segments:ReadonlySet<string>,circles:ReadonlySet<string>){
  const selected=new Set<string>(),selectedCircles=new Set<string>();
  if(segments.size)for(const s of doc.segments)if(segments.has(s.id)&&(!locked||s.assignment!=='B'))selected.add(s.id);
  if(circles.size)for(const c of doc.objects??[])if(c.kind==='circle'&&circles.has(c.id))selectedCircles.add(c.id);
  // Keep the user's picking order, even when it differs from document order.
  return {selected:new Set([...segments].filter(id=>selected.has(id))),
    selectedCircles:new Set([...circles].filter(id=>selectedCircles.has(id)))};
}

/** Commands own the history transition. A proposal is never itself evidence of a change. */
export function editorCommand(state:EditorState,command:EditorCommand,options:EditorOptions):EditorResult{
  const doc=state.history.present,practice=state.access.scope==='practice';
  const unchanged:EditorResult={state,status:'unchanged'};
  const denied:EditorResult={state,status:'denied',reason:practiceRestriction};
  const change=(patch:Partial<EditorState>):EditorResult=>({state:{...state,...patch},status:'applied'});
  const set=<K extends keyof EditorState>(key:K,value:EditorState[K])=>state[key]===value?unchanged:change({[key]:value});
  function select({segments=state.selected,circles=state.selectedCircles}:Selection){
    const next=validSelection(doc,state.lockBoundary,segments,circles);
    return sameIds(next.selected,state.selected)&&sameIds(next.selectedCircles,state.selectedCircles)?unchanged:change(next);
  }
  function install(action:EditorAction,selected=state.selected,circles=state.selectedCircles):EditorResult{
    const history=editorHistoryReducer(state.history,action);
    if(history.error)return {state,status:'error',reason:history.error};
    if(history===state.history)return unchanged;
    return change({history,...validSelection(history.present,state.lockBoundary,selected,circles)});
  }
  function prepare(next:Doc,intent?:EditorMaterialIntent){
    if(doc.metadata?.curveDesign){
      if(next.segments.length)throw Error('当前为曲面设计，请先新建或打开折痕工程，再绘制直线折痕。');
      curveDesignFromDocument(next);
    }
    return prepareEditorCommit(doc,next,intent);
  }
  try{
    switch(command.type){
      case 'tool':{
        const tool=command.tool;
        if(!Object.hasOwn(TOOL_NAMES,tool))throw Error('未知绘图工具。');
        if(practice&&(tool==='localcp'||tool==='regionalswap'))return denied;
        if(tool==='localcp'&&(state.access.scope!=='editor'||!state.access.localCP))return {state,status:'denied',reason:'请在桌面版打开局部 CP 编辑窗口。'};
        if(tool==='regionalswap'){
          if(canSwapGeneratedLines(state.tool))return change({drawingSwap:!state.drawingSwap});
          if(state.selected.size)return {state,status:'swap-selection'};
        }
        if(tool===state.tool)return unchanged;
        return change({tool,drawingSwap:state.drawingSwap&&canSwapGeneratedLines(tool),
          selectedCircles:circleTools.has(tool)?state.selectedCircles:new Set()});
      }
      case 'drawingSwap':
        if(command.enabled&&practice)return denied;
        if(command.enabled&&!canSwapGeneratedLines(state.tool))return {state,status:'denied',reason:'当前工具不生成可互换的山谷线。'};
        return set('drawingSwap',command.enabled);
      case 'assignment':
        if(!['M','V','B','A','F'].includes(command.assignment))throw Error('无效的新线类型。');
        return set('preset',command.assignment);
      case 'select':return select(command);
      case 'clear':return select({segments:new Set(),circles:new Set()});
      case 'all':return select(editableCanvasSelection(doc,options.layers,state.lockBoundary));
      case 'lock':return state.lockBoundary===command.enabled?unchanged:
        change({lockBoundary:command.enabled,...validSelection(doc,command.enabled,state.selected,state.selectedCircles)});
      case 'scope':return set('gridScope',command.scope);
      case 'grid':return set('gridScope',command.enabled?(state.gridScope==='off'?'paper':state.gridScope):'off');
      case 'diagonal':return set('diagonalGrid',command.enabled);
      case 'snap':return set('snap',command.enabled);
      case 'divisions':return set('divisions',clampGridDivisions(command.value));
      case 'markundo':case 'markredo':return practice?denied:install(command);
      case 'undo':case 'redo':return install(command);
      case 'replace':return practice?denied:install(command,new Set(),new Set());
      case 'adopt':{
        if(practice)return denied;
        const selected=command.descendants?selectionAfterCommit(state.selected,command.descendants,undefined,options.keepSelection):state.selected;
        return install({type:'commit',doc:command.doc},selected);
      }
      case 'delete':{
        if(command.approvedFrame&&command.approvedFrame!==state)
          return {state,status:'cancelled',reason:'等待确认期间选择或工程已变化，请核对后重新操作。'};
        const editable=editableCanvasSelection(doc,options.layers,state.lockBoundary,{segments:state.selected,circles:state.selectedCircles});
        if(!editable.segments.size&&!editable.circles.size)return unchanged;
        if(!practice&&!command.approvedFrame&&doc.segments.some(s=>s.assignment==='B'&&editable.segments.has(s.id)))return {state,status:'confirm-boundary'};
        const result=prepare(deleteCanvasSelection(doc,editable));
        return install({type:'commit',doc:result.doc},new Set(),new Set());
      }
      case 'commit':{
        const result=prepare(command.doc,command.intent);
        const selected=selectionAfterCommit(state.selected,result.descendants,command.completed,options.keepSelection);
        return install({type:'commit',doc:result.doc},selected);
      }
      case 'draw':{
        const line=command.line;
        if(state.tool!=='line'||line.assignment!==generatedAssignment(state.preset,state.drawingSwap))throw Error('画线工具或线型已变化，请重新绘制。');
        const overlay=overlayDrawnSegmentsWithMap(doc,[line],state.lockBoundary);
        const result=prepare(overlay.doc);
        const retained=new Set([...state.selected].flatMap(id=>overlay.split.get(id)??[]));
        const selected=selectionAfterCommit(retained,result.descendants,undefined,options.keepSelection);
        const applied=install({type:'commit',doc:result.doc},selected);
        if(applied.status!=='applied')return applied;
        // New IDs on pre-existing crossing lines must never count as this stroke.
        const members=overlay.drawnIds.flatMap(id=>result.descendants.get(id)??[]);
        return {...applied,stroke:{line,members}};
      }
    }
  }catch(error){
    return {state,status:'error',reason:error instanceof Error?error.message:String(error)};
  }
}

type EditorShortcut=EditorCommand|{type:'command-input';character:string};
export function editorShortcut(event:ShortcutKeyEvent,bindings:ToolShortcuts):EditorCommand|undefined;
export function editorShortcut(event:ShortcutKeyEvent,bindings:ToolShortcuts,direct:boolean):EditorShortcut|undefined;
export function editorShortcut(event:ShortcutKeyEvent,bindings:ToolShortcuts,direct=false):EditorShortcut|undefined{
  if(event.defaultPrevented||event.isComposing||event.altKey||event.getModifierState?.('AltGraph'))return;
  const key=event.key.toLowerCase();
  if(event.ctrlKey||event.metaKey){
    if(key==='z'||key==='y')return {type:key==='y'||event.shiftKey?'redo':'undo'};
    if(key==='a')return {type:event.shiftKey?'clear':'all'};
  }
  if(key==='delete'||key==='backspace')return {type:'delete'};
  if(key==='escape')return {type:'clear'};
  const action=matchToolShortcut(event,bindings);
  // Keep explicit modified bindings ahead of the optional CAD input mode.
  const character=direct&&toolCommandCharacter(event);
  if(character&&(!event.shiftKey||!action))return {type:'command-input',character};
  if(action)return action.startsWith('tool:')?{type:'tool',tool:action.slice(5) as Tool}:{type:'assignment',assignment:action.slice(7) as Assignment};
}
