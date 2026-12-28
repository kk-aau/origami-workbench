import {useCallback,useEffect,useMemo,useState} from 'react';
import {startFlatFold,startFlatLayerReanalysis} from '../../app/flatWorkerClient';
import {flatLayerEdges} from '../../core/flatLayerOrder';
import {polygonArea} from '../../core/geometry';
import type {Doc,FlatFoldOptions,FlatFoldResult,FoldGraph} from '../../core/types';
import {makeHydrangeaSolution,sameHydrangeaSolution,type HydrangeaSolution} from '../../app/hydrangeaLibrary';

export type HydrangeaFoldState={
  result?:FlatFoldResult;
  source?:FoldGraph;
  stop?:()=>void;
  retry:()=>void;
  boundary:boolean;
};
type Run={input:Doc;source?:FoldGraph;result?:FlatFoldResult;stop?:()=>void};

/** A stored selection is a request, never a certificate. Rebuild from the CP
 * and check the actual face relationships before displaying the saved choice. */
export function useHydrangeaFold(doc:Doc|undefined,saved?:HydrangeaSolution,withSource=false){
  const [attempt,setAttempt]=useState(0);
  const retry=useCallback(()=>setAttempt(n=>n+1),[]);
  const options=useMemo<FlatFoldOptions|undefined>(()=>saved&&({
    startingFace:saved.startingFace,solutionIndex:saved.layers.solutionIndex,
    constraints:saved.layers.constraints,relativeConstraints:saved.layers.relativeConstraints,
  }),[saved]);
  const paper=doc?.paper,segments=doc?.segments;
  const boundary=useMemo(()=>!!segments?.some(s=>s.assignment==='B'),[segments]);
  const input=useMemo(()=>paper&&segments&&boundary?{paper,segments,name:'紫阳花单元'}:null,
    [paper,segments,boundary,attempt,options]);
  const [run,setRun]=useState<Run>();
  useEffect(()=>{
    if(!input){setRun(undefined);return;}
    let active=true;
    let source:FoldGraph|undefined;
    let task=startFlatFold(input,{...options,timeoutMs:Infinity,
      onSource:withSource?graph=>{source=graph;}:undefined});
    setRun({input,stop:()=>task.cancel()});
    void task.promise.then(async result=>{
      if(!active)return;
      // A solver can return a valid solution without a global ordinal. If
      // the first solution differs, search using the original overlap pairs.
      // The exact comparison below is still required even after this search.
      const orders=saved?.layers.faceOrders;
      if(saved&&orders?.length&&saved.layers.solutionIndex===undefined&&
        result.geometry.status==='ready'&&result.layers.status==='solved'&&
        !sameHydrangeaSolution(saved,{name:saved.name,layers:result.layers})){
        const {faces,vertices}=result.geometry;
        if(orders.every(([a,b])=>a<faces.length&&b<faces.length)){
          const normals=faces.map(face=>Math.sign(polygonArea(face.map(i=>vertices[i]))));
          const layerPreferences=flatLayerEdges(orders,normals).map(([below,above])=>({below,above}));
          task=startFlatLayerReanalysis(result,{layerPreferences,timeoutMs:Infinity},input);
          result=await task.promise;
        }
      }
      if(active)setRun({input,result,source});
    });
    return ()=>{active=false;task.cancel();};
  },[input,options,saved,withSource]);
  // Invalidate during render, before the previous effect's cleanup runs.
  const current=run?.input===input?run:undefined;
  const result=current?.result;
  return useMemo(()=>{
    const base={boundary,retry,stop:current?.stop,result,source:current?.source};
    if(!result||result.geometry.status!=='ready'||result.layers.status!=='solved')return {fold:base};
    try{
      const candidate=makeHydrangeaSolution(saved?.name??'方案 1',result);
      if(saved&&!sameHydrangeaSolution(saved,candidate))throw Error('重算结果与记录的层序不一致，请切换方案或移除该记录后重算。');
      return {fold:base,candidate};
    }catch(error){
      const message=error instanceof Error?error.message:'层序未能复核。';
      const rejected:FlatFoldResult={...result,layers:{status:'error',message}};
      return {fold:{...base,result:rejected}};
    }
  },[boundary,retry,current,saved,result]);
}
