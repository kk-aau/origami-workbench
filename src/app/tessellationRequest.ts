import {readTessParams,type TessParams} from './tessellationParameters';
import {hasFieldMarker} from './pattern/fieldWire';

/** One isolated parameter snapshot per job. Source-only editor fields remain
 * on the snapshot used to prepare the project; only the wire view omits them. */
export function snapshotTessellation(params:TessParams) {
  if(hasFieldMarker(params)||'motherParams' in params&&hasFieldMarker(params.motherParams)){
    // Validate before stripping legacy editor-only keys. They are forbidden
    // in field recipes, including under a nested construction.
    const snapshot=readTessParams(params);
    if(!snapshot)throw Error('母网折法参数或来源不符，请检查规则并沿用原边界。');
    return {snapshot,request:snapshot};
  }
  const snapshot=structuredClone(params);
  if(snapshot.family!=='custom')return {snapshot,request:snapshot};
  const request={...snapshot};
  delete request.tileDecorations;
  delete request.tileSpecs;
  delete request.unitRegularCentered;
  delete request.unitTriangle;
  delete request.unitCyclic;
  delete request.unitQuadrilateralSplit;
  delete request.archimedeanPatch;
  delete request.twoColorableArchimedeanPatch;
  delete request.twoUniformPatch;
  return {snapshot,request};
}

export function waitForTessellationRetry(signal:AbortSignal) {
  return new Promise<void>(resolve=>{
    if(signal.aborted){resolve();return;}
    function finish(){
      clearTimeout(timer);
      signal.removeEventListener('abort',finish);
      resolve();
    }
    const timer=setTimeout(finish,300);
    signal.addEventListener('abort',finish,{once:true});
  });
}
