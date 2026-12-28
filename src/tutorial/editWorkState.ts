import {validateCanvasPicking,type CanvasPicking} from '../app/canvasPicking';
import {validateAngleSettings,type AngleSettings} from '../app/angleSettings';
import type {DrawDivision} from '../app/dividedLine';
import {validateMarkColor,type MarkColor} from '../app/markSettings';
import type {LineTypeFilter} from '../app/typeFilter';
import {validateCanvasZoom,type CanvasZoomSettings} from '../app/canvasZoom';
import {validateCreaseDisplay,type CreaseDisplay} from '../app/creaseDisplay';
import {validateDisplayLayers,type DisplayLayers} from '../app/displayLayers';
import {canSwapGeneratedLines} from '../app/drawingSwap';
import type {EditorState} from '../app/editorCommands';
import {validateGridAppearance,type GridAppearance} from '../app/gridAppearance';
import {clampGridDivisions} from '../app/gridControls';
import type {LengthRegister,Measurements,measureLength} from '../app/measurements';
import {TOOL_CATEGORY_GROUPS} from '../app/orieditaToolLayout';
import {isToolLayoutItemId,MAX_TOOL_LAYOUT_COLUMNS,TOOL_LAYOUT_ITEM_IDS,type ToolLayoutPreferences,type ToolLayoutTemplate} from '../app/toolLayoutPreferences';
import {TOOL_NAMES} from '../app/tools';
import {parseCreaseView,type CreaseView} from './creaseCamera';

type EditLayout={
  columns:ToolLayoutTemplate['columns'];
  groups:{category:string|null;side:'left'|'right';items:string[];expanded:boolean}[];
};
export type EditPanels={gridCollapsed:boolean;styleCollapsed:boolean;previousScope:'paper'|'canvas'};
export type EditParameters={
  drawCount:number;drawRatio:Extract<DrawDivision,{kind:'ratio'}>;
  typeSource:LineTypeFilter;typeTarget:EditorState['preset'];
  angleSettings:AngleSettings;offsetWidth:number;continuousAlternate:boolean;
  mirrorMaterialScope:'source'|'all';mirrorFixedSide:'left'|'right';mirrorCpOnly:boolean;
  divisionCount:number;ratioA:number;ratioB:number;polygonCount:number;polygonClockwise:boolean;
  circleRadius:number;customColor:string;markColor:MarkColor;
};
export type EditDisplayState={
  focused:boolean;
  keepSelection:boolean;
  layers:DisplayLayers;
  gridAppearance:GridAppearance;
  display:CreaseDisplay;
  picking:CanvasPicking;
  zoom:CanvasZoomSettings;
  measurements:Measurements;
  lengthDetails:Partial<Record<LengthRegister,ReturnType<typeof measureLength>>>;
};
export type EditWorkState=EditDisplayState & Pick<EditorState,'tool'|'drawingSwap'|'lockBoundary'|'gridScope'|'divisions'|'diagonalGrid'|'snap'> & {
  workspace:'edit';
  viewportId:'edit-canvas';
  assignment:EditorState['preset'];
  selected:string[];
  selectedCircles:string[];
  view:CreaseView;
  layout:EditLayout;
  panels?:EditPanels;
  parameters?:EditParameters;
};

function check(condition:unknown,field:string):asserts condition{
  if(!condition)throw Error('折痕工作状态无效：'+field);
}
function exact(value:unknown,keys:string[],field:string){
  check(value&&typeof value==='object'&&!Array.isArray(value)&&
    (Object.getPrototypeOf(value)===Object.prototype||Object.getPrototypeOf(value)===null)&&
    Object.keys(value).length===keys.length&&keys.every(k=>Object.hasOwn(value,k)&&(value as Record<string,unknown>)[k]!==undefined),field);
}
const categories=new Map(TOOL_CATEGORY_GROUPS.map(group=>[group.id,group.name]));
function parseLayout(layout:EditLayout):EditLayout{
  exact(layout,['columns','groups'],'工具布局');
  exact(layout.columns,['left','right'],'工具列');
  check(Object.values(layout.columns).every(n=>Number.isInteger(n)&&n>=0&&n<=MAX_TOOL_LAYOUT_COLUMNS),'工具列');
  check(Array.isArray(layout.groups)&&layout.groups.length<=100,'工具分组');
  const used=new Set<string>(),seen=new Set<string>();
  const groups=Array.from(layout.groups,g=>{
    exact(g,['category','side','items','expanded'],'分组');
    check(g.category===null||categories.has(g.category)&&!seen.has(g.category),'分组类别');
    if(g.category!==null)seen.add(g.category);
    check((g.side==='left'||g.side==='right')&&typeof g.expanded==='boolean'&&(g.side==='left'||g.expanded),'分组位置或展开');
    check(Array.isArray(g.items)&&g.items.length<=TOOL_LAYOUT_ITEM_IDS.length,'分组工具');
    for(const id of g.items){
      check(isToolLayoutItemId(id)&&!used.has(id),'重复或未知工具');
      used.add(id);
    }
    return {category:g.category,side:g.side,items:[...g.items],expanded:g.expanded};
  });
  return {columns:{...layout.columns},groups};
}

function parseParameters(p:EditParameters):EditParameters{
  exact(p,['drawCount','drawRatio','typeSource','typeTarget','angleSettings','offsetWidth','continuousAlternate','mirrorMaterialScope',
    'mirrorFixedSide','mirrorCpOnly','divisionCount','ratioA','ratioB','polygonCount','polygonClockwise','circleRadius','customColor','markColor'],'构造参数');
  const range=(n:number,min:number,max:number)=>Number.isFinite(n)&&n>=min&&n<=max;
  check(Number.isSafeInteger(p.drawCount)&&p.drawCount>=1&&Number.isInteger(p.divisionCount)&&range(p.divisionCount,2,100),'等分数');
  exact(p.drawRatio,['kind','s','t'],'绘制比例');
  check(p.drawRatio.kind==='ratio','绘制比例');
  for(const term of [p.drawRatio.s,p.drawRatio.t]){
    exact(term,['a','b','c'],'根式系数');
    check(range(term.a,-1e6,1e6)&&range(term.b,-1e6,1e6)&&range(term.c,0,1e6),'根式系数');
  }
  check(['any','folds','M','V','B','A','F','U'].includes(p.typeSource)&&['M','V','B','A','F'].includes(p.typeTarget),'线型筛选');
  exact(p.angleSettings,['active','dividers','abc','def'],'角度系统');
  const angleSettings=validateAngleSettings(p.angleSettings);
  check(range(p.offsetWidth,Number.MIN_VALUE,3e6)&&range(p.ratioA,1e-6,1e6)&&range(p.ratioB,1e-6,1e6),'平行距离或分割比例');
  check(Number.isInteger(p.polygonCount)&&range(p.polygonCount,3,64)&&range(p.circleRadius,1e-6,1e6),'多边形或圆');
  for(const key of ['continuousAlternate','mirrorCpOnly','polygonClockwise'] as const)check(typeof p[key]==='boolean',key);
  check(['source','all'].includes(p.mirrorMaterialScope)&&['left','right'].includes(p.mirrorFixedSide),'镜像选择');
  check(typeof p.customColor==='string'&&/^#[0-9a-f]{6}$/i.test(p.customColor),'辅助线颜色');
  return {...p,drawRatio:{kind:'ratio',s:{...p.drawRatio.s},t:{...p.drawRatio.t}},angleSettings,markColor:validateMarkColor(p.markColor)};
}

export function parseEditWorkState(value:unknown):EditWorkState{
  const optional=['panels','parameters'].filter(k=>value&&Object.hasOwn(value,k));
  exact(value,['workspace','viewportId','tool','assignment','drawingSwap','lockBoundary','gridScope','divisions','diagonalGrid','snap',
    'selected','selectedCircles','view','layout','focused','keepSelection','layers','gridAppearance','display','picking','zoom','measurements','lengthDetails',...optional],'字段');
  const state=value as EditWorkState;
  check(state.workspace==='edit'&&state.viewportId==='edit-canvas','视口');
  check(typeof state.tool==='string'&&Object.hasOwn(TOOL_NAMES,state.tool)&&(!state.drawingSwap||canSwapGeneratedLines(state.tool)),'绘图工具');
  check(['M','V','B','A','F'].includes(state.assignment),'新线类型');
  for(const key of ['drawingSwap','lockBoundary','diagonalGrid','snap','focused','keepSelection'] as const)check(typeof state[key]==='boolean',key);
  check(['paper','canvas','off'].includes(state.gridScope)&&clampGridDivisions(state.divisions)===state.divisions,'网格');
  if(state.panels!==undefined){
    const p=state.panels;
    exact(p,['gridCollapsed','styleCollapsed','previousScope'],'画布面板');
    check(typeof p.gridCollapsed==='boolean'&&typeof p.styleCollapsed==='boolean'&&['paper','canvas'].includes(p.previousScope)
      &&(state.gridScope==='off'||state.gridScope===p.previousScope),'画布面板');
  }
  const ids=new Set<string>();
  for(const items of [state.selected,state.selectedCircles]){
    check(Array.isArray(items),'选区');
    for(const id of items){
      check(typeof id==='string'&&id.length>0&&!ids.has(id),'选区标识');
      ids.add(id);
    }
  }
  exact(state.layers,['main','auxiliary','marks','comments'],'图层');
  exact(state.gridAppearance,['gridColor','diagonalColor','lineWidth','defaultDivisions','minGridPixelSize','pattern','squareRotation'],'网格外观');
  const gridAppearance=validateGridAppearance(state.gridAppearance);
  check(gridAppearance.squareRotation===state.gridAppearance.squareRotation,'网格角度');
  exact(state.display,['lineWidth','auxLineWidth','auxLineStyle','markLineWidth','roundedEnds','lineStyle','pointSize','pointStyle','antiAlias','showToolGuide','showCursorHint'],'线型');
  const display=validateCreaseDisplay(state.display);
  check(display.pointStyle===state.display.pointStyle,'点样式');
  exact(state.picking,['mouseRadius','displayPointSpotlight','displayPointOffset'],'拾取');
  exact(state.zoom,['preciseZoom','zoomSpeed'],'缩放');
  exact(state.measurements,['L1','L2','A1','A2','A3'],'测量');
  const m=state.measurements;
  check(Object.values(m).every(Number.isFinite)&&m.L1>=0&&m.L2>=0&&m.A1>=-180&&m.A1<=180&&m.A2>=-80&&m.A2<=280&&m.A3>=0&&m.A3<=360,'测量值');
  const details=state.lengthDetails;
  check(details&&typeof details==='object','测量明细');
  exact(details,['L1','L2'].filter(k=>Object.hasOwn(details,k)),'测量明细');
  const lengthDetails:EditWorkState['lengthDetails']={};
  for(const key of ['L1','L2'] as const){
    const d=details[key];if(d===undefined)continue;
    exact(d,['mm','grid','gridStepMm'],'测量长度');
    check(Number.isFinite(d.mm)&&d.mm>=0&&Number.isFinite(d.gridStepMm)&&d.gridStepMm>0&&d.grid===m[key]&&d.grid===d.mm/d.gridStepMm,'测量长度');
    lengthDetails[key]={...d};
  }
  return {...state,selected:[...state.selected],selectedCircles:[...state.selectedCircles],view:parseCreaseView(state.view),layout:parseLayout(state.layout),
    layers:validateDisplayLayers(state.layers),gridAppearance,display,picking:validateCanvasPicking(state.picking),zoom:validateCanvasZoom(state.zoom),
    measurements:{...m},lengthDetails,...state.panels?{panels:{...state.panels}}:{},
    ...state.parameters!==undefined?{parameters:parseParameters(state.parameters)}:{}};
}

/** Export only the active tool positions. User labels, other templates and search text stay local. */
export function captureEditWorkState(frame:EditorState,visual:EditDisplayState & Pick<EditWorkState,'panels'|'parameters'>,view:CreaseView,
  {template,expanded}:{template:ToolLayoutTemplate;expanded:Record<string,boolean>}):EditWorkState{
  const {tool,preset,drawingSwap,lockBoundary,gridScope,divisions,diagonalGrid,snap,selected,selectedCircles}=frame;
  const groups=template.groups.map(({id,items,side})=>({
    category:categories.has(id)?id:null,items,side,
    expanded:side==='right'||(expanded[template.id+':'+id]??(id==='types'||items.includes(tool))),
  }));
  return parseEditWorkState({...visual,workspace:'edit',viewportId:'edit-canvas',tool,assignment:preset,drawingSwap,lockBoundary,gridScope,divisions,
    diagonalGrid,snap,selected:[...selected],selectedCircles:[...selectedCircles],view,layout:{columns:template.columns,groups},
    gridAppearance:validateGridAppearance(visual.gridAppearance),display:validateCreaseDisplay(visual.display)});
}

export function practiceToolLayout({layout,tool}:EditWorkState){
  const id='practice',expanded:Record<string,boolean>={},used=new Set<string>();
  const groups=layout.groups.map((group,index)=>{
    const key=group.category??'group-'+index;
    expanded[id+':'+key]=group.expanded;
    group.items.forEach(item=>used.add(item));
    return {id:key,name:categories.get(key)??'工具组 '+(index+1),side:group.side,items:[...group.items]};
  });
  const preferences:ToolLayoutPreferences={version:1,columnSizingVersion:1,backgroundPanelVersion:1,activeId:id,
    templates:[{id,name:'练习',columns:{...layout.columns},groups,unassigned:TOOL_LAYOUT_ITEM_IDS.filter(item=>!used.has(item))}]};
  return {preferences,expanded,tool};
}

/** Never replace a learner's geometry or history, even if recorded selection IDs have since disappeared. */
export function restorePracticeEditor(frame:EditorState,state:EditWorkState):EditorState{
  check(frame.access.scope==='practice','只能在隔离练习中恢复');
  const {tool,assignment:preset,drawingSwap,lockBoundary,gridScope,divisions,diagonalGrid,snap}=state;
  const doc=frame.history.present,selected=new Set(state.selected),selectedCircles=new Set(state.selectedCircles);
  if(selected.size){
    const valid=new Set(doc.segments.filter(s=>selected.has(s.id)&&(!lockBoundary||s.assignment!=='B')).map(s=>s.id));
    for(const id of selected)if(!valid.has(id))selected.delete(id);
  }
  if(selectedCircles.size){
    const valid=new Set(doc.objects?.filter(c=>c.kind==='circle').map(c=>c.id));
    for(const id of selectedCircles)if(!valid.has(id))selectedCircles.delete(id);
  }
  return {...frame,tool,preset,drawingSwap,lockBoundary,gridScope,divisions,diagonalGrid,snap,selected,selectedCircles};
}
