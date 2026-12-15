import {computeTessFlatGeometry} from '../app/tessellationFlatGeometry';
import type {TessFlatInput} from '../app/tessellationFlat';
import type {FlatFoldResult} from '../core/types';
import {continueFlatLayers} from '../core/continueFlatLayers';
import {diagnoseFlatLayerCoverage} from '../core/flatLayerSelfDiagnosis';
import {flatExactProof,releaseFlatExactProof} from '../core/flatExactProof';
import {completeExactSurface} from '../app/completeExactSurface';
import {modelSurfaceTransfer} from '../app/modelSurfaceTransfer';
import {modelOverlapRegions} from '../app/modelOverlapRegions';
import {modelRegionLayers} from '../app/modelRegionLayers';
import {modelRegionBoundaries} from '../app/modelRegionBoundaries';
import type {TessFlatFrame} from '../app/tessellationFlat';
import type {FlatSide} from '../app/flatPresentation';

type Request={id:number;input:TessFlatInput;side?:FlatSide}|{type:'layers';result:FlatFoldResult};
const scope=globalThis as unknown as {onmessage:((event:MessageEvent<Request>)=>void)|null;postMessage(data:unknown,transfer?:ArrayBuffer[]):void};
let previous:FlatFoldResult|null=null;

// A new tile contact can be narrower than the candidate solver's tolerance.
// Check the inherited relations without searching for a replacement here.
function verifiedTileFrame(candidate:FlatFoldResult,side:FlatSide):Pick<TessFlatFrame,'result'|'surface'>|null{
  const result=diagnoseFlatLayerCoverage(candidate,()=>null);
  try{
    const proof=flatExactProof(result);
    if(!proof)return null;
    const surface=result.layers.faceOrder?undefined:{side,reply:completeExactSurface(result,proof,{side})};
    result.layers.message='已按当前几何的完整覆盖验证沿用的层序。';
    return {result,surface};
  }catch{
    // The independent layer worker must handle any unverified frame.
    return null;
  }finally{releaseFlatExactProof(result);}
}

scope.onmessage=({data})=>{
  if('type' in data){if(data.result.layers.status==='solved')previous=data.result;return;}
  const {id,input,side='front'}=data;
  const geometry=computeTessFlatGeometry(input,previous);
  const continued=continueFlatLayers(geometry,previous);
  if(continued&&input.verifyTileContinuation){
    const verified=verifiedTileFrame(continued,side);
    if(!verified){scope.postMessage({id,result:geometry});return;}
    previous=verified.result;
    scope.postMessage({id,...verified},modelSurfaceTransfer(verified.surface?.reply));
    return;
  }
  const result=continued??geometry;
  if(result.layers.status==='solved')previous=result;
  let surface:TessFlatFrame['surface'];
  if(result.layers.status==='solved'&&!result.layers.faceOrder){
    try{const analysis=modelOverlapRegions(result),regions=modelRegionLayers(result,analysis,side),boundaries=modelRegionBoundaries(result,regions);surface={side,reply:{status:'complete',analysis,regions,boundaries}};}
    catch{surface={side,reply:{status:'error',message:'当前局部遮挡验证未完成。'}};}
  }
  // Publish geometry and its visible regions atomically; never paint a new
  // shape using arbitrary face IDs while its surface worker is still running.
  scope.postMessage({id,result,surface});
};
