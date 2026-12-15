import {recordActivity} from './activityLog';
import {startFlatFold as fold,startFlatLayerReanalysis as reanalyse,type ParallelStatus} from '../core/workerClient';
export type {FlatFoldTask} from '../core/workerClient';

/** Keep host diagnostics out of the solver and preserve opt-in observers. */
function diagnostics(observe?:(event:ParallelStatus)=>void) {
  return (event:ParallelStatus)=>{
    if(event.type==='region-pool-failure')recordActivity('flat.parallel.failure',{reason:event.reason},'warning');
    else recordActivity('flat.parallel.'+event.status,{count:event.workers,...(event.reason?{reason:event.reason}:{})},event.status==='fallback'?'warning':'info');
    observe?.(event);
  };
}

export const startFlatFold:typeof fold=(doc,options={})=>
  fold(doc,{...options,onParallelStatus:diagnostics(options.onParallelStatus)});
export const startFlatLayerReanalysis:typeof reanalyse=(result,options={},sourceDoc)=>
  reanalyse(result,{...options,onParallelStatus:diagnostics(options.onParallelStatus)},sourceDoc);
