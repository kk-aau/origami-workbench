import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {FlatFoldResult} from '../../core/types';
import type {TessParams} from '../../app/tessellation';
import type {PatternCandidate} from '../../app/pattern/output';
import {motionFrame,type MotionBasis,type MotionFrame} from '../../app/pattern/motion';

/** The lifetime of this cache is one mounted PatternStudio (one document epoch).
 * Only confirmed results become geometry sources. No provisional frame ever
 * enters the history, the generator or its layer and adoption checks. */
export function usePatternMotion(engine:PatternCandidate,instant:TessParams|undefined,active:boolean){
  const basis=useRef<MotionBasis|undefined>(undefined);
  const {tessResult:result,tessParams:params,tessSignature:key,tessParamKey:current,
    tileLayerCheck:check,tessCancelled,tessError,tessBusy}=engine;
  const checked=result&&key===current&&result.source.output==='field'&&
    result.stats.checks.geometry.status==='passed'&&!tessBusy&&!tessError&&!tessCancelled;
  const verdict=checked&&check?.result===result&&check.key===current?check:undefined;
  const solved=verdict?.status==='solved'&&verdict.flat?.layers.status==='solved'?verdict.flat:undefined;
  const target=instant??params;
  const pending=active&&!!target&&target.family==='custom'&&target.customOutput==='field'&&
    (!!instant||!tessError&&!tessCancelled&&(!checked||!verdict||verdict.status==='checking'));
  const original=basis.current;
  const calculated=useMemo(()=>pending&&original?motionFrame(original,target):undefined,[pending,original,target]);
  // Keep the already computed display available while the real visibility
  // worker starts. It belongs only to this exact committed parameter object.
  const last=useRef<MotionFrame|undefined>(undefined);
  // At the closure boundary, hold the last drawable position of this
  // gesture instead of jumping back to its starting value.
  const previous=last.current;
  const frame=calculated?.state==='hold'&&previous&&previous.graph===calculated.graph?
    {...previous,state:'hold' as const,target:calculated.target,note:calculated.note}:calculated;
  const [presented,onPresented]=useState<FlatFoldResult>();
  const settling=solved&&solved!==presented&&last.current?.target===target?last.current:undefined;
  useLayoutEffect(()=>{
    if(!active||params?.family!=='custom'||params.customOutput!=='field'){
      basis.current=undefined;last.current=undefined;return;
    }
    if(checked&&result&&(solved||!basis.current)){
      basis.current={result,params,flat:solved};
    }
    last.current=frame??settling;
  },[active,checked,result,params,solved,frame,settling]);
  return {frame,settling,onPresented};
}

export type PatternMotion=ReturnType<typeof usePatternMotion>;
