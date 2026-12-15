import {useEffect,useMemo,useRef,useState} from 'react';
import {spatialMeshScene} from './spatialMeshView';
import {tessFlatInput,tessFlatRoot} from './tessellationFlat';
import {canAdoptWovenCP} from './wovenCPDocument';
import {canAdoptDiscreteCurveCP} from './discreteCurveCP';
import {primalDualFaceupRoot} from './primalDualFaceup';
import {useTilePatchLayerCheck} from './useTilePatchLayerCheck';
import {api} from './api';
import {defaultModelView,type ModelViewState} from './modelViewState';
import {defaultModelColors} from './modelColors';
import {type CurveDesign} from './curveDesign';
import {tessPreset,prepareTessResult,canAdoptTess,canAdoptTessWithTileLayers,needsTessellationLayerCheck,previewTessDocument,tessConstructionKey,type TessGraph,type TessParams,type TessResponse,type TessResult,type XY} from './tessellation';
import {unitQuadrilateralVertices} from './splitParams';
import {decoratedMotherTiles,reframeTileDecorations,specializedTwistTileDecorations,twistDecoratedMotherTiles,twistTileDecorations,type TileDecorations} from './tileDecorations';
import {snapshotTessellation,waitForTessellationRetry} from './tessellationRequest';

interface ConstructionHost {active:boolean;online:boolean;fitCanvas:()=>void}
const errorText=(value:unknown)=>value instanceof Error?value.message:String(value);

/** Owns the committed/draft construction, dependent previews and their jobs.
 * Document selection, persistence and the editor's undo stack stay in the host. */
export function useConstructionWorkspace({active,online,fitCanvas}:ConstructionHost) {
  const [tessCommittedParams,setTessCommittedParams]=useState<TessParams>(()=>tessPreset('twist')),[tessResult,setTessResult]=useState<TessResult|null>(null),[tessBusy,setTessBusy]=useState(false),[tessSignature,setTessSignature]=useState(''),[tessView,setTessView]=useState<'fold'|'mother'|'dual'>('fold');
  const [tessRetryToken,setTessRetryToken]=useState(0);
  const [tessDraft,setTessDraft]=useState<TessParams|null>(null),[curveDesign,setCurveDesign]=useState<CurveDesign|null>(null),[curveEditRequest,setCurveEditRequest]=useState(0);
  const tessParams=tessDraft??tessCommittedParams;
  const artworkConstruction=useRef({tessellation:tessParams,curve:curveDesign});artworkConstruction.current={tessellation:tessParams,curve:curveDesign};
  const constructionStateKey=useMemo(()=>JSON.stringify({tessellation:tessParams,curve:curveDesign}),[tessParams,curveDesign]),initialConstructionState=useRef(constructionStateKey);
  const hasConstructionChanges=constructionStateKey!==initialConstructionState.current;
  const [constructionVisited,setConstructionVisited]=useState(false);
  useEffect(()=>{if(active)setConstructionVisited(true);},[active]);
  const curvePreviewSession=useRef<{design:CurveDesign|null}|null>(null);
  function previewCurveDesign(design:CurveDesign){if(!curvePreviewSession.current)curvePreviewSession.current={design:curveDesign};setCurveDesign(design);}
  function cancelCurvePreview(){const session=curvePreviewSession.current;if(!session)return;curvePreviewSession.current=null;setCurveDesign(session.design);}
  const tessPreviewSession=useRef<{result:TessResult|null;signature:string;error:string}|null>(null);
  function setTessParams(next:TessParams){tessPreviewSession.current=null;setTessDraft(null);setTessCommittedParams(next);setCurveEditRequest(0);curvePreviewSession.current=null;setCurveDesign(null);}
  function previewTessParams(next:TessParams){if(!tessPreviewSession.current)tessPreviewSession.current={result:tessResult,signature:tessSignature,error:tessError};setTessDraft(next);}
  function cancelTessPreview(){const session=tessPreviewSession.current;if(!session)return;tessPreviewSession.current=null;tessAbort.current?.abort();setTessDraft(null);const key=tessConstructionKey(tessCommittedParams);setTessError(tessSignature===key&&tessSignature!==session.signature?'':session.error);if(tessSignature===key&&tessResult){tessAttempt.current=key;}else{setTessResult(session.result);setTessSignature(session.signature);setTessError(session.error);tessAttempt.current=session.signature;if(session.signature!==key)setTessRetryToken(n=>n+1);}}
  const tessParamKey=useMemo(()=>tessConstructionKey(tessParams),[tessParams]);const tessAbort=useRef<AbortController|null>(null);
  const tessTilingOnly=(tessParams.family==='archimedean'&&['cairo','double-cairo'].includes(tessParams.tiling)&&tessParams.cairoOutput!=='twist')||(tessParams.family==='custom'&&tessParams.customOutput==='tiling')||(tessParams.family==='nonperiodic'&&tessParams.kind==='goldberg'&&tessParams.goldbergOutput==='tiling');
  const tessTileDecoration=useMemo(()=>{
    if(!tessResult?.mother||!tessResult.motherDoc||tessSignature!==tessParamKey)return null;
    let options:TileDecorations|null=null,sourceVertices:XY[]|null=null,sourceFaces:number[][]=[],mapArrows=false;
    if(tessParams.family==='custom'){
      const automatic=tessParams.customOutput==='tile-twists'&&!tessParams.tileDecorations;
      options=tessParams.tileDecorations??(automatic&&tessParams.tileTwists?twistTileDecorations(tessParams.faces,tessParams.tileTwists):null);
      sourceVertices=tessParams.vertices;
      sourceFaces=tessParams.faces;
      mapArrows=!!options;
    }else if(tessParams.family==='split'||tessParams.family==='polygon-tile'||(tessParams.family==='brocard'&&tessParams.kind==='cyclic-offset')){
      options=specializedTwistTileDecorations(tessParams);
      if(options){
        if(tessParams.family==='brocard'){
          const info=tessResult.source.brocard;
          const vertices=info&&typeof info==='object'?(info as Record<string,unknown>).vertices:null;
          if(!Array.isArray(vertices)||vertices.length!==tessParams.centralTypes.length||vertices.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>typeof v!=='number'||!Number.isFinite(v))))return null;
          sourceVertices=vertices as XY[];
        }else sourceVertices=tessParams.family==='split'&&tessParams.variant==='unit-offset'
          ?unitQuadrilateralVertices(tessParams.angles,tessParams.side,tessParams.sideIndex):tessParams.polygon;
        if(!sourceVertices)return null;
        sourceFaces=[sourceVertices.map((_,i)=>i)];mapArrows=true;
      }
    }
    if(!options)return null;
    const mother=tessResult.mother,coords=mother.vertices_coords,minX=Math.min(...coords.map(p=>p[0])),minY=Math.min(...coords.map(p=>p[1]));
    const span=Math.max(Math.max(...coords.map(p=>p[0]))-minX,Math.max(...coords.map(p=>p[1]))-minY),scale=200/span;
    if(!Number.isFinite(scale))return null;
    const tiles=mapArrows&&sourceVertices?twistDecoratedMotherTiles(mother,options,sourceVertices,sourceFaces):decoratedMotherTiles(mother,options,sourceFaces.length);
    return {options,tiles:tiles.map(tile=>({...tile,points:tile.points.map(p=>[(p[0]-minX)*scale,(p[1]-minY)*scale] as [number,number])}))};
  },[tessParams,tessResult,tessSignature,tessParamKey]);
  const tessPreview=useMemo(()=>previewTessDocument(tessResult,tessSignature,tessParams),[tessResult,tessSignature,tessParams]);
  const tessCpDecoration=useMemo(()=>{
    if(tessParams.family!=='custom'||tessParams.customOutput!=='tile-twists'||
      !tessTileDecoration?.options.overlayCreasePattern||!tessResult?.mother||
      tessSignature!==tessParamKey||tessPreview)return null;
    const tiles=reframeTileDecorations(tessTileDecoration.tiles,tessResult.mother,tessResult.fold as TessGraph);
    return tiles?{...tessTileDecoration,tiles,mode:'cp' as const}:null;
  },[tessParams,tessResult,tessTileDecoration,tessSignature,tessParamKey,tessPreview]);
  const tessFfDecoration=useMemo(()=>{
    if(tessParams.family!=='custom'||tessParams.customOutput!=='tile-twists'||
      !tessTileDecoration?.options.overlayFoldedForm||!tessResult?.mother||
      tessSignature!==tessParamKey||tessPreview)return null;
    const fold=tessResult.fold as TessGraph & {zhezhi_face_tile_instance?:number[]};
    const tiles=reframeTileDecorations(tessTileDecoration.tiles,tessResult.mother,fold);
    return tiles&&Array.isArray(fold.zhezhi_face_tile_instance)
      ?{tiles,options:tessTileDecoration.options,faceTileInstance:fold.zhezhi_face_tile_instance}:null;
  },[tessParams,tessResult,tessTileDecoration,tessSignature,tessParamKey,tessPreview]);
  const [tessFlatView,setTessFlatView]=useState<ModelViewState>(()=>({...defaultModelView(),colors:defaultModelColors()}));
  const [tessFlatFit,setTessFlatFit]=useState(0),[tessFlatPaused,setTessFlatPaused]=useState(false),[tessFlatBudget,setTessFlatBudget]=useState(10),[tessFlatRetry,setTessFlatRetry]=useState(0);
  const [tessFlatOpen,setTessFlatOpen]=useState(false),[tessRigidOpen,setTessRigidOpen]=useState(false),[tessError,setTessError]=useState('');
  const tessSpatialFamily=['radial-pot','gore-paper','rectangular-pot','twisted-pot','flasher','paraboloidal-flasher','curved-circle-polyhedral','linked-first-band-polyhedral','twist-joined-tube','double-joined-tube','closed-twist-topped-tube'].includes(tessParams.family);
  const tessHasSpatialView=tessParams.family==='rigid-quad'||tessSpatialFamily;
  const tessSpatialScene=useMemo(()=>tessSpatialFamily?spatialMeshScene(tessResult):null,[tessSpatialFamily,tessResult]);
  useEffect(()=>{setTessRigidOpen(tessHasSpatialView);},[tessHasSpatialView]);
  const tileLayerMode=active&&needsTessellationLayerCheck(tessParams,tessTilingOnly);
  const tileLayerCheck=useTilePatchLayerCheck(tessResult,tessSignature,tessParamKey,tileLayerMode,tessFlatBudget,tessFlatRetry,tessParams.family==='primal-dual'?tessParams.visibleTopFace:undefined,tessParams.family==='primal-dual'?tessParams.faceupFace:undefined);
  const tileLayerActive=tileLayerMode&&tessSignature===tessParamKey;
  const tessCPAdoptable=useMemo(()=>!tessError&&!tessDraft&&!curveDesign&&(canAdoptWovenCP(tessResult,tessBusy,tessSignature,tessParams)||canAdoptDiscreteCurveCP(tessResult,tessBusy,tessSignature,tessParams)),[tessError,tessDraft,curveDesign,tessResult,tessBusy,tessSignature,tessParams]);
  const tessAdoptable=!tessError&&!tessDraft&&!curveDesign&&canAdoptTessWithTileLayers(tessResult,tessBusy,tessSignature,tessParams,tileLayerCheck?.status);
  const tileLayerLabel=tileLayerCheck?.status==='solved'?(tileLayerCheck.solutionCountExact==='1'?'层序已解 · 唯一':'层序已解'):tileLayerCheck?.status==='no-solution'?'山谷无解':tileLayerCheck?.status==='invalid'?'平折几何失败':tileLayerCheck?.status==='unconfirmed'?'层序未确认':'层序检查中';
  const tessFlat=useMemo(()=>{
    if(tessHasSpatialView||tessTilingOnly||tessResult?.source.output==='tiling'||!tessFlatOpen||!tessResult||!tessSignature||JSON.parse(tessSignature).family!==tessParams.family)return {input:null,message:''};
    try{const input=tessFlatInput(tessResult,tessPreview??tessResult.doc,tessPreview?tessParamKey:tessSignature,canAdoptTess(tessResult,false,tessSignature,tessParams));
      if(tessParams.family==='primal-dual'&&tessParams.faceupFace!==undefined){input.startingFace=primalDualFaceupRoot(input.graph,tessParams.faceupFace);input.faceupFace=tessParams.faceupFace;}
      else if(tessParams.family==='primal-dual'&&tessParams.visibleTopFace!==undefined)input.startingFace=tessFlatRoot(input.graph);
      return {input,message:''};}
    catch(e){return {input:null,message:errorText(e)};}
  },[tessFlatOpen,tessResult,tessPreview,tessParamKey,tessSignature]);
  const tessLatest=useRef({key:tessParamKey,active:active&&online&&!curveDesign}),tessAttempt=useRef('');
  tessLatest.current={key:tessParamKey,active:active&&online&&!curveDesign};
  async function generateTess(){
    // The backend serializes generation. Never publish a superseded preview.
    if(!active||!online||curveDesign||tessAbort.current)return;
    const ctrl=new AbortController(),key=tessParamKey;
    tessAttempt.current=key;
    tessAbort.current=ctrl;
    setTessBusy(true);
    setTessError('');
    const current=()=>tessAbort.current===ctrl&&!ctrl.signal.aborted&&tessLatest.current.active&&tessLatest.current.key===key;
    try{
      const {snapshot,request}=snapshotTessellation(tessParams);
      // A manual refresh may already have a matching preview. Retry the
      // running request itself, keeping the same input and cancellation owner.
      let response:TessResponse;
      for(;;){
        try{
          response=await api<TessResponse>('tessellate',request,ctrl.signal);
          break;
        }catch(error){
          if(!current())return;
          if((error as {status?:number}|null)?.status!==429)throw error;
          await waitForTessellationRetry(ctrl.signal);
          if(!current())return;
        }
      }
      if(!current())return;
      setTessResult(prepareTessResult(response,snapshot));
      setTessSignature(key);
      if(!tessSignature||JSON.parse(tessSignature).family!==snapshot.family){
        setTessView('fold');
        fitCanvas();
      }
    }catch(e){
      if(!current())return;
      setTessError(errorText(e));
    }finally{
      if(tessAbort.current===ctrl){setTessBusy(false);tessAbort.current=null;}
    }
  }

  function stopConstruction(){
    tessAttempt.current=tessParamKey;
    tessAbort.current?.abort();
  }
  function resetConstructionDraft(design:CurveDesign|null,preserveCurveView=false) {
    tessAbort.current?.abort();
    tessAttempt.current='';
    curvePreviewSession.current=null;
    tessPreviewSession.current=null;
    setTessDraft(null);
    setCurveDesign(design);
    setCurveEditRequest(0);
    if(design&&!preserveCurveView)setTessFlatFit(n=>n+1);
  }
  function renameCommittedCurve(name:string){
    if(curveDesign&&!curvePreviewSession.current)setCurveDesign({...curveDesign,name});
  }
  useEffect(()=>()=>{
    const job=tessAbort.current;
    tessAbort.current=null;
    job?.abort();
  },[]);
  useEffect(()=>{
    if(!active||curveDesign||!online){
      tessAttempt.current='';
      tessAbort.current?.abort();
      return;
    }
    if(tessBusy||tessAttempt.current===tessParamKey||tessResult&&tessSignature===tessParamKey)return;
    const frame=window.requestAnimationFrame(()=>void generateTess());
    return()=>window.cancelAnimationFrame(frame);
  },[active,online,tessParamKey,tessBusy,curveDesign,tessRetryToken,tessResult,tessSignature]);

  return {
    tessCommittedParams,tessResult,tessBusy,tessSignature,
    tessView,setTessView,curveDesign,setCurveDesign,
    curveEditRequest,setCurveEditRequest,tessParams,artworkConstruction,
    hasConstructionChanges,constructionVisited,previewCurveDesign,cancelCurvePreview,
    setTessParams,previewTessParams,cancelTessPreview,tessParamKey,
    tessTilingOnly,tessTileDecoration,tessPreview,tessCpDecoration,
    tessFfDecoration,tessFlatView,setTessFlatView,tessFlatFit,
    setTessFlatFit,tessFlatPaused,setTessFlatPaused,tessFlatBudget,
    setTessFlatBudget,tessFlatRetry,setTessFlatRetry,tessFlatOpen,
    setTessFlatOpen,tessRigidOpen,setTessRigidOpen,tessError,
    tessSpatialFamily,tessHasSpatialView,tessSpatialScene,tileLayerCheck,
    tileLayerActive,tessCPAdoptable,tessAdoptable,tileLayerLabel,
    tessFlat,generateTess,resetConstructionDraft,stopConstruction,
    renameCommittedCurve,
  };
}
