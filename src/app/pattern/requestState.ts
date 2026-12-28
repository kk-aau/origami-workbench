import type {TessPaperSpec,TessParams,TessResponse,TessResult} from '../tessellation';
import {snapshotTessellation,waitForTessellationRetry} from '../tessellationRequest';

export function supportsPaperExtension(params:TessParams){
  return !(
    params.family==='custom'&&params.customOutput==='field'||
    ['nonperiodic','brocard','split','woven','woven-lines','polygon-tile','circular-twist','rigid-quad','radial-pot','gore-paper','rectangular-pot','twisted-pot','flasher','paraboloidal-flasher','curved-circle-polyhedral','linked-first-band-polyhedral','discrete-curve-cp','twist-joined-tube','double-joined-tube','closed-twist-topped-tube'].includes(params.family)||
    params.family==='flagstone'&&!!params.motherParams||
    params.family==='primal-dual'&&!!params.motherParams||
    params.family==='twist'&&(params.mode==='quad-split'||(params.splitCount??1)!==1)||
    params.family==='ring'&&(params.ringMode==='origamica'||!!params.radii));
}

export function paperExtensionError(params:TessParams){
  if(params.paper&&params.family==='custom'&&params.customOutput==='field')return '母网折法仅支持原边界，请移除纸张裁剪或外延。';
  if(!params.paper||params.paper.fit==='inscribed')return '';
  if(!supportsPaperExtension(params))return '此构造不支持纸张外延。请沿用原图案边界，或选择会裁掉外围图样的内切纸张。';
  return params.pruneBoundary||'dualTargets' in params&&params.dualTargets?'请先清除修剪与手动对偶，或沿用原图案边界。':'';
}

function paperKey(p:TessParams){
  if(p.family==='custom'&&p.customOutput==='field')return JSON.stringify([p.family,p.design?.kind]);
  const variant=p.family==='twist'?[(p.mode??'polygon'),p.splitCount??1]:
    p.family==='ring'?p.ringMode??'mesh':'tiling' in p?p.tiling:'kind' in p?p.kind:'';
  return JSON.stringify([p.family,variant]);
}

/** Only explicit, compatible choices from this panel. Saved inputs bypass preset selection. */
export function selectConstructionPreset(previous:TessParams,next:TessParams,papers:Map<string,TessPaperSpec>):TessParams{
  if(previous.paper&&!paperExtensionError(previous))papers.set(paperKey(previous),structuredClone(previous.paper));
  else papers.delete(paperKey(previous));
  const {paper:_default,...base}=next;
  const paper=papers.get(paperKey(next));
  return paper&&!paperExtensionError({...next,paper})?{...next,paper:structuredClone(paper)}:base;
}

export interface RequestInput {scope:string;key:string}
type Failure={error:string;cancelled?:boolean};
export interface ConstructionPreview {
  candidate?:RequestInput & {result:TessResult;blocked?:Failure};
  failure?:RequestInput & Failure;
}
const matches=(saved:RequestInput|undefined,input:RequestInput)=>saved?.key===input.key&&saved.scope===input.scope;

/** Keep a failed manual refresh attached to its old image, even after another
 * input fails. A successful replacement is the only way to unblock that image. */
export function rejectPreview(state:ConstructionPreview,input:RequestInput,failure:Failure):ConstructionPreview{
  const candidate=state.candidate;
  return {candidate:candidate&&matches(candidate,input)?{...candidate,blocked:failure}:candidate,
    failure:{...input,...failure}};
}

export function currentPreview(state:ConstructionPreview,input:RequestInput,controlled:boolean){
  const candidate=state.candidate?.scope===input.scope?state.candidate:undefined;
  const current=matches(candidate,input);
  const shown=current||!controlled?candidate:undefined;
  const failure=current?candidate?.blocked:matches(state.failure,input)?state.failure:undefined;
  return {result:shown?.result??null,signature:shown?.key??'',error:failure?.error??'',cancelled:!!failure?.cancelled};
}

/** A refresh retries its own wire snapshot, even if there is a cached drawing. */
export async function requestConstruction(params:TessParams,signal:AbortSignal,
  send:(request:TessParams,signal:AbortSignal)=>Promise<TessResponse>){
  const {snapshot,request}=snapshotTessellation(params);
  for(;;){
    signal.throwIfAborted();
    try{
      const response=await send(request,signal);
      signal.throwIfAborted();
      return {response,snapshot};
    }catch(error){
      signal.throwIfAborted();
      if((error as {status?:number}|null)?.status!==429)throw error;
      await waitForTessellationRetry(signal);
    }
  }
}
