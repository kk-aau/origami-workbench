import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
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
import {tessPreset,prepareTessResult,canAdoptTess,canAdoptTessWithTileLayers,hasWovenInternalBoundary,needsTessellationLayerCheck,previewTessDocument,tessConstructionKey,type TessGraph,type TessParams,type TessResponse,type XY} from './tessellation';
import {unitQuadrilateralVertices} from './splitParams';
import {decoratedMotherTiles,reframeTileDecorations,specializedTwistTileDecorations,twistDecoratedMotherTiles,twistTileDecorations,type TileDecorations} from './tileDecorations';
import {currentPreview,paperExtensionError,rejectPreview,requestConstruction,type ConstructionPreview,type RequestInput} from './pattern/requestState';
import {rigidQuadScene} from './rigidQuadView';

interface ConstructionHost {active:boolean;online:boolean;fitCanvas:()=>void;controlled?:TessParams|null;scope?:string;settleChanges?:boolean}
const errorText=(value:unknown)=>value instanceof Error?value.message:String(value);

/** Owns the committed/draft construction, dependent previews and their jobs.
 * Document selection, persistence and the editor's undo stack stay in the host. */
export function useConstructionWorkspace({active,online,fitCanvas,controlled,scope='',settleChanges=false}:ConstructionHost) {
  const [tessCommittedParams,setTessCommittedParams]=useState<TessParams>(()=>tessPreset('twist')),[tessView,setTessView]=useState<'fold'|'mother'|'dual'>('fold');
  const [preview,setPreview]=useState<ConstructionPreview>({});
  const [pending,setPending]=useState<RequestInput|null>(null);
  const tessAbort=useRef<AbortController|null>(null),tessAttempt=useRef<RequestInput|null>(null);
  const [tessDraft,setTessDraft]=useState<TessParams|null>(null),[curveDesign,setCurveDesign]=useState<CurveDesign|null>(null),[curveEditRequest,setCurveEditRequest]=useState(0);
  const external=controlled!==undefined;
  const tessParams=controlled??tessDraft??tessCommittedParams;
  const tessParamKey=useMemo(()=>controlled===null?'':tessConstructionKey(tessParams),[controlled===null,tessParams]);
  const preflight=paperExtensionError(tessParams);
  const enabled=active&&online&&!curveDesign&&!!tessParamKey&&!preflight;
  const input=useMemo(()=>({key:tessParamKey,scope:(external?'design:':'legacy:')+scope}),[tessParamKey,scope,external,enabled]);
  const current=currentPreview(preview,input,external);
  const {result:tessResult,signature:tessSignature}=current;
  const tessBusy=pending===input;
  const tessCancelled=!tessBusy&&current.cancelled;
  const tessError=preflight||(tessBusy?'':current.error);
  const artworkConstruction=useRef({tessellation:tessParams,curve:curveDesign});artworkConstruction.current={tessellation:tessParams,curve:curveDesign};
  const constructionStateKey=useMemo(()=>JSON.stringify({tessellation:tessParams,curve:curveDesign}),[tessParams,curveDesign]),initialConstructionState=useRef(constructionStateKey);
  const hasConstructionChanges=constructionStateKey!==initialConstructionState.current;
  const [constructionVisited,setConstructionVisited]=useState(false);
  useEffect(()=>{if(active)setConstructionVisited(true);},[active]);
  const curvePreviewSession=useRef<{design:CurveDesign|null}|null>(null);
  function previewCurveDesign(design:CurveDesign){if(!curvePreviewSession.current)curvePreviewSession.current={design:curveDesign};setCurveDesign(design);}
  function cancelCurvePreview(){const session=curvePreviewSession.current;if(!session)return;curvePreviewSession.current=null;setCurveDesign(session.design);}
  const tessPreviewSession=useRef<ConstructionPreview|null>(null);
  function setTessParams(next:TessParams){tessPreviewSession.current=null;setTessDraft(null);setTessCommittedParams(next);setCurveEditRequest(0);curvePreviewSession.current=null;setCurveDesign(null);}
  function previewTessParams(next:TessParams){
    tessPreviewSession.current??=preview;
    setTessDraft(next);
  }
  function cancelTessPreview(){
    const session=tessPreviewSession.current;
    if(!session)return;
    tessPreviewSession.current=null;
    abortRequest();
    setTessDraft(null);
    if(tessSignature!==tessConstructionKey(tessCommittedParams)){
      tessAttempt.current=null;
      setPreview(session);
    }
  }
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
  const [tessFlatOpen,setTessFlatOpen]=useState(false),[tessRigidOpen,setTessRigidOpen]=useState(false);
  const tessSpatialFamily=['radial-pot','gore-paper','rectangular-pot','twisted-pot','flasher','paraboloidal-flasher','curved-circle-polyhedral','linked-first-band-polyhedral','twist-joined-tube','double-joined-tube','closed-twist-topped-tube'].includes(tessParams.family);
  const tessHasSpatialView=tessParams.family==='rigid-quad'||tessSpatialFamily;
  const tessSpatialScene=useMemo(()=>tessSpatialFamily?spatialMeshScene(tessResult):null,[tessSpatialFamily,tessResult]);
  useEffect(()=>{setTessRigidOpen(tessHasSpatialView);},[tessHasSpatialView]);
  const validCandidate=active&&!tessBusy&&!tessError&&!tessCancelled&&!curveDesign&&!!tessResult&&tessSignature===tessParamKey;
  const hasMV=useMemo(()=>!!tessResult?.doc.segments.some(s=>s.assignment==='M'||s.assignment==='V'),[tessResult]);
  const flatCandidate=validCandidate&&!tessTilingOnly&&!tessHasSpatialView&&tessResult.source.output!=='tiling'&&hasMV;
  const tileLayerActive=validCandidate&&(external?
    flatCandidate&&tessResult.stats.checks.geometry.status==='passed'&&!tessResult.doc.segments.some(s=>s.assignment==='U'):
    needsTessellationLayerCheck(tessParams,tessTilingOnly));
  const {tileLayerCheck,canVerifyLayers,verifyLayers,cancelLayers}=useTilePatchLayerCheck(tessResult,tessSignature,tessParamKey,tileLayerActive,tessFlatBudget,tessFlatRetry,tessParams.family==='primal-dual'?tessParams.visibleTopFace:undefined,tessParams.family==='primal-dual'?tessParams.faceupFace:undefined);
  const accepted=useMemo(()=>external&&validCandidate&&!tessDraft&&canAdoptTess(tessResult,false,tessSignature,tessParams),
    [external,validCandidate,tessDraft,tessResult,tessSignature,tessParams]);
  const tessCPAdoptable=useMemo(()=>{
    if(!validCandidate||tessDraft||external&&!flatCandidate)return false;
    if(tessParams.family==='discrete-curve-cp')return canAdoptDiscreteCurveCP(tessResult,false,tessSignature,tessParams);
    if(tessParams.family==='woven-lines'&&tessParams.mode==='graph')return canAdoptWovenCP(tessResult,false,tessSignature,tessParams);
    return external&&accepted&&!hasWovenInternalBoundary(tessResult);
  },[validCandidate,tessDraft,external,flatCandidate,tessResult,tessSignature,tessParams,accepted]);
  const tessAdoptable=useMemo(()=>{
    if(!validCandidate||tessDraft)return false;
    if(!external)return canAdoptTessWithTileLayers(tessResult,false,tessSignature,tessParams,tileLayerCheck?.status);
    if(!accepted)return false;
    if(tessTilingOnly)return tessResult.source.output==='tiling'&&tessResult.doc.segments.every(s=>s.assignment==='B'||s.assignment==='A');
    if(tessHasSpatialView)return tessParams.family==='rigid-quad'?!!rigidQuadScene(tessResult):!!tessSpatialScene;
    return tileLayerCheck?.status==='solved'&&tileLayerCheck.flat?.layers.status==='solved'&&tileLayerCheck.flat.geometry.status==='ready';
  },[validCandidate,tessDraft,external,accepted,tessTilingOnly,tessHasSpatialView,tessParams,tessResult,tessSignature,tessSpatialScene,tileLayerCheck]);
  const tileLayerLabel=tileLayerCheck?.status==='solved'?(tileLayerCheck.solutionCountExact==='1'?'层序已解 · 唯一':'层序已解'):tileLayerCheck?.status==='no-solution'?'山谷无解':tileLayerCheck?.status==='invalid'?'平折几何失败':tileLayerCheck?.status==='timeout'?'层序预览超时':tileLayerCheck?.status==='cancelled'?'层序检查已取消':tileLayerCheck?.status==='unconfirmed'?'层序未确认':'层序检查中';
  const tessFlat=useMemo(()=>{
    if(tessHasSpatialView||tessTilingOnly||tessResult?.source.output==='tiling'||!tessFlatOpen||!tessResult||!tessSignature||JSON.parse(tessSignature).family!==tessParams.family)return {input:null,message:''};
    try{const input=tessFlatInput(tessResult,tessPreview??tessResult.doc,tessPreview?tessParamKey:tessSignature,canAdoptTess(tessResult,false,tessSignature,tessParams));
      if(tessParams.family==='primal-dual'&&tessParams.faceupFace!==undefined){input.startingFace=primalDualFaceupRoot(input.graph,tessParams.faceupFace);input.faceupFace=tessParams.faceupFace;}
      else if(tessParams.family==='primal-dual'&&tessParams.visibleTopFace!==undefined)input.startingFace=tessFlatRoot(input.graph);
      return {input,message:''};}
    catch(e){return {input:null,message:errorText(e)};}
  },[tessFlatOpen,tessResult,tessPreview,tessParamKey,tessSignature]);
  function abortRequest(){
    const job=tessAbort.current;
    tessAbort.current=null;
    job?.abort();
    setPending(null);
  }
  // A→B→A has three owners, even where the first and third keys coincide.
  // Clean up before the next paint so a pending retry cannot reclaim the UI.
  const owner=useRef<RequestInput|null>(null);
  useLayoutEffect(()=>{
    owner.current=input;
    return()=>{
      owner.current=null;
      const job=tessAbort.current;
      tessAbort.current=null;
      job?.abort();
    };
  },[input]);
  async function generateTess(){
    if(!enabled||owner.current!==input||tessAbort.current)return;
    const ctrl=new AbortController();
    tessAttempt.current=input;
    tessAbort.current=ctrl;
    setPending(input);
    try{
      const {response,snapshot}=await requestConstruction(tessParams,ctrl.signal,
        (request,signal)=>api<TessResponse>('tessellate',request,signal));
      if(tessAbort.current!==ctrl)return;
      const result=prepareTessResult(response,snapshot);
      setPreview({candidate:{...input,result}});
      if(!tessSignature||JSON.parse(tessSignature).family!==snapshot.family){
        setTessView('fold');
        fitCanvas();
      }
    }catch(e){
      if(tessAbort.current===ctrl)setPreview(state=>rejectPreview(state,input,{error:errorText(e)||'构造失败。'}));
    }finally{
      if(tessAbort.current===ctrl){setPending(null);tessAbort.current=null;}
    }
  }
  function stopConstruction(){
    if(owner.current!==input)return;
    tessAttempt.current=input;
    abortRequest();
    setPreview(state=>rejectPreview(state,input,{error:external?'':'本次计算已取消。请重新计算后采用。',cancelled:true}));
  }
  function resetConstructionDraft(design:CurveDesign|null,preserveCurveView=false) {
    abortRequest();
    tessAttempt.current=null;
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
  useEffect(()=>{
    if(!enabled||tessBusy||tessCancelled||tessAttempt.current===input||tessSignature===tessParamKey)return;
    const submit=()=>{if(tessAttempt.current!==input)void generateTess();};
    // Fast consecutive preset clicks can otherwise kill the same warm
    // offline worker several times. The live view already tracks the input.
    if(settleChanges&&preview.candidate?.scope===input.scope){
      const timer=window.setTimeout(submit,150);
      return()=>window.clearTimeout(timer);
    }
    const frame=window.requestAnimationFrame(submit);
    return()=>window.cancelAnimationFrame(frame);
  },[input,tessBusy,tessCancelled,tessSignature,settleChanges,preview.candidate]);

  return {
    tessCancelled,canVerifyLayers,verifyLayers,cancelLayers,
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
