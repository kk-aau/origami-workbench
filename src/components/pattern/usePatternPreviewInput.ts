import {useCallback,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {PatternDocument} from '../../app/pattern/model';
import {evaluatePattern,type Evaluation} from '../../app/pattern/evaluate';
import {needsBackgroundCalculation} from '../../app/pattern/tasks';
import {motionInput} from '../../app/pattern/motion';
import {usePatternJob} from './usePatternJob';

type Origin='inspector'|'geometry'|'handle';
interface Draft {base:PatternDocument;doc:PatternDocument;origin:Origin}

/** A drag is a tentative value, never a second document. The canvas owns the
 * interaction; only sampled snapshots reach generation. Pointer-up changes
 * the committed reference and bypasses the throttle even during a cold start. */
export function usePatternPreviewInput(base:PatternDocument,solved:Evaluation,active:boolean,
  allowPreview:boolean,view:string){
  const [editing,setEditing]=useState<Draft>();
  const [sample,setSample]=useState<Draft>();
  const latest=useRef<Draft|undefined>(undefined);
  const draft=allowPreview&&editing?.base===base?editing:undefined;
  const instant=useMemo(()=>active&&draft?motionInput(base,draft.doc,solved):undefined,[active,draft,base,solved]);
  const sampled=!instant&&draft&&sample?.base===base&&sample.origin===draft.origin?sample:undefined;
  const change=useCallback((origin:Origin,doc?:PatternDocument)=>{
    if(!doc){setEditing(d=>d?.origin===origin?undefined:d);return;}
    if(allowPreview)setEditing({base,origin,doc});
  },[base,allowPreview]);
  const inspector=useCallback((doc?:PatternDocument)=>change('inspector',doc),[change]);
  const geometry=useCallback((doc?:PatternDocument)=>change('geometry',doc),[change]);
  const handle=useCallback((doc?:PatternDocument)=>change('handle',doc),[change]);
  useLayoutEffect(()=>{
    setEditing(undefined);setSample(undefined);latest.current=undefined;
  },[base,view,allowPreview]);
  useLayoutEffect(()=>{
    latest.current=draft;
    if(!draft)setSample(undefined);
  },[draft]);
  const dirty=!!draft&&!instant&&draft!==sample;
  useLayoutEffect(()=>{
    if(!dirty||!active)return;
    const id=window.setTimeout(()=>setSample(latest.current),110);
    return()=>window.clearTimeout(id);
  },[dirty,active,base]);

  const workerInput=useMemo(()=>sampled&&needsBackgroundCalculation(sampled.doc)?
    {doc:sampled.doc}:undefined,[sampled]);
  const computation=usePatternJob('evaluate',workerInput);
  const output=useMemo(()=>!sampled?solved:workerInput?computation.value:evaluatePattern(sampled.doc),
    [sampled,solved,workerInput,computation.value]);
  // Never remount the gesture owner or change its viewport for an uncommitted
  // snapshot. Other controls can preview the geometry while the pointer stays
  // in the inspector.
  const drawing=useMemo(()=>{
    if(draft?.origin!=='inspector'||view!=='mesh')return;
    if(instant)return {doc:draft.doc,solution:solved};
    if(!needsBackgroundCalculation(draft.doc))return {doc:draft.doc,solution:evaluatePattern(draft.doc)};
    if(sampled&&output)return {doc:sampled.doc,solution:output};
  },[view,draft,sampled,output,instant,solved]);
  return {draft,drawing,output,instant,inspector,handle,geometry,waiting:computation.pending,
    snapshot:sampled?.doc??base,error:computation.error};
}
