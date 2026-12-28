import {cardViewport} from './cardViews';
import {DIAGRAM_ANNOTATION_LIMITS,DIAGRAM_STROKE_PATTERNS,DIAGRAM_SYMBOL_KINDS} from '../app/diagramAnnotations';
import {DIAGRAM_SYMBOL_GROUPS} from '../app/diagramSymbolCatalog';
import {validateDiagramAnglePreset} from '../app/diagramAnglePreset';
import {GRID_MAX,GRID_MIN} from '../app/gridControls';
import {defaultModelView,validateModelView,type ModelViewState} from '../app/modelViewState';
import {defaultDiagramCanvas,selectDiagramBranchStep,updateDiagramCanvas,updateDiagramPoseView,updateDiagramPoseViewport,type DiagramProject} from '../app/diagramProject';
import {diagramPaperGrid} from '../app/diagramGrid';
import {parseCreaseView} from './creaseCamera';

// Keep the tutorial state separate from project data. No names, captions,
// search/command buffers, transient gestures or arbitrary component props.
function invalid():never{throw Error('折序工作状态字段无效或版本不支持。');}
type Reader<T>=(value:unknown)=>T;
function fields<S extends Record<string,Reader<unknown>>>(schema:S){
  const keys=Object.keys(schema);
  return (value:unknown):{[K in keyof S]:ReturnType<S[K]>}=>{
    if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==keys.length||
      Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)return invalid();
    return Object.fromEntries(keys.map(key=>{
      if(!Object.hasOwn(value,key))return invalid();
      return [key,schema[key]((value as Record<string,unknown>)[key])];
    })) as {[K in keyof S]:ReturnType<S[K]>};
  };
}
const optional=<T>(read:Reader<T>)=>(value:unknown)=>value===null?null:read(value);
const oneOf=<const T extends readonly string[]>(...items:T)=>(value:unknown):T[number]=>
  typeof value==='string'&&items.includes(value)?value:invalid();
const bool=(value:unknown)=>typeof value==='boolean'?value:invalid();
const numberIn=(min:number,max:number,integer=false)=>(value:unknown)=>
  typeof value==='number'&&Number.isFinite(value)&&value>=min&&value<=max&&(!integer||Number.isInteger(value))?value:invalid();
const id=(value:unknown)=>typeof value==='string'&&value.trim()&&value.length<=512&&!/[\u0000-\u001f]/.test(value)?value:invalid();
const index=numberIn(0,Number.MAX_SAFE_INTEGER,true);
const color=(value:unknown)=>typeof value==='string'&&/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)?value:invalid();
const width=numberIn(DIAGRAM_ANNOTATION_LIMITS.minimumWidth,DIAGRAM_ANNOTATION_LIMITS.width);
const phase=oneOf('before','after');
const coordinate=numberIn(-1e9,1e9);
function point(value:unknown):[number,number]{
  if(!Array.isArray(value)||value.length!==2)return invalid();
  return [coordinate(value[0]),coordinate(value[1])];
}
function unique<T>(read:Reader<T>,key:(item:T)=>unknown=item=>item){
  return (value:unknown)=>{
    if(!Array.isArray(value))return invalid();
    const items=Array.from(value,read);
    if(new Set(items.map(key)).size!==items.length)return invalid();
    return items;
  };
}
function readCamera(value:unknown){
  validateModelView(value);
  const {side,rotation,xray,cameras}=value;
  if(Object.keys(value).length!==4)return invalid();
  return {side,rotation,xray,cameras:structuredClone(cameras)};
}
const readComparisonCamera=fields({x:coordinate,y:coordinate,size:numberIn(8,2048)});
const readCP=fields({
  view:parseCreaseView,tool:oneOf('select','line','erase','moveselection','pan','regionalswap'),
  preset:oneOf('V','M','F','B','A'),drawingSwap:bool,selected:unique(id),selectedCircles:unique(id),
  displayLayers:fields({main:bool,auxiliary:bool,marks:bool,comments:bool}),showNames:fields({faces:bool,edges:bool}),
});
const readSymbols=fields({group:oneOf(...DIAGRAM_SYMBOL_GROUPS),expanded:bool});
const readViewport=oneOf('diagram-main','diagram-toolbar','diagram-window','main-before','main-after','compare-before','compare-after','card-before','card-after');
const readState=fields({
  workspace:oneOf('diagram'),viewportId:readViewport,stepId:id,stepIndex:index,
  comparison:bool,comparisonPhase:phase,overview:bool,editCP:optional(phase),
  toolsCollapsed:bool,toolsWidth:numberIn(176,420),cpCollapsed:bool,cpWidth:numberIn(210,420),comparisonCPCollapsed:bool,
  propertiesOpen:bool,tab:oneOf('model','drawing','step','project'),tabletPanel:oneOf('','steps','layers','symbols','cp','styles'),
  lineToolsOpen:bool,lineTypesOpen:bool,foldToolsOpen:bool,precisionOpen:bool,layersOpen:bool,symbolDock:optional(readSymbols),
  tool:oneOf('select','vertex','line','symbol','pan','erase','polyline','perpendicular','parallel','bisector','trim','fixed','layer','ratio-point','special-point','mirror-copy'),
  lineStyle:oneOf('valley','mountain','crease','auxiliary','boundary'),foldAction:oneOf('fold','precrease'),newFoldAngle:numberIn(0,180),
  drawingColor:color,drawingWidth:width,drawingPattern:oneOf(...DIAGRAM_STROKE_PATTERNS),
  symbol:oneOf(...DIAGRAM_SYMBOL_KINDS),showSymbolBaseline:bool,symbolPen:fields({color,width}),
  selection:fields({group:unique(index),selected:unique(index)}),
  selectedAnnotations:unique(fields({id,faces:optional(unique(index))}),item=>item.id),
  selectedImageId:optional(id),selectedCalloutId:optional(id),
  cpSelection:optional(fields({phase,revision:index,kind:oneOf('face','vertex','edge'),index,point:optional(point),fromDrawing:bool})),
  layerScopeEditing:bool,layerOrderEditing:bool,layerOrderFace:optional(index),fixedHighlightShown:bool,
  canvas:fields({grid:bool,snap:bool,diagonalGrid:bool,gridDivisions:numberIn(GRID_MIN,GRID_MAX,true),
    anglePreset:value=>{validateDiagramAnglePreset(value);return value;},
    drawingRotation:value=>{const degrees=numberIn(-180,180)(value);return degrees===180?invalid():degrees;}}),
  camera:optional(readCamera),zoomed:bool,comparisonCamera:optional(readComparisonCamera),cpEditor:optional(readCP),
});
export type DiagramWorkState=ReturnType<typeof readState>;
type PendingStroke={a:[number,number];incoming?:import('../app/diagramAnnotations').DiagramLineAnnotation};
export type DiagramCameraHandle={captureStroke:()=>PendingStroke|null;restoreStroke:(stroke:PendingStroke)=>void}&WorkStateHandle<Pick<ModelViewState,'side'|'rotation'|'xray'|'cameras'>>;
type WorkStateHandle<T>={capture:()=>T;restore:(value:T)=>void};
export type DiagramComparisonHandle=WorkStateHandle<ReturnType<typeof readComparisonCamera>>;
export type DiagramCPHandle=WorkStateHandle<ReturnType<typeof readCP>>;
export type DiagramSymbolsHandle=WorkStateHandle<ReturnType<typeof readSymbols>>;

export function parseDiagramWorkState(value:unknown):DiagramWorkState{
  const state=readState(value);
  const group=new Set(state.selection.group);
  if(state.selection.selected.some(member=>!group.has(member)))return invalid();
  if(state.editCP&&state.overview||!!state.cpEditor!==!!state.editCP)return invalid();
  if(state.comparisonCamera&&(!state.comparison||state.overview))return invalid();
  if(state.viewportId==='diagram-main'&&(state.editCP||state.overview))return invalid();
  if(state.viewportId.startsWith('main-')&&state.viewportId!=='main-'+state.editCP)return invalid();
  if(state.viewportId.startsWith('compare-')&&(!state.comparison||state.overview||state.viewportId!=='compare-'+state.comparisonPhase))return invalid();
  if(state.viewportId.startsWith('card-')&&(state.editCP||state.comparison&&!state.overview))return invalid();
  return state;
}

/** The drawing and one or two CPs can be visible together. Prefer the actual
 * working surface, while keeping the selected layout independent of it. */
export function diagramWorkViewport(ready:readonly string[],layout:Pick<DiagramWorkState,'overview'|'editCP'> & Partial<Pick<DiagramWorkState,'comparison'|'comparisonPhase'>>,last?:string){
  const views=new Set(ready);
  const main=layout.editCP?'main-'+layout.editCP:'diagram-main';
  const cp=layout.comparison&&layout.comparisonPhase&&!layout.overview?'card-'+layout.comparisonPhase:'';
  const preferred=layout.editCP?[main]:layout.overview?['diagram-toolbar','diagram-window','card-before','card-after']:[last&&cardViewport(last),cp,main,'card-before','card-after'];
  for(const name of [...preferred,'diagram-toolbar','diagram-window'])if(name&&views.has(name))return readViewport(name);
  throw Error('折序工作区尚未显示可用的教学视口。');
}

/** Restore only the view of an existing practice step. A learner-created
 * successor has a fresh ID. Never create it or replace a learner's drawing. */
export function diagramWorkProject(project:DiagramProject,state:DiagramWorkState):DiagramProject{
  const known=project.steps.some(step=>step.id===state.stepId)||project.branchSteps?.some(item=>item.step.id===state.stepId);
  if(!known&&project.steps[state.stepIndex]?.id!==project.activeStepId)throw Error('练习工程尚未到达教程绑定的折序步骤。');
  let next=known?selectDiagramBranchStep(project,state.stepId):project;
  const step=next.steps.find(item=>item.id===next.activeStepId)!;
  const before=next.states.find(item=>item.id===step.beforeId)!;
  const canvas=step.canvas??defaultDiagramCanvas(before.doc.paper.width);
  const {grid,snap,diagonalGrid,gridDivisions,anglePreset,drawingRotation}=state.canvas;
  if(grid!==canvas.grid||snap!==canvas.snap||diagonalGrid!==canvas.diagonalGrid||
      gridDivisions!==diagramPaperGrid(canvas,step.pose?.sourceDoc??before.doc).divisions||
      anglePreset!==(canvas.anglePreset??0)||drawingRotation!==(canvas.drawingRotation??0))
    next=updateDiagramCanvas(next,step.id,{...canvas,...state.canvas});
  if(step.pose&&state.camera){
    const view=step.pose.view??defaultModelView();
    const {side,rotation,xray}=state.camera,cameras=state.zoomed?view.cameras:state.camera.cameras;
    next=view.side===side&&view.rotation===rotation&&view.xray===xray
      ?updateDiagramPoseViewport(next,step.id,cameras)
      :updateDiagramPoseView(next,step.id,{...view,side,rotation,xray,cameras});
  }
  return next;
}
