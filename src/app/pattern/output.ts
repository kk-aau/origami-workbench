import {validateDoc,type Doc} from '../../core/types';
import {canAdoptTess,hasWovenInternalBoundary,tessConstructionKey,type TessParams,type TessResult} from '../tessellation';
import {discreteCurveCPDocument} from '../discreteCurveCP';
import {wovenCPDocument} from '../wovenCPDocument';
import {wovenMaterialDocument} from '../wovenMaterialDocument';
import {rigidQuadScene} from '../rigidQuadView';
import type {TilePatchLayerCheck} from '../useTilePatchLayerCheck';
import type {PatternDocument} from './model';

export interface PatternCandidate {
  tessParams:TessParams|null;
  tessParamKey:string;
  tessSignature:string;
  tessResult:TessResult|null;
  tessBusy:boolean;
  tessCancelled:boolean;
  tessError:string;
  tessTilingOnly:boolean;
  tessHasSpatialView:boolean;
  tessAdoptable:boolean;
  tessCPAdoptable:boolean;
  tileLayerCheck:TilePatchLayerCheck|null;
}

function assignmentCounts(doc:Doc){
  const counts={M:0,V:0,B:0,A:0,F:0,U:0};
  for(const edge of doc.segments)counts[edge.assignment]++;
  return counts;
}

function boundResult(engine:PatternCandidate){
  const {tessParams:params,tessParamKey:key,tessSignature,tessResult:result}=engine;
  if(!params||!result||!key||tessSignature!==key||tessConstructionKey(params)!==key)return null;
  const saved=result.doc.metadata?.tessellation as {parameters?:TessParams}|undefined;
  return saved?.parameters&&tessConstructionKey(saved.parameters)===key?result:null;
}

/** A previous drawing can remain visible during a same-input retry. Its
 * verification and adoption rights never carry over to the new request. */
export function patternOutput(engine:PatternCandidate,error?:string){
  const {tessParams:params,tessError,tessBusy,tessCancelled,tileLayerCheck:check}=engine;
  const result=error?null:boundResult(engine);
  const phase=error||!params||!engine.tessParamKey?'blocked':tessBusy?'running':tessCancelled?'cancelled':
    tessError?'failed':result?'current':engine.tessResult?'stale':'empty';
  const counts=result?assignmentCounts(result.doc):null;
  const tiling=!!result&&result.source.output==='tiling';
  const spatial=!!result&&engine.tessHasSpatialView;
  const assigned=!!counts&&counts.M+counts.V>0&&counts.U===0;
  const ready=phase==='current'&&!!result&&result.stats.checks.geometry.status==='passed'&&tiling===engine.tessTilingOnly;
  const layers=ready&&!tiling&&!spatial&&assigned&&check&&check.result===result&&check.key===engine.tessParamKey?check:null;
  const solved=layers?.status==='solved'&&layers.flat?.geometry.status==='ready'&&layers.flat.layers.status==='solved';
  const flat=layers?.flat?.geometry.status==='ready'&&(layers.flat.layers.status!=='solved'||solved)?layers.flat:null;
  const special=params?.family==='discrete-curve-cp'||params?.family==='woven-lines'&&params.mode==='graph';
  const canCopyCP=ready&&!spatial&&!tiling&&engine.tessCPAdoptable&&!!counts&&counts.M+counts.V>0&&(special||!hasWovenInternalBoundary(result));
  const canAdopt=ready&&engine.tessAdoptable&&(tiling?!!counts&&counts.A+counts.B===result.doc.segments.length:
    spatial?params?.family!=='rigid-quad'||!!rigidQuadScene(result):solved);
  return {phase,result,counts,tiling,spatial,assigned,ready,layers,flat,solved,canAdopt,canCopyCP} as const;
}

export type CopyKind='cp'|'adopt';

/** Preserve explicit cut topology and the originating parameter recipe. No
 * worker result or cached layer certificate is added to the editable CP. */
function copyResult(result:TessResult,params:TessParams,kind:CopyKind):Doc{
  if(kind==='cp'){
    if(params.family==='discrete-curve-cp')return discreteCurveCPDocument(result,params);
    if(params.family==='woven-lines'&&params.mode==='graph')return wovenCPDocument(result,params);
  }
  if(!canAdoptTess(result,false,tessConstructionKey(params),params))throw Error('当前构造未通过采用检查。');
  return hasWovenInternalBoundary(result)?wovenMaterialDocument(result,params):structuredClone(result.doc);
}

export function patternCopy(engine:PatternCandidate,source:PatternDocument,kind:CopyKind,error?:string):Doc{
  const {result,tiling,spatial,canAdopt,canCopyCP}=patternOutput(engine,error);
  const params=engine.tessParams;
  if(!params||!result||!(kind==='cp'?canCopyCP:canAdopt))throw Error('当前设计没有可采用的结果，请先重新计算并核对检查状态。');
  const copy=copyResult(result,params,kind);
  copy.name=source.name+' · '+(tiling?'辅助图':spatial?'展开图':'折痕图');
  copy.metadata={...copy.metadata,patternSource:structuredClone(source),tessellation:{
    ...(copy.metadata?.tessellation as Record<string,unknown>),parameters:structuredClone(params),
  }};
  validateDoc(copy);
  return copy;
}
