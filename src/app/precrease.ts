import {validateDoc,type Doc,type Point,type Segment} from '../core/types';
import {hasMaterialTopology} from '../core/materialTopology';
import type {PrecreaseSequence,PrecreaseStep,PrecreaseWitness,PrecreaseRef,PrecreasePlanSegment} from '../../vendor/precrease/ori-studio/apps/web/src/cp-workspace/references/precreaseSequence';
export type {PrecreaseSequence,PrecreaseStep,PrecreaseWitness};

export interface PrecreaseOptions {referenceRank:number;approximate:boolean;landmarksFirst:boolean;grid:boolean}
export const defaultPrecreaseOptions=():PrecreaseOptions=>({referenceRank:6,approximate:false,landmarksFirst:false,grid:true});
export interface PrecreaseFrame {origin:Point;x_axis:Point;y_axis:Point;width:number;height:number}
export interface PrecreaseSheet {id:number;outline:Point[];frame?:PrecreaseFrame;refused:unknown;sequence:PrecreaseSequence|null;stopReason:string}
export interface PrecreaseResult {engine:{name:string;commit:string;referenceRank:number};sheets:PrecreaseSheet[];warnings:{kind:string;count?:number}[];unassignedSegments:number[]}
export interface PrecreaseEdit {title?:string;notes?:string;way?:number}
export interface PrecreaseProject {
 format:'zhezhi-precrease';version:1;id:string;name:string;source:Doc;options:PrecreaseOptions;
 result:null|{inputKey:string;data:PrecreaseResult};edits:Record<string,PrecreaseEdit>;
}
export const precreaseStepKey=(sheet:number,step:number)=>`${sheet}:${step}`;
export function precreaseRequest(doc:Doc,options:PrecreaseOptions){
 validateDoc(doc);
 if(hasMaterialTopology(doc))throw Error('请先将需要规划的一张矩形纸作为独立 CP 打开；当前材料拓扑不能直接作为预折输入。');
 // Without B edges, use the declared paper, never the bounding box of the
 // target creases. Otherwise a single quarter-line becomes a zero-width sheet.
 return {segments:doc.segments.flatMap(s=>[...s.a,...s.b]),colors:doc.segments.map(s=>({B:0,M:1,V:2,A:3,F:-1,U:-1}[s.assignment])),paper:[0,0,doc.paper.width,doc.paper.height],...options};
}
export const precreaseInputKey=(doc:Doc,options:PrecreaseOptions)=>JSON.stringify(precreaseRequest(doc,options));
export function newPrecreaseProject(source:Doc):PrecreaseProject{return {format:'zhezhi-precrease',version:1,id:crypto.randomUUID(),name:source.name+' · 预折方案',source:structuredClone(source),options:defaultPrecreaseOptions(),result:null,edits:{}};}
export function precreaseIsCurrent(project:PrecreaseProject){return !!project.result&&project.result.inputKey===precreaseInputKey(project.source,project.options);}
const object=(x:unknown):x is Record<string,any>=>!!x&&typeof x==='object'&&!Array.isArray(x);
const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
const integer=(x:unknown):x is number=>finite(x)&&Number.isSafeInteger(x)&&x>=0;
const point=(x:unknown):x is Point=>Array.isArray(x)&&x.length===2&&x.every(finite);
const segment=(x:unknown):x is PrecreasePlanSegment=>Array.isArray(x)&&x.length===2&&x.every(point);
function check(x:unknown,message:string):asserts x {if(!x)throw Error(message);}
function witness(w:any){check(object(w)&&integer(w.axiom)&&w.axiom>=1&&w.axiom<=7&&Array.isArray(w.inputs)&&w.inputs.every((r:any)=>object(r)&&['edge','corner','point','line'].includes(r.kind)&&integer(r.id)&&(r.kind!=='edge'||['left','right','top','bottom'].includes(r.side))&&(r.kind!=='corner'||['sw','se','nw','ne'].includes(r.corner))),'折法的定位参考无效。');}
export function validatePrecreaseResult(raw:unknown):PrecreaseResult{
 check(object(raw)&&object(raw.engine)&&typeof raw.engine.name==='string'&&typeof raw.engine.commit==='string'&&Array.isArray(raw.sheets)&&Array.isArray(raw.warnings)&&Array.isArray(raw.unassignedSegments)&&raw.unassignedSegments.every(integer),'预折结果缺少来源或纸张。');
 const sheetIds=new Set<number>();
 for(const sheet of raw.sheets){
  check(object(sheet)&&integer(sheet.id)&&!sheetIds.has(sheet.id)&&Array.isArray(sheet.outline)&&sheet.outline.length>=3&&sheet.outline.every(point)&&typeof sheet.stopReason==='string','预折纸张信息无效。');sheetIds.add(sheet.id);
  if(sheet.sequence===null){check(!!sheet.refused,'被跳过的纸张缺少原因。');continue;}
  const f=sheet.frame,s=sheet.sequence;
  check(object(f)&&point(f.origin)&&point(f.x_axis)&&point(f.y_axis)&&finite(f.width)&&f.width>0&&finite(f.height)&&f.height>0,'预折纸张坐标变换无效。');
  check(object(s)&&['complete','partial_unsolved','partial_off_lattice','refused_sheet','invalid_input'].includes(s.status)&&Array.isArray(s.steps)&&Array.isArray(s.points)&&Array.isArray(s.lines)&&Array.isArray(s.findings)&&object(s.totals),'预折步骤结构无效。');
  check(object(s.sheet)&&finite(s.sheet.width)&&s.sheet.width>0&&finite(s.sheet.height)&&s.sheet.height>0,'预折纸张尺寸无效。');
  const ids=new Set<number>();
  for(const step of s.steps){
   check(object(step)&&integer(step.id)&&step.id>0&&!ids.has(step.id)&&integer(step.line_id)&&['cp','aux','press','grid'].includes(step.kind)&&segment(step.segment)&&object(step.extent)&&['full','pinches'].includes(step.extent.kind),'预折步骤几何无效。');ids.add(step.id);
   check(['mountain','valley','unassigned'].includes(step.direction)&&['front','back'].includes(step.side)&&typeof step.exact==='boolean'&&typeof step.marks_exist==='boolean','预折方向或精度信息无效。');
   for(const list of [step.cp_spans,step.made,step.pressed_on,step.extent.kind==='pinches'?step.extent.spans:[]])check(Array.isArray(list)&&list.every(segment),'预折局部压痕范围无效。');
   check(Array.isArray(step.witnesses)&&(step.chosen===null||integer(step.chosen)&&step.chosen<step.witnesses.length),'预折构造方法无效。');step.witnesses.forEach(witness);
   if(step.ways!==undefined){check(Array.isArray(step.ways),'候选折法无效。');step.ways.forEach((w:any)=>{check(object(w),'候选折法无效。');witness(w.witness);});}
   check(Array.isArray(step.cp_line_ids)&&step.cp_line_ids.every(integer)&&Array.isArray(step.missing_marks)&&step.missing_marks.every(point),'预折目标引用无效。');
   if(step.approximation!==undefined)check(finite(step.approximation)&&step.approximation>=0,'近似误差无效。');
   if(step.kind==='grid'){check(object(step.grid)&&Array.isArray(step.grid.lines)&&step.grid.lines.every((l:any)=>object(l)&&segment(l.segment)&&integer(l.line_id)&&Array.isArray(l.spans)&&l.spans.every(segment)&&['mountain','valley','unassigned'].includes(l.direction)),'网格预折范围无效。');}
  }
  check(s.points.every((p:any)=>object(p)&&integer(p.id)&&point(p.p)&&Array.isArray(p.lines)&&p.lines.every(integer))&&s.lines.every((l:any)=>object(l)&&integer(l.id)&&(l.step===null||ids.has(l.step))),'预折定位点或步骤依赖无效。');
  check(s.findings.every((v:any)=>object(v)&&(v.segment===null||segment(v.segment))),'未求解折痕无效。');
 }
 return raw as PrecreaseResult;
}
export function validatePrecreaseProject(value:unknown):PrecreaseProject{
 check(object(value)&&value.format==='zhezhi-precrease'&&value.version===1&&typeof value.id==='string'&&value.id.length>0&&typeof value.name==='string'&&value.name.trim(),'不是受支持的自动预折工程。');
 validateDoc(value.source);const o=value.options;
 check(object(o)&&integer(o.referenceRank)&&o.referenceRank>=1&&o.referenceRank<=6&&['approximate','landmarksFirst','grid'].every(k=>typeof o[k]==='boolean')&&object(value.edits),'预折搜索设置无效。');
 precreaseRequest(value.source,o as PrecreaseOptions);
 if(value.result!==null){check(object(value.result)&&typeof value.result.inputKey==='string','预折结果来源无效。');validatePrecreaseResult(value.result.data);}
 for(const [key,edit] of Object.entries(value.edits)){
  check(/^\d+:\d+$/.test(key)&&object(edit)&&(edit.title===undefined||typeof edit.title==='string')&&(edit.notes===undefined||typeof edit.notes==='string')&&(edit.way===undefined||integer(edit.way)),'预折步骤修改无效。');
  if(edit.way!==undefined){const [sheetId,stepId]=key.split(':').map(Number),s=value.result?.data.sheets.find((s:PrecreaseSheet)=>s.id===sheetId)?.sequence?.steps.find((s:PrecreaseStep)=>s.id===stepId);check(s?.ways&&edit.way<s.ways.length,'所选候选折法已经不存在。');}
 }
 return value as PrecreaseProject;
}
export function precreasePoint(sheet:PrecreaseSheet,p:Point):Point{const f=sheet.frame!;const scale=Math.max(f.width,f.height);return [f.origin[0]+scale*(p[0]*f.x_axis[0]+p[1]*f.y_axis[0]),f.origin[1]+scale*(p[0]*f.x_axis[1]+p[1]*f.y_axis[1])];}
/** The full chord is an alignment axis, not necessarily what the folder presses. */
export function precreaseSpans(step:PrecreaseStep):{span:PrecreasePlanSegment;direction:string;line:number}[]{
 if(step.kind==='grid')return step.grid!.lines.flatMap(l=>(l.spans.length?l.spans:[l.segment]).map(span=>({span,direction:l.direction,line:l.line_id})));
 const spans=step.made.length?step.made:step.extent.kind==='pinches'?step.extent.spans:[step.segment];
 return [...spans,...step.pressed_on].map(span=>({span,direction:step.direction,line:step.line_id}));
}
export function precreaseSegments(sheet:PrecreaseSheet,step:PrecreaseStep):Segment[]{return precreaseSpans(step).map(({span},i)=>({id:`precrease-${sheet.id}-${step.id}-${i}`,a:precreasePoint(sheet,span[0]),b:precreasePoint(sheet,span[1]),assignment:'F',angle:0}));}
export function selectedPrecreaseWitness(project:PrecreaseProject,sheet:PrecreaseSheet,step:PrecreaseStep){const way=project.edits[precreaseStepKey(sheet.id,step.id)]?.way;return way!==undefined?step.ways?.[way]?.witness:step.chosen===null?undefined:step.witnesses[step.chosen];}
const edges:Record<string,string>={left:'左边',right:'右边',top:'上边',bottom:'下边'},corners:Record<string,string>={sw:'左下角',se:'右下角',nw:'左上角',ne:'右上角'};
export function precreaseReferenceName(ref:PrecreaseRef){return ref.kind==='edge'?edges[ref.side]??'纸边':ref.kind==='corner'?corners[ref.corner]??'纸角':ref.kind==='point'?`定位点 P${ref.id}`:`折痕 L${ref.id}`;}
export function precreaseInstruction(project:PrecreaseProject,sheet:PrecreaseSheet,step:PrecreaseStep):string{
 if(step.kind==='grid')return `沿此方向预折 ${step.grid!.lines.length} 条网格线，按图示范围压折后展开。`;
 if(step.kind==='press')return '沿已有折痕再次折起，只压实图中标出的局部，再展开。';
 const w=selectedPrecreaseWitness(project,sheet,step);if(!w)return '按标出的范围预折，然后展开。';
 const r=w.inputs.map(precreaseReferenceName);
 const methods:Record<number,string>={1:`折线通过${r[0]}与${r[1]}`,2:`将${r[0]}对齐${r[1]}`,3:`将${r[0]}与${r[1]}重合`,4:`折线通过${r[0]}并垂直于${r[1]}`,5:`折线通过${r[0]}，将${r[1]}对齐到${r[2]}`,6:`同时将${r[0]}对齐到${r[1]}、${r[2]}对齐到${r[3]}`,7:`将${r[0]}对齐到${r[1]}，折线垂直于${r[2]}`};
 return `${methods[w.axiom]}，压折标出的范围后展开。`;
}
export function precreaseDependencies(sequence:PrecreaseSequence,step:PrecreaseStep,w:PrecreaseWitness|undefined):number[]{
 const lineIds=(w?.inputs??[]).flatMap(ref=>ref.kind==='line'?[ref.id]:ref.kind==='point'?sequence.points.find(p=>p.id===ref.id)?.lines??[]:[]);
 return [...new Set(lineIds.map(id=>sequence.lines.find(l=>l.id===id)?.step).filter((id):id is number=>typeof id==='number'&&id!==step.id))];
}
