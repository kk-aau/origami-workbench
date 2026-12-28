import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {FlatFoldResult} from '../core/types';
import {computeTessFlatGeometry} from './tessellationFlatGeometry';
import {startFlatLayerReanalysis} from './flatWorkerClient';
import type {TessResult} from './tessellation';
import {tessFlatInput} from './tessellationFlat';
import {primalDualTopFaceConstraints} from './primalDualVisibleFace';
import {primalDualFaceupRoot,primalDualFaceupSatisfied} from './primalDualFaceup';

export type TilePatchLayerStatus='checking'|'solved'|'no-solution'|'invalid'|'unconfirmed'|'cancelled'|'timeout';
export type TilePatchLayerCheck={
  result:TessResult;key:string;status:TilePatchLayerStatus;message:string;
  solutionCountExact?:string;flat?:FlatFoldResult;manual?:boolean;
};

/** One worker owns the patch verdict and the geometry shown by the design view. */
export function useTilePatchLayerCheck(result:TessResult|null,resultKey:string,currentKey:string,enabled:boolean,budgetSeconds:number,retry:number,visibleTopFace?:number,faceupFace?:number){
  const session=useMemo(()=>Symbol(),[result,resultKey,currentKey,enabled,budgetSeconds,retry,visibleTopFace,faceupFace]);
  const available=enabled&&!!result&&resultKey===currentKey;
  const [action,setAction]=useState<{session:symbol;manual:boolean;cancelled:boolean}>();
  const command=action?.session===session?action:undefined;
  const [state,setState]=useState<{session:symbol;command:typeof command;check:TilePatchLayerCheck}>();
  const stop=useRef<(()=>void)|null>(null);
  const owner=useRef<symbol|null>(null);
  useLayoutEffect(()=>{
    owner.current=session;
    return()=>{owner.current=null;stop.current?.();};
  },[session]);
  const check=available&&state?.session===session&&state.command===command?state.check:null;
  const canVerifyLayers=available&&!(command?.manual&&!command.cancelled&&(!check||check.status==='checking'));
  function verifyLayers(){
    if(!canVerifyLayers||owner.current!==session)return;
    stop.current?.();
    setAction({session,manual:true,cancelled:false});
  }
  function cancelLayers(){
    if(!available||owner.current!==session||check&&check.status!=='checking')return;
    stop.current?.();
    setAction({session,manual:!!command?.manual,cancelled:true});
  }
  useEffect(()=>{
    if(!available||owner.current!==session){setState(undefined);return;}
    let active=true;
    const manual=!!command?.manual;
    const update=(status:TilePatchLayerStatus,message:string,flat?:FlatFoldResult)=>{
      if(active)setState({session,command,check:{result,key:currentKey,status,message,manual,flat,
        solutionCountExact:status==='solved'?flat?.layers.solutionCountExact:undefined}});
    };
    if(command?.cancelled){update('cancelled','已停止整片层序检查。');return;}
    let cancel=()=>{};
    stop.current=()=>{if(active){active=false;cancel();}};
    try{
      const input=tessFlatInput(result,result.doc,currentKey,true);
      const constraints=primalDualTopFaceConstraints(visibleTopFace,input.graph.faces_vertices?.length??0);
      if(constraints===null)update('invalid','所选可见顶面不在当前折痕面的编号范围内。');
      else{
        if(faceupFace!==undefined)input.startingFace=primalDualFaceupRoot(input.graph,faceupFace);
        input.faceupFace=faceupFace;
        const geometry=computeTessFlatGeometry(input);
        if(geometry.geometry.status!=='ready')update('invalid',geometry.geometry.message);
        else{
          update('checking','正在检查整片折后几何与山谷层序。',geometry);
          const job=startFlatLayerReanalysis(geometry,{timeoutMs:manual?Infinity:budgetSeconds*1000,constraints});
          cancel=job.cancel;
          void job.promise.then(flat=>{
            if(!active)return;
            if(flat.geometry.status!=='ready'){
              update(flat.geometry.status==='invalid'?'invalid':'unconfirmed',flat.geometry.message,flat);
              return;
            }
            const status=flat.layers.status;
            if(status==='solved'&&faceupFace!==undefined&&!primalDualFaceupSatisfied(flat,input.graph,faceupFace)){
              update('no-solution','当前层序与 FaceupFace 的局部上下传播不一致，候选不能采用。',geometry);
              return;
            }
            update(status==='solved'||status==='no-solution'||status==='timeout'||status==='cancelled'?status:'unconfirmed',flat.layers.message,flat);
          }).catch(error=>update('unconfirmed',error instanceof Error?error.message:String(error),geometry));
        }
      }
    }catch(error){update('invalid',error instanceof Error?error.message:String(error));}
    return()=>{stop.current?.();stop.current=null;};
  },[session,command]);
  return {tileLayerCheck:check,canVerifyLayers,verifyLayers,cancelLayers};
}
