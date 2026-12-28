import {hashPattern} from './library/identity';
import type {WorkState} from './workState';

/** UI/camera and native document bytes are stored once per content hash.
 * A step carries only small references and a human-readable projection. */
export interface WorkFrame {
  workspace:'diagram'|'edit';
  project:string;
  controls:string;
  viewportId:string;
  tool:string;
  style:string;
  comparison?:boolean;
  foldAction?:'fold'|'precrease';
  stepIndex?:number;
}
export interface StepWork {before:WorkFrame;after?:WorkFrame}
export function describeFrame(state:WorkState,project:string,controls:string):WorkFrame{
  const {workspace,viewportId,tool}=state;
  return {workspace,project,controls,viewportId,tool,...(state.workspace==='edit'?
    {style:state.assignment}:{style:state.lineStyle,comparison:state.comparison,stepIndex:state.stepIndex,foldAction:state.foldAction})};
}
const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const token=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_.:-]{1,128}$/.test(v);
function frame(value:unknown,workspace?:string):WorkFrame{
  if(!record(value)||(value.workspace!=='diagram'&&value.workspace!=='edit')||workspace&&value.workspace!==workspace||
     Object.keys(value).some(k=>!['workspace','project','controls','viewportId','tool','style','comparison','stepIndex','foldAction'].includes(k))||
     ('foldAction' in value&&(value.workspace!=='diagram'||(value.foldAction!=='fold'&&value.foldAction!=='precrease')))||
     typeof value.project!=='string'||!hashPattern.test(value.project)||typeof value.controls!=='string'||!hashPattern.test(value.controls)||
     !token(value.tool)||!token(value.style)||!token(value.viewportId)||
     (value.workspace==='diagram'?(typeof value.comparison!=='boolean'||!Number.isSafeInteger(value.stepIndex)||Number(value.stepIndex)<0):
      ('comparison' in value||'stepIndex' in value||value.viewportId!=='edit-canvas')))throw Error('工作状态的工程、视口或摘要无效。');
  return value as unknown as WorkFrame;
}
export function parseStepWork(value:unknown,workspace:string):StepWork{
  if(!record(value)||Object.keys(value).some(k=>k!=='before'&&k!=='after'))throw Error('步骤工作状态格式无效。');
  return {before:frame(value.before,workspace),...value.after===undefined?{}:{after:frame(value.after)}};
}
export function sameFrame(a:WorkFrame|undefined,b:WorkFrame|undefined){
  return !!a&&!!b&&a.workspace===b.workspace&&a.project===b.project&&a.controls===b.controls;
}
const tools:Record<string,string>={select:'选择',line:'线段',pan:'平移',erase:'橡皮擦',symbol:'折纸符号','ratio-point':'比例分点','special-point':'特殊取点','mirror-copy':'镜像复制'};
const styles:Record<string,string>={V:'谷折',M:'山折',A:'辅助',B:'边界',F:'折痕',valley:'谷线',mountain:'山线',boundary:'边界',crease:'折痕',auxiliary:'辅助'};
export function frameLabel(v:WorkFrame){
  return [v.workspace==='diagram'?'折序第 '+(v.stepIndex!+1)+' 步':'折痕编辑',tools[v.tool]??v.tool,styles[v.style]??v.style,v.foldAction==='precrease'?'预折':''].filter(Boolean).join(' · ');
}
