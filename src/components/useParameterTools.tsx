import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,type ComponentProps,type RefObject} from 'react';
import AppDialog from './AppDialog';
import type {Doc} from '../core/types';
import type {ParameterRequest} from '../app/parameterSources';
import type TessellationPanel from './TessellationPanel';
import {
  CurvedAcrossRightLinearAngleDialog,
  ConicCircleCPDialog,
  ConicNoncircleCPDialog,
  PlanarRuledCP4040Dialog,
  ConeFourPlaneCP4039Dialog,
  NonuniformSpiralCP3968Dialog,
  UniformHelixCP3951Dialog,
  SpiralRefoldCP3980Dialog,
  UniformHelixGeneralCP3951Dialog,
  NonuniformHelixGeneralCP3966Dialog,
  LinkedBandsPlanarCP4086Dialog,
  HuffmanFiniteCPDialog,
  AltMoselyFiniteCP3556Dialog,
  EllipseAcrossFiniteCPDialog,
  MiuraHuffmanCPDialog,
  YoshimuraMiuraCP2534Dialog,
  YoshimuraSixCP2507Dialog,
  WaterbombTessellation2604Dialog,
  LinearSpacePolyhedralCPDialog,
  GeneralSpacerMiuraCPDialog,
  FlutedMultiSliceConeCPDialog,
  GenericSpacePaperBridgeDialog,
  BistableTwistTubeCPDialog,
  FlatTroublewitStripCPDialog,
  StrainTQDesignCPDialog,
  RotationalPleatsCPDialog,
  BasicPaperModelsCPDialog,
  SavedDevelopablePaperDialog,
  SemiGeneralMiuraCPDialog,
} from './parameterDialogs';

const loadSources=()=>import('../app/parameterSources');
type SourceReader=Awaited<ReturnType<typeof loadSources>>;
type Recipes=Partial<ReturnType<SourceReader['readParameterSources']>>;

// Empty sheets have no source recipes. Load the readers only for an actual
// document with metadata, or on adoption. Never infer a recipe from geometry.
function useParameterSources(doc:Doc){
  const [reader,setReader]=useState<SourceReader>();
  const [failed,setFailed]=useState(false),[attempt,retry]=useState(0);
  const hasMetadata=!!doc.metadata&&Object.keys(doc.metadata).length>0;
  useEffect(()=>{
    if(!hasMetadata||reader)return;
    let live=true;
    setFailed(false);
    loadSources().then(module=>{if(live)setReader(module);},()=>{if(live)setFailed(true);});
    return ()=>{live=false;};
  },[hasMetadata,reader,attempt]);
  const sources=useMemo<Recipes>(()=>reader&&hasMetadata?reader.readParameterSources(doc):{},[reader,doc,hasMetadata]);
  const notice=hasMetadata&&failed&&!reader&&<span role="alert">未能加载来源参数。<button type="button" onClick={()=>retry(n=>n+1)}>重试读取来源</button></span>;
  return {reader,sources,notice};
}

type Panel=ComponentProps<typeof TessellationPanel>;
type ParameterActions=Pick<Panel,Extract<keyof Panel,`onOpen${string}`|`onAdopt${string}`|'onParameterDialogExit'>>;
interface Host {
  doc:Doc;
  docRef:RefObject<Doc>;
  projectId:string|null;
  approveReplace:()=>boolean|Promise<boolean>;
  approveModelDiscard:()=>boolean|Promise<boolean>;
  replaceApproved:(next:Doc,id:string|null)=>boolean;
  openCopy?:(doc:Doc,notice:string,signal:AbortSignal)=>Promise<void>;
  inform:(message:string)=>void;
}

/** Reopening source parameters and creating a new CP use the same non-destructive
 * checks as the rest of the document workspace. Only one dialog owns a draft. */
export function useParameterTools({doc,docRef,projectId,approveReplace,approveModelDiscard,replaceApproved,openCopy,inform}:Host) {
  const [source,setSource]=useState<{request:ParameterRequest;doc:Doc;projectId:string|null}|null>(null);
  // While a dialog is open its initial recipe belongs to the original project.
  // An external document change must not unmount the form or retarget its draft.
  const {reader,sources,notice}=useParameterSources(source?.doc??doc);
  const active=source?.request??null;
  function setActive(request:ParameterRequest|null){
    setSource(request?{request,doc,projectId}:null);
  }
  const session=useRef({active,projectId});
  session.current={active,projectId};
  const [failure,setFailure]=useState<{message:string;detail?:string}>();
  const dismiss=()=>setFailure(undefined);
  // Both the panel's own dialogs and the editor's source dialogs can adopt.
  // Closing either one revokes its pending request, even on a same-tool reopen.
  const pending=useRef<AbortController|null>(null);
  const revoke=useCallback(()=>{
    const previous=pending.current;
    pending.current=null;
    previous?.abort();
  },[]);
  useLayoutEffect(()=>revoke,[active,doc,projectId,revoke]);
  function close(){
    revoke();
    session.current.active=null;
    setActive(null);
  }
  async function submit(request:ParameterRequest,next:Doc){
    if(pending.current)return false;
    const requestId=new AbortController();
    pending.current=requestId;
    const current=()=>pending.current===requestId&&docRef.current===doc
      &&session.current.active===active&&session.current.projectId===projectId;
    try{
      if(!current())return false;
      if(source&&(source.doc!==doc||source.projectId!==projectId))throw Error('参数窗口打开后来源已变化，请关闭并从当前工程重新打开。');
      let registry:SourceReader;
      try{registry=reader??await loadSources();}
      catch(error){
        if(current())setFailure({message:'暂时无法读取来源校验工具。当前参数已保留，请返回后再次点击采用。',detail:String(error)});
        return false;
      }
      if(!current())return false;
      const prepared=registry.prepareParameterAdoption(request,doc,next,projectId);
      // Desktop construction windows are fixed to their workspace. Adopting a
      // new source must leave both the construction and its prior CP intact.
      if(openCopy&&!request.edit){
        await openCopy(prepared.doc,prepared.message,requestId.signal);
        if(!current())return false;
        close();
        return true;
      }
      if(!await approveReplace()||!current()||!await approveModelDiscard()||!current())return false;
      if(!replaceApproved(prepared.doc,prepared.projectId))return false;
      close();
      inform(prepared.message);
      return true;
    }catch(error){
      if(current())setFailure({message:error instanceof Error?error.message:String(error)});
      return false;
    }finally{if(pending.current===requestId)revoke();}
  }

  const actions:ParameterActions={
    onParameterDialogExit:revoke,
    onOpenStrainTQDesign:()=>setActive({tool:'strainTQ',edit:false}),
    onOpenRotationalPleats:()=>setActive({tool:'rotationalPleats',edit:false}),
    onOpenBasicPaperModels:()=>setActive({tool:'basicPaperModel',edit:false}),
    onOpenSavedDevelopablePaper:()=>setActive({tool:'savedDevelopablePaper',edit:false}),
    onOpenFlutedMultiSliceCone:()=>setActive({tool:'flutedMultiSliceCone',edit:false}),
    onOpenGenericSpacePaper:()=>setActive({tool:'genericSpacePaper',edit:false}),
    onOpenBistableTwistTube:()=>setActive({tool:'bistableTwistTube',edit:false}),
    onOpenFlatTroublewitStrip:()=>setActive({tool:'flatTroublewitStrip',edit:false}),
    onOpenLinearSpace:()=>setActive({tool:'linearSpace',edit:false}),
    onOpenGeneralSpacer:()=>setActive({tool:'generalSpacer',edit:false}),
    onOpenSemiGeneralMiura:()=>setActive({tool:'semiGeneralMiura',edit:false}),
    onOpenLinkedBands:()=>setActive({tool:'linkedBands4086',edit:false}),
    onOpenArray:kind=>setActive({tool:'originalArray',kind,edit:false}),
    onAdoptAltMoselyFiniteCP:next=>submit({tool:'altMoselyFinite',edit:false},next),
    onAdoptEllipseOpticalCP:next=>submit({tool:'ellipseOptical',edit:false},next),
    onAdoptAcrossDescendingCP:next=>submit({tool:'acrossDescending',edit:false},next),
    onAdoptHuffmanFiniteCP:next=>submit({tool:'huffmanFinite',edit:false},next),
    onAdoptAcrossCP:next=>submit({tool:'acrossCP',edit:false},next),
    onAdoptConicCircleCP:next=>submit({tool:'conicCircleCP',edit:false},next),
    onAdoptConicNoncircleCP:next=>submit({tool:'conicNoncircle',edit:false},next),
    onAdoptPlanarRuled4040CP:next=>submit({tool:'planarRuled4040',edit:false},next),
    onAdoptConeFourPlane4039CP:next=>submit({tool:'coneFourPlane4039',edit:false},next),
    onAdoptNonuniformSpiral3968CP:next=>submit({tool:'nonuniformSpiral3968',edit:false},next),
    onAdoptUniformHelix3951CP:next=>submit({tool:'uniformHelix3951',edit:false},next),
    onAdoptSpiralRefold3980CP:next=>submit({tool:'spiralRefold3980',edit:false},next),
    onAdoptUniformHelixGeneral3951CP:next=>submit({tool:'uniformHelixGeneral3951',edit:false},next),
    onAdoptNonuniformHelixGeneral3966CP:next=>submit({tool:'nonuniformHelixGeneral3966',edit:false},next),
  };
  const editors=<>
    {notice}
    {sources.acrossCPRecipe&&<button onClick={()=>setActive({tool:'acrossCP',edit:true})}>修改二维纸带源参数</button>}
    {sources.conicCircleCPRecipe&&<button onClick={()=>setActive({tool:'conicCircleCP',edit:true})}>修改原圆例纸面参数</button>}
    {sources.conicNoncircleRecipe&&<button onClick={()=>setActive({tool:'conicNoncircle',edit:true})}>修改原非圆纸面参数</button>}
    {sources.planarRuled4040Recipe&&<button onClick={()=>setActive({tool:'planarRuled4040',edit:true})}>修改原直纹纸面参数</button>}
    {sources.coneFourPlane4039Recipe&&<button onClick={()=>setActive({tool:'coneFourPlane4039',edit:true})}>修改原圆锥四带参数</button>}
    {sources.nonuniformSpiral3968Recipe&&<button onClick={()=>setActive({tool:'nonuniformSpiral3968',edit:true})}>修改原非均匀螺旋纸面参数</button>}
    {sources.uniformHelix3951Recipe&&<button onClick={()=>setActive({tool:'uniformHelix3951',edit:true})}>修改原均匀螺旋纸面参数</button>}
    {sources.spiralRefold3980Recipe&&<button onClick={()=>setActive({tool:'spiralRefold3980',edit:true})}>修改原展开再折回纸面参数</button>}
    {sources.uniformHelixGeneral3951Recipe&&<button onClick={()=>setActive({tool:'uniformHelixGeneral3951',edit:true})}>修改原通用均匀螺旋纸面参数</button>}
    {sources.nonuniformHelixGeneral3966Recipe&&<button onClick={()=>setActive({tool:'nonuniformHelixGeneral3966',edit:true})}>修改原任意折角函数纸面参数</button>}
    {sources.linkedBands4086Recipe&&<button onClick={()=>setActive({tool:'linkedBands4086',edit:true})}>修改关联多带纸面参数</button>}
    {sources.huffmanFiniteRecipe&&<button onClick={()=>setActive({tool:'huffmanFinite',edit:true})}>修改 Huffman 曲折纸面参数</button>}
    {sources.altMoselyFiniteRecipe&&<button onClick={()=>setActive({tool:'altMoselyFinite',edit:true})}>修改交替 Mosely 纸面参数</button>}
    {sources.ellipseOpticalRecipe&&<button onClick={()=>setActive({tool:'ellipseOptical',edit:true})}>修改原光学椭圆纸面参数</button>}
    {sources.acrossDescendingRecipe&&<button onClick={()=>setActive({tool:'acrossDescending',edit:true})}>修改原下降折角纸面参数</button>}
    {sources.originalArraySource&&<button onClick={()=>setActive({tool:'originalArray',kind:sources.originalArraySource!.kind,edit:true})}>修改原阵列构造参数</button>}
    {sources.linearSpaceRecipe&&<button onClick={()=>setActive({tool:'linearSpace',edit:true})}>修改折链纸带构造参数</button>}
    {sources.generalSpacerRecipe&&<button onClick={()=>setActive({tool:'generalSpacer',edit:true})}>修改一般／嫁接 Miura 参数</button>}
    {sources.flutedMultiSliceConeRecipe&&<button onClick={()=>setActive({tool:'flutedMultiSliceCone',edit:true})}>修改褶锥与切片参数</button>}
    {sources.genericSpacePaperRecipe&&<button onClick={()=>setActive({tool:'genericSpacePaper',edit:true})}>修改空间曲折纸面参数</button>}
    {sources.strainTQRecipe&&<button onClick={()=>setActive({tool:'strainTQ',edit:true})}>修改 TQ 约束设计参数</button>}
    {sources.rotationalPleatsRecipe&&<button onClick={()=>setActive({tool:'rotationalPleats',edit:true})}>修改旋转褶构造参数</button>}
    {sources.basicPaperModelRecipe&&<button onClick={()=>setActive({tool:'basicPaperModel',edit:true})}>修改单纸基础模型参数</button>}
    {sources.savedDevelopablePaperRecipe&&<button onClick={()=>setActive({tool:'savedDevelopablePaper',edit:true})}>修改原展开纸形参数</button>}
    {sources.bistableTwistTubeRecipe&&<button onClick={()=>setActive({tool:'bistableTwistTube',edit:true})}>修改双稳态折管参数</button>}
    {sources.flatTroublewitStripRecipe&&<button onClick={()=>setActive({tool:'flatTroublewitStrip',edit:true})}>修改平折纸带参数</button>}
    {sources.semiGeneralMiuraRecipe&&<button onClick={()=>setActive({tool:'semiGeneralMiura',edit:true})}>修改路径波纹构造参数</button>}
  </>;
  const toolDialog=active&&<>
    {active?.tool==='linkedBands4086'&&<LinkedBandsPlanarCP4086Dialog initial={active.edit?sources.linkedBands4086Recipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='linearSpace'&&<LinearSpacePolyhedralCPDialog initial={active.edit?sources.linearSpaceRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='generalSpacer'&&<GeneralSpacerMiuraCPDialog initial={active.edit?sources.generalSpacerRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='flutedMultiSliceCone'&&<FlutedMultiSliceConeCPDialog initial={active.edit?sources.flutedMultiSliceConeRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='genericSpacePaper'&&<GenericSpacePaperBridgeDialog initial={active.edit?sources.genericSpacePaperRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='bistableTwistTube'&&<BistableTwistTubeCPDialog initial={active.edit?sources.bistableTwistTubeRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='flatTroublewitStrip'&&<FlatTroublewitStripCPDialog initial={active.edit?sources.flatTroublewitStripRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='strainTQ'&&<StrainTQDesignCPDialog initial={active.edit?sources.strainTQRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='rotationalPleats'&&<RotationalPleatsCPDialog initial={active.edit?sources.rotationalPleatsRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='basicPaperModel'&&<BasicPaperModelsCPDialog initialRecipe={active.edit?sources.basicPaperModelRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='savedDevelopablePaper'&&<SavedDevelopablePaperDialog initial={active.edit?sources.savedDevelopablePaperRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='semiGeneralMiura'&&<SemiGeneralMiuraCPDialog initial={active.edit?sources.semiGeneralMiuraRecipe??undefined:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='originalArray'&&active.kind==='wave-grid'&&<MiuraHuffmanCPDialog initial={active.edit&&sources.originalArraySource?.kind==='wave-grid'?sources.originalArraySource.recipe:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='originalArray'&&active.kind==='yoshimura-miura'&&<YoshimuraMiuraCP2534Dialog initial={active.edit&&sources.originalArraySource?.kind==='yoshimura-miura'?sources.originalArraySource.recipe:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='originalArray'&&active.kind==='yoshimura-six'&&<YoshimuraSixCP2507Dialog initial={active.edit&&sources.originalArraySource?.kind==='yoshimura-six'?sources.originalArraySource.recipe:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='originalArray'&&active.kind==='waterbomb'&&<WaterbombTessellation2604Dialog initial={active.edit&&sources.originalArraySource?.kind==='waterbomb'?sources.originalArraySource.recipe:undefined} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='altMoselyFinite'&&sources.altMoselyFiniteRecipe&&<AltMoselyFiniteCP3556Dialog initial={sources.altMoselyFiniteRecipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='ellipseOptical'&&sources.ellipseOpticalRecipe&&<EllipseAcrossFiniteCPDialog kind="ellipse" initial={sources.ellipseOpticalRecipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='acrossDescending'&&sources.acrossDescendingRecipe&&<EllipseAcrossFiniteCPDialog kind="across" initial={sources.acrossDescendingRecipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='huffmanFinite'&&sources.huffmanFiniteRecipe&&<HuffmanFiniteCPDialog initial={sources.huffmanFiniteRecipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='acrossCP'&&sources.acrossCPRecipe&&<CurvedAcrossRightLinearAngleDialog initial={sources.acrossCPRecipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='conicCircleCP'&&sources.conicCircleCPRecipe&&<ConicCircleCPDialog initial={sources.conicCircleCPRecipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='conicNoncircle'&&sources.conicNoncircleRecipe&&<ConicNoncircleCPDialog initialRecipe={sources.conicNoncircleRecipe} projectName={doc.name} onAdopt={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='planarRuled4040'&&sources.planarRuled4040Recipe&&<PlanarRuledCP4040Dialog initial={sources.planarRuled4040Recipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='coneFourPlane4039'&&sources.coneFourPlane4039Recipe&&<ConeFourPlaneCP4039Dialog initial={sources.coneFourPlane4039Recipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='nonuniformSpiral3968'&&sources.nonuniformSpiral3968Recipe&&<NonuniformSpiralCP3968Dialog initial={sources.nonuniformSpiral3968Recipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='uniformHelix3951'&&sources.uniformHelix3951Recipe&&<UniformHelixCP3951Dialog initial={sources.uniformHelix3951Recipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='spiralRefold3980'&&sources.spiralRefold3980Recipe&&<SpiralRefoldCP3980Dialog initial={sources.spiralRefold3980Recipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='uniformHelixGeneral3951'&&sources.uniformHelixGeneral3951Recipe&&<UniformHelixGeneralCP3951Dialog initial={sources.uniformHelixGeneral3951Recipe.recipe} initialMode={sources.uniformHelixGeneral3951Recipe.mode} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
    {active?.tool==='nonuniformHelixGeneral3966'&&sources.nonuniformHelixGeneral3966Recipe&&<NonuniformHelixGeneralCP3966Dialog initial={sources.nonuniformHelixGeneral3966Recipe} onAdoptCP={next=>submit(active,next)} onClose={close}/>}
  </>;
  const dialog=<>{toolDialog}{failure&&<AppDialog size="small" title="未能采用折痕图" role="alertdialog" onClose={dismiss}
    footer={<button type="button" className="ui-button is-primary" onClick={dismiss}>返回参数</button>}>
    <p className="ui-dialog-message">{failure.message}</p>
    {failure.detail&&<details><summary>错误详情</summary>{failure.detail}</details>}
  </AppDialog>}</>;
  return {actions,editors,dialog,open:!!active||!!failure};
}
