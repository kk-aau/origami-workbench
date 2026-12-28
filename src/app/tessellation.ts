import {rememberRegularTileSource} from './regularTileContacts';
import {rememberRegularTwistSource} from './regularTwistContacts';
import {MIN_TOTAL_METHOD,minTotalPleatResultMatches} from './reciprocalMinTotalPleat';
import {TRANSFORM_KEYS,postRotation} from './primalDualParams';
import {readWovenCourteousSource} from './wovenCourteous';
import {hasWovenInternalB,inspectWovenCutTopology} from './wovenCutTopology';
import {readWovenGraph,wovenGraphComponents} from './wovenGraph';
import {gorePaperSourceValid} from './goreData';
import {goreMultipleMaterialDocument,multipleGoreMaterialMatches} from './goreMultipleMaterial';
import {generatedDocumentMatches,sourceNear} from './generatedSourceBinding';
import {fieldResponseMatches,fieldResultCurrent,hasFieldMarker,isFieldResult,rememberFieldResult} from './pattern/fieldWire';
import type {FieldInfo} from './pattern/fieldTypes';
import {spatialMeshScene} from './spatialMeshView';
import {flasherSourceParametersMatch,flasherSourceFaceVertexBudget} from './flasherSourceBudget';
import {previewClippedCoordinates,type PaperClipPreviewRecipe} from './tessellationPaperClipPreview';
import {inspectRingBuiltinLogInput} from './ringVectorFunctionDefinitions';
import {ringLogSourceMatches} from './ringLogSource';
import type {Doc} from '../core/types';
import {discreteCurveCPSourceValid,discreteCurveCPLocalAssignmentsValid} from './discreteCurveCP';
import {type TessGraph,type TessParams,type XY,TESS_NAMES,tessConstructionKey,readTessParams} from './tessellationParameters';
import {pointBounds,tessDocument} from './tessellationDrawing';

export * from './tessellationParameters';
export {tessDocument} from './tessellationDrawing';
export {tessGeometryError} from './tessellationGeometry';

export type TessLffCheck={status:'passed'|'failed'|'incomplete'|'not_applicable';reason?:string;interiorVertices:number;checkedVertices:number;graphVertices:XY[];graphEdges:[number,number][];edgeTypes:number[];constraintVertices:number[];assignmentViolations:number[];unassignedConstraints:number[]};
export type TessResponse={preview?:{kind:'shrink-rotate';vertices:[number,number,number,number][]}|null;fold:unknown;mother?:TessGraph|null;dual?:TessGraph|null;stats:{vertices:number;edges:number;faces:number;tiles:number;checks:{geometry:{status:string};local:{status:string;interiorVertices?:number};lff?:TessLffCheck}};warnings:string[];source:Record<string,unknown>&{design?:FieldInfo}};
export type TessResult=TessResponse&{doc:Doc;motherDoc?:Doc;dualDoc?:Doc};
/** Original internal B edges require a separate cut topology, not the single-sheet solver. */
export function hasWovenInternalBoundary(result:TessResult):boolean{
  const topology=result.source.wovenCutTopology;
  const recipe=(result.doc?.metadata?.tessellation as {parameters?:{family?:string;mode?:string}}|undefined)?.parameters;
  const mother=recipe?.family==='woven-lines'&&recipe.mode==='graph'?readWovenGraph(result.source.graph):null;
  return Object.hasOwn(result.source,'wovenMotherHoles')||Object.hasOwn(result.source,'wovenIndependentMother')||!!mother&&(wovenGraphComponents(mother).length>1||!!mother.holeFaces?.length)||hasWovenInternalB(result.fold)||!!topology&&typeof topology==='object'&&!Array.isArray(topology)&&
    (topology as Record<string,unknown>).standardSingleSheetFold===false;
}
export function canAdoptTess(result:TessResult|null,busy:boolean,signature:string,params:TessParams){
  if(!result||busy||signature!==tessConstructionKey(params)||result.stats.checks.geometry.status!=='passed')return false;
  if(hasFieldMarker(params)||isFieldResult(result))return fieldResultCurrent(result,signature);
  if(params.family==='flasher'&&(!flasherSourceParametersMatch(result,params)||flasherSourceFaceVertexBudget(result)===null||!generatedDocumentMatches(result,params)))return false;
  if(params.family==='woven-lines'&&params.mode==='random'&&(params.randomVersion==='original-courteous'||params.randomVersion==='original-courteous-graph')&&!readWovenCourteousSource(result.source,params,result.mother))return false;
  if(params.family==='primal-dual'&&params.reciprocalMethod===MIN_TOTAL_METHOD&&!minTotalPleatResultMatches(result,params))return false;
  if(params.family==='ring'&&params.ringMode==='origamica'&&!ringLogSourceMatches(result.source,params as unknown as Record<string,unknown>))return false;
  if(params.family==='discrete-curve-cp')return discreteCurveCPLocalAssignmentsValid(params)&&discreteCurveCPSourceValid(result,params)&&result.stats.checks.local.status==='passed'&&result.stats.checks.lff?.status==='passed';
  if(params.family==='gore-paper')return gorePaperSourceValid(result.source,result.fold,params)&&spatialMeshScene(result)!==null&&(params.petals!=='multiple'||multipleGoreMaterialMatches(result,params));
  if(hasWovenInternalBoundary(result)||params.family==='woven-lines'&&params.mode==='graph'&&wovenGraphComponents(params.graph).length>1)return inspectWovenCutTopology(result,params).ok;
  if(typeof result.source.spatialKind==='string')return spatialMeshScene(result)!==null;
  return result.source.output==='tiling'||result.stats.checks.local.status==='passed'||
    result.stats.checks.local.status==='not_applicable'&&result.stats.checks.local.interiorVertices===0;
}
/** Shared by the worker trigger, candidate readout and final adoption gate. */
export function needsTessellationLayerCheck(params:TessParams,tilingOnly=false):boolean{
  if(hasFieldMarker(params))return true;
  return params.family==='discrete-curve-cp'||params.family==='ring'&&params.ringMode==='origamica'&&inspectRingBuiltinLogInput(params as unknown as Record<string,unknown>)===true||params.family==='woven'||params.family==='woven-lines'||params.family==='custom'&&params.customOutput==='tile-twists'||params.family==='primal-dual'&&
    (!!params.motherParams||!!params.dualEdgeFlips?.length||!!params.visibleTopFace||!!params.faceupFace||params.reciprocalMethod===MIN_TOTAL_METHOD)||
    params.family==='nonperiodic'&&params.kind==='goldberg'&&params.goldbergVersion==='origamica'&&params.goldbergOutput!=='tiling'||
    !!params.paper&&!tilingOnly;
}
/** A tile patch may pass every local check yet have no global layer order. */
export function canAdoptTessWithTileLayers(result:TessResult|null,busy:boolean,signature:string,params:TessParams,layerStatus?:string){
  return canAdoptTess(result,busy,signature,params)&&
    (!needsTessellationLayerCheck(params,result?.source.output==='tiling')||layerStatus==='solved');
}

function fieldName(response:TessResponse,params:TessParams){
  const sent=(response.stats as {parameters?:unknown}).parameters;
  if(!hasFieldMarker(params)&&response.source.output!=='field'&&!Object.hasOwn(response.source,'design')&&!hasFieldMarker(sent))return;
  const p=readTessParams(params);
  if(p?.family!=='custom'||!p.design||!sourceNear(sent,p,1e-12)||
     !sourceNear(response.mother?.vertices_coords,p.vertices,1e-12)||
     !sourceNear(response.mother?.faces_vertices,p.faces,0)||!fieldResponseMatches(response,p))
    throw Error('母网折法的来源、面映射或检查结果与本次请求不符，请重新生成。');
  return {local:'局部扭转',grid:'方格编织',radial:'螺旋编织'}[p.design.kind];
}

export function prepareTessResult(response:TessResponse,params:TessParams):TessResult{
  const field=fieldName(response,params);
  const name=field??(params.family==='twist'?(params.mode==='quad-split'?'四边形分裂扭转':`${params.sides} 边形${(params.splitCount??1)>1?'镜像拼接':'偏置'}扭转`):TESS_NAMES[params.family]);
  const doc=params.family==='gore-paper'&&params.petals==='multiple'?goreMultipleMaterialDocument(response,params):tessDocument(response.fold,name);
  if(response.source.output==='tiling')doc.segments=doc.segments.map(s=>({...s,assignment:s.assignment==='B'?'B':'A',angle:null}));
  // Interpolation recipes contain a second full graph for live dragging. They
  // belong to this candidate only; saved projects regenerate them from params.
  const savedSource={...response.source};
  delete savedSource.paperClipPreview;
  delete savedSource.paperPreview;
  doc.metadata={...doc.metadata,tessellation:{parameters:structuredClone(params),source:savedSource,stats:response.stats,warnings:response.warnings},generatedAt:new Date().toISOString()};
  const motherDoc=response.mother?tessDocument(response.mother,'母结构参考'):undefined;
  if(motherDoc)motherDoc.segments=motherDoc.segments.map(s=>({...s,assignment:s.assignment==='B'?'B':'A',angle:null}));
  // Display the dual in the mother's coordinate frame, not independently scaled.
  let dualDoc:Doc|undefined;
  if(response.dual&&response.mother&&motherDoc){
    const {minX,minY,width,height}=pointBounds(response.mother.vertices_coords);
    const size=Math.max(width,height),scale=200/size;
    dualDoc={...structuredClone(motherDoc),name:'原始—对偶参考',segments:[...motherDoc.segments.map(s=>({...s,assignment:'A' as const,angle:null,color:'#202124'})),...response.dual.edges_vertices.map(([a,b],i)=>({id:`dual-${i}`,assignment:'A' as const,angle:null,color:'#009eae',a:[(response.dual!.vertices_coords[a][0]-minX)*scale,(response.dual!.vertices_coords[a][1]-minY)*scale] as XY,b:[(response.dual!.vertices_coords[b][0]-minX)*scale,(response.dual!.vertices_coords[b][1]-minY)*scale] as XY}))]};
  }
  const result={...response,doc,motherDoc,dualDoc};
  if(field)rememberFieldResult(result,tessConstructionKey(params));
  rememberRegularTileSource(result,params);
  rememberRegularTwistSource(result,params);
  return result;
}

/** Exact geometry for continuous angle/scale changes; never an adoptable result.
 * Topology and M/V assignments are reused only within the same rotation sign.
 * Background checks still determine whether the final candidate can be adopted.
 */
export function previewTessDocument(result:TessResult|null,signature:string,params:TessParams):Doc|null{
  if(hasFieldMarker(params)||result&&isFieldResult(result))return null;
  if(!result||!signature||signature===tessConstructionKey(params)||!('angle' in params&&'scale' in params))return null;
  const previous=JSON.parse(signature) as TessParams;
  if(!('angle' in previous&&'scale' in previous)||Math.sign(previous.angle)!==Math.sign(params.angle)||Math.abs(params.angle)<1e-8)return null;
  const structure=(p:TessParams)=>JSON.stringify(Object.fromEntries(Object.entries(p).filter(([k])=>k!=='tileDecorations'&&k!=='tileSpecs'&&!TRANSFORM_KEYS.includes(k))));
  if(structure(previous)!==structure(params))return null;
  const fold=result.fold as TessGraph;
  if(result.doc.segments.length!==fold.edges_vertices.length)return null;
  let coords:XY[]|null=null;
  const clipRecipe=result.source.paperClipPreview as PaperClipPreviewRecipe|undefined;
  if(params.paper&&clipRecipe){
    coords=previewClippedCoordinates(fold,params,clipRecipe);
  }else if(!params.paper&&result.preview?.kind==='shrink-rotate'){
    const radians=params.angle*Math.PI/180,c=Math.cos(radians)*params.scale,s=Math.sin(radians)*params.scale;
    const rotation=postRotation(params),rc=Math.cos(rotation),rs=Math.sin(rotation);
    const originalCoords=result.preview.vertices.map(([cx,cy,x,y])=>{const px=cx+x*c-y*s,py=cy+x*s+y*c;return [rc*px-rs*py,rs*px+rc*py] as XY;});
    if(result.preview.vertices.length===fold.vertices_coords.length){
      coords=originalCoords;
    }
  }
  if(!coords||coords.some(p=>!p.every(Number.isFinite)))return null;
  const {minX,minY,width,height}=pointBounds(coords);
  const scale=200/Math.max(width,height);if(!Number.isFinite(scale))return null;
  const points=coords.map(p=>[(p[0]-minX)*scale,(p[1]-minY)*scale] as XY);
  return {name:result.doc.name,paper:{width:width*scale,height:height*scale},segments:fold.edges_vertices.map(([a,b],i)=>({...result.doc.segments[i],a:points[a],b:points[b]}))};
}
