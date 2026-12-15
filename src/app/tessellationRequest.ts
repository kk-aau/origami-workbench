import type {TessParams} from './tessellationParameters';

/** One isolated parameter snapshot per job. Source-only editor fields remain
 * on the snapshot used to prepare the project; only the wire view omits them. */
export function snapshotTessellation(params:TessParams) {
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
