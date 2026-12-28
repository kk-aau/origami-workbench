import {rememberLibrarySave,rememberNativeSave} from '../app/nativeSaveReceipt';
import {Semantic,SemanticWorkspace} from './tutorialAuthor/SemanticWorkspace';
import {diagramTutorialIdentity} from '../tutorial/diagramIdentity';
import {registerWorkState} from '../tutorial/workState';
import {diagramWorkProject,diagramWorkViewport,parseDiagramWorkState,type DiagramCameraHandle,type DiagramCPHandle,type DiagramSymbolsHandle,type DiagramWorkState} from '../tutorial/diagramWorkState';
import {readySurfaces} from './tutorialAuthor/surfaces';
import {DiagramCanvasStyleContext} from '../app/workspaceCanvasStyle';
import {TutorialTargetLibrary} from './TutorialCPPicker';
import type {CPPreviewData} from './DiagramCPPreviewWindow';
import {diagramBranchNumbering,setDiagramBranchLabels} from '../app/diagramBranches';
import DiagramBranchInsertDialog from './DiagramBranchInsertDialog';
import {beginDiagramInsertion,cancelDiagramInsertion} from '../app/diagramInsertion';
import {useJunctionWarningsEnabled} from '../app/junctionWarningPreference';
import {checkedJunctions} from '../core/editedJunctions';
import {emptyJunctionWarnings,JunctionWarningSwitch,JunctionWarnings,useEditedJunctions} from './JunctionWarnings';
import {useLibraryFileIdentity,type CPReturnTarget,type LaunchWorkspaceFile,type WorkspaceFile} from '../app/workspaceFileWindow';
import HeaderMenu from './HeaderMenu';
import DiagramLearningHost from './DiagramLearningHost';
import type {LearningObservation} from '../app/diagramLearning';
import {useWebTablet} from '../app/useWebTablet';
import TabletPanelBar,{TabletPanelHeading} from './TabletPanelBar';
import {prepareExistingCreases} from '../app/diagramProjectPreparation';
import {startDiagramProjectImport,exportDesktopDiagramFile} from '../app/diagramProjectImportTask';
import {createDiagramFilePreparation} from '../app/diagramFilePreparation';
import {saveDiagramFileSnapshot} from '../app/diagramWorkspaceFileSave';
import {isPreparedArtworkDiagram} from '../app/artworkImportPreparation';
import {startDiagramThumbnailImport} from '../app/diagramThumbnailTask';
import {updateDiagramSimulationSurfaceView} from '../app/diagramProject';
import {applyDiagramSimulationEditable} from '../app/diagramSimulationEditable';
import {startDiagramSimulationEditable} from '../app/diagramSimulationEditableTask';
import {startDiagramGeometry} from '../app/diagramGeometryTask';
import type {DiagramGeometryKind,DiagramGeometryArgs} from '../app/diagramGeometryOperations';
import {createDiagramLibrarySaveClient} from '../app/diagramLibrarySaveTask';
import {sameDiagramProjectContent,diagramProjectNeedsReplacementConfirmation} from '../app/diagramProjectContent';
import DiagramSimulationSurfaceOrbit from './DiagramSimulationSurfaceOrbit';
import {useAdaptiveLineStyle} from '../app/useAdaptiveLineStyle';
import {readAdaptiveLineStyle} from '../app/adaptiveLineStyle';
import {TutorialEditTarget} from './TutorialEditTarget';
import {playbackAt} from '../tutorial/localPlayback';
import {recordingGesture} from '../tutorial/author/recording';
import {beginStepCommand,diagramGuard,blockedDiagramCommand,type StepOutcome} from '../tutorial/stepCommand';
import {checkDiagramResult,type DiagramResultConfig} from '../app/diagramFoldEffectChecks';
import {learnerOperation,learnerPaperHover,registerBusiness} from '../tutorial/business';
import {Fragment, forwardRef, useCallback, useContext, useEffect, useImperativeHandle, useId, useLayoutEffect, useMemo, useReducer, useRef, useState, type CSSProperties} from 'react';
import {flushSync} from 'react-dom';
import type {Doc, FlatFoldResult, FlatLayerPreference, FoldGraph, Point} from '../core/types';
import {relativeLayerConstraintsMatch} from '../core/relativeLayerConstraints';
import {connectedSinkCrease,selectableSinkCrease,toggleSinkCrease,type SinkCrease} from '../app/diagramSinkSelection';
import {buildDiagramFold,epsilonFor} from '../core/geometry';
import {materialFaceInside,materialFaceRings} from '../core/materialRings';
import {startFlatFold, startFlatLayerReanalysis, type FlatFoldTask} from '../app/flatWorkerClient';
import {unresolvedDiagramTimeout} from '../core/flatFold';
import {diagramLayerFailure,diagramLayerAnalysisKey,applyDiagramLayerAnalysis,applyDiagramStepLayerAnalysis,requestedDiagramLayerSolutionIndex,applyDiagramLayerSolution,diagramPaperLayerAnalysisReason,applyCalibratedDiagramLayers,diagramLayerNotice,diagramLayerRejection} from '../app/diagramLayerAnalysis';
import {diagramLayerDisplayState,diagramLayerDisplaySignature,startDiagramLayerDisplayPreparation} from '../app/diagramLayerDisplay';
import {diagramLocalSurface,diagramLocalSurfaceIssue} from '../app/diagramLocalSurface';
import {resolveStartingFace,clearStartingFace} from '../app/flatFoldSettings';
import {setDiagramStartingFace as setStartingFace} from '../app/diagramFoldSettings';
import {buildDiagramPoseFold} from '../app/diagramFoldGeometry';
import {download, downloadBlob, safeName} from '../app/api';
import DiagramFileSavingDialog,{type DiagramFileSaveProgress} from './DiagramFileSavingDialog';
import {recordActivity} from '../app/activityLog';
import {readCreaseSource} from '../app/projectImportTask';
import {CREASE_FILE_ACCEPT} from '../app/projectFileRouting';
import {originalDiagramFileNames} from '../app/diagramProjectTransport';
import {saveDiagramLibrarySnapshot,diagramHasUnsavedChanges,withDiagramCaptions,type DiagramSaveRequest,type PendingDiagramCaptions} from '../app/diagramWorkspaceSave';
import {projectFileBinding,selectProjectFile} from '../app/selectProjectFile';
import {preferenceStorage} from '../app/preferenceStorage';
import {blankDoc} from '../app/state';
import {diagramPanelNumber,diagramPDFStepLabel,defaultDiagramPDFOptions} from '../app/diagramPDFLayout';
import {diagramThumbnailSizes} from '../app/diagramThumbnailLayout';
import {DiagramThumbnailCache,diagramThumbnailStepIds} from '../app/diagramThumbnailCache';
import {decodePaperTextures} from '../engine/simPaperTexture';
import {readPaperPatterns} from '../app/paperPatterns';
import {getPaperBounds} from '../app/paper';
import {diagramCPForTransfer} from '../app/diagramEditorCP';
import {defaultModelColors,type ModelColors} from '../app/modelColors';
import {defaultModelView, type ModelViewState} from '../app/modelViewState';
import {diagramDepthActive,diagramDepthMaterialPoint,type DiagramDepth} from '../app/diagramDepth';
import {updateDiagramDepth} from '../app/diagramDepthTransaction';
import DiagramDepthControls from './DiagramDepthControls';
import {adjustGridDivisions,GRID_MIN,GRID_MAX} from '../app/gridControls';
import {diagramPaperGrid} from '../app/diagramGrid';
import {editDiagramEqualDivisionRatio} from '../app/diagramEqualDivision';
import {selectFoldedVertex, type FoldedVertexSelection} from '../app/foldedVertexEdit';
import {diagramPaperVertices,moveDiagramPaperVertices} from '../app/diagramPaperDeformation';
import {diagramIllustrationMesh} from '../app/diagramIllustrationMesh';
import {
  createDiagramProject, advanceDiagramStep, inheritDiagramCurrentPose, duplicateDiagramStep, removeDiagramStep, selectDiagramStep, addDiagramBranch, selectDiagramBranchStep, diagramBranchFoldPreference,
  insertDiagramStepOnBranch,createDiagramProcessFigure,upsertDiagramProcessFigure,removeDiagramProcessFigure,
  updateDiagramStep, updateDiagramCP, adoptDiagramPose, updateDiagramPoseResult,updateDiagramPaperPose,
  updateDiagramPoseView, updateDiagramPoseViewport, updateDiagramOrientationLock, updateDiagramHiddenFaces, updateDiagramAnnotations, updateDiagramStepSymbols, sameDiagramDrawingLines, updateDiagramCanvas, updateDiagramFoldLink,updateDiagramCallouts, defaultDiagramCanvas, exportDiagramProject, importDiagramProject,
  getDiagramStepInitialView,
  type DiagramProject, type DiagramExportSettings, type DiagramPose, type DiagramCPState, type DiagramCanvasSettings,
} from '../app/diagramProject';
import {normalizeDiagramCP,normalizeDiagramProjectCP} from '../app/diagramCP';
import {diagramFoldFacesAtPoint,pickDiagramFoldAnchor,prepareDiagramFixedPreview,diagramFoldStartingFace,alignDiagramFoldResult,projectDiagramFoldCP,diffDiagramFoldCP,mapDiagramFoldLines} from '../app/diagramFoldLink';
import {diagramOpeningDrawing,projectDiagramStepCP,defaultDiagramFoldLink,reconcileDiagramFoldAnnotations,changeDiagramFoldLayerScope,updateDiagramScopeFaces,type DiagramFaceSweep,applyDiagramSimulationFoldAngles,adoptDiagramFoldCP,refreshDiagramFoldDrawing,updateDiagramFoldDrawingFromCP} from '../app/diagramFoldTransactions';
import {hasDiagramActiveFoldChanges,chooseDiagramPrecreaseAnchor} from '../app/diagramPrecreaseAdvance';
import {diagramSpatialRetryAnchor,inheritDiagramFixedAnchor} from '../app/diagramStepInheritance';
import {getDiagramReturnTarget} from '../app/diagramReturnReference';
import {advanceDiagramReturnStep,diagramReturnAggregationPose} from '../app/diagramReturnStep';
import type {DiagramFoldLinkSettings} from '../app/diagramFoldLinkTypes';
import {modelProjection} from '../app/modelProjection';
import {followDiagramPaperAnnotations} from '../app/diagramPaperFollow';
import {recordDiagramPaperPull,retainDiagramPaperStates,switchDiagramPaperState,initializeDiagramPaperStates,isDiagramPaperPulled,isDiagramPaperPoseIsometric} from '../app/diagramPaperState';
import DiagramCPWorkspace from './DiagramCPWorkspace';
import {prepareDiagramCPTransfer,receiveDiagramCP,resolveDiagramCPPreview,changesDiagramCP,type CPPreviewEdit} from '../app/diagramWorkspaceCP';
import {diagramCPDocumentVersion} from '../app/diagramCPStroke';
import {applyDiagramCPEdit,getDiagramCPEditAccess} from '../app/diagramCPEditing';
import {withDiagramPDFInkReference,type DiagramPDFInkReference} from '../app/diagramPDFInkReference';
import {commitDiagramEdit,prepareDiagramAnnotations} from '../app/diagramWorkspaceCommit';
import {emptyDiagramHistory,moveDiagramHistory,type DiagramSettlement,type DiagramTransition} from '../app/diagramWorkspaceHistory';
import DiagramDrawingCanvas, {canvasFoldPreview,type DiagramDrawingTool} from './DiagramDrawingCanvas';
import DiagramProcessFigureEditor from './DiagramProcessFigureEditor';
import DiagramSpatialOrbit,{type DiagramSpatialCameraJob} from './DiagramSpatialOrbit';
import DiagramFixedViewPicker from './DiagramFixedViewPicker';
import DiagramSpatialDiagnosticView from './DiagramSpatialDiagnosticView';
import {getDiagramSpatialDiagnostic,type DiagramSpatialDiagnostic} from '../app/diagramSpatialDiagnostic';
import {applyDiagramSpatialCamera} from '../app/diagramSpatialCameraTransaction';
import {diagramSymbolAnchor,editDiagramSymbolGeometry} from '../app/diagramSymbolGeometryEdit';
import {DEFAULT_DIAGRAM_SYMBOL_PEN,resolveDiagramSymbolGeometry,resolveDiagramSymbolStyle,overrideDiagramSymbolStyle,type DiagramSymbolStyle} from '../app/diagramSymbolStyles';
import DiagramSymbolDock from './DiagramSymbolDock';
import {firstDrawingHint} from '../app/firstDrawingHint';
import {useDiagramDrawer} from './useDiagramDrawer';
import DiagramDrawerRail from './DiagramDrawerRail';
import DiagramThumbnail from './DiagramThumbnail';
import DiagramBranchRail from './DiagramBranchRail';
import DiagramPrecisionToolbar,{type DiagramPrecisionSettings} from './DiagramPrecisionToolbar';
import DiagramCPPopout,{useCPPopout} from './DiagramCPPopout';
import DiagramCPInteractive,{type DiagramCPHit} from './DiagramCPInteractive';
import DiagramLayerStack from './DiagramLayerStack';
import type {LayerFieldMemory} from './DiagramRelativeLayerControls';
import DiagramLibrary from './DiagramLibrary';
import DiagramBasicSettingsDialog from './DiagramBasicSettingsDialog';
import {applyDiagramBasicSettings,canChangeDiagramBasicPaper,defaultDiagramBasicSettings,diagramBasicPaperFromRatio,diagramCustomPaperDoc,ensureDiagramBasicSettings,initializeDiagramBasicPaper,readDiagramBasicSettings,type DiagramBasicSettings} from '../app/diagramBasicSettings';
import DiagramPDFExport,{type DiagramPDFExportProps} from './DiagramPDFExport';
import DiagramStepAnimation from './DiagramStepAnimation';
import DiagramFullAnimation from './DiagramFullAnimation';
import DiagramCalloutDialog from './DiagramCalloutDialog';
import DiagramZoomRegionDialog from './DiagramZoomRegionDialog';
import {validateDiagramZoomProject} from '../app/diagramZoomValidationTask';
import {diagramProcessFigureZoom,diagramStepZoom,diagramStepZooms,diagramZoomPaperBounds,tryMapDiagramZoomArea,diagramStepZoomIssue} from '../app/diagramStepZoom';
import {diagramZoomRegionBounds,type DiagramZoomBounds,type DiagramZoomRegion} from '../app/diagramZoomGeometry';
import {prepareDiagramZoomInteraction} from '../app/diagramZoomInteraction';
import './DiagramZoomControls.css';
import {diagramCalloutLocator,diagramCalloutTargets,type DiagramCallout} from '../app/diagramCallouts';
import {diagramCalloutCPMarkup} from '../app/diagramCalloutSVG';
import {defaultCreaseDisplay} from '../app/creaseDisplay';
import DiagramSimulationCapture from './DiagramSimulationCapture';
import DiagramSeamAssembly from './DiagramSeamAssembly';
import DiagramImageControls from './DiagramImageControls';
import {prepareDiagramImage,prepareSimulationDiagramImage,type PreparedDiagramImage} from '../app/diagramImageImport';
import {appendImageProcessFigures,createImageProcessFigure,insertDiagramImage} from '../app/diagramImageInsert';
import {isDiagramImageAnnotationVisible,type DiagramImage} from '../app/diagramImages';
import {updateDiagramImages} from '../app/diagramProject';
import type {SimulationImageCapture} from '../engine/simulator';
import DiagramCreaseTimingControls from './DiagramCreaseTimingControls';
import FoldAnglePanel from './FoldAnglePanel';
import {hasSpatialFoldAngles,hasNonFlatFoldAngles,DEFAULT_DIAGRAM_SPATIAL_CAMERA,type DiagramSpatialPose} from '../app/diagramSpatialPose';
import type {SimulationPose} from '../engine/simPose';
import {startDiagramAngleTask} from '../app/diagramAngleTask';
import type {DiagramSimulationAngleOptions} from '../app/diagramSimulationAngles';
import {startDiagramSpatialPose,startDiagramSpatialReprojection,startDiagramSpatialLayerAdjustment} from '../app/diagramSpatialTask';
import {sameSpatialCamera} from '../app/diagramArcball';
import type {SpatialLayerRequest} from '../app/diagramSpatialLayerSolver';
import {setDiagramLineAnimationTiming} from '../app/diagramAnimationTiming';
import {createDiagramAutoArrow} from '../app/diagramAutoArrow';
import ToolCommandBar,{type ToolCommandBarHandle} from './ToolCommandBar';
import {DIAGRAM_COMMANDS,isDiagramDrawingCommand,type DiagramCommand} from '../app/diagramCommands';
import {useToolCommands} from '../app/toolCommandPreferences';
import {readToolCommandInput,saveToolCommandInput,toolCommandCharacter,TOOL_COMMAND_INPUT_CHANGED} from '../app/toolCommandInput';
import {createDiagramLibrary,emptyDiagramLibrary,findDiagramLibraryDocument,diagramLibraryIsDraft,DiagramLibraryConflictError,DIAGRAM_LIBRARY_KEY,type DiagramLibraryIndex} from '../app/diagramLibrary';
import {mapDiagramCPSelection,mapDiagramCPFaceScope,fixedDiagramCPSelection,fixedDiagramCPItem} from '../app/diagramCPSelection';
import {diagramCPEdgeSegment,diagramCPEdgeProperties,diagramCPEdgeFoldAngle,editDiagramCPEdge,findDiagramCPEdge,type DiagramCPEdgeGeometry,type DiagramCPEdgeAssignment} from '../app/diagramCPEdgeEdit';
import {diagramCreaseCPEdges} from '../app/diagramCreaseSelection';
import {selectedDiagramLineRange,type DiagramLineFaceSelection} from '../app/diagramLinePick';
import {isolateDiagramLineEdits} from '../app/diagramLineEditScope';
import {isDiagramCPLine,isDiagramCPExistingLine as isExistingCrease,type DiagramAnnotation,type DiagramLineAnnotation,type DiagramLineAnimationTiming,type DiagramLineStyle,type DiagramSymbolKind,type DiagramSymbolParams,type DiagramSymbolAnnotation} from '../app/diagramAnnotations';
import {SYMBOL_LABELS,LINE_LABELS} from '../app/diagramAnnotationSVG';
import {diagramPoseView as poseView,diagramPresentation,drawingSVG,mayExtendBeyondPaper} from '../app/diagramDrawing';
import {canBindDiagramArrow,resolveDiagramPaperBindings} from '../app/diagramPaperBinding';
import {DiagramArrowBindingControls} from './DiagramArrowBindingControls';
import {SYMBOL_CATALOG,getSymbolParameters} from '../app/diagramSymbolCatalog';
import {getDiagramCadSymbol} from '../app/diagramCadSymbolCatalog';
import {isDiagramRotationSymbol,diagramSymbolTurnAngle} from '../app/diagramSymbolRotation';
import {copyDiagramAnnotations,mirrorCopyDiagramAnnotations,transformDiagramAnnotations} from '../app/diagramDrawingTools';
import {annotationBounds,symbolNativeBaseline,isDiagramRepeatSymbol,diagramRepeatVisualAngle,setDiagramRepeatVisualAngle} from '../app/diagramAnnotationSVG';
import UnfoldedVertexMap from './UnfoldedVertexMap';
import PanelDivider from './PanelDivider';
import {Icon, NumberField} from './Fields';
import AppDialog from './AppDialog';
import DiagramEditorCPSourceDialog,{type EditorCPSources} from './DiagramEditorCPSourceDialog';
import {DiagramLineAppearanceControls} from './DiagramLineStyleControls';
import ColorPicker from '../ui/ColorPicker';
import {readDiagramLineDefaults,changeGlobalDiagramLineStyle,changeDiagramLineCategory,applyDiagramLineAppearance,resolveDiagramLineAppearance,overrideDiagramLineAppearance,resetDiagramLineAppearance,type DiagramLineAppearance,type DiagramLineDefaults} from '../app/diagramLineStyles';
import './DiagramWorkspace.css';
import './DiagramWorkspaceLayout.css';
import './DiagramPanels.css';
import DiagramCalculationNotice from './DiagramCalculationNotice';
import {changedDiagramSources,diagramWorkflowAdvice,type DiagramLayerFailure} from '../app/diagramWorkflowAdvice';
import DiagramFixedGuide,{fixedGuideOwner,type FixedGuideOwner} from './DiagramFixedGuide';
import './DiagramLayerPreview.css';
import DiagramLocalLayers from './DiagramLocalLayers';
import {prepareDiagramLocalLayerProbe} from '../app/diagramLocalLayerProbe';
import './DiagramSaveConflict.css';

export interface DiagramWorkspaceHandle {
  saveOwner?():string|undefined;
  saveTarget?():import('../app/saveContext').WorkspaceFileTarget|undefined;
  startFile(file:WorkspaceFile):Promise<void>;
  resumeCurrent():boolean;
  currentCP():Doc|null;
  openDiagramGuide?(target:import('../app/diagramLearning').DiagramGuideTarget):void;
  showTutorialViewport(view:string):void;
  tutorialCP(phase:'before'|'after'):CPPreviewData|null;
  applyReturnedCP(target:CPReturnTarget,doc:Doc):void;
  newDrawing():void;
  save():Promise<void>; saveFile(asCopy?:boolean):Promise<void>; open():void; export():void; print():void; library():Promise<void>; enter():void; checkpoint():Promise<boolean>; storageChanged():void;
  /** Immutable drawing snapshot; eager callers receive a validated detached copy. */
  capture(options?:{flush?:boolean;deferValidation?:boolean;checkpointOnly?:boolean}):DiagramProject|null;
  /** Preserve the previous library draft and import as a new document. */
  restore(project:DiagramProject|null,options?:{isCurrent?:()=>boolean}):Promise<boolean>;
  undo():void;redo():void;status():{name:string|null;dirty:boolean;busy:boolean;present:boolean};
}
export interface DiagramWorkspaceProps {
  onOpenFile?:()=>void;
  launchFile?:LaunchWorkspaceFile;
  browseOnly?:boolean;
  editorCPSources?:EditorCPSources;
  onLearning?:()=>void;
  learningPractice?:{authorRecording?:boolean;initial:DiagramProject;tutorial?:{documentRef:string;viewportId:string;workState?:DiagramWorkState;results?:import('../app/tutorialResults').DiagramLessonResults};onChange:(project:DiagramProject,observation:LearningObservation)=>void;onExit:()=>void};
  showCursorHint?:boolean;
  onCursorHintChange?:(enabled:boolean)=>void;
  showToolGuide?:boolean;
  onToolGuideChange?:(enabled:boolean)=>void;
  doc:Doc;
  model:{doc:Doc; result:FlatFoldResult}|null;
  onMessage:(message:string)=>void;
  /** Open a detached CP copy in the ordinary editor; CP chain stays intact. */
  onRevealCP?:(doc:Doc,target?:CPReturnTarget)=>boolean|Promise<boolean>;
  active?:boolean;
  incomingImage?:{id:string;image:PreparedDiagramImage;asFigure?:boolean}|null;
  onImageReceived?:(id:string)=>void;
  onArtworkChange?:()=>void;
}
const STORAGE_KEY='zhezhi.diagram-project.v1';
const diagramCameraPresets=[
  {id:'top',name:'俯视',badge:'固定面俯视',title:'垂直固定纸面观察，保持折痕角度',camera:DEFAULT_DIAGRAM_SPATIAL_CAMERA},
  {id:'oblique',name:'斜视',badge:'斜视 · 30°',title:'从正向倾斜 30° 查看纸面高度',camera:{yaw:0,elevation:30}},
  {id:'reverse',name:'反向斜视',badge:'反向斜视 · 30°',title:'从相反方向倾斜 30° 查看纸面高度',camera:{yaw:180,elevation:30}},
];
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);
const emptySelection=():FoldedVertexSelection=>({group:[], selected:[]});
const withBasicSettings=(project:DiagramProject)=>ensureDiagramBasicSettings(project,readDiagramLineDefaults(),readAdaptiveLineStyle());
const round=(n:number)=>Number(n.toFixed(4));

const hasCPSourceBindings=(step:DiagramProject['steps'][number])=>!!step.foldLink?.enabled||step.foldLink?.generated!==undefined||(step.annotations??[]).some(annotation=>isDiagramCPLine(annotation)||annotation.kind==='line'&&annotation.foldFaces!==undefined);
const TOOL_HINTS:Partial<Record<DiagramDrawingTool,string>>={
  select:'空白处拖框多选 · Shift 增减选择 · 拖动移动 · Ctrl+D 复制 · Delete 删除',
  line:'拖动绘制 / 点击两端 · 垂直 / 角平分自动吸附 · Shift 限制方向 · Alt 暂停吸附 · Esc 取消',
  polyline:'依次点击绘制连续折线 · 垂直 / 角平分自动吸附 · Enter 结束 · Alt 暂停吸附 · Esc 结束',
  pan:'按住左键平移；滚轮缩放',erase:'点击或按住扫过擦除绘图对象 · Esc 取消',
  perpendicular:'点击绘图折线或纸边，再点击通过点绘制垂线',parallel:'点击绘图折线或纸边，再点击通过点绘制平行线',
  bisector:'选择两条相交绘图线或纸边，再点击角平分线端点',
  trim:'点击两条交线之间要剪掉的绘图线段',
  vertex:'点击纸角选择成员，再拖动修形',
  fixed:'点击作为视角参照的纸面。播放时保持该处纸面朝向，重合纸层可在左侧指定',
  layer:'点击纸面，在左侧选择参与本次折叠的层',
  'ratio-point':'依次点击第一端 A、第二端 B，按比例生成吸附定位点',
  'special-point':'依次点击第一端 A、第二端 B，按根式比例生成吸附定位点',
  'mirror-copy':'选中对象后点两点确定镜像轴，预览后确认复制 · Shift 45° · Alt 暂停吸附 · 右键 / Esc 取消',
};
function sourceGraph(pose:DiagramPose|null):FoldGraph|null {
  if(!pose)return null;
  try{return buildDiagramPoseFold(pose).graph;}catch{return null;}
}
function DiagramIntegerField({label,value,min,max,disabled,onChange}:{label:string;value:number;min:number;max:number;disabled?:boolean;onChange:(value:number)=>void}) {
  const [revision,setRevision]=useState(0);
  return <NumberField key={revision} label={label} value={value} min={min} max={max} step={1} disabled={disabled} onChange={next=>{
    const integer=Math.round(next);onChange(integer);if(integer!==next)setRevision(n=>n+1);
  }}/>;
}

function DiagramCadAttributeField({label,value,disabled,onChange}:{label:string;value:string;disabled?:boolean;onChange:(value:string)=>boolean}) {
  const [draft,setDraft]=useState(value),skipCommit=useRef(false);
  useEffect(()=>setDraft(value),[value]);
  return <label className="diagram-text-field"><span>{label}</span><input aria-label={label} value={draft} maxLength={200} disabled={disabled} onChange={e=>setDraft(e.target.value)} onBlur={e=>{if(skipCommit.current){skipCommit.current=false;return;}if(e.target.value!==value&&!onChange(e.target.value))setDraft(value);}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}if(e.key==='Escape'){e.preventDefault();skipCommit.current=true;setDraft(value);e.currentTarget.blur();}}}/></label>;
}

function RenameDiagramDialog({name,onRename,onClose}:{name:string;onRename:(name:string)=>Promise<string|null>;onClose:()=>void}) {
  const [value,setValue]=useState(name),[error,setError]=useState(''),form=useRef<HTMLFormElement>(null),input=useRef<HTMLTextAreaElement>(null),composing=useRef(false),submitting=useRef(false);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;input.current?.focus();input.current?.select();return()=>{if(previous?.isConnected)previous.focus();};},[]);
  return <div className="diagram-modal-backdrop"><form ref={form} className="diagram-confirm-modal diagram-rename-dialog ui-dialog" role="dialog" aria-modal="true" aria-label="重命名当前绘图" onCompositionStart={()=>{composing.current=true;}} onCompositionEnd={()=>{composing.current=false;}} onSubmit={async event=>{event.preventDefault();if(composing.current||submitting.current)return;submitting.current=true;try{const failure=await onRename(value.trim());if(failure)setError(failure);else onClose();}finally{submitting.current=false;}}} onKeyDown={event=>{
    event.stopPropagation();if(composing.current||event.nativeEvent.isComposing||event.keyCode===229){if(event.key==='Enter')event.preventDefault();return;}if(event.key==='Escape'){event.preventDefault();onClose();}
    if(event.key==='Tab'){const controls=[...form.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input,textarea')],first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
  }}><h2>重命名绘图</h2><label>绘图名称<textarea rows={2} ref={input} aria-label="绘图名称" value={value} maxLength={160} onChange={event=>{setValue(event.target.value);setError('');}}/></label>{error&&<p role="alert">{error}</p>}<div><button type="button" onClick={onClose}>取消</button><button className="diagram-primary" type="submit" disabled={!value.trim()}>保存名称</button></div></form></div>;
}

interface DiagramFileOpenState {name:string;stage:string;cancellable:boolean;preview?:{stepId:string;svg:string}}
interface DiagramNextInheritance {
  lessonFold?:{key:string;result?:FlatFoldResult};
  fixed?:DiagramFoldLinkSettings['fixed'];
  view?:ModelViewState;
  sourcePose?:DiagramPose;
  sourceFixed?:DiagramFoldLinkSettings['fixed'];
  normalizedDoc?:Doc;
}
function DiagramFileOpeningDialog({state,onCancel}:{state:DiagramFileOpenState;onCancel:()=>void}){
  const dialog=useRef<HTMLElement>(null);
  const [zoom,setZoom]=useState(1);
  const previewURL=useMemo(()=>state.preview?URL.createObjectURL(new Blob([state.preview.svg],{type:'image/svg+xml'})):undefined,[state.preview]);
  useEffect(()=>()=>{if(previewURL)URL.revokeObjectURL(previewURL);},[previewURL]);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.focus({preventScroll:true});return()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};},[]);
  return <div className="diagram-modal-backdrop"><section ref={dialog} tabIndex={-1} className="diagram-confirm-modal ui-dialog" role="dialog" aria-modal="true" aria-label="正在打开折序工程" onKeyDown={event=>{
    event.stopPropagation();
    if(event.key==='Escape'){event.preventDefault();if(state.cancellable)onCancel();}
    if(event.key==='Tab'){const controls=[...dialog.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')],first=controls[0],last=controls.at(-1);if(event.shiftKey&&(document.activeElement===first||document.activeElement===dialog.current)){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
  }}><h2>打开「{state.name}」</h2><p role="status" aria-live="polite">{state.stage}</p>{previewURL&&<>
    <div className="diagram-opening-preview" aria-label="当前步骤纸面预览"><img src={previewURL} alt="已恢复的当前步骤纸面" style={{width:`${zoom*100}%`,maxWidth:'none'}}/></div>
    <p className="note">当前纸面已恢复，可先缩放查看。其余步骤准备完成后进入编辑。</p>
    <div><button aria-label="缩小加载预览" disabled={zoom<=.5} onClick={()=>setZoom(value=>Math.max(.5,value-.25))}>−</button><button onClick={()=>setZoom(1)}>适应窗口</button><button aria-label="放大加载预览" disabled={zoom>=3} onClick={()=>setZoom(value=>Math.min(3,value+.25))}>＋</button></div>
  </>}<div><button disabled={!state.cancellable} onClick={onCancel}>取消打开</button></div></section></div>;
}

function ReplaceProjectDialog({name,onCancel,onSave,onOpen}:{name:string;onCancel:()=>void;onSave:()=>void;onOpen:()=>void}) {
  const dialog=useRef<HTMLElement>(null);
  useEffect(()=>{const previous=document.activeElement as HTMLElement|null;dialog.current?.focus({preventScroll:true});return()=>{if(previous?.isConnected)previous.focus({preventScroll:true});};},[]);
  return <div className="diagram-modal-backdrop"><section ref={dialog} tabIndex={-1} className="diagram-confirm-modal ui-dialog" role="dialog" aria-modal="true" aria-label="替换折序工程" onKeyDown={e=>{
    e.stopPropagation();if(e.key==='Escape'){e.preventDefault();onCancel();}else if(e.key==='Tab'){
      const controls=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')),first=controls[0],last=controls.at(-1);
      if(first&&last&&((e.shiftKey&&(document.activeElement===first||document.activeElement===e.currentTarget))||(!e.shiftKey&&document.activeElement===last))){e.preventDefault();(e.shiftKey?last:first).focus();}
    }
  }}><h2>打开「{name}」</h2><p>当前折序草稿会被替换。可以先保存当前工程，再打开。</p><div><button onClick={onCancel}>取消</button><button onClick={onSave}>保存当前工程</button><button className="diagram-primary" onClick={onOpen}>打开并替换</button></div></section></div>;
}

function WorkspaceExportDialog({readSettings,onSettingsChange,...props}:Omit<DiagramPDFExportProps,'options'|'settings'>&{readSettings:()=>DiagramExportSettings|undefined}){
  const [,refresh]=useReducer((n:number)=>n+1,0);
  const settings=readSettings();
  const options=useMemo(()=>({...defaultDiagramPDFOptions(props.project),...settings?.pdf}),[props.project,settings?.pdf]);
  return <DiagramPDFExport {...props} settings={settings} options={options} onSettingsChange={patch=>{onSettingsChange(patch);refresh();}}/>;
}

const DiagramWorkspace=forwardRef<DiagramWorkspaceHandle,DiagramWorkspaceProps>(function DiagramWorkspace({doc,model,onOpenFile,launchFile,browseOnly,editorCPSources,onMessage,onRevealCP,active=true,incomingImage,onImageReceived,onArtworkChange,showCursorHint=true,onCursorHintChange,showToolGuide=true,onToolGuideChange,onLearning,learningPractice},ref){
  const tablet=useWebTablet();
  const lessonResults=learningPractice?.tutorial?.results;
  const [initialWork]=useState(()=>learningPractice?.tutorial?.workState);
  const [restoringWork,setRestoringWork]=useState<DiagramWorkState|null>(initialWork??null);
  const drawingCamera=useRef<DiagramCameraHandle|null>(null);
  const cpEditor=useRef<DiagramCPHandle|null>(null),symbolDock=useRef<DiagramSymbolsHandle|null>(null);
  const lastWorkViewport=useRef<string|undefined>(initialWork?.viewportId);
  const [tabletPanel,setTabletPanel]=useState('');
  useEffect(()=>{if(!restoringWork)setTabletPanel('');},[tablet,active]);
  const recovered=useRef(false),recoveryError=useRef(''),recoveredLibraryId=useRef<string|null>(null);
  const [saveClient]=useState(createDiagramLibrarySaveClient);
  const [filePreparation]=useState(createDiagramFilePreparation);
  useEffect(()=>()=>filePreparation.dispose(),[filePreparation]);
  useEffect(()=>()=>{void (async()=>{if(importWrite.current)await importWrite.current;await repository.current?.waitForPendingSaves();await saveClient.dispose();})();},[saveClient]);
  const repository=useRef<ReturnType<typeof createDiagramLibrary>|null>(null);
  if(!repository.current)repository.current=createDiagramLibrary(preferenceStorage,{onWarning:warning=>message(warning),backgroundSave:saveClient.save,prepareThumbnail:(text,recovery)=>startDiagramThumbnailImport(text,undefined,recovery).promise});
  const library=repository.current;
  const [libraryIndex,setLibraryIndex]=useState<DiagramLibraryIndex>(()=>{if(learningPractice)return emptyDiagramLibrary();try{return library.read();}catch(e){recoveryError.current=errorText(e);return emptyDiagramLibrary();}});
  const [libraryOpen,setLibraryOpen]=useState(!learningPractice),[libraryError,setLibraryError]=useState(recoveryError.current),[pdfOpen,setPDFOpen]=useState(false);
  const returnFromCPEditor=useRef(false);
  const [project,setProject]=useState<DiagramProject>(()=>{
    if(learningPractice){
      const initial=withBasicSettings(learningPractice.initial);
      return initialWork?diagramWorkProject(initial,initialWork):initial;
    }
    // The library resume card loads its source on demand. Mounting this
    // workspace while importing an artwork must not prepare the old drawing.
    return withBasicSettings(createDiagramProject(blankDoc('折序工程',doc.paper.width,doc.paper.height)));
  });
  const [documentId,setDocumentId]=useState<string|null>(recoveredLibraryId.current),documentIdRef=useRef(documentId);documentIdRef.current=documentId;
  const guideDocumentId=learningPractice?.tutorial?.documentRef??diagramTutorialIdentity(project.states[0].id,documentId);
  useLayoutEffect(()=>{if(active&&!libraryOpen&&(!learningPractice||learningPractice.tutorial))return registerBusiness(guideDocumentId,{capabilities:['business.diagram'],read:(key,config)=>{
    if(key==='diagram.stepId')return projectRef.current.activeStepId;
    if(key==='diagram.scopeTargets'&&Array.isArray(config?.indices)){
      const p=projectRef.current,s=p.steps.find(row=>row.id===p.activeStepId);
      const before=p.states.find(row=>row.id===s?.beforeId),after=p.states.find(row=>row.id===s?.afterId);
      if(!s?.pose||!before||!after||!s.foldLink?.enabled||s.foldLink.layers!=='selected'||
         s.pose.sourceStateId!==before.id||s.pose.sourceRevision!==before.revision||config.afterId!==after.id)return null;
      return {expected:mapDiagramCPFaceScope(s.pose,after,config.indices as number[],before),selected:[...s.foldLink.selectedFaces]};
    }
    if(key==='diagram.layerOrder'&&config){
      const live=projectRef.current;
      const pose=live.steps.find(s=>s.id===live.activeStepId)?.pose;
      if(!pose||pose.result.layers.status!=='solved'||pose.result.layers.selfDiagnosis?.status!=='verified')return false;
      const {geometry,layers}=pose.result,back=pose.view?.side==='back';
      const above=Number(config.face)-1,below=Number(config.under)-1;
      const pair=back?{above:below,below:above}:{above,below};
      if(above>=geometry.faces.length||below>=geometry.faces.length||!relativeLayerConstraintsMatch(geometry.vertices,geometry.faces,layers.faceOrders??[],[pair]))return false;
      if(config.action==='applyOrder')return layers.relativeConstraints?.some(r=>r.above===pair.above&&r.below===pair.below)??false;
      return layers.faceOrder?.at(back?0:-1)===above;
    }
    if(key==='diagram.result'&&config)return checkDiagramResult(projectRef.current,config as DiagramResultConfig);
    return null;
  }});},[guideDocumentId,active,libraryOpen,!!learningPractice?.tutorial]);
  useLibraryFileIdentity(launchFile&&!browseOnly&&!learningPractice?'diagram':null,documentId);
  const [saveConflict,setSaveConflict]=useState<string|null>(null),saveConflictRef=useRef<string|null>(null);
  const [deleteTarget,setDeleteTarget]=useState<{id:string;name:string}|null>(null),deleteTargetRef=useRef(deleteTarget);
  const [deleting,setDeleting]=useState(false),deletingRef=useRef(false),deleteCancel=useRef<HTMLButtonElement>(null);
  const diskBinding=useRef<string|undefined>(undefined);
  const diskSnapshot=useRef<DiagramProject|null>(null);
  const diskSource=useRef<Blob|null>(null);
  const [diskSaving,setDiskSaving]=useState(false);
  const [fileSaving,setFileSaving]=useState<DiagramFileSaveProgress|null>(null);
  const fileGeneration=useRef(0),libraryAction=useRef(false);
  const getLibraryThumbnail=useCallback((id:string)=>library.getThumbnailAsync(id),[library]);
  // All project writers update this reference first, including edits made inside a modal.
  const projectRef=useRef(project);
  const exportRefreshTimer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  useEffect(()=>()=>clearTimeout(exportRefreshTimer.current),[]);
  const checkpointProject=useRef(project);
  const importWrite=useRef<Promise<void>|null>(null);
  const manuallySavedProject=useRef<DiagramProject|null>(!recovered.current||libraryIndex.documents.some(entry=>entry.id===recoveredLibraryId.current&&!diagramLibraryIsDraft(entry))?project:null);
  const historyRef=useRef(emptyDiagramHistory()),historyVersion=historyRef.current.version;
  const [selection,setSelection]=useState(emptySelection);
  const [tool,setTool]=useState<DiagramDrawingTool>(initialWork?.tool??'select'),[tab,setTab]=useState<'model'|'drawing'|'step'|'project'>(initialWork?.tab??'drawing');
  const [propertiesOpen,setPropertiesOpen]=useState(initialWork?.propertiesOpen??false);
  const [depthPreview,setDepthPreview]=useState<{stepId:string;pose:DiagramPose;value:DiagramDepth}|null>(null),[depthCameraVisible,setDepthCameraVisible]=useState(false),depthFrame=useRef(0),depthViewport=useRef<{pose:DiagramPose;cameras:ModelViewState['cameras']}|null>(null);
  const previewDepth=useCallback((value:DiagramDepth|null)=>{
    cancelAnimationFrame(depthFrame.current);depthFrame.current=0;
    if(!value){setDepthPreview(null);depthViewport.current=null;return;}
    const p=projectRef.current,s=p.steps.find(s=>s.id===p.activeStepId);if(!s?.pose)return;const pose=s.pose;
    depthFrame.current=requestAnimationFrame(()=>{depthFrame.current=0;const latest=projectRef.current.steps.find(item=>item.id===s.id);if(projectRef.current.activeStepId===s.id&&latest?.pose===pose)setDepthPreview({stepId:s.id,pose,value});});
  },[]);
  const rememberDepthViewport=useCallback((cameras:ModelViewState['cameras'])=>{const p=projectRef.current,pose=p.steps.find(s=>s.id===p.activeStepId)?.pose;if(pose)depthViewport.current={pose,cameras};},[]);
  useEffect(()=>()=>cancelAnimationFrame(depthFrame.current),[]);
  const [basicDialog,setBasicDialog]=useState<{mode:'new'|'edit'|'source';name:string;initial:DiagramBasicSettings;source?:Doc;project:DiagramProject}|null>(null),[basicBusy,setBasicBusy]=useState(false);
  const workspaceElement=useRef<HTMLDivElement>(null),commandBar=useRef<ToolCommandBarHandle>(null);
  const headingElement=useRef<HTMLDivElement>(null);
  const paperViewId=useId();
  const [headingWidth,setHeadingWidth]=useState(0);
  useLayoutEffect(()=>{
    const heading=headingElement.current;
    if(!heading)return;
    const measure=()=>setHeadingWidth(heading.clientWidth);
    const observer=new ResizeObserver(measure);
    measure();
    observer.observe(heading);
    return ()=>observer.disconnect();
  },[libraryOpen]);
  const stepRail=useRef<HTMLElement>(null);
  const [directCommands,setDirectCommands]=useState(readToolCommandInput),[commandActivation,setCommandActivation]=useState(0);
  const commands=useToolCommands('diagram',DIAGRAM_COMMANDS);
  useEffect(()=>{try{saveToolCommandInput(directCommands);}catch{}},[directCommands]);
  useEffect(()=>{const refresh=()=>setDirectCommands(readToolCommandInput());window.addEventListener(TOOL_COMMAND_INPUT_CHANGED,refresh);return()=>window.removeEventListener(TOOL_COMMAND_INPUT_CHANGED,refresh);},[]);
  const [legacyLineDefaults]=useState(readDiagramLineDefaults);
  const lineDefaults=project.basicSettings?.lineDefaults??legacyLineDefaults;
  const symbolStyles=project.basicSettings?.symbolStyles;
  const [globalAdaptiveLines]=useAdaptiveLineStyle();
  const adaptiveLines=project.basicSettings?.adaptiveLines??globalAdaptiveLines;
  const diagramCanvasStyle=useContext(DiagramCanvasStyleContext);
  const [lineStyle,setLineStyle]=useState<DiagramLineStyle>('valley'),[symbol,setSymbol]=useState<DiagramSymbolKind>('fold');
  const [foldAction,setFoldAction]=useState<NonNullable<DiagramLineAnnotation['foldAction']>>('fold');
  const [newFoldAngle,setNewFoldAngle]=useState(180);
  const [spatialCamera,setSpatialCamera]=useState<DiagramSpatialPose['camera']>({...DEFAULT_DIAGRAM_SPATIAL_CAMERA});
  const [orbitMode,setOrbitMode]=useState(false);
  const [fixedViewStep,setFixedViewStep]=useState<string|null>(null);
  const [drawingColor,setDrawingColor]=useState(()=>lineDefaults.valley.color),[drawingWidth,setDrawingWidth]=useState(()=>lineDefaults.valley.width),[drawingPattern,setDrawingPattern]=useState(()=>lineDefaults.valley.strokePattern),[selectedAnnotationIds,setSelectedAnnotationIds]=useState<string[]>(()=>initialWork?.selectedAnnotations.map(item=>item.id)??[]);
  const [selectedLineFaces,setSelectedLineFaces]=useState<DiagramLineFaceSelection>({});
  const [zoomDialog,setZoomDialog]=useState<{stepId:string;generation:number;annotation:DiagramSymbolAnnotation;isNew:boolean;basis:DiagramZoomBounds;bounds:DiagramZoomBounds;initial?:DiagramZoomRegion}|null>(null);
  const [selectedCalloutId,setSelectedCalloutId]=useState<string|null>(null),[calloutDialog,setCalloutDialog]=useState<{type:'paper'|'cp';editId?:string;sourcePoint?:Point}|null>(null);
  // Saved crease/default layer ranges are material settings, not a current UI
  // selection. Only an explicit layer-editing action may display that scope.
  const [layerScopeEditing,setLayerScopeEditing]=useState(false);
  const [sinkStep,setSinkStep]=useState<{id:string;creases?:SinkCrease[]}|null>(null);
  const [preDraw,setPreDraw]=useState(false);
  const [preDrawLine,setPreDrawLine]=useState<DiagramLineAnnotation|null>(null);
  const [preDrawSelected,setPreDrawSelected]=useState<number[]>([]);
  const [preDrawFaces,setPreDrawFaces]=useState<number[]>([]);
  const [preDrawPending,setPreDrawPending]=useState(false);
  const preDrawTask=useRef<{cancel():void}|null>(null);
  function clearPreDraw(){preDrawTask.current?.cancel();preDrawTask.current=null;setPreDrawLine(null);setPreDrawFaces([]);setPreDrawSelected([]);setPreDrawPending(false);}

  const [scopeCard,setScopeCard]=useState<string|null>(null);
  const [fixedHighlightShown,setFixedHighlightShown]=useState(false);
  const showFixedHighlight=fixedHighlightShown||tool==='fixed';
  const [drawerClosed,setToolsCollapsed]=useDiagramDrawer('tools',headingWidth,learningPractice?{initial:initialWork?.toolsCollapsed}:undefined),[toolsWidth,setToolsWidth]=useState(252);
  const [practiceView,setPracticeView]=useState(initialWork?.viewportId??learningPractice?.tutorial?.viewportId);
  const toolsCollapsed=drawerClosed&&!(learningPractice?.tutorial&&practiceView==='diagram-line-tool');
  const [cpCollapsed,setCPCollapsed]=useDiagramDrawer('cp',headingWidth,learningPractice?{initial:initialWork?.cpCollapsed}:undefined);
  const [cpWidth,setCPWidth]=useState(280),[overview,setOverview]=useState(initialWork?.overview??false),[showSymbolBaseline,setShowSymbolBaseline]=useState(false);
  const [editorCPTarget,setEditorCPTarget]=useState<{owner:DiagramProject;stateId:string;label:string}|null>(null);
  const [editCP,setEditCP]=useState<string|null>(()=>{
    const view=initialWork?(initialWork.editCP?'main-'+initialWork.editCP:undefined):learningPractice?.tutorial?.viewportId;
    if(view!=='main-before'&&view!=='main-after')return null;
    const s=project.steps.find(row=>row.id===project.activeStepId)??project.steps[0];
    return view==='main-before'?s.beforeId:s.afterId;
  }),[confirmReplace,setConfirmReplace]=useState<DiagramProject|File|null>(null);
  const [fileOpening,setFileOpening]=useState<DiagramFileOpenState|null>(null);
  const fileImportTask=useRef<ReturnType<typeof startDiagramProjectImport>|null>(null);
  const libraryReadRequest=useRef<{cancelled:boolean;task?:ReturnType<typeof startDiagramProjectImport>}|null>(null);
  const replacementLog=useRef<{action:'diagram.open'|'diagram.new';fileName?:string;bytes?:number}>({action:'diagram.open'});
  const [renameOpen,setRenameOpen]=useState(false);
  const [stepAnimation,setStepAnimation]=useState<{stepId:string;revision:string;title:string;source:DiagramProject;afterFigures?:DiagramProject;watch?:{report:NonNullable<ReturnType<typeof learnerOperation>>;step:number;complete:boolean}}|null>(null);
  const [insertTarget,setInsertTarget]=useState<string|null>(null);
  const [branchInsert,setBranchInsert]=useState<{stepId:string;generation:number;position:'before'|'after'}|null>(null);
  const [discardInsertion,setDiscardInsertion]=useState<DiagramProject['insertion']>();
  const [insertionFailure,setInsertionFailure]=useState<{owner:DiagramProject['insertion'];text:string}|null>(null);
  const [figureEditor,setFigureEditor]=useState<{ownerId:string;generation:number;figure:DiagramProject;existing:boolean}|null>(null);
  const processImageInput=useRef<HTMLInputElement>(null),processImageTarget=useRef<{stepId:string;generation:number}|null>(null);
  const [selectedImageId,setSelectedImageId]=useState<string|null>(null),[imageFitToken,setImageFitToken]=useState(0),[imageBusy,setImageBusy]=useState(false);
  const [captureTarget,setCaptureTarget]=useState<{stepId:string;generation:number;figureOnly:boolean}|null>(null);
  const [seamTarget,setSeamTarget]=useState<{generation:number;step:DiagramProject['steps'][number];before:DiagramCPState;after:DiagramCPState}|null>(null);
  const imageInput=useRef<HTMLInputElement>(null),imageImportAbort=useRef<AbortController|null>(null),receivedImages=useRef(new Set<string>());
  const [fullAnimation,setFullAnimation]=useState<DiagramProject|null>(null);
  const projectGeneration=fileGeneration.current;
  useEffect(()=>{
    // Debounce edits, not every keystroke/drag frame. Do not run beside a
    // library write holding another full document heap. Explicit saving owns
    // its snapshot until the atomic write finishes, even if editing continues.
    if(diskSaving)return;
    filePreparation.invalidate(project);
    if(fileOpening||libraryOpen)return;
    let cancelled=false;
    const timer=setTimeout(()=>{void (async()=>{
      await importWrite.current?.catch(()=>{});await library.waitForPendingSaves();
      if(!cancelled&&projectRef.current===project)await filePreparation.prepare(project);
    })().catch(()=>{/* Explicit save retries and reports the real error. */});},1000);
    return()=>{cancelled=true;clearTimeout(timer);};
  },[project,fileOpening,libraryOpen,diskSaving,filePreparation,library]);
  type SymbolPens=Partial<Record<DiagramSymbolKind,Pick<DiagramSymbolStyle,'color'|'width'>>>;
  const [draftSymbolPens,setDraftSymbolPens]=useState<{generation:number;pens:SymbolPens}>();
  const symbolPens=draftSymbolPens?.generation===projectGeneration?draftSymbolPens.pens:undefined;
  const newSymbolPen={...DEFAULT_DIAGRAM_SYMBOL_PEN,...symbolStyles?.[symbol],...symbolPens?.[symbol]};
  function changeSymbolPen(patch:Pick<DiagramSymbolStyle,'color'|'width'>){
    setDraftSymbolPens(previous=>{const pens=previous?.generation===projectGeneration?previous.pens:{};return {generation:projectGeneration,pens:{...pens,[symbol]:{...pens[symbol],...patch}}};});
  }
  const discardingInsertion=!!project.insertion&&discardInsertion===project.insertion;
  const drawingDialogOpen=!!stepAnimation||!!fullAnimation||!!insertTarget||!!branchInsert||!!figureEditor||discardingInsertion;
  useEffect(()=>{
    if(discardInsertion&&(!active||libraryOpen||discardInsertion!==project.insertion))setDiscardInsertion(undefined);
    if(insertionFailure&&insertionFailure.owner!==project.insertion)setInsertionFailure(null);
  },[active,libraryOpen,project.insertion,discardInsertion,insertionFailure]);
  useEffect(()=>{
    if(!active||libraryOpen||insertTarget&&insertTarget!==project.activeStepId)setInsertTarget(null);
    if(branchInsert&&(!active||libraryOpen||branchInsert.stepId!==project.activeStepId||branchInsert.generation!==projectGeneration))setBranchInsert(null);
    if(!active||libraryOpen||figureEditor&&(figureEditor.ownerId!==project.activeStepId||figureEditor.generation!==fileGeneration.current))setFigureEditor(null);
  },[active,libraryOpen,project.activeStepId,projectGeneration,insertTarget,branchInsert,figureEditor]);
  const closeFullAnimation=useCallback(()=>setFullAnimation(null),[]);
  useEffect(()=>{if(!active||libraryOpen||fullAnimation&&fullAnimation!==project)setFullAnimation(null);},[active,libraryOpen,project,fullAnimation]);
  const closeStepAnimation=useCallback(()=>setStepAnimation(null),[]);
  useLayoutEffect(()=>{
    const guard=diagramGuard(guideDocumentId);
    if(!guard?.animation||!stepAnimation?.watch)return;
    guard.modal=true;return ()=>{guard.modal=false;};
  },[guideDocumentId,stepAnimation]);
  // Figure insertion edits the document while the animation still plays its original CP pair.
  const animationOwner=stepAnimation?.afterFigures??stepAnimation?.source;
  useEffect(()=>{if(!active||libraryOpen||animationOwner!==project)setStepAnimation(null);},[active,libraryOpen,project,animationOwner]);
  const [storageMessage,setStorageMessage]=useState(recovered.current?'已恢复本地草稿':'独立工程已建立'),[localMessage,setLocalMessage]=useState(recoveryError.current);
  const [busy,setBusy]=useState<{stepId:string;stateId:string;kind:'fold'|'layers'|'camera'|'join'}|null>(null),[computeMessage,setComputeMessage]=useState('');
  // Failed candidate geometry is temporary evidence, never a saved step pose.
  const [spatialFailure,setSpatialFailure]=useState<{step:DiagramProject['steps'][number];states:DiagramProject['states'];generation:number;diagnostic:DiagramSpatialDiagnostic}|null>(null);
  const [diagnosticOpen,setDiagnosticOpen]=useState(false);
  const currentDiagnostic=spatialFailure&&spatialFailure.generation===fileGeneration.current&&spatialFailure.states===project.states&&spatialFailure.step===project.steps.find(item=>item.id===project.activeStepId)?spatialFailure.diagnostic:undefined;
  useEffect(()=>{
    if(!active||libraryOpen||spatialFailure&&!currentDiagnostic){setSpatialFailure(null);setDiagnosticOpen(false);}
  },[active,libraryOpen,currentDiagnostic,spatialFailure]);
  const recordedComputation=useRef<{request:number;end:(outcome:'failed'|'cancelled')=>void}|undefined>(undefined);
  const task=useRef<{cancel():void}|null>(null),ticket=useRef(0),mounted=useRef(true);
  const analysedLayers=useRef(new Map<string,{layers?:FlatFoldResult['layers'];error?:string;failure?:DiagramLayerFailure}>()),consumedLayerRetry=useRef(0);
  const stopLayerAnalysis=useRef<(()=>void)|null>(null);
  const [layerRetry,setLayerRetry]=useState<{key:string;revision:number}|null>(null);
  const [layerAnalysis,setLayerAnalysis]=useState<{key:string;running:boolean;error?:string;failure?:DiagramLayerFailure}|null>(null);
  const [foldFailure,setFoldFailure]=useState<{id:string;before:DiagramCPState;after:DiagramCPState;pose?:DiagramPose|null;message:string;inherited:boolean}|null>(null);
  const [thumbnailLayerErrors,setThumbnailLayerErrors]=useState(new Map<string,{key:string;message:string}>());
  const [thumbnailVisibility,setThumbnailVisibility]=useState(()=>({rail:new Set<string>(),overview:new Set<string>()}));
  const onThumbnailVisibility=useCallback((id:string,visible:boolean,surface:'rail'|'overview')=>{
    setThumbnailVisibility(previous=>{
      if(previous[surface].has(id)===visible)return previous;
      const next=new Set(previous[surface]);if(visible)next.add(id);else next.delete(id);
      return {...previous,[surface]:next};
    });
  },[]);
  const svgPreparation=useRef<ReturnType<typeof startDiagramLayerDisplayPreparation>|null>(null),svgSaveController=useRef<AbortController|null>(null),[svgExporting,setSVGExporting]=useState(false);
  const backupSaveLock=useRef(false),[backupSaving,setBackupSaving]=useState(false);
  const [layerChoice,setLayerChoice]=useState<{key:string;face:number;direction:'up'|'down'|'top'|'bottom'|'relative';error?:string;feedback?:string}|null>(null);
  const layerFields:LayerFieldMemory=useRef((initialWork as Checkpoint|undefined)?.practiceControls?.layerFields??null);
  const [layerOrderEditing,setLayerOrderEditing]=useState(false),[layerOrderFace,setLayerOrderFace]=useState<number|undefined>();
  const pendingNext=useRef<({stepId:string;stateId:string;history:boolean;finish?:(success:boolean)=>void}&DiagramNextInheritance)|null>(null);
  const openInput=useRef<HTMLInputElement>(null),cpInput=useRef<HTMLInputElement>(null),importTarget=useRef<{stateId:string;project:DiagramProject}|null>(null);
  const activeRef=useRef(active);activeRef.current=active;
  const propertyScroll=useRef<HTMLDivElement>(null);
  const step=project.steps.find(s=>s.id===project.activeStepId)??project.steps[0],stepIndex=project.steps.findIndex(s=>s.id===step.id);
  const before=project.states.find(s=>s.id===step.beforeId)!,after=project.states.find(s=>s.id===step.afterId)!,pose=step.pose;
  const seamOpen=!!seamTarget&&active&&!libraryOpen&&seamTarget.generation===projectGeneration&&
    seamTarget.step===step&&seamTarget.before===before&&seamTarget.after===after;
  const seamFixed=step.foldLink?.enabled?step.foldLink.fixed:undefined;
  const seamPreviousPose=useMemo(()=>{
    if(!seamOpen)return;
    return [pose,step.paperStates?.spatial,step.paperStates?.flat].find(p=>p?.sourceStateId===before.id&&
      p.sourceRevision===before.revision&&(p.sourceDoc===before.doc||JSON.stringify(p.sourceDoc)===JSON.stringify(before.doc)))??undefined;
  },[seamOpen,pose,step.paperStates,before]);
  useEffect(()=>{if(!seamOpen)setSeamTarget(null);},[seamOpen]);
  const junctionsEnabled=useJunctionWarningsEnabled();
  const junctionScope=fileGeneration.current+':'+step.id+':';
  const spatialStructure=!!(pose?.spatial||step.paperStates?.spatial||step.simulationSurface);
  const beforeWarnings=useEditedJunctions(before.doc,junctionScope+before.id,spatialStructure,before.revision);
  const afterWarnings=useEditedJunctions(after.doc,junctionScope+after.id,spatialStructure,after.revision,before.doc);
  const images=step.images??[],paperVisible=step.paperVisible!==false;
  // Export settings change the printed page, while these references describe the drawing itself.
  const drawingProject=useMemo<DiagramProject>(()=>({
    format:project.format,version:project.version,name:project.name,activeStepId:project.activeStepId,
    steps:project.steps,states:project.states,basicSettings:project.basicSettings,branchSteps:project.branchSteps,branchOrder:project.branchOrder,branchLabels:project.branchLabels,
  }),[projectGeneration,project.format,project.version,project.name,project.activeStepId,project.steps,project.states,project.basicSettings,project.branchSteps,project.branchOrder,project.branchLabels]);
  const inkViewport=useRef<(DiagramPDFInkReference&{generation:number})|null>(null);
  const reportInkViewport=useCallback((value:Omit<DiagramPDFInkReference,'stepId'>)=>{
    inkViewport.current={...value,stepId:step.id,generation:projectGeneration};
  },[step.id,projectGeneration]);
  const exportDrawingProject=useMemo(()=>{
    if(!pdfOpen)return drawingProject;
    const view=inkViewport.current;
    if(view?.generation===projectGeneration&&view.stepId===drawingProject.activeStepId)
      return withDiagramPDFInkReference(drawingProject,view);
    // The central CP occupies the drawing viewport when it is shown instead
    // of the model. Reconstruct the active step against that measured size,
    // never against a previous step's camera scale.
    const surface=workspaceElement.current?.querySelector<HTMLElement>('.diagram-model-surface:not([hidden]),.diagram-cp-workspace');
    const width=surface?.clientWidth||view?.width,height=surface?.clientHeight||view?.height;
    return width&&height?withDiagramPDFInkReference(drawingProject,{width,height,stepId:'',units:0}):drawingProject;
  },[pdfOpen,drawingProject,projectGeneration]);
  const numbering=useMemo(()=>diagramBranchNumbering(drawingProject),[drawingProject]);
  const stepNumber=numbering.stepLabels.get(step.id)!;
  const insertionTargetLabel=useMemo(()=>{
    const session=project.insertion;
    if(!session)return '';
    const target=session.original.steps.find(candidate=>candidate.id===session.targetStepId)??session.original.branchSteps?.find(entry=>entry.step.id===session.targetStepId)?.step;
    const label=diagramBranchNumbering(session.original).stepLabels.get(session.targetStepId);
    return '原第 '+label+' 步'+(target?.title?'「'+target.title+'」':'');
  },[project.insertion]);
  const beforeLabel=numbering.cpLabels.get(before.id)!,afterLabel=numbering.cpLabels.get(after.id)!;
  const thumbnailLayers=useMemo(()=>new Map(active&&!libraryOpen?drawingProject.steps.filter(item=>item.id===step.id||thumbnailVisibility.rail.has(item.id)||overview&&thumbnailVisibility.overview.has(item.id)).map(item=>[item.id,diagramLayerDisplayState(drawingProject,item.id)]):[]),[drawingProject,step.id,active,libraryOpen,overview,thumbnailVisibility]);

  useLayoutEffect(()=>{
    if(!active||libraryOpen)return;
    const rail=stepRail.current,card=rail?.querySelector<HTMLElement>('[aria-current="step"]');
    if(!rail||!card)return;
    const reveal=()=>{
      const viewport=rail.getBoundingClientRect(),selected=card.getBoundingClientRect();
      if(!rail.clientHeight||!selected.height)return;
      const top=viewport.top+rail.clientTop+8,bottom=viewport.top+rail.clientTop+rail.clientHeight-8;
      if(selected.top<top)rail.scrollTop+=selected.top-top;
      else if(selected.bottom>bottom)rail.scrollTop+=selected.bottom-bottom;
    };
    reveal();
    const observer=new ResizeObserver(reveal);observer.observe(rail);observer.observe(card);
    return()=>observer.disconnect();
  },[step.id,stepIndex,project.steps.length,projectGeneration,active,libraryOpen]);
  function thumbnailPreparation(id:string,checkHidden=false):{pending:boolean;message?:string}|undefined{
    const state=thumbnailLayers.get(id)??(checkHidden?diagramLayerDisplayState(drawingProject,id):undefined);if(!state||state.status==='ready')return;
    const error=thumbnailLayerErrors.get(id);
    return error?.key===state.key?{pending:false,message:error.message+' 点击此步骤可重新分析。'}:{pending:state.status==='pending',message:state.message};
  }
  const thumbnailZooms=useMemo(()=>diagramStepZooms(project),[project.steps,project.states]);
  const thumbnailCache=useMemo(()=>{const cache=new DiagramThumbnailCache();cache.hydrate(project.thumbnails);return cache;},[projectGeneration]);
  useEffect(()=>()=>thumbnailCache.clear(),[thumbnailCache]);
  useEffect(()=>thumbnailCache.prune(diagramThumbnailStepIds(project)),[thumbnailCache,project.steps,project.branchSteps]);
  const pdfOptions=useMemo(()=>({...defaultDiagramPDFOptions(project),...project.exportSettings?.pdf}),
    [project.exportSettings?.pdf,projectGeneration,project.name,project.steps.length,Boolean(project.branchSteps?.length),project.states[0]?.doc.paper.width,project.states[0]?.doc.paper.height]);
  const changeExportSettings=(patch:DiagramExportSettings)=>{
    if(fileGeneration.current!==projectGeneration)return;
    const current=projectRef.current,previous=current.exportSettings;
    const settings={...previous,...patch};
    if(patch.pdf)settings.pdf={...previous?.pdf,...patch.pdf};
    // Saving and exporting see this value immediately. Let the covered editor and its
    // draft/thumbnail subscriptions catch up after a burst of input.
    projectRef.current={...current,exportSettings:settings};
    clearTimeout(exportRefreshTimer.current);
    exportRefreshTimer.current=setTimeout(()=>{
      exportRefreshTimer.current=undefined;
      if(fileGeneration.current===projectGeneration)setProject(projectRef.current);
    },180);
  };
  function closePDFExport(){
    clearTimeout(exportRefreshTimer.current);
    exportRefreshTimer.current=undefined;
    setProject(projectRef.current);
    setPDFOpen(false);
  }
  // Apply the final page settings to the step rail when it becomes visible again.
  const lastRailOptions=useRef(pdfOptions);
  useLayoutEffect(()=>{if(!pdfOpen)lastRailOptions.current=pdfOptions;},[pdfOptions,pdfOpen]);
  const railOptions=pdfOpen?lastRailOptions.current:pdfOptions;
  const thumbnailImageSizes=useMemo(()=>{
    try{return diagramThumbnailSizes(drawingProject,railOptions);}
    catch{return diagramThumbnailSizes(drawingProject,{...defaultDiagramPDFOptions(drawingProject),title:drawingProject.name.slice(0,120)});}
  },[step.id,overview,active,libraryOpen,projectGeneration,railOptions,project.steps.length]);
  const thumbnailLayerCandidate=project.steps.find(item=>{
    const size=thumbnailImageSizes.get(item.id);
    if(size&&thumbnailCache.canRestore({step:item,states:project.states,lineDefaults,symbolStyles,paperPatterns:project.basicSettings?.paperPatterns,adaptiveLines,zoom:thumbnailZooms.get(item.id)?.region,size}))return false;
    const state=thumbnailLayers.get(item.id);
    return item.id!==step.id&&state?.status==='pending'&&!!state.key&&thumbnailLayerErrors.get(item.id)?.key!==state.key;
  });
  const thumbnailLayerCandidateId=thumbnailLayerCandidate?.id,thumbnailLayerCandidateKey=thumbnailLayerCandidateId?thumbnailLayers.get(thumbnailLayerCandidateId)?.key:null;
  const thumbnailEditingId=active&&!libraryOpen&&!overview&&!pdfOpen?step.id:null;
  const thumbnailEditingSession=useMemo(()=>({}),[thumbnailEditingId,projectGeneration,symbolStyles]);
  const previousThumbnailEdit=useRef<{id:string;session:object;cache:DiagramThumbnailCache}|null>(null);
  useLayoutEffect(()=>{
    const previous=previousThumbnailEdit.current;
    if(previous&&(previous.id!==thumbnailEditingId||previous.session!==thumbnailEditingSession||previous.cache!==thumbnailCache)&&previous.cache===thumbnailCache){
      const item=project.steps.find(value=>value.id===previous.id),size=thumbnailImageSizes.get(previous.id);
      // Flush the step being left even if its card is currently offscreen.
      if(item&&size)thumbnailCache.request(item.id,{step:item,states:project.states,lineDefaults,symbolStyles,paperPatterns:project.basicSettings?.paperPatterns,adaptiveLines,zoom:thumbnailZooms.get(item.id)?.region,size,preparation:thumbnailPreparation(item.id,true)});
    }
    previousThumbnailEdit.current=thumbnailEditingId?{id:thumbnailEditingId,session:thumbnailEditingSession,cache:thumbnailCache}:null;
  });
  const effectiveZoom=thumbnailZooms.get(step.id)??null;
  const zoomIssue=useMemo(()=>diagramStepZoomIssue(drawingProject,step.id),[drawingProject,step.id]);
  const paperZoomBounds=useMemo(()=>diagramZoomPaperBounds(pose,images,paperVisible,before.doc.paper,step.simulationSurface),[pose,images,paperVisible,before.doc.paper,step.simulationSurface]);
  const centralCP=editCP===before.id?before:editCP===after.id?after:null;
  const centralCPAccess=centralCP?getDiagramCPEditAccess(project,step.id,centralCP.id):null;
  useEffect(()=>{if(editCP&&!centralCP)setEditCP(null);},[editCP,centralCP]);
  const annotations=useMemo(()=>resolveDiagramPaperBindings(pose,step.annotations??[],symbolStyles),[pose,step.annotations,symbolStyles]);
  const selectedAnnotations=annotations.filter(a=>selectedAnnotationIds.includes(a.id)&&(paperVisible||isDiagramImageAnnotationVisible(a))).map(a=>a.kind==='line'?selectedDiagramLineRange(a,selectedLineFaces):a),selectedAnnotation=selectedAnnotations.length===1?selectedAnnotations[0]:undefined;
  const firstSelected=selectedAnnotations[0];
  const selectedPen=firstSelected?.kind==='symbol'?resolveDiagramSymbolStyle(firstSelected,symbolStyles):firstSelected??(tool==='symbol'?newSymbolPen:undefined);
  const selectedLines=selectedAnnotations.filter((a):a is DiagramLineAnnotation=>a.kind==='line');
  const selectedZoomSymbol=selectedAnnotation?.kind==='symbol'&&selectedAnnotation.symbol==='zoom'?selectedAnnotation:null;
  const selectedReturnSymbol=selectedAnnotation?.kind==='symbol'&&selectedAnnotation.symbol==='return'?selectedAnnotation:null;
  const hasReturnInstruction=annotations.some(annotation=>annotation.kind==='symbol'&&annotation.symbol==='return'&&!!annotation.returnStepId);
  const returnTargetHint=project.insertion&&step.id===project.steps.at(-1)?.id
    ?'点“完成并接回”会恢复目标步骤的 CP，再核对插入起点。期间新增的折痕会保留为已有折痕。'
    :'点“下一步”会恢复目标步骤的聚合状态，期间新增的折痕会保留为已有折痕。';
  const returnTargetReadiness=useRef(new WeakMap<object,boolean>());
  function returnTargetReady(candidate:typeof project.steps[number]):boolean {
    const cached=returnTargetReadiness.current.get(candidate);if(cached!==undefined)return cached;
    const ready=diagramReturnAggregationPose(candidate)?.result.geometry.status==='ready';
    returnTargetReadiness.current.set(candidate,ready);return ready;
  }
  const selectedZoomRegion=selectedZoomSymbol?.zoomArea?tryMapDiagramZoomArea(selectedZoomSymbol.zoomArea,paperZoomBounds):null;
  const selectedTearWindow=selectedAnnotation?.kind==='symbol'&&selectedAnnotation.symbol==='tearWindow'?selectedAnnotation:null;
  const selectedExisting=selectedAnnotations.filter(isExistingCrease),selectedFoldLines=selectedLines.filter(a=>a.style==='valley'||a.style==='mountain');
  const selectedSourceFoldLines=annotations.filter((a):a is DiagramLineAnnotation=>a.kind==='line'&&(a.style==='valley'||a.style==='mountain')&&selectedAnnotationIds.includes(a.id));
  const canvasSettings=useMemo(()=>step.canvas??defaultDiagramCanvas(before.doc.paper.width),[step.canvas,before.doc.paper.width]);
  const canvasGrid=useMemo(()=>diagramPaperGrid(canvasSettings,pose?.sourceDoc??before.doc),[canvasSettings,pose?.sourceDoc,before.doc]);
  const [rotateCopyAngle,setRotateCopyAngle]=useState<string|null>(null);
  const [transformAngle,setTransformAngle]=useState(45),[transformScale,setTransformScale]=useState(1.25);
  const [precision,setPrecision]=useState<DiagramPrecisionSettings>({ratioA:1,ratioB:1,expression:'√2-1'});
  const selectedSymbolDefinition=selectedAnnotation?.kind==='symbol'?SYMBOL_CATALOG.find(item=>item.kind===selectedAnnotation.symbol):null;
  const selectedSymbolGeometry=selectedAnnotation?.kind==='symbol'?resolveDiagramSymbolGeometry(selectedAnnotation,symbolStyles):null;
  const selectedSymbolParameters=selectedSymbolGeometry?getSymbolParameters(selectedSymbolGeometry):null;
  const selectedIsCad=selectedAnnotation?.kind==='symbol'&&(selectedAnnotation.cadProperties!==undefined||!!selectedSymbolDefinition?.sourceOnly);
  const selectedCadDefinition=selectedAnnotation?.kind==='symbol'&&selectedIsCad?getDiagramCadSymbol(selectedAnnotation.symbol):undefined;
  const selectedSymbolBase=selectedSymbolGeometry?diagramSymbolAnchor(selectedSymbolGeometry):null;
  const nativeBaseline=selectedSymbolGeometry?symbolNativeBaseline(selectedSymbolGeometry):null;
  const selectedSymbolBaseline=nativeBaseline?{length:Math.hypot(nativeBaseline.end[0]-nativeBaseline.start[0],nativeBaseline.end[1]-nativeBaseline.start[1]),angle:Math.atan2(nativeBaseline.end[1]-nativeBaseline.start[1],nativeBaseline.end[0]-nativeBaseline.start[0])*180/Math.PI,rooted:nativeBaseline.rooted}:null;
  const [draftSymbolText,setDraftSymbolText]=useState('');
  useEffect(()=>{setDraftSymbolText(selectedAnnotation?.kind==='symbol'?selectedAnnotation.text??'':'');},[selectedAnnotation?.id,selectedAnnotation?.kind==='symbol'?selectedAnnotation.text:undefined]);
  const graph=useMemo(()=>pose?.paperDeformation?.nodes.length?diagramIllustrationMesh(pose).graph:sourceGraph(pose),[pose?.sourceStateId,pose?.sourceRevision,pose?.sourceDoc,pose?.paperDeformation]);
  const originState=pose?project.states.find(s=>s.id===pose.sourceStateId):null,originLabel=originState?numbering.cpLabels.get(originState.id):'未知 CP';
  const otherSource=!!pose&&pose.sourceStateId!==before.id&&pose.sourceStateId!==after.id;
  const stale=!!pose&&originState?.revision!==pose.sourceRevision;
  const layerAnalysisKey=useMemo(()=>diagramLayerAnalysisKey(project,step.id),[step.id,pose,project.states]);
  const layerAnalysisUnavailableReason=useMemo(()=>pose?diagramPaperLayerAnalysisReason(pose):undefined,[pose]);
  const layerAnalysing=!!layerAnalysisKey&&layerAnalysis?.key===layerAnalysisKey&&layerAnalysis.running;
  const layerAnalysisError=layerAnalysis?.key===layerAnalysisKey?layerAnalysis.error:undefined;
  useEffect(()=>{if(!restoringWork){setLayerOrderEditing(false);setLayerOrderFace(undefined);}setLayerChoice(null);},[step.id,pose?.sourceStateId,pose?.sourceRevision,pose?.result.geometry]);
  const [draftTitle,setDraftTitle]=useState(step.title),[draftDescription,setDraftDescription]=useState(step.description),[draftName,setDraftName]=useState(project.name);
  const pendingCaptions=useRef<PendingDiagramCaptions|null>(null);
  useEffect(()=>{setDraftTitle(step.title);setDraftDescription(step.description);setDraftName(project.name);},[step.id,step.title,step.description,project.name]);
  useEffect(()=>{if(propertyScroll.current)propertyScroll.current.scrollTop=0;},[tab]);
  const simulationSurface=step.simulationSurface;
  const currentView=useMemo(()=>pose?poseView(pose):{...defaultModelView(),...(simulationSurface?{colors:simulationSurface.colors}:{})},[pose,simulationSurface]);
  const seamAppearance=useMemo(()=>seamOpen?{
    view:currentView,lineDefaults,adaptiveLines,patterns:project.basicSettings?.paperPatterns??readPaperPatterns((pose?.sourceDoc??before.doc).metadata?.paperPatterns),
    materialPose:pose?.sourceStateId===after.id&&pose.sourceRevision===after.revision?pose:seamPreviousPose,
    paper:getPaperBounds(after.doc),camera:pose?.spatial?.camera,drawingRotation:canvasSettings.drawingRotation,
  }:undefined,[seamOpen,currentView,lineDefaults,adaptiveLines,project.basicSettings?.paperPatterns,pose,seamPreviousPose,before.doc,after,canvasSettings.drawingRotation]);
  useEffect(()=>{setSpatialCamera({...pose?.spatial?.camera??DEFAULT_DIAGRAM_SPATIAL_CAMERA});},[step.id,pose?.spatial?.camera]);
  useEffect(()=>{setOrbitMode(false);},[step.id]);
  const paperPresentation=useMemo(()=>pose?diagramPresentation(pose):null,[pose]);
  const localSurfaceEnabled=!!pose&&!currentView.xray&&!paperPresentation?.manual&&!annotations.some(annotation=>annotation.kind==='symbol'&&annotation.symbol==='tearWindow'&&annotation.cutawayFaces?.length);
  const paperLocalSurface=useMemo(()=>pose&&localSurfaceEnabled?diagramLocalSurface(pose,currentView.side):null,[pose,localSurfaceEnabled,currentView.side]);
  const localSurfaceIssue=pose&&localSurfaceEnabled?diagramLocalSurfaceIssue(pose,currentView.side):undefined;
  const foldError=foldFailure?.id===step.id&&foldFailure.before===before&&foldFailure.after===after&&foldFailure.pose===pose?foldFailure:null;
  useEffect(()=>{if(foldFailure&&!foldError)setFoldFailure(null);},[foldFailure,foldError]);
  const changedSources=useMemo(()=>changedDiagramSources(project),[project.steps,project.states]);
  const laterSources=useMemo(()=>{
    if(!changedSources.length)return [];
    const changed=new Set(changedSources);
    return project.steps.slice(stepIndex+1).filter(candidate=>changed.has(candidate.id));
  },[changedSources,project.steps,stepIndex]);
  const workflowAdvice=diagramWorkflowAdvice({result:pose?.result,stale,running:layerAnalysing,
    error:layerAnalysisError,failure:layerAnalysis?.key===layerAnalysisKey?layerAnalysis.failure:undefined,
    surfaceIssue:localSurfaceIssue,geometryFailure:foldError?.message,laterCount:laterSources.length});
  const paperLayerStatus=!pose?'':paperPresentation?.manual?'绘图遮挡顺序':pose.result.layers.status==='solved'
    ?paperPresentation?.hasOrder?'层序已确认':paperLocalSurface?'局部层序已确认 · 分区显示':'局部层序已确认'
    :'层序未确认';
  const paperDisplayStatus=paperLayerStatus+(pose&&!paperPresentation?.solid&&!paperLocalSurface?(currentView.xray?' · 透视':' · 透明预览'):'');
  const foldLink=step.foldLink??defaultDiagramFoldLink();
  const paperPulled=useMemo(()=>step.paperVisible!==false&&isDiagramPaperPulled(step),[step]);
  const preloadOrbit=!!(active&&!libraryOpen&&!overview&&!centralCP&&step.paperVisible!==false&&pose?.spatial&&!paperPulled&&!stale);
  const orbitHistory=useMemo(()=>{
    if(!preloadOrbit||!pose)return [];
    const history=project.steps.slice(0,stepIndex).flatMap(item=>item.paperStates?.spatial?[item.paperStates.spatial]:item.paperStates?.flat?[item.paperStates.flat]:item.pose?[item.pose]:[]);
    history.push(pose);return history;
  },[preloadOrbit,project.steps,stepIndex,pose]);
  useEffect(()=>{if(!active||libraryOpen||overview||centralCP||step.paperVisible===false||(!pose?.spatial&&!simulationSurface)||paperPulled||stale||pdfOpen||editCP||confirmReplace||fileOpening||drawingDialogOpen||captureTarget||calloutDialog||zoomDialog)setOrbitMode(false);},[active,libraryOpen,overview,centralCP,step.paperVisible,!!pose?.spatial,!!simulationSurface,paperPulled,stale,pdfOpen,editCP,confirmReplace,fileOpening,drawingDialogOpen,captureTarget,calloutDialog,zoomDialog]);
  const legacyPaperFaces=useMemo(()=>{
    if(!pose||pose.result.geometry.graph?.zhezhi_flatCreases==='marks'||!pose.sourceDoc.segments.some(s=>s.assignment==='F'))return false;
    try{return JSON.stringify(buildDiagramFold(pose.sourceDoc).graph.faces_vertices)!==JSON.stringify(pose.result.geometry.faces);}catch{return false;}
  },[pose]);
  const [cpHovered,setCPHovered]=useState<{stateId:string;hit:DiagramCPHit;fromScope?:boolean}|null>(null);
  type PaperHover={kind:'drawing';point:Point;clearance?:number;report?:ReturnType<typeof learnerPaperHover>}|{kind:'cp';point?:Point}|{kind:'layer';face:number};
  const [paperHover,setPaperHover]=useState<PaperHover|null>(null);
  const hoverFrame=useRef<number|null>(null),pendingPaperHover=useRef<PaperHover|null>(null);
  const showPaperLayerHover=!['line','polyline','parallel','perpendicular','bisector','trim','mirror-copy'].includes(tool);
  const queuePaperHover=useCallback((value:PaperHover|null)=>{
    pendingPaperHover.current=value;
    if(hoverFrame.current===null)hoverFrame.current=requestAnimationFrame(()=>{hoverFrame.current=null;setPaperHover(pendingPaperHover.current);});
  },[]);
  useEffect(()=>()=>{if(hoverFrame.current!==null)cancelAnimationFrame(hoverFrame.current);},[]);
  useEffect(()=>{queuePaperHover(null);},[step.id,pose?.result,pose?.paperDeformation,pose?.view?.side,pose?.view?.rotation,active,centralCP,overview,paperVisible,showPaperLayerHover]);
  const localLayerModel=useMemo(()=>{
    if(!pose||stale||!paperVisible)return null;
    try{return prepareDiagramLocalLayerProbe(pose);}catch{return null;}
  },[pose?.result,pose?.sourceDoc,pose?.paperDeformation,pose?.view?.side,pose?.view?.rotation,pose?.view?.projectionCenter,pose?.hiddenFaces,stale,paperVisible]);
  const [cpSelected,setCPSelected]=useState<{stateId:string;hit:DiagramCPHit;point?:Point;edge?:DiagramCPEdgeGeometry;fromDetached?:boolean;fromDrawing?:boolean}|null>(null);
  const selectedCPEdge=useMemo(()=>{
    if(cpSelected?.hit.kind!=='edge')return null;
    const state=project.states.find(item=>item.id===cpSelected.stateId);
    try{return state?diagramCPEdgeSegment(state,cpSelected.hit.index):null;}catch{return null;}
  },[cpSelected,project.states]);
  const selectedCPEdgeProperties=useMemo(()=>{
    if(cpSelected?.hit.kind!=='edge')return null;
    try{return diagramCPEdgeProperties(project,step.id,cpSelected.stateId,cpSelected.hit.index);}catch{return null;}
  },[cpSelected,project,step.id]);
  const selectedCPEdgeAngle=useMemo(()=>{
    if(cpSelected?.hit.kind!=='edge')return 'mixed' as const;
    try{return diagramCPEdgeFoldAngle(project,step.id,cpSelected.stateId,cpSelected.hit.index);}catch{return 'mixed' as const;}
  },[cpSelected,project,step.id]);
  const selectedCreaseEdges=useMemo(()=>({
    before:pose?diagramCreaseCPEdges(pose,selectedLines,foldLink,before,originState??undefined):[],
    after:pose?diagramCreaseCPEdges(pose,selectedLines,foldLink,after,originState??undefined):[],
  }),[pose,selectedAnnotationIds,selectedLineFaces,annotations,foldLink,before,after,originState]);
  useEffect(()=>{if(!restoringWork&&tab!=='drawing')setPropertiesOpen(true);},[tab]);
  useEffect(()=>{if(!restoringWork&&selectedAnnotation?.kind==='symbol'&&selectedAnnotation.symbol!=='tearWindow'&&!selectedLines.length)setPropertiesOpen(true);},[selectedAnnotation?.id]);
  const cpMap=(pick:{stateId:string;hit:DiagramCPHit}|null)=>{
    if(!pick||!pose)return {highlight:undefined,error:''};
    const state=project.states.find(s=>s.id===pick.stateId);if(!state)return {highlight:undefined,error:'选择的 CP 不在当前工程中。'};
    try{const mapped=mapDiagramCPSelection(pose,state,pick.hit,originState??undefined);return {highlight:{...mapped,label:`${numbering.cpLabels.get(state.id)} ${{face:'F',vertex:'V',edge:'E'}[pick.hit.kind]}${pick.hit.index+1} · ${mapped.faces.map(f=>'F'+(f+1)).join('/')}`},error:''};}catch(e){return {highlight:undefined,error:errorText(e)};}
  };
  const cpHoverMap=useMemo(()=>cpMap(cpHovered),[cpHovered,pose,project.states,numbering]);
  const localLayerProbe=useMemo(()=>{
    if(!localLayerModel||!paperHover||busy||centralCP||overview||!active)return null;
    try{
      if(paperHover.kind==='drawing')return showPaperLayerHover?localLayerModel.at(paperHover.point):null;
      if(paperHover.kind==='layer')return localLayerModel.faceSample(paperHover.face);
      if(cpHovered?.hit.kind!=='face'||!cpHoverMap.highlight?.faces.length)return null;
      return paperHover.point?localLayerModel.fromCP(paperHover.point,cpHoverMap.highlight.faces):localLayerModel.faceSample(cpHoverMap.highlight.faces[0]);
    }catch{return null;}
  },[localLayerModel,paperHover,cpHovered,cpHoverMap,busy,centralCP,overview,active,showPaperLayerHover]);
  const localPaperHighlight=useMemo(()=>localLayerProbe&&paperHover?.kind!=='cp'?localLayerModel?.highlight(localLayerProbe.face):undefined,[localLayerModel,localLayerProbe?.face,paperHover?.kind]);
  const cpSelectedMap=useMemo(()=>cpMap(cpSelected),[cpSelected,pose,project.states,numbering]);
  const fixedTargetState=foldLink.enabled&&foldLink.fixed?(foldLink.fixed.target?project.states.find(s=>s.id===foldLink.fixed!.target!.stateId):after):undefined;
  const fixedCPHit=useMemo(()=>{
    if(!fixedTargetState||!foldLink.fixed)return null;
    try{return foldLink.fixed.target?fixedDiagramCPItem(fixedTargetState,foldLink.fixed):{kind:'face' as const,index:diagramFoldStartingFace(fixedTargetState.doc,foldLink.fixed)};}catch{return null;}
  },[fixedTargetState,foldLink.fixed]);
  const cpFixedMap=useMemo(()=>cpMap(fixedTargetState&&fixedCPHit?{stateId:fixedTargetState.id,hit:fixedCPHit}:null),[fixedTargetState,fixedCPHit,pose,project.states,numbering]);
  const fixedSourceFaces=useMemo(()=>foldLink.enabled&&foldLink.fixed&&graph&&!stale?(graph.faces_vertices??[]).flatMap((_,face)=>materialFaceInside(graph,face,foldLink.fixed!.point)?[face]:[]):[],[foldLink.enabled,foldLink.fixed,graph,stale]);
  useEffect(()=>{if(restoringWork)return;setCPHovered(null);setCPSelected(null);setSelectedLineFaces({});setLayerScopeEditing(false);},[step.id,before.id,after.id,pose?.sourceStateId,pose?.sourceRevision]);
  useEffect(()=>{
    setCPHovered(null);
    if(restoringWork)return;
    setCPSelected(previous=>{
      if(previous?.hit.kind!=='edge'||!previous.edge)return null;
      const state=project.states.find(item=>item.id===previous.stateId);if(!state)return null;
      try{const index=findDiagramCPEdge(state,previous.edge);return index<0?null:{...previous,hit:{kind:'edge',index}};}catch{return null;}
    });
  },[before.revision,after.revision]);
  const [foldFaceCandidates,setFoldFaceCandidates]=useState<number[]>([]);
  const [foldPickPoint,setFoldPickPoint]=useState<Point|null>(null),foldPickClearance=useRef(0);
  const [foldPickKind,setFoldPickKind]=useState<'fixed'|'layer'>('layer');
  const [placedArrow,setPlacedArrow]=useState<string|null>(null);
  const arrowTip=!learningPractice&&placedArrow&&selectedAnnotation?.kind==='symbol'&&selectedAnnotation.id===placedArrow&&tool==='select'&&active&&!libraryOpen&&!overview&&!centralCP?selectedAnnotation:null;
  useEffect(()=>{if(placedArrow&&!arrowTip)setPlacedArrow(null);},[placedArrow,arrowTip]);
  const [fixedPrompt,setFixedPrompt]=useState<FixedGuideOwner|null>(null);
  const fixedGuide=fixedPrompt&&(!learningPractice||learningPractice.tutorial)&&active&&!libraryOpen&&!overview&&!centralCP&&!paperPulled&&!stale&&
    fixedPrompt.generation===fileGeneration.current&&step.id===fixedPrompt.stepId&&
    fixedPrompt.before===before&&fixedPrompt.after===after&&fixedPrompt.fixed===foldLink.fixed&&
    (tool==='fixed'||tool==='select')?fixedPrompt:null;
  useEffect(()=>{if(fixedPrompt&&!fixedGuide)setFixedPrompt(null);},[fixedPrompt,fixedGuide]);
  const fixedProbe=useMemo(()=>{
    if(!pose||fixedGuide?.mode!=='paper'||!paperVisible||tool!=='fixed')return;
    try{return prepareDiagramFixedPreview(pose,before,after);}catch{return;}
  },[fixedGuide,pose,paperVisible,tool,before,after]);
  const previewIndex=useMemo(()=>{
    if(!fixedProbe||paperHover?.kind!=='drawing'||busy)return;
    try{return fixedProbe(paperHover.point,paperHover.clearance);}catch{return;}
  },[fixedProbe,paperHover,busy]);
  const fixedPreview=useMemo(()=>previewIndex===undefined?undefined:
    cpMap({stateId:after.id,hit:{kind:'face',index:previewIndex}}).highlight,
    [previewIndex,pose,after,originState,numbering]);
  const openingDrawing=useMemo(()=>diagramOpeningDrawing(step),[step.foldLink,step.annotations]);
  // Saving an annotation clones the overlay, including unchanged hinge handles.
  // Only the handles and their fold settings are inputs to the projection worker.
  const openingHandlesKey=useMemo(()=>JSON.stringify(openingDrawing?.annotations),[openingDrawing]);
  const foldAppearanceKey=JSON.stringify({...currentView,cameras:undefined});
  const [foldPreview,setFoldPreview]=useState<{preview:ReturnType<typeof projectDiagramFoldCP>['preview'];error:string;valid:boolean;pending?:boolean}>({preview:[],error:'',valid:false});
  const foldPreviewTask=useRef<{cancel():void}|null>(null);
  useEffect(()=>{
    setFoldPreview({preview:[],error:'',valid:false});
    if(!active||libraryOpen||busy||!foldLink.enabled||!pose)return;
    if(pose.sourceStateId!==before.id){setFoldPreview({preview:[],error:'请计算操作前 CP，以它作为本步折线的映射基底。',valid:false});return;}
    const job=startDiagramGeometry('project',[pose,before.doc,after.doc,before,foldLink.precreases,openingDrawing]);let live=true;
    foldPreviewTask.current=job;setFoldPreview({preview:[],error:'正在计算折痕显示…',valid:false,pending:true});
    void job.promise.then(mapped=>{if(live)setFoldPreview({preview:mapped.preview,error:mapped.warnings.join(''),valid:true});})
      .catch(error=>{if(live)setFoldPreview({preview:[],error:errorText(error),valid:false});});
    return()=>{live=false;if(foldPreviewTask.current===job)foldPreviewTask.current=null;job.cancel();};
  // A camera commit replaces the pose/view shell, but does not change material
  // projection. Keep every other pose field and view setting as dependencies.
  },[active,libraryOpen,!!busy,!!pose,pose?.sourceStateId,pose?.sourceRevision,pose?.sourceDoc,pose?.result,pose?.spatial,pose?.displayOrder,pose?.layerSolutionIndex,pose?.hiddenFaces,pose?.paperDeformation,foldAppearanceKey,before,after,foldLink.enabled,foldLink.precreases,openingDrawing?.settings,openingHandlesKey]);
  const foldCanvasPreview=useMemo(()=>foldPreview.preview.map(canvasFoldPreview),[foldPreview.preview]);
  const selectedCallout=step.callouts?.find(callout=>callout.id===selectedCalloutId);
  const calloutCPMarkup=useCallback((stateId:string,sourceUnits?:number,hideExistingCreases?:boolean)=>{const state=[before,after].find(item=>item.id===stateId);return state?diagramCalloutCPMarkup(state.doc,defaultCreaseDisplay(),{enabled:adaptiveLines,units:sourceUnits,hideExistingCreases}):'';},[before,after,adaptiveLines]);
  const calloutMainSVG=useMemo(()=>calloutDialog?drawingSVG(pose,annotations,'','',foldPreview.valid?foldPreview.preview:undefined,images,paperVisible,lineDefaults,[],undefined,{enabled:adaptiveLines,symbolStyles},undefined,0,simulationSurface,project.basicSettings?.paperPatterns):undefined,[symbolStyles,project.basicSettings?.paperPatterns,simulationSurface,calloutDialog,pose,annotations,foldPreview,images,paperVisible,lineDefaults,adaptiveLines]);
  useEffect(()=>{if(!restoringWork)setSelectedCalloutId(null);setCalloutDialog(null);},[step.id]);
  useEffect(()=>{if(selectedCalloutId&&!step.callouts?.some(callout=>callout.id===selectedCalloutId))setSelectedCalloutId(null);},[step.callouts,selectedCalloutId]);
  const selectedFoldFaceSets=useMemo(()=>{
    if(!pose||!foldLink.enabled)return [];
    try{return selectedSourceFoldLines.map(line=>line.foldFaces??mapDiagramFoldLines(pose,[line],foldLink,before).preview.map(part=>part.face));}catch{return [];}
  },[pose,selectedSourceFoldLines,foldLink,before]);
  const selectedFoldFaces=[...new Set(selectedFoldFaceSets.flat())].sort((a,b)=>a-b);
  const commonFoldFaces=selectedFoldFaces.filter(face=>selectedFoldFaceSets.every(faces=>faces.includes(face)));
  const layerScopeActive=selectedSourceFoldLines.length>0||layerScopeEditing&&selectedAnnotationIds.length===0&&!cpSelected;
  const displayedFoldFaces=selectedSourceFoldLines.length?selectedFoldFaces:foldLink.enabled&&pose?.sourceStateId===before.id&&!stale&&foldLink.layers==='selected'?foldLink.selectedFaces:[];
  // A saved drawing scope still applies to the next stroke. Its paper
  // outlines belong to editing feedback, not to the finished step drawing.
  const showFoldScope=layerScopeActive||scopeCard===before.id||scopeCard===after.id||tool==='layer'||
    (tool==='line'||tool==='polyline')&&(lineStyle==='mountain'||lineStyle==='valley');
  // Folded face IDs belong to the pose. Carry their material contours to both CPs.
  // Keep the observed material visible while the learner moves to its CP.
  // Step, state and certificate ownership prevent use after an edit or reset.
  type PaperObservation={step:string;state:DiagramCPState;result:FlatFoldResult;face:number;point:Point};
  const observedPaper=useRef<PaperObservation|null>(null);
  const [previewPaper,setPreviewPaper]=useState<(PaperObservation&{depth:number;report:NonNullable<ReturnType<typeof learnerPaperHover>>})|null>(null);
  useEffect(()=>{observedPaper.current=null;setPreviewPaper(null);},[step.id,after,pose?.result]);
  const priorPaper=observedPaper.current;
  const observedFace=priorPaper&&scopeCard===after.id&&priorPaper.step===step.id&&
    priorPaper.state===after&&priorPaper.result===pose?.result?priorPaper.face:undefined;
  const pinnedPaper=previewPaper?.state===after&&previewPaper.result===pose?.result?previewPaper.face:
    diagramGuard(guideDocumentId)?.paperScope==='selectTop'?observedFace:undefined;
  const drawingFaceIds=active&&paperVisible&&!stale&&!centralCP&&!overview
    ? [...new Set(preDraw?preDrawFaces:[...displayedFoldFaces,...(pinnedPaper===undefined?localPaperHighlight?.faces??[]:[pinnedPaper]),...(cpSelected?.fromDrawing&&cpSelected.hit.kind==='face'?cpSelectedMap.highlight?.faces??[]:[])])].sort((a,b)=>a-b).join(',')
    : '';
  const drawingFaceRegions=useMemo(()=>graph&&drawingFaceIds?drawingFaceIds.split(',').map(Number)
    .filter(face=>graph.faces_vertices?.[face]).map(face=>materialFaceRings(graph,face).map(ring=>ring.map(v=>graph.vertices_coords[v]))):undefined,[graph,drawingFaceIds]);

  const fixedDisplayPoint=foldLink.fixed?.target?.kind==='vertex'?foldLink.fixed.target.point:foldLink.fixed?.point;
  const depthFixedPoint=pose&&fixedDisplayPoint&&diagramDepthActive(pose)?diagramDepthMaterialPoint(diagramIllustrationMesh(pose),fixedDisplayPoint):null;
  const fixedCanvasPoint=pose&&foldLink.enabled&&foldLink.fixed&&fixedDisplayPoint?modelProjection(pose.result.geometry.vertices,currentView.side==='back',currentView.rotation,currentView?.projectionCenter).project(depthFixedPoint??[
    foldLink.fixed.matrix[0]*fixedDisplayPoint[0]+foldLink.fixed.matrix[2]*fixedDisplayPoint[1]+foldLink.fixed.matrix[4],
    foldLink.fixed.matrix[1]*fixedDisplayPoint[0]+foldLink.fixed.matrix[3]*fixedDisplayPoint[1]+foldLink.fixed.matrix[5],
  ]):undefined;
  const selectionPoint=pose&&selection.selected.length?diagramPaperVertices(pose)[selection.selected[0]]:null;
  useEffect(()=>{if(!restoringWork)setSelectedImageId(null);setCaptureTarget(null);setZoomDialog(null);imageImportAbort.current?.abort();},[step.id]);
  useEffect(()=>{if(!active||libraryOpen){setCaptureTarget(null);setZoomDialog(null);imageImportAbort.current?.abort();}},[active,libraryOpen]);
  useEffect(()=>()=>imageImportAbort.current?.abort(),[]);
  useEffect(()=>{
    if(!active||!incomingImage||receivedImages.current.has(incomingImage.id))return;
    receivedImages.current.add(incomingImage.id);
    try{
      setLibraryOpen(false);
      const stepId=projectRef.current.activeStepId,generation=fileGeneration.current;
      if(incomingImage.asFigure)editProcessImage(incomingImage.image,stepId,generation);
      else addPreparedImage(incomingImage.image,stepId,generation);
    }
    catch(error){message(errorText(error));}
    onImageReceived?.(incomingImage.id);
  },[active,incomingImage?.id]);
  function addPreparedImage(input:PreparedDiagramImage,stepId:string,generation:number){
    if(!mounted.current||!activeRef.current||generation!==fileGeneration.current||projectRef.current.activeStepId!==stepId)throw new Error('工程或步骤已切换，图片未插入；请在目标步骤重试。');
    flushFields();
    placePreparedImage(projectRef.current,stepId,input);
  }
  function placePreparedImage(target:DiagramProject,stepId:string,input:PreparedDiagramImage){
    const result=insertDiagramImage(target,stepId,input,'image-'+crypto.randomUUID());
    commit(result.project);resetDrawingSelection();setSelectedImageId(result.image.id);setImageFitToken(value=>value+1);
    setTool('select');setOverview(false);setEditCP(null);setLibraryOpen(false);
    message(`已将「${input.name}」插入「${result.project.name}」当前步骤，可拖动图片或四角调整。`);
  }
  function openFigure(figure:DiagramProject,existing:boolean){
    setInsertTarget(null);
    setFigureEditor({ownerId:projectRef.current.activeStepId,generation:fileGeneration.current,figure,existing});
  }
  function copyCurrentFigure(){
    flushFields();
    try{openFigure(createDiagramProcessFigure(projectRef.current,step.id,'copy'),false);}
    catch(cause){message(errorText(cause));}
  }
  function editProcessImage(input:PreparedDiagramImage,stepId:string,generation:number){
    if(!mounted.current||!activeRef.current||fileGeneration.current!==generation||projectRef.current.activeStepId!==stepId)throw Error('步骤已切换，请在目标步骤重新添加过程图。');
    openFigure(createImageProcessFigure(projectRef.current,stepId,input),false);
  }
  function finishFigure(edited?:DiagramProject){
    const owner=projectRef.current.steps.find(item=>item.id===figureEditor?.ownerId);
    if(!figureEditor||!owner||owner.id!==projectRef.current.activeStepId||fileGeneration.current!==figureEditor.generation)throw Error('工程或所属步骤已切换，请重新打开过程图。');
    const saved=owner.processFigures?.find(item=>item.activeStepId===figureEditor.figure.activeStepId);
    if(figureEditor.existing&&(!saved||!sameDiagramProjectContent(saved,figureEditor.figure)))throw Error('这张过程图已发生变化，请关闭后重新打开。');
    commit(edited?upsertDiagramProcessFigure(projectRef.current,owner.id,edited):removeDiagramProcessFigure(projectRef.current,owner.id,figureEditor.figure.activeStepId));
    setFigureEditor(null);
    message(edited?'过程图已保存到本步后。':'过程图已删除，可撤销。');
  }
  async function importImage(file:File,processTarget?:{stepId:string;generation:number}){
    imageImportAbort.current?.abort();const controller=new AbortController();imageImportAbort.current=controller;
    const stepId=projectRef.current.activeStepId,generation=fileGeneration.current;setImageBusy(true);
    try{
      const image=await prepareDiagramImage(file,controller.signal,!!processTarget);if(controller.signal.aborted)return;
      if(processTarget)editProcessImage(image,processTarget.stepId,processTarget.generation);else addPreparedImage(image,stepId,generation);
    }
    catch(error){if(!controller.signal.aborted)message(errorText(error));}
    finally{if(imageImportAbort.current===controller){imageImportAbort.current=null;setImageBusy(false);}}
  }
  async function insertSimulationImage(capture:SimulationImageCapture,name:string,stepId:string,generation:number,signal?:AbortSignal,asFigure=false){
    const image=await prepareSimulationDiagramImage(capture,name,signal);
    if(asFigure)editProcessImage(image,stepId,generation);else addPreparedImage(image,stepId,generation);
  }
  async function insertCaptureFigures(figures:{capture:SimulationImageCapture;name:string}[],owner:DiagramProject,stepId:string,generation:number,signal?:AbortSignal){
    if(!figures.length)return;
    const images:PreparedDiagramImage[]=[];
    for(const {capture,name} of figures){
      images.push(await prepareSimulationDiagramImage(capture,name,signal));
      signal?.throwIfAborted();
      if(!mounted.current||!activeRef.current||fileGeneration.current!==generation||projectRef.current!==owner||owner.activeStepId!==stepId)throw Error('工程或所属步骤已变化，请重新打开后添加过程图。');
    }
    commit(appendImageProcessFigures(owner,stepId,images));
    message(`已在本步后添加 ${figures.length} 张过程图。`);
  }
  function changeImages(next:DiagramImage[],showPaper=paperVisible){
    try{commit(updateDiagramImages(projectRef.current,step.id,next,next.length?showPaper:true));if(selectedImageId&&!next.some(image=>image.id===selectedImageId))setSelectedImageId(null);}
    catch(error){message(errorText(error));}
  }
  function selectImage(id:string|null){
    // Canvas clicks dismiss an image selection while defining mirror axes and
    // other construction points. Only choosing an image replaces drawing picks.
    if(id!==null){resetDrawingSelection();setTool('select');}
    setSelectedImageId(id);
  }
  function openSimulationCapture(figureOnly=false){
    if(busy||imageBusy)return;flushFields();resetDrawingSelection();setInsertTarget(null);setCaptureTarget({stepId:step.id,generation:fileGeneration.current,figureOnly});
  }
  function openSeamAssembly(){
    if(busy||imageBusy)return;
    flushFields();
    const current=projectRef.current;
    const source=current.steps.find(item=>item.id===current.activeStepId)!;
    const access=getDiagramCPEditAccess(current,source.id,source.afterId);
    if(!access.editable){message(access.reason);return;}
    const initial=current.states.find(item=>item.id===source.beforeId)!;
    const target=current.states.find(item=>item.id===source.afterId)!;
    resetDrawingSelection();setOrbitMode(false);
    setSeamTarget({generation:fileGeneration.current,step:source,before:initial,after:target});
  }
  async function applySeamAssembly(doc:Doc,signal:AbortSignal){
    signal.throwIfAborted();
    const original=projectRef.current;
    if(!seamOpen||!seamTarget||fileGeneration.current!==seamTarget.generation||original.activeStepId!==step.id||
      !original.steps.includes(seamTarget.step)||!original.states.includes(seamTarget.before)||!original.states.includes(seamTarget.after)){
      throw Error('步骤或 CP 已变化，请重新打开对边求折角。');
    }
    const next=applyDiagramCPEdit(original,step.id,after.id,doc);
    const candidate=next.states.find(item=>item.id===after.id)!.doc;
    const fixed=seamFixed;
    const root=fixed?diagramFoldStartingFace(candidate,fixed):resolveStartingFace(candidate,buildDiagramFold(candidate).graph).face;
    const history=original.steps.slice(0,stepIndex).flatMap(s=>s.paperStates?.spatial?[s.paperStates.spatial]:s.paperStates?.flat?[s.paperStates.flat]:s.pose?[s.pose]:[]);
    if(seamPreviousPose)history.push(seamPreviousPose);
    const check=hasSpatialFoldAngles(candidate)||seamPreviousPose?.spatial
      ?startDiagramSpatialPose([candidate,root,fixed,seamPreviousPose,hasNonFlatFoldAngles(candidate)?seamPreviousPose?.spatial?.camera??spatialCamera:DEFAULT_DIAGRAM_SPATIAL_CAMERA],history)
      :startFlatFold(candidate,{startingFace:root,flatCreases:'marks',timeoutMs:Infinity});
    const cancel=()=>check.cancel();signal.addEventListener('abort',cancel,{once:true});
    try{
      const checked=await check.promise;
      signal.throwIfAborted();
      const result='result' in checked?checked.result:checked;
      if(result.geometry.status!=='ready')throw Error(result.geometry.message);
      if(result.layers.status!=='solved')throw Error(result.layers.message);
      if(!mounted.current||!activeRef.current||fileGeneration.current!==seamTarget.generation||projectRef.current!==original)throw Error('工程已变化，请重新核对当前步骤后再应用。');
      if(next!==original)commit(next);
      setSeamTarget(null);
      message('完整纸张已通过折叠与层序检查，本步操作后 CP 已应用。');
    }finally{signal.removeEventListener('abort',cancel);}
  }
  async function applySimulationSurface(simulation:SimulationPose,signal:AbortSignal,colors:ModelColors){
    const original=projectRef.current,target=captureTarget;
    if(signal.aborted)return;
    if(!target||original.activeStepId!==target.stepId||fileGeneration.current!==target.generation)throw Error('工程或步骤已变化，请重新打开三维模拟。');
    const source=original.steps.find(item=>item.id===target.stepId)!,cp=original.states.find(item=>item.id===source.afterId)!;
    const solving=startDiagramSimulationEditable(cp.doc,simulation),abort=()=>solving.cancel();
    signal.addEventListener('abort',abort,{once:true});
    try{
      const answer=await solving.promise;
      if(signal.aborted)return;
      if(projectRef.current!==original||fileGeneration.current!==target.generation)throw Error('工程已变化，未应用旧模拟结果。');
      const next=applyDiagramSimulationEditable(original,target.stepId,answer,colors);
      cancelTask();resetDrawingSelection();setTool('select');setEditCP(null);setOverview(false);commit(next);setImageFitToken(value=>value+1);
      message(`已生成可编辑的下一步立体纸面，可转动视角、选择纸层并绘制折线。为闭合纸面，折角最大调整 ${answer.maximumCorrection.toFixed(2)}°，已同步到 CP。`);
    }finally{signal.removeEventListener('abort',abort);}
  }
  function changeSimulationView(view:SimulationPose['view']){
    commit(updateDiagramSimulationSurfaceView(projectRef.current,step.id,view));
  }
  async function applySimulationAngles(simulation:SimulationPose,signal:AbortSignal,options:DiagramSimulationAngleOptions={}){
    const original=projectRef.current,s=original.steps.find(item=>item.id===original.activeStepId)!,cp=original.states.find(item=>item.id===s.afterId)!;
    if(signal.aborted)return;
    let cancel=()=>{};const abort=()=>cancel();signal.addEventListener('abort',abort,{once:true});
    try{
      const solving=startDiagramAngleTask(cp.doc,simulation,options);cancel=solving.cancel;const answer=await solving.promise;
      if(signal.aborted)return;
      if(projectRef.current!==original||fileGeneration.current!==captureTarget?.generation)throw Error('工程已变化，未应用旧模拟结果。');
      const next=applyDiagramSimulationFoldAngles(original,s.id,answer.doc);
      commit(next);resetDrawingSelection();
      const capped=answer.cappedCreases?`${answer.cappedCreases} 条同向过折已按 180° 处理（最大超出 ${answer.maxOverfold.toFixed(2)}°）。`:'';
      message(`${capped}已将模拟进度 ${(answer.progress*100).toFixed(1)}% 的折角对应到本步折痕；${answer.closureVerified?'闭合验证通过，折后结果将在下一步生成。':'闭合未确认（校验已关闭），后续计算仍按实际几何处理。'}`);
    }finally{signal.removeEventListener('abort',abort);}
  }
  function message(text:string){setLocalMessage(text);onMessage(text);}
  function captureSpatialDiagnostic(error:unknown,source:DiagramProject){
    const diagnostic=getDiagramSpatialDiagnostic(error),step=source.steps.find(item=>item.id===source.activeStepId),latest=projectRef.current;
    if(!diagnostic||!step||source.states!==latest.states||step!==latest.steps.find(item=>item.id===latest.activeStepId)||!activeRef.current)return '';
    setSpatialFailure({step,states:source.states,generation:fileGeneration.current,diagnostic});setDiagnosticOpen(false);
    return ' 点击顶部“查看问题”定位相关纸面。';
  }
  function cancelTask(){recordedComputation.current?.end('cancelled');recordedComputation.current=undefined;ticket.current++;task.current?.cancel();task.current=null;pendingNext.current?.finish?.(false);pendingNext.current=null;setBusy(null);setComputeMessage('');setLayerChoice(null);setSpatialFailure(null);setDiagnosticOpen(false);}
  async function geometry<K extends DiagramGeometryKind>(kind:K,args:DiagramGeometryArgs<K>,request:number,text:string){
    const job=startDiagramGeometry(kind,args,operations=>{if(mounted.current&&ticket.current===request)setComputeMessage(text+`（已处理 ${operations.toLocaleString()} 次几何操作，可停止）`);});
    task.current=job;setComputeMessage(text);
    const result=await job.promise;
    if(!mounted.current||ticket.current!==request)throw new DOMException('已停止折序计算。','AbortError');
    return result;
  }
  function publishEdit(change:DiagramTransition,activity?:'diagram.edit'|'diagram.undo'|'diagram.redo'){
    historyRef.current=change.history;
    replaceProjectSnapshot(change.project);
    if(activity)recordActivity(activity,{count:change.project.steps.length});
  }
  function commit(next:DiagramProject,history=true,settle?:DiagramSettlement){
    const view=inkViewport.current;
    const change=commitDiagramEdit(projectRef.current,historyRef.current,next,{history,settle,ink:view?.generation===fileGeneration.current?view:undefined});
    if(change)publishEdit(change,history?'diagram.edit':undefined);
  }
  function replaceProjectSnapshot(next:DiagramProject){
    projectRef.current=next;setProject(next);
  }
  function navigateHistory(direction:'undo'|'redo'){
    const change=moveDiagramHistory(projectRef.current,historyRef.current,direction);
    if(!change)return;
    cancelTask();resetDrawingSelection();setSelection(emptySelection());
    publishEdit(change,direction==='undo'?'diagram.undo':'diagram.redo');
  }
  function undo(){navigateHistory('undo');}
  function redo(){navigateHistory('redo');}
  // Keep native text undo while typing. Persistence and leave protection also
  // include the focused field, without recording each character as a drawing edit.
  function projectWithPendingCaptions(){return withDiagramCaptions(projectRef.current,pendingCaptions.current);}
  function editCaption(field:'title'|'description',value:string){
    pendingCaptions.current={...(pendingCaptions.current?.stepId===step.id?pendingCaptions.current:{}),stepId:step.id,[field]:value};
    if(field==='title')setDraftTitle(value);else setDraftDescription(value);
    setStorageMessage('有未暂存修改');
  }
  function finishCaption(field:'title'|'description',value:string){
    const pending=pendingCaptions.current;
    if(pending?.stepId===step.id){delete pending[field];if(pending.title===undefined&&pending.description===undefined)pendingCaptions.current=null;}
    const current=projectRef.current,target=current.steps.find(item=>item.id===step.id);if(!target)return;
    const text=field==='title'?value.trim():value;
    if(text!==target[field])commit(updateDiagramStep(current,step.id,{[field]:text}));
    else if(field==='title')setDraftTitle(target.title);
  }
  function flushFields(){const withImages=thumbnailCache.withThumbnails(projectRef.current);if(withImages!==projectRef.current)replaceProjectSnapshot(withImages);const element=document.activeElement;if(element instanceof HTMLElement&&element.closest('[data-diagram-workspace]')&&element.matches('input,textarea,select'))flushSync(()=>element.blur());}
  function openFullAnimation(){if(busy)return;flushFields();setFullAnimation(projectRef.current);}
  function openStepAnimation(event?:Event){
    if(busy)return;
    flushFields();
    const current=projectRef.current;
    const s=current.steps.find(item=>item.id===current.activeStepId);
    if(!s){message('找不到要播放的折序步骤。');return;}
    const report=diagramGuard(guideDocumentId)?.animation?learnerOperation(guideDocumentId,event):undefined;
    const watch=report?{report,step:current.steps.indexOf(s)+1,complete:false}:undefined;
    setStepAnimation({stepId:s.id,watch,revision:`diagram-animation:${s.id}:${crypto.randomUUID()}`,title:`第 ${diagramBranchNumbering(current).stepLabels.get(s.id)} 步${s.title?' · '+s.title:''}`,source:current});
  }
  function generateMainArrow(){
    if(busy)return;flushFields();
    try{
      const current=projectRef.current,s=current.steps.find(item=>item.id===current.activeStepId)!;
      const result=createDiagramAutoArrow(current,s.id);
      commit(updateDiagramStepSymbols(current,s.id,[...(s.annotations??[]),result.annotation]));
      clearDrawingSelection(true);setSelectedAnnotationIds([result.annotation.id]);setTool('select');setTab('drawing');setPropertiesOpen(true);setOverview(false);
      message(`已生成${result.action==='precrease'?'预折':result.action==='unfold'?'展开':'折叠'}主箭头，绑定 F${result.sourceFace+1}，可拖动和调整。${result.warnings.join(' ')}`);
    }catch(error){message(errorText(error));}
  }
  useEffect(()=>{
    if(!active||!libraryOpen||!launchFile||learningPractice)return;
    const refresh=()=>{void refreshLibrary();};
    refresh();
    window.addEventListener('focus',refresh);
    return ()=>window.removeEventListener('focus',refresh);
  },[active,libraryOpen,library,learningPractice]);
  async function refreshLibrary(){try{setLibraryIndex(library.read());setLibraryIndex(await library.readAsync());}catch(error){setLibraryError(errorText(error));}}
  function clearSaveConflict(){saveConflictRef.current=null;setSaveConflict(null);}
  function markSaveConflict(reason=new DiagramLibraryConflictError().message){
    saveConflictRef.current=reason;setSaveConflict(reason);manuallySavedProject.current=null;setLibraryError(reason);
    setStorageMessage('其他窗口已更新 · 本窗口未保存');
  }
  async function renameCurrentProject(name:string):Promise<string|null> {
    if(libraryAction.current)return '正在保存绘图，请稍后重试。';
    if(!name||name.length>160)return '名称须为 1 到 160 个字符。';
    if(name===projectRef.current.name)return null;
    libraryAction.current=true;
    try{await library.waitForPendingSaves();await library.readAsync();if(documentIdRef.current&&!learningPractice)library.renameDocument(documentIdRef.current,name);commit({...projectRef.current,name});setDraftName(name);void refreshLibrary();message('绘图名称已更新，文档库同步使用新名称。');return null;}
    catch(error){return errorText(error);}
    finally{finishLibraryAction();}
  }
  async function storageChanged(){
    if(learningPractice)return;
    manuallySavedProject.current=null;setStorageMessage('保存位置已切换 · 正在核对绘图');
    try{
      const index=await library.readAsync(),matches=new Map<string,DiagramProject>();
      for(const item of index.documents){try{matches.set(item.id,await library.loadAsync(item.id,text=>startDiagramProjectImport({storedText:text}).promise));}catch{/* Damaged records are never selected as a save target. */}}
      const entry=findDiagramLibraryDocument(index,projectRef.current,id=>matches.get(id)!,documentIdRef.current);
      documentIdRef.current=entry?.id??null;setDocumentId(entry?.id??null);setLibraryIndex(index);setLibraryError('');clearSaveConflict();
      if(entry){const next={...projectRef.current,name:entry.name};commit(next,false);setDraftName(entry.name);manuallySavedProject.current=diagramLibraryIsDraft(entry)?null:next;rememberCheckpoint(next,false);}
      setStorageMessage(manuallySavedProject.current?'已保存到文档库':entry?'草稿已暂存':'当前绘图尚未保存到新目录');
    }catch(e){documentIdRef.current=null;setDocumentId(null);setLibraryError(errorText(e));message('保存目录已切换，绘图目录暂未读取；当前绘图仍保留，可保存为新的绘图。');}
  }
  function rememberCheckpoint(snapshot:DiagramProject,notify=true){
    const changed=!sameDiagramProjectContent(checkpointProject.current,snapshot);checkpointProject.current=snapshot;
    if(notify&&changed)artworkChangeRef.current?.();
  }
  async function checkpointDraft(snapshot?:DiagramProject,idle=false):Promise<boolean>{
    if(learningPractice){learningPractice.onChange(snapshot??projectWithPendingCaptions(),{cpPanelOpen:tablet?tabletPanel==='cp':!cpCollapsed,editCP,tool,selectedLineCount:selectedLines.length,side:currentView.side,cpSelection:cpSelected?{stateId:cpSelected.stateId,kind:cpSelected.hit.kind,index:cpSelected.hit.index}:null});return true;}
    return runDiagramSave({kind:'draft',snapshot,idle});
  }
  async function save(){await runDiagramSave({kind:'saved'});}
  async function saveAsNewDrawing(){
    if(libraryAction.current)return;
    libraryAction.current=true;
    try{await runDiagramSave({kind:'copy'});}finally{finishLibraryAction();}
  }
  async function runDiagramSave(request:DiagramSaveRequest):Promise<boolean>{
    const generation=fileGeneration.current,isCurrent=()=>mounted.current&&generation===fileGeneration.current;
    const draft=request.kind==='draft',copy=request.kind==='copy',idle=draft&&request.idle;
    if(copy)flushFields();
    if(request.kind==='saved')while(libraryAction.current&&isCurrent())await new Promise(resolve=>setTimeout(resolve,50));
    if(!isCurrent())return false;
    if(importWrite.current)await importWrite.current;
    if(!isCurrent())return false;
    if(request.kind==='saved'){
      flushFields();
      // The lesson's explicit backup action is separate from its private checkpoint.
      if(learningPractice)await checkpointDraft();
      recordActivity('diagram.save.start',{count:projectRef.current.steps.length});
    }
    const result=await saveDiagramLibrarySnapshot({
      library,isCurrent,
      read:()=>({project:projectRef.current,pending:pendingCaptions.current,id:documentIdRef.current,
        checkpoint:checkpointProject.current,saved:manuallySavedProject.current,conflict:saveConflictRef.current}),
      accept:({id,snapshot,renamed,unchanged})=>{
        documentIdRef.current=id;setDocumentId(id);
        if(renamed){
          diskBinding.current=undefined;diskSnapshot.current=null;diskSource.current=null;
          replaceProjectSnapshot(renamed);setDraftName(renamed.name);clearSaveConflict();
        }
        if(!idle)void refreshLibrary();
        setLibraryError('');
        if(!draft)manuallySavedProject.current=snapshot;
        rememberCheckpoint(snapshot,!idle);
        if(draft)setStorageMessage(unchanged?'草稿已暂存':'正在等待自动暂存');
      }
    },request);
    if(!isCurrent()||result.status==='obsolete')return false;
    if(result.status==='blocked'){if(!draft)message(result.reason);return false;}
    if(result.status==='failed'){
      const reason=errorText(result.error);
      if(!copy)recordActivity('diagram.save.error',draft?{stage:'draft',reason,count:(request.snapshot??projectRef.current).steps.length}:{reason},'error');
      if(result.conflict&&!copy)markSaveConflict(reason);else setLibraryError(reason);
      message((draft?'绘图暂存未完成：':copy?'另存未完成：':'保存未完成：')+reason+'。当前内容仍保留，可下载工程备份。');
      return false;
    }
    if(!draft){
      if(result.status==='unchanged'){message('内容没有变化，已保存的工程保持不变。');return true;}
      const {snapshot,unchanged}=result.receipt;
      if(!learningPractice)rememberLibrarySave('diagram-library',result.receipt.id);
      if(copy){
        setStorageMessage('已另存到文档库');recordActivity('diagram.save.success',{stage:'save-as',count:snapshot.steps.length});
        message('当前完整绘图已另存为「'+snapshot.name+'」，原绘图及其他窗口的版本均保留。');
      }else{
        setStorageMessage(unchanged?'已保存到文档库':'已保存 · 后续修改待暂存');recordActivity('diagram.save.success',{count:snapshot.steps.length});
        message(unchanged?'折序工程已保存到文档库，包含步骤、CP、纸层状态、折痕与符号。':'保存完成；保存期间的新修改仍在当前画布，下次切换步骤或保存时写入。');
      }
    }
    return true;
  }
  function saveFile(asCopy=false){
    return writeDiagramFile(asCopy?'save-as':'save');
  }
  async function writeDiagramFile(mode:'save'|'save-as'|'insertion-draft'){
    const exportDraft=mode==='insertion-draft';
    if(backupSaveLock.current||exportDraft&&!projectRef.current.insertion)return;
    if(mode==='save'&&!diskBinding.current){
      backupSaveLock.current=true;setDiskSaving(true);
      try{await save();}finally{backupSaveLock.current=false;if(mounted.current)setDiskSaving(false);}
      return;
    }
    backupSaveLock.current=true;setDiskSaving(true);
    const generation=fileGeneration.current;
    const started=Date.now(),current=()=>mounted.current&&generation===fileGeneration.current;
    const progress=(stage:string)=>{if(current())setFileSaving({stage,started});};
    const writeProgress=(written:number,total:number)=>{if(current())setFileSaving({stage:written===total?'正在提交文件，请稍候…':'正在写入文件…',started,written,total});};
    progress('正在准备保存…');
    try{
      await new Promise<void>(resolve=>setTimeout(resolve,0));
      if(importWrite.current||library.hasPendingSave()){
        progress('正在等待后台暂存结束，随后保存文件…');
        // A failed library write must not prevent saving an independent file.
        // Wait for its heap to be released, not for a successful receipt.
        await importWrite.current?.catch(()=>{});await library.waitForPendingSaves();
        if(!current())return;
      }
      if(!current())return;
      flushFields();
      const snapshot=projectRef.current,writeStart=performance.now();
      const result=await saveDiagramFileSnapshot({
        isCurrent:current,snapshot,binding:diskBinding.current,diskSnapshot:diskSnapshot.current,source:diskSource.current,
        prepare:filePreparation.prepare,progress,writeProgress,verify:window.desktop?.verifyProjectFile,
      },mode);
      if(!current()||result.status==='obsolete')return;
      if(result.status==='cancelled'){setFileSaving(null);return;}
      if(result.status==='verified'){
        recordActivity('diagram.save.stage',{stage:'原文件校验',durationMs:Math.round(performance.now()-writeStart)});
        message('折序工程已保存到 '+result.path+'（内容无变化）');setFileSaving({started,stage:'原文件校验完成，内容无变化。',done:true});
        return;
      }
      if(exportDraft){
        const stage=result.status==='exported'?'插入草稿已导出到 '+result.path:'已发起插入草稿下载，请在浏览器中确认下载结果。';
        message(stage);setFileSaving({started,stage,done:true});return;
      }
      if(result.status==='saved'){
        if(!learningPractice)rememberNativeSave(result,'diagram-file',result.binding);
        diskBinding.current=result.binding;diskSnapshot.current=result.snapshot;diskSource.current=result.source;
        if(result.snapshot.name!==snapshot.name&&projectRef.current.name===snapshot.name){
          replaceProjectSnapshot({...projectRef.current,name:result.snapshot.name});setDraftName(result.snapshot.name);
        }
        recordActivity('diagram.save.stage',{stage:'原文件校验与原子写回',durationMs:Math.round(performance.now()-writeStart)});
        message('折序工程已保存到 '+result.path);
      }
      setFileSaving({started,stage:result.status==='saved'?'工程已保存到 '+result.path:'已发起工程文件下载，请在浏览器中确认下载结果。',done:true});
    }catch(e){if(current()){const stage=(exportDraft?'插入草稿导出失败：':'折序工程保存失败：')+errorText(e);message(stage);setFileSaving({started,stage,done:true,error:true});}}
    finally{backupSaveLock.current=false;if(mounted.current){setDiskSaving(false);if(generation!==fileGeneration.current)setFileSaving(null);}}
  }
  async function downloadProjectBackup(){
    if(backupSaveLock.current)return;backupSaveLock.current=true;setBackupSaving(true);
    try{
      flushFields();
      const snapshot=projectRef.current;
      const result=await downloadBlob(await exportDesktopDiagramFile(snapshot),safeName(snapshot.name)+'.diagram.json');
      if(!mounted.current)return;
      if(result.status==='cancelled'){message('已取消导出工程备份。');return;}
      message(result.status==='saved'?'完整折序工程备份保存完成。':'已发起完整折序工程备份浏览器下载，请确认下载结果。');
    }catch(e){if(mounted.current)message('工程备份保存失败：'+errorText(e));}
    finally{backupSaveLock.current=false;if(mounted.current)setBackupSaving(false);}
  }
  function activateLibraryProject(next:DiagramProject,id:string|null,knownSaved?:boolean,notify=true){
    diskBinding.current=undefined;diskSnapshot.current=null;diskSource.current=null;
    next=withBasicSettings(next);
    clearSaveConflict();
    imageImportAbort.current?.abort();setCaptureTarget(null);setZoomDialog(null);setSelectedImageId(null);
    svgPreparation.current?.cancel();svgPreparation.current=null;svgSaveController.current?.abort();setSVGExporting(false);setThumbnailLayerErrors(new Map());
    fileGeneration.current++;
    pendingCaptions.current=null;
    cancelTask();historyRef.current=emptyDiagramHistory(historyRef.current.version+1);replaceProjectSnapshot(next);documentIdRef.current=id;setDocumentId(id);
    setLayerScopeEditing(false);
    setSelection(emptySelection());setSelectedAnnotationIds([]);setSelectedLineFaces({});setCPSelected(null);setCPHovered(null);setFoldFaceCandidates([]);setFoldPickPoint(null);setEditCP(null);setConfirmReplace(null);setOverview(false);setTool('select');setTab('drawing');setLibraryOpen(false);
    const entry=id&&knownSaved===undefined?library.read().documents.find(item=>item.id===id):null;
    manuallySavedProject.current=(knownSaved??!!(entry&&!diagramLibraryIsDraft(entry)))?next:null;rememberCheckpoint(next,notify);
  }
  function captureArtworkDiagram(options?:{flush?:boolean;deferValidation?:boolean;checkpointOnly?:boolean}):DiagramProject|null {
    if(options?.checkpointOnly)return libraryOpen&&!documentIdRef.current&&!recovered.current?null:checkpointProject.current;
    if(options?.flush!==false)flushFields();
    if(libraryOpen&&!documentIdRef.current&&!recovered.current)return null;
    let snapshot=projectWithPendingCaptions();
    if(options?.flush===false){
      const input=document.activeElement;
      if(input instanceof HTMLInputElement&&input.closest('[data-diagram-workspace]')){
        if(input.getAttribute('aria-label')==='折序工程名称'&&draftName.trim())snapshot={...snapshot,name:draftName.trim()};
        if(input.getAttribute('aria-label')==='符号编号文字'&&selectedAnnotation?.kind==='symbol')snapshot=updateDiagramStepSymbols(snapshot,step.id,(snapshot.steps.find(item=>item.id===step.id)?.annotations??[]).map(item=>item.id===selectedAnnotation.id?{...item,text:draftSymbolText}:item));
      }
    }
    // The artwork worker runs the same full export validator. Other callers
    // still receive the eagerly validated standalone snapshot. Editing replaces
    // immutable branches; postMessage performs the required detached copy even
    // if the caller first awaits simulation capture.
    return options?.deferValidation?snapshot:importDiagramProject(exportDiagramProject(snapshot));
  }
  async function restoreArtworkDiagram(value:DiagramProject|null,options?:{isCurrent?:()=>boolean}):Promise<boolean> {
    if(libraryAction.current)return false;libraryAction.current=true;
    flushFields();
    try{
      // Validate and normalize before writing any draft or changing the open
      // drawing. Existing library IDs never come from an artwork file.
      if(options?.isCurrent&&!options.isCurrent())return false;
      const next=value===null?createDiagramProject(blankDoc('折序工程',doc.paper.width,doc.paper.height)):
        isPreparedArtworkDiagram(value)?value:prepareExistingCreases(normalizeDiagramProjectCP(importDiagramProject(exportDiagramProject(value))).project);
      if((documentIdRef.current||!libraryOpen||recovered.current)&&!await checkpointDraft())return false;
      await library.waitForPendingSaves();
      const leaving=projectRef.current,entry=value===null?null:await library.saveAsync(next,{kind:'draft'});
      if(projectRef.current!==leaving&&!await checkpointDraft())return false;
      const index=await library.readAsync();
      // All storage operations have completed. Activation cannot re-read a
      // failing store after partially replacing this workspace.
      if(options?.isCurrent&&!options.isCurrent())return false;
      activateLibraryProject(next,entry?.id??null,false);
      recovered.current=false;returnFromCPEditor.current=false;setPDFOpen(false);setStepAnimation(null);setFullAnimation(null);setRenameOpen(false);
      setLibraryIndex(index);setLibraryError('');setStorageMessage(entry?'完整作品中的绘图已另存为草稿':'尚未打开折序绘图');
      if(!entry)setLibraryOpen(true);
      return true;
    }catch(error){setLibraryError(errorText(error));message('完整作品的折序绘图未能打开，原绘图仍保留：'+errorText(error));return false;}
    finally{finishLibraryAction();}
  }
  function finishLibraryAction(){libraryAction.current=false;}
  async function runLibraryAction(action:()=>Promise<void>){
    if(libraryAction.current)return;libraryAction.current=true;
    try{if(importWrite.current)await importWrite.current;await library.waitForPendingSaves();await library.readAsync();if(mounted.current)await action();}
    catch(error){setLibraryError(errorText(error));message(errorText(error));}
    finally{finishLibraryAction();}
  }
  async function showLibrary(){
    if(learningPractice){flushFields();await checkpointDraft();learningPractice.onExit();return;}
    await runLibraryAction(async()=>{
      imageImportAbort.current?.abort();returnFromCPEditor.current=false;flushFields();cancelTask();
      if((documentIdRef.current||!libraryOpen)&&!await checkpointDraft())return;
      setLibraryOpen(true);setPDFOpen(false);clearDrawingSelection();refreshLibrary();
    });
  }
  function enterWorkspace(){if(returnFromCPEditor.current){returnFromCPEditor.current=false;setLibraryOpen(false);}else void showLibrary();}
  function cpOwner(){return {origin:learningPractice?.tutorial?.documentRef??window.desktop?.documentId,generation:fileGeneration.current};}
  async function revealCPInEditor(state:DiagramCPState){
    if(project.insertion&&state.id===project.steps[0].beforeId){message(getDiagramCPEditAccess(project,step.id,state.id).reason);return;}
    flushFields();
    const owner=cpOwner(),transfer=prepareDiagramCPTransfer(owner,step,state,stepNumber,spatialStructure);
    if(await onRevealCP?.(transfer.doc,transfer.target)&&mounted.current&&owner.generation===fileGeneration.current)
      returnFromCPEditor.current=true;
  }
  function applyReturnedCP(target:CPReturnTarget,doc:Doc){
    const blocked=!!(busy||fileOpening||editCP||libraryAction.current||saveConflictRef.current);
    const result=receiveDiagramCP(cpOwner(),blocked,()=>{flushFields();return projectRef.current;},target,doc);
    if(result.changed){cancelTask();commit(result.project);clearDrawingSelection();}
    setLibraryOpen(false);message(target.label+' 已应用。'+result.warnings.join(''));
  }
  async function openLibraryDocument(id:string){
    await runLibraryAction(async()=>{
      recordActivity('diagram.open.start',{stage:'library'});flushFields();
      if(id===documentIdRef.current){setLibraryOpen(false);library.markOpen(id);refreshLibrary();recordActivity('diagram.open.success',{stage:'library',count:projectRef.current.steps.length});return;}
      if((documentIdRef.current||!libraryOpen)&&!await checkpointDraft()){recordActivity('diagram.open.error',{stage:'checkpoint',reason:'当前绘图暂存未完成，未打开其他绘图。'},'error');return;}
      const name=libraryIndex.documents.find(entry=>entry.id===id)?.name??'折序工程';
      const request:{cancelled:boolean;task?:ReturnType<typeof startDiagramProjectImport>}={cancelled:false};libraryReadRequest.current=request;
      setFileOpening({name,stage:'正在读取工程…',cancellable:true});
      try{
        const next=await library.loadAsync(id,text=>{
          if(request.cancelled)throw Error('已取消打开。');
          const task=startDiagramProjectImport({storedText:text},stage=>{if(mounted.current&&!request.cancelled)setFileOpening(old=>({...old,name,stage,cancellable:true}));},undefined,preview=>{if(mounted.current&&!request.cancelled)setFileOpening(old=>old?{...old,preview}:old);});
          request.task=task;return task.promise;
        });
        if(!mounted.current||request.cancelled)return;
        library.markOpen(id);activateLibraryProject(next,id);void refreshLibrary();setLibraryError('');recordActivity('diagram.open.success',{stage:'library',count:next.steps.length});message('绘图已打开。');
      }catch(error){if(!request.cancelled)throw error;}
      finally{if(libraryReadRequest.current===request){libraryReadRequest.current=null;if(mounted.current)setFileOpening(null);}}
    });
  }
  async function newLibraryDocument(name:string,settings:DiagramBasicSettings,customPaper?:Doc){
    let created=false;
    await runLibraryAction(async()=>{
      recordActivity('diagram.new.start',{stage:'blank'});flushFields();
      if((documentIdRef.current||!libraryOpen)&&!await checkpointDraft()){recordActivity('diagram.new.error',{stage:'checkpoint',reason:'当前绘图暂存未完成，未新建绘图。'},'error');return;}
      const paper=customPaper?diagramCustomPaperDoc(name,customPaper):undefined;
      const prepared=paper?{doc:paper,settings:{...settings,paper:{...settings.paper,shape:'custom' as const,...paper.paper}}}:diagramBasicPaperFromRatio(name,settings);
      const leaving=projectRef.current,next=initializeDiagramBasicPaper(createDiagramProject(prepared.doc),prepared.settings),entry=await library.saveAsync(next,{kind:'saved'});
      if(projectRef.current!==leaving&&!await checkpointDraft())return;
      activateLibraryProject(next,entry.id);refreshLibrary();setLibraryError('');recordActivity('diagram.new.success',{count:next.steps.length});message(firstDrawingHint('diagram','已按基本信息创建折序绘图。'));created=true;
    });
    return created;
  }
  async function newFromCurrentCP(){
    try{const source=structuredClone(normalizeDiagramCP(diagramCPForTransfer(doc)).doc),p=createDiagramProject(source);setBasicDialog({mode:'source',name:source.name||'折序工程',initial:readDiagramBasicSettings(p),source,project:projectRef.current});}
    catch(cause){recordActivity('diagram.new.error',{stage:'current-cp',reason:errorText(cause)},'error');message(errorText(cause));}
  }
  async function applyBasicDialog(name:string,settings:DiagramBasicSettings,customPaper?:Doc){
    const target=basicDialog;if(!target)return;setBasicBusy(true);
    try{
      if(target.mode==='new'){if(launchFile&&!learningPractice){await launchFile({kind:'diagram-new',name,settings,paper:customPaper});setBasicDialog(null);return;}if(await newLibraryDocument(name,settings,customPaper))setBasicDialog(null);return;}
      if(!sameDiagramProjectContent(projectRef.current,target.project))throw Error('绘图已发生变化，请重新打开基本信息后设置。');
      if(target.mode==='source'){
        if(launchFile&&!learningPractice){await launchFile({kind:'diagram-source',doc:target.source!,name,settings});setBasicDialog(null);return;}
        const next=createDiagramProject({...diagramCPForTransfer(target.source!),name});next.basicSettings=settings;replacementLog.current={action:'diagram.new'};await requestProjectReplacement(next);setBasicDialog(null);return;
      }
      flushFields();commit(applyDiagramBasicSettings(projectRef.current,name,settings));
      const paint=settings.lineDefaults[lineStyle];setDrawingColor(paint.color);setDrawingWidth(paint.width);setDrawingPattern(paint.strokePattern);setBasicDialog(null);message('基本信息已更新，随当前工程保存。');
    }finally{setBasicBusy(false);}
  }
  function resumeCurrent(){
    if(!libraryOpen||browseOnly||learningPractice||!documentIdRef.current||busy||deletingRef.current||deleteTargetRef.current)return false;
    // This view already owns the live project and its undo stack.
    // Re-opening by storage ID would focus this tab and leave its library visible.
    setLibraryOpen(false);setLibraryError('');
    recordActivity('diagram.open.success',{stage:'continue',count:projectRef.current.steps.length});
    return true;
  }
  function openDrawingEntry(id:string){
    if(id===documentIdRef.current&&resumeCurrent())return;
    if(launchFile)void launchFile({kind:'stored',id}).catch(e=>setLibraryError(errorText(e)));
    else void openLibraryDocument(id);
  }
  async function continueLibraryDocument(){
    if(resumeCurrent())return;
    await runLibraryAction(async()=>{
      recordActivity('diagram.open.start',{stage:'continue'});
      if(!documentIdRef.current&&!await checkpointDraft()){recordActivity('diagram.open.error',{stage:'checkpoint',reason:'当前绘图暂存未完成。'},'error');return;}
      setLibraryOpen(false);recordActivity('diagram.open.success',{stage:'continue',count:projectRef.current.steps.length});
    });
  }
  async function changeLibrary(action:()=>void){await runLibraryAction(async()=>{action();refreshLibrary();setLibraryError('');});}
  function requestLibraryDeletion(id:string){
    if(busy||deletingRef.current||deleteTargetRef.current)return;
    const entry=libraryIndex.documents.find(item=>item.id===id);
    if(!entry){setLibraryError('找不到这个折序绘图，请重新打开文档库。');return;}
    const target={id:entry.id,name:entry.name};deleteTargetRef.current=target;setDeleteTarget(target);setLibraryError('');
  }
  function cancelLibraryDeletion(){if(deletingRef.current)return;deleteTargetRef.current=null;setDeleteTarget(null);}
  async function deleteLibraryDocument(){
    const target=deleteTargetRef.current;if(!target||busy||deletingRef.current||libraryAction.current)return;
    libraryAction.current=true;deletingRef.current=true;setDeleting(true);recordActivity('diagram.delete.start',{stage:'library'});
    try{
      await library.waitForPendingSaves();
      const result=await library.deleteDocument(target.id);if(!mounted.current)return;
      if(documentIdRef.current===target.id){
        stopLayerAnalysis.current?.();stopLayerAnalysis.current=null;analysedLayers.current.clear();setLayerAnalysis(null);setLayerRetry(null);
        importTarget.current=null;returnFromCPEditor.current=false;
        const next=createDiagramProject(blankDoc('折序工程',doc.paper.width,doc.paper.height));
        activateLibraryProject(next,null);manuallySavedProject.current=next;rememberCheckpoint(next);
        setLibraryOpen(true);setPDFOpen(false);setRenameOpen(false);setFixedHighlightShown(false);setStorageMessage('当前绘图已删除');
      }
      setLibraryIndex(result.index);setLibraryError(result.warning??'');
      deleteTargetRef.current=null;setDeleteTarget(null);
      recordActivity('diagram.delete.success',{stage:'library'});
      message(`已删除绘图「${target.name}」。`+(result.warning??''));
    }catch(error){recordActivity('diagram.delete.error',{stage:'library',reason:errorText(error)},'error');setLibraryError(errorText(error));message('删除未完成，绘图仍保留：'+errorText(error));}
    finally{deletingRef.current=false;if(mounted.current)setDeleting(false);finishLibraryAction();}
  }
  function openPDFExport(){
    if(backupSaveLock.current)return;
    flushFields();const generation=fileGeneration.current;
    if(!importWrite.current&&!library.hasPendingSave()){setPDFOpen(true);return;}
    message('正在等待后台暂存结束，随后打开导出排版…');
    void (async()=>{await importWrite.current?.catch(()=>{});await library.waitForPendingSaves();
      if(mounted.current&&generation===fileGeneration.current)setPDFOpen(true);
    })();
  }
  async function requestProjectReplacement(next:DiagramProject){
    flushFields();
    if(diagramProjectNeedsReplacementConfirmation(projectWithPendingCaptions(),diskSnapshot.current??manuallySavedProject.current,!libraryOpen))setConfirmReplace(next);
    else await completeProjectReplacement(next);
  }
  async function completeProjectReplacement(next:DiagramProject,binding?:string,source?:Blob){
    const {action,...details}=replacementLog.current;
    await runLibraryAction(async()=>{
      flushFields();
      if((documentIdRef.current||!libraryOpen||recovered.current)&&!await checkpointDraft()){recordActivity(`${action}.error`,{...details,stage:'checkpoint',reason:'当前绘图暂存未完成，未替换绘图。'},'error');return;}
      const activateStart=performance.now();
      activateLibraryProject(next,null,false,false);diskBinding.current=binding;diskSnapshot.current=binding?projectRef.current:null;diskSource.current=binding?source??null:null;
      const storedName=originalDiagramFileNames.get(next);
      if(binding&&storedName)diskSnapshot.current={...projectRef.current,name:storedName};
      const generation=fileGeneration.current,isCurrent=()=>mounted.current&&generation===fileGeneration.current;
      setFileOpening(null);setLibraryError('');setStorageMessage('已打开 · 正在后台加入文档库');
      recordActivity(`${action}.success`,{...details,stage:'replace',count:next.steps.length});
      const painted=new Promise<void>(resolve=>{
        const fallback=setTimeout(resolve,180);
        requestAnimationFrame(()=>requestAnimationFrame(()=>{
          clearTimeout(fallback);resolve();
          if(isCurrent()&&action==='diagram.open')recordActivity('diagram.open.stage',{stage:'切换画布至首次绘制',durationMs:Math.round(performance.now()-activateStart)});
        }));
      });
      const pending=painted.then(async()=>{
        const start=performance.now(),entry=await library.saveAsync(next,{kind:'draft'});
        if(!isCurrent())return;
        documentIdRef.current=entry.id;setDocumentId(entry.id);void refreshLibrary();
        setStorageMessage(sameDiagramProjectContent(projectWithPendingCaptions(),checkpointProject.current)?'草稿已暂存':'正在等待自动暂存');
        if(action==='diagram.open')recordActivity('diagram.open.stage',{stage:'写入文档库',durationMs:Math.round(performance.now()-start)});
      }).catch(cause=>{if(isCurrent()){setLibraryError(errorText(cause));setStorageMessage('文档库暂存失败');message('工程已打开，后台暂存失败：'+errorText(cause));}});
      importWrite.current=pending;
      void pending.finally(()=>{if(importWrite.current===pending)importWrite.current=null;});
    });
  }
  function cancelFileImport(){
    const libraryRead=libraryReadRequest.current;
    if(libraryRead){libraryRead.cancelled=true;libraryRead.task?.cancel();setFileOpening(null);recordActivity('diagram.open.cancel',{stage:'library'});message('已取消打开，当前工程仍保留。');return;}
    const pending=fileImportTask.current;if(!pending)return;
    fileImportTask.current=null;pending.cancel();setFileOpening(null);
    recordActivity('diagram.open.cancel',{stage:'prepare'});message('已取消打开，当前工程仍保留。');
  }
  async function loadDiagramFile(file:File){
    if(fileImportTask.current||libraryAction.current)return;
    const generation=fileGeneration.current;
    setConfirmReplace(null);setFileOpening({name:file.name,stage:'正在读取工程…',cancellable:true});
    recordActivity('diagram.open.start',{stage:'read',fileName:file.name,bytes:file.size});
    let pending:ReturnType<typeof startDiagramProjectImport>|null=null;
    try{
      pending=startDiagramProjectImport(file,stage=>{if(mounted.current&&fileImportTask.current===pending)setFileOpening(old=>({...old,name:file.name,stage,cancellable:true}));},undefined,preview=>{if(mounted.current&&fileImportTask.current===pending)setFileOpening(old=>old?{...old,preview}:old);});
      fileImportTask.current=pending;
      const next=await pending.promise;
      if(!mounted.current||generation!==fileGeneration.current||fileImportTask.current!==pending)return;
      setFileOpening({name:file.name,stage:'正在保存并打开工程…',cancellable:false});
      // Paint the final stage before handing the prepared graph to storage.
      await new Promise<void>(resolve=>setTimeout(resolve,0));
      if(!mounted.current||generation!==fileGeneration.current||fileImportTask.current!==pending)return;
      await completeProjectReplacement(next,projectFileBinding(file),file);
    }catch(cause){
      if(!mounted.current||generation!==fileGeneration.current||pending&&fileImportTask.current!==pending)return;
      recordActivity('diagram.open.error',{stage:'read',fileName:file.name,bytes:file.size,reason:errorText(cause)},'error');message('打开失败，当前工程仍保留：'+errorText(cause));
    }finally{if(!pending||fileImportTask.current===pending){fileImportTask.current=null;if(mounted.current)setFileOpening(null);}}
  }
  async function readDiagramFile(file:File,local=false){
    if(launchFile&&!local&&!learningPractice){try{await launchFile({kind:'file',file});}catch(error){message(errorText(error));}return;}
    if(fileImportTask.current||libraryAction.current)return;
    flushFields();replacementLog.current={action:'diagram.open',fileName:file.name,bytes:file.size};
    // Keep only the File handle until the user decides; no JSON parse or
    // geometry normalization may delay this confirmation.
    if(diagramProjectNeedsReplacementConfirmation(projectWithPendingCaptions(),diskSnapshot.current??manuallySavedProject.current,!libraryOpen))setConfirmReplace(file);
    else await loadDiagramFile(file);
  }
  function open(){if(learningPractice){message('请先退出教学，再打开外部工程。');return;}if(fileImportTask.current||libraryAction.current)return;if(onOpenFile){onOpenFile();return;}flushFields();const generation=fileGeneration.current,nativePicker=!!window.desktop?.openProject;recordActivity('diagram.open.start',{stage:'choose-file'});void selectProjectFile(openInput.current,'diagram').then(file=>{if(!mounted.current||generation!==fileGeneration.current)return;if(file)return readDiagramFile(file);else if(nativePicker)recordActivity('diagram.open.cancel',{stage:'choose-file'});}).catch(cause=>{if(!mounted.current||generation!==fileGeneration.current)return;recordActivity('diagram.open.error',{stage:'choose-file',reason:errorText(cause)},'error');message(errorText(cause));});}
  async function exportDrawing(){
    if(svgPreparation.current||svgSaveController.current)return false;
    flushFields();const source=projectRef.current,current=source.steps.find(item=>item.id===source.activeStepId)!;
    if(!current.pose&&!current.annotations?.length&&!current.images?.length&&!current.callouts?.length){message('请先计算折图、插入图片或放置符号，再导出。');return false;}
    let preparation:ReturnType<typeof startDiagramLayerDisplayPreparation>|null=null;
    const controller=new AbortController();svgSaveController.current=controller;
    try{
      const generation=fileGeneration.current,signature=diagramLayerDisplaySignature(source);
      preparation=startDiagramLayerDisplayPreparation(source,{stepIds:[current.id],purpose:'export'});
      svgPreparation.current=preparation;setSVGExporting(true);
      const prepared=await preparation.promise;
      if(prepared.cancelled||!mounted.current||!activeRef.current||generation!==fileGeneration.current||svgPreparation.current!==preparation)return false;
      if(diagramLayerDisplaySignature(projectRef.current)!==signature){message('绘图已变化，本次 SVG 未导出，请重试。');return false;}
      if(prepared.issues.length){message('SVG 导出未完成：'+prepared.issues.map(issue=>issue.message).join(' '));return false;}
      const p=prepared.project,s=p.steps.find(item=>item.id===current.id)!;
      const preview=s.paperVisible!==false&&s.foldLink?.enabled&&s.pose?projectDiagramStepCP(s.pose,p.states.find(st=>st.id===s.beforeId)!.doc,p.states.find(st=>st.id===s.afterId)!.doc,p.states.find(st=>st.id===s.beforeId)!,s.foldLink.precreases,diagramOpeningDrawing(s)).preview:undefined;
      if(s.simulationSurface&&p.basicSettings?.paperPatterns)await decodePaperTextures(p.basicSettings.paperPatterns);
      const result=await download(drawingSVG(s.pose,s.annotations??[],diagramPDFStepLabel(s,p.steps.indexOf(s)),s.description,preview,s.images,s.paperVisible!==false,lineDefaults,s.callouts,(stateId,sourceUnits,hideExistingCreases)=>{const state=p.states.find(item=>item.id===stateId);return state?diagramCalloutCPMarkup(state.doc,defaultCreaseDisplay(),{enabled:adaptiveLines,units:sourceUnits,hideExistingCreases}):'';},{enabled:adaptiveLines,symbolStyles:p.basicSettings?.symbolStyles},diagramStepZoom(p,s.id)?.region,s.canvas?.drawingRotation??0,s.simulationSurface,p.basicSettings?.paperPatterns),safeName(p.name)+'-步骤'+(p.steps.indexOf(s)+1)+'.svg','image/svg+xml',{signal:controller.signal});
      if(controller.signal.aborted||!mounted.current||!activeRef.current||generation!==fileGeneration.current||svgPreparation.current!==preparation)return false;
      if(result.status==='cancelled'){message('已取消保存当前步骤 SVG。');return false;}
      message(result.status==='saved'?'当前步骤 SVG 折图保存完成。':'已发起当前步骤 SVG 浏览器下载，请确认下载结果。');return true;
    }catch(cause){if(mounted.current&&(!preparation||svgPreparation.current===preparation))message('SVG 导出未完成：'+errorText(cause));return false;}
    finally{if(svgSaveController.current===controller)svgSaveController.current=null;if(preparation&&svgPreparation.current===preparation){svgPreparation.current=null;if(mounted.current)setSVGExporting(false);}}
  }
  function print(){openPDFExport();}
  function newDrawing(){setLibraryError('');setBasicDialog({mode:'new',name:'折序工程',initial:defaultDiagramBasicSettings(),project:projectRef.current});}
  const lineTools=useRef<HTMLDetailsElement>(null),lineTypes=useRef<HTMLDetailsElement>(null),foldTools=useRef<HTMLDetailsElement>(null);
  const precisionTools=useRef<HTMLDetailsElement>(null),layerTools=useRef<HTMLDetailsElement>(null);
  function revealTutorialLineTool(){
    setToolsCollapsed(false,false);
    if(tablet)setTabletPanel('layers');
    if(lineTools.current)lineTools.current.open=true;
  }
  useEffect(()=>{
    if(learningPractice?.tutorial?.workState)return;
    setPracticeView(learningPractice?.tutorial?.viewportId);
    if(learningPractice?.tutorial?.viewportId==='diagram-line-tool')revealTutorialLineTool();
    if(learningPractice?.tutorial?.viewportId.startsWith('card-')){setCPCollapsed(false,false);if(tablet)setTabletPanel('cp');}
  },[learningPractice?.tutorial?.viewportId,tablet]);

  useImperativeHandle(ref,()=>({
    saveOwner:()=>learningPractice?undefined:diskBinding.current??documentIdRef.current??undefined,
    saveTarget:()=>learningPractice?'practice':diskBinding.current?'file':documentIdRef.current||!libraryOpen||recovered.current?'library':undefined,
    tutorialCP:phase=>libraryOpen?null:previewData(step.id,phase),showTutorialViewport(view:string){
    if(!learningPractice?.tutorial||libraryOpen||busy)return;
    setPracticeView(view);
    if(view==='diagram-line-tool'||view==='diagram-main'||view==='main-before'||view==='main-after'){
      if(view==='diagram-line-tool')revealTutorialLineTool();
      else if(tablet)setTabletPanel('');
      setOverview(false);setOrbitMode(false);setEditCP(view==='main-before'?before.id:view==='main-after'?after.id:null);
    }
    if(view.startsWith('card-')){
      setOverview(false);setEditCP(null);setCPCollapsed(false,false);if(tablet)setTabletPanel('cp');
    }
  },currentCP:()=>libraryOpen?null:diagramCPForTransfer((centralCP??before).doc),applyReturnedCP,newDrawing,startFile:async(file)=>{
    if(file.kind==='stored'){await openLibraryDocument(file.id);if(documentIdRef.current!==file.id)await window.desktop?.documents?.setLibraryIdentity(null);}
    else if(file.kind==='diagram-new')await newLibraryDocument(file.name,file.settings,file.paper);
    else if(file.kind==='file')await readDiagramFile(file.file,true);
    else if(file.kind==='diagram-source'){const next=createDiagramProject({...diagramCPForTransfer(file.doc),name:file.name});next.basicSettings=file.settings;await completeProjectReplacement(next);}
  },save,saveFile,open,resumeCurrent,export:openPDFExport,print,library:showLibrary,enter:enterWorkspace,storageChanged,capture:captureArtworkDiagram,restore:restoreArtworkDiagram,undo,redo,status:()=>{const present=!!documentIdRef.current||!libraryOpen||recovered.current;return {name:present?projectRef.current.name:null,present,dirty:present&&diagramHasUnsavedChanges(projectWithPendingCaptions(),manuallySavedProject.current,library.hasPendingSave(),diskBinding.current,diskSnapshot.current),busy:diskSaving||!!busy||!!fileOpening||!!importWrite.current||libraryAction.current};},checkpoint:async()=>{while(libraryAction.current&&mounted.current)await new Promise(resolve=>setTimeout(resolve,50));if(!mounted.current)return false;flushFields();await library.waitForPendingSaves();return libraryOpen&&!documentIdRef.current?true:await checkpointDraft();}}));
  const artworkChangeRef=useRef(onArtworkChange);artworkChangeRef.current=onArtworkChange;

  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;pendingNext.current?.finish?.(false);ticket.current++;task.current?.cancel();fileImportTask.current?.cancel();fileImportTask.current=null;if(libraryReadRequest.current){libraryReadRequest.current.cancelled=true;libraryReadRequest.current.task?.cancel();libraryReadRequest.current=null;}};},[]);
  useEffect(()=>{const input=openInput.current;if(!input)return;const cancelled=()=>recordActivity('diagram.open.cancel',{stage:'choose-file'});input.addEventListener('cancel',cancelled);return()=>input.removeEventListener('cancel',cancelled);},[]);
  // Analyse the saved paper itself, independently of the CP-folding task. A
  // display-only result must never rebuild faces or reapply crease bindings.
  useEffect(()=>{
    if(!active||libraryOpen||pdfOpen||editCP||confirmReplace||fileOpening||drawingDialogOpen||busy||currentDiagnostic||!layerAnalysisKey)return;
    const key=layerAnalysisKey,current=projectRef.current.steps.find(item=>item.id===step.id)?.pose;
    if(!current||current.spatial)return;
    const retry=layerRetry?.key===key&&layerRetry.revision!==consumedLayerRetry.current;
    if(!retry&&current.result.layers.status==='solved'&&(current.result.layers.solutionIndex??0)===requestedDiagramLayerSolutionIndex(current))return;
    const cached=analysedLayers.current.get(key);
    if(!retry&&cached){
      if(cached.layers){
        const latest=projectRef.current,next=applyDiagramLayerAnalysis(latest,step.id,key,{...current.result,layers:cached.layers});
        if(next!==latest){projectRef.current=next;setProject(next);}
      }
      setLayerAnalysis({key,running:false,error:cached.error,failure:cached.failure});
      return;
    }
    if(retry)consumedLayerRetry.current=layerRetry!.revision;
    let live=true;
    const solutionIndex=requestedDiagramLayerSolutionIndex(current);
    const materialSource=!current.result.geometry.modified&&!current.paperDeformation?.nodes.length&&!isDiagramPaperPulled(step)?current.sourceDoc:undefined;
    // A saved timeout has no verdict. Give the material check time to
    // establish a contact witness even on a slower machine.
    const repairContact=materialSource&&(unresolvedDiagramTimeout(current.result)||current.result.layers.status==='no-solution'&&current.result.layers.conflicts?.some(c=>c.scope==='root'));
    const analysis=startFlatLayerReanalysis(current.result,{timeoutMs:retry||repairContact?Infinity:15000,constraints:current.result.layers.constraints,solutionIndex},materialSource);
    recordActivity('diagram.layers.start',{stage:'reanalysis',count:current.result.geometry.faces.length});
    const stop=()=>{live=false;analysis.cancel();};stopLayerAnalysis.current=stop;
    setLayerAnalysis({key,running:true});
    void analysis.promise.then(result=>{
      if(!live||!mounted.current)return;
      // Worker timeouts/errors retain the request's selected solution and
      // constraints, so they remain explicit failures for this exact request.
      const completed=result.layers.status==='solved'?result:{...result,layers:{...result.layers,constraints:current.result.layers.constraints,solutionIndex}};
      const latest=projectRef.current;
      // A calibrated result binds its orders to the corrected coordinates.
      // Never cache those orders on the former geometry, or apply them to an
      // edited pose or another source revision.
      const calibrated=materialSource&&completed.layers.status==='solved'&&
        JSON.stringify(current.result.geometry.vertices)!==JSON.stringify(completed.geometry.vertices);
      const next=calibrated?applyCalibratedDiagramLayers(latest,step.id,key,completed):applyDiagramLayerAnalysis(latest,step.id,key,completed);
      const samePose=next!==latest||diagramLayerAnalysisKey(latest,step.id)===key;
      const accepted=next!==latest||samePose&&JSON.stringify(latest.steps.find(item=>item.id===step.id)?.pose?.result.layers)===JSON.stringify(completed.layers);
      const error=accepted?undefined:diagramLayerRejection(completed.layers,samePose);
      const confirmed=accepted&&completed.layers.status==='solved';
      recordActivity(!accepted?'diagram.layers.error':confirmed?'diagram.layers.success':'diagram.layers.result',{stage:'reanalysis',status:completed.layers.status,result:accepted?(completed.layers.faceOrder?'global-order':confirmed?'local-order':'unconfirmed'):samePose?'rejected-result':'stale-result',...(!confirmed?{reason:error??completed.layers.message}:{})},!accepted?'error':confirmed?'info':'warning');
      const failure=!accepted&&samePose?diagramLayerFailure(current.result,completed):undefined;
      if(!calibrated&&samePose)analysedLayers.current.set(key,accepted?{layers:structuredClone(completed.layers)}:{error,failure});
      if(analysedLayers.current.size>64)analysedLayers.current.delete(analysedLayers.current.keys().next().value!);
      if(next!==latest){
        // Keep automatic certificates outside undo history and drawing
        // transactions; only the current layer cache has changed.
        projectRef.current=next;setProject(next);
      }
      setLayerAnalysis({key,running:false,error,failure});
    }).catch(error=>{
      if(!live||!mounted.current)return;
      const message='层序分析未完成：'+errorText(error);
      recordActivity('diagram.layers.error',{stage:'reanalysis',reason:errorText(error)},'error');
      const failure:DiagramLayerFailure={status:'error',message};
      analysedLayers.current.set(key,{error:message,failure});
      if(analysedLayers.current.size>64)analysedLayers.current.delete(analysedLayers.current.keys().next().value!);
      setLayerAnalysis({key,running:false,error:message,failure});
    });
    return()=>{stop();if(stopLayerAnalysis.current===stop)stopLayerAnalysis.current=null;if(mounted.current)setLayerAnalysis(previous=>previous?.key===key&&previous.running?{key,running:false}:previous);};
  },[active,libraryOpen,pdfOpen,editCP,confirmReplace,fileOpening,drawingDialogOpen,busy,currentDiagnostic,step.id,layerAnalysisKey,pose?.result.layers.status,layerRetry]);
  // Restore inactive thumbnails without selecting or re-folding their paper.
  // The key excludes camera and caption changes so those do not restart work.
  useEffect(()=>{
    if(!active||libraryOpen||pdfOpen||editCP||confirmReplace||fileOpening||drawingDialogOpen||busy||layerAnalysing||!thumbnailLayerCandidateId||!thumbnailLayerCandidateKey)return;
    const id=thumbnailLayerCandidateId,key=thumbnailLayerCandidateKey,snapshot=projectRef.current,generation=fileGeneration.current;
    const preparation=startDiagramLayerDisplayPreparation(snapshot,{stepIds:[id]});let live=true;
    const fail=(text:string)=>{if(live&&mounted.current&&generation===fileGeneration.current)setThumbnailLayerErrors(previous=>new Map(previous).set(id,{key,message:text}));};
    void preparation.promise.then(prepared=>{
      if(!live||!mounted.current||generation!==fileGeneration.current||prepared.cancelled)return;
      const issue=prepared.issues.find(item=>item.stepId===id);
      if(issue){fail(issue.message);return;}
      const analysed=prepared.project.steps.find(item=>item.id===id)?.pose;
      if(!analysed){fail('未取得本步骤折图。');return;}
      const latest=projectRef.current,next=applyDiagramStepLayerAnalysis(latest,id,key,analysed.result);
      if(next!==latest){projectRef.current=next;setProject(next);}
      else if(diagramLayerDisplayState(latest,id).status!=='ready')fail('本步骤纸面已变化，请重新分析。');
    }).catch(cause=>fail('折图准备未完成：'+errorText(cause)));
    return()=>{live=false;preparation.cancel();};
  },[active,libraryOpen,pdfOpen,editCP,confirmReplace,fileOpening,drawingDialogOpen,busy,layerAnalysing,thumbnailLayerCandidateId,thumbnailLayerCandidateKey,projectGeneration]);
  useEffect(()=>{
    if(!active||libraryOpen||editCP||confirmReplace||fileOpening){svgPreparation.current?.cancel();svgPreparation.current=null;svgSaveController.current?.abort();setSVGExporting(false);}
  },[active,libraryOpen,editCP,confirmReplace,fileOpening]);
  useEffect(()=>()=>{svgPreparation.current?.cancel();svgSaveController.current?.abort();},[]);
  function stopActiveLayerAnalysis(){
    const key=layerAnalysisKey;
    if(!key||!layerAnalysing||!stopLayerAnalysis.current||diagramLayerAnalysisKey(projectRef.current,step.id)!==key)return;
    stopLayerAnalysis.current();stopLayerAnalysis.current=null;
    const failure:DiagramLayerFailure={status:'cancelled',message:'已停止本次分析。折图和原有层序均已保留。'};
    analysedLayers.current.set(key,{failure,error:failure.message});
    if(analysedLayers.current.size>64)analysedLayers.current.delete(analysedLayers.current.keys().next().value!);
    setLayerAnalysis({key,running:false,error:failure.message,failure});
    recordActivity('diagram.layers.cancel',{stage:'reanalysis',result:'user'});
  }
  function retryLayerAnalysis(){if(pose?.spatial){void changeSpatialLayers({});return;}if(layerAnalysisKey)setLayerRetry(previous=>({key:layerAnalysisKey,revision:(previous?.revision??0)+1}));}
  async function changeSpatialLayers(options:SpatialLayerRequest){
    const p=projectRef.current,s=p.steps.find(item=>item.id===p.activeStepId),current=s?.pose;
    if(!s||!current?.spatial||busy||!activeRef.current||editCP||confirmReplace||fileOpening||layerAnalysing)return;
    const key=diagramLayerAnalysisKey(p,s.id);if(!key)return;
    stopLayerAnalysis.current?.();cancelTask();const request=++ticket.current,choice={key,face:options.layerAdjustment?.face??0,direction:options.layerAdjustment?.direction??'relative' as const};
    setLayerChoice(choice);setBusy({stepId:s.id,stateId:current.sourceStateId,kind:'layers'});setComputeMessage('正在求解共面纸层关系，保留当前立体姿态；可点击停止。');
    try{
      const history=p.steps.slice(0,p.steps.indexOf(s)).flatMap(item=>item.paperStates?.spatial?[item.paperStates.spatial]:item.paperStates?.flat?[item.paperStates.flat]:item.pose?[item.pose]:[]);
      const job=startDiagramSpatialLayerAdjustment(current,options,history);task.current=job;
      const answer=await job.promise;if(!mounted.current||ticket.current!==request)return;
      task.current=null;setBusy(null);setComputeMessage('');const latest=projectRef.current;
      if(diagramLayerAnalysisKey(latest,s.id)!==key){setLayerChoice(null);message('纸面已变化，本次层序结果未应用。');return;}
      commit(updateDiagramPoseResult(latest,s.id,answer.result,answer.spatial));setLayerChoice(null);message(answer.result.layers.message);
    }catch(error){if(mounted.current&&ticket.current===request){task.current=null;setBusy(null);setComputeMessage('');const text='层序未应用：'+errorText(error)+' 当前图示已保留。'+captureSpatialDiagnostic(error,p);setLayerChoice({...choice,error:text});message(text);}}
  }
  function allowLayerAction(action:string){
    const expected=diagramGuard(guideDocumentId)?.layerAction;
    if(!expected||expected===action)return true;
    message('请按当前提示操作，完成后再继续调整层序。');return false;
  }
  function reportLayerChange(event:Event|undefined,action:string,face?:number){
    if(!allowLayerAction(action))return false;
    const report=learnerOperation(guideDocumentId,event);
    if(!report&&diagramGuard(guideDocumentId)?.layerAction){
      message('请等控件高亮后再操作。');return false;
    }
    if(action==='closeOrder'&&diagramGuard(guideDocumentId)?.layerAction==='closeOrder'&&event?.target instanceof Element)
      event.target.closest('button')?.blur();
    report?.('diagram.layerAction',{stepId:step.id,step:stepIndex+1,action,...(face!==undefined?{face:face+1}:{})});
    return true;
  }
  async function changeRelativeLayerConstraints(required:FlatLayerPreference[],event?:Event){
    if(!allowLayerAction('applyOrder'))return;
    const report=learnerOperation(guideDocumentId,event);
    if(!report&&diagramGuard(guideDocumentId)?.layerAction)return;
    const p=projectRef.current,s=p.steps.find(item=>item.id===p.activeStepId),current=s?.pose;
    if(!s||!current||!activeRef.current||busy||editCP||confirmReplace||fileOpening||layerAnalysing)return;
    if(current.spatial){await changeSpatialLayers({relativeConstraints:required});return;}
    const key=diagramLayerAnalysisKey(p,s.id);
    if(!key||current.result.layers.status!=='solved')return;
    stopLayerAnalysis.current?.();cancelTask();
    const request=++ticket.current,choice={key,face:0,direction:'relative' as const};
    setLayerChoice(choice);setBusy({stepId:s.id,stateId:current.sourceStateId,kind:'layers'});
    setComputeMessage('正在求解指定纸面的上下关系；可点击停止，当前图示保留至求解通过。');
    try{
      const command={relativeConstraints:required};
      let result=lessonResults?.lookupLayers(p,command);
      if(!result){
        const analysis=startFlatLayerReanalysis(current.result,{relativeConstraints:required,solutionIndex:0,timeoutMs:Infinity});
        task.current=analysis;result=await analysis.promise;
      }
      if(!mounted.current||ticket.current!==request)return;
      task.current=null;setBusy(null);setComputeMessage('');
      const latest=projectRef.current;
      if(diagramLayerAnalysisKey(latest,s.id)!==key){setLayerChoice(null);message('纸面或步骤已变化，本次上下关系未应用。');return;}
      const next=applyDiagramLayerSolution(latest,s.id,key,result,0,required);
      if(next===latest){
        if(result.layers.status==='solved'&&JSON.stringify(current.result.layers)===JSON.stringify(result.layers)){setLayerChoice({...choice,feedback:'当前层序已满足这些上下关系。'});return;}
        const error=`上下关系未应用：${result.layers.message} 当前图示与已保存关系已保留。`;
        setLayerChoice({...choice,error});message(error);return;
      }
      commit(next);setLayerChoice(null);
      lessonResults?.rememberLayers(p,command,result);
      report?.('diagram.layerAction',{stepId:s.id,step:stepIndex+1,action:'applyOrder'});
      message(required.length?'指定的上下关系已通过求解并保存。':'已移除上下关系，并重新求得有效层序。');
    }catch(error){
      if(mounted.current&&ticket.current===request){task.current=null;setBusy(null);setComputeMessage('');const text='上下关系未应用：'+errorText(error)+' 当前图示已保留。';setLayerChoice({...choice,error:text});message(text);}
    }
  }
  async function adjustLayerOrder(face:number,direction:'up'|'down'|'top'|'bottom',event?:Event){
    if(!allowLayerAction(direction==='top'?'moveTop':'moveOther'))return;
    const report=learnerOperation(guideDocumentId,event);
    if(!report&&diagramGuard(guideDocumentId)?.layerAction)return;
    const p=projectRef.current,s=p.steps.find(item=>item.id===p.activeStepId),current=s?.pose;
    if(!s||!current||!activeRef.current||busy||editCP||confirmReplace||fileOpening||layerAnalysing||!Number.isSafeInteger(face)||face<0||face>=current.result.geometry.faces.length)return;
    if(current.spatial){await changeSpatialLayers({layerAdjustment:{face,direction,side:poseView(current).side}});return;}
    const key=diagramLayerAnalysisKey(p,s.id);
    if(!key||current.result.layers.status!=='solved')return;
    stopLayerAnalysis.current?.();cancelTask();
    const request=++ticket.current;
    setLayerChoice({key,face,direction});setBusy({stepId:s.id,stateId:current.sourceStateId,kind:'layers'});
    const action={up:'上移',down:'下移',top:'置顶',bottom:'置底'}[direction];
    setComputeMessage(`正在查找纸面 F${face+1} 可${action}的有效层序，主图暂时保留当前解…`);
    try{
      const command={layerAdjustment:{face,direction,side:poseView(current).side}};
      let result=lessonResults?.lookupLayers(p,command);
      if(!result){
        const analysis=startFlatLayerReanalysis(current.result,{...command,solutionIndex:requestedDiagramLayerSolutionIndex(current),constraints:current.result.layers.constraints,timeoutMs:Infinity});
        task.current=analysis;result=await analysis.promise;
      }
      if(!mounted.current||ticket.current!==request)return;
      task.current=null;setBusy(null);setComputeMessage('');
      const latest=projectRef.current;
      if(diagramLayerAnalysisKey(latest,s.id)!==key){setLayerChoice(null);message('纸面或步骤已变化，本次层序方案未应用。');return;}
      const index=result.layers.solutionIndex;
      if(result.layers.status==='solved'&&index===requestedDiagramLayerSolutionIndex(current)){
        setLayerChoice({key,face,direction,feedback:result.layers.message});message(result.layers.message);return;
      }
      const next=index===undefined?latest:applyDiagramLayerSolution(latest,s.id,key,result,index);
      if(next===latest){
        const error=result.layers.status==='solved'?'该方案与当前纸面不匹配，请重新分析层序。':`未能切换：${result.layers.message} 当前层序已保留。`;
        setLayerChoice({key,face,direction,error});message(error);return;
      }
      commit(next);setLayerChoice(null);
      lessonResults?.rememberLayers(p,command,result);
      if(direction==='top')report?.('diagram.layerAction',{stepId:s.id,step:stepIndex+1,action:'moveTop',face:face+1});
      message(`纸面 F${face+1} 已${action}，主图已更新为符合条件的层序。`);
    }catch(error){
      if(mounted.current&&ticket.current===request){
        task.current=null;setBusy(null);setComputeMessage('');
        const text='层序切换未完成：'+errorText(error)+' 当前层序已保留。';
        setLayerChoice({key,face,direction,error:text});message(text);
      }
    }
  }
  useEffect(()=>{
    const protect=(e:BeforeUnloadEvent)=>{if(window.desktop?.role==='document'&&!learningPractice)return;if(diagramHasUnsavedChanges(projectWithPendingCaptions(),manuallySavedProject.current,library.hasPendingSave())){e.preventDefault();e.returnValue='';}};
    window.addEventListener('beforeunload',protect);return()=>window.removeEventListener('beforeunload',protect);
  },[]);
  useEffect(()=>{if(!active){cancelTask();setEditCP(null);setConfirmReplace(null);setPDFOpen(false);cancelLibraryDeletion();}},[active]);
  useEffect(()=>{
    if(!active||!documentId)return;
    const id=documentId,check=()=>{
      if(documentIdRef.current!==id||saveConflictRef.current||library.hasPendingSave()||document.visibilityState==='hidden')return;
      try{if(library.hasExternalChanges(id))markSaveConflict();}catch{/* Existing storage-error flows preserve the local drawing. */}
    };
    const storage=(event:StorageEvent)=>{if(event.key===DIAGRAM_LIBRARY_KEY||event.key===null)check();};
    window.addEventListener('focus',check);window.addEventListener('storage',storage);document.addEventListener('visibilitychange',check);
    const timer=setInterval(check,2000);check();
    return()=>{clearInterval(timer);window.removeEventListener('focus',check);window.removeEventListener('storage',storage);document.removeEventListener('visibilitychange',check);};
  },[active,documentId,library]);
  useEffect(()=>{
    if(learningPractice||!active)return;let live=true,pending:ReturnType<typeof startDiagramProjectImport>|undefined;
    void library.migrateLegacyAsync(text=>{pending=startDiagramProjectImport(new File([text],'legacy-diagram.json'));return pending.promise;}).then(index=>{if(live)setLibraryIndex(index);},error=>{if(live)setLibraryError(errorText(error));});
    return()=>{live=false;pending?.cancel();};
  },[library,active]);
  useEffect(()=>{
    const pending=pendingNext.current;
    if(restoringWork)return;
    pendingNext.current=null;
    setLayerOrderEditing(false);setLayerOrderFace(undefined);
    setFixedHighlightShown(false);
    setSelection(emptySelection());setSelectedAnnotationIds([]);cancelTask();
    setFoldAction('fold');
    setFoldFaceCandidates([]);setFoldPickPoint(null);
    if(active&&pending?.stepId===step.id){
      void compute(pending.stateId,false,pending.history,false,pending).then(
        success=>pending.finish?.(success===true&&mounted.current&&projectRef.current.activeStepId===pending.stepId),
        error=>{pending.finish?.(false);if(mounted.current)message(errorText(error));},
      );
    }else pending?.finish?.(false);
  },[step.id]);
  // Capture pending captions as well as committed drawing edits.
  const previousStepCheckpoint=useRef({id:step.id,generation:projectGeneration});
  useEffect(()=>{
    const previous=previousStepCheckpoint.current;
    previousStepCheckpoint.current={id:step.id,generation:projectGeneration};
    if(previous.generation!==projectGeneration||previous.id===step.id||libraryAction.current||deletingRef.current)return;
    void checkpointDraft(projectWithPendingCaptions(),true);
  },[step.id,projectGeneration]);
  useEffect(()=>{
    if(saveConflictRef.current)return;
    const snapshot=projectWithPendingCaptions();
    if(!sameDiagramProjectContent(snapshot,checkpointProject.current)){
      setStorageMessage('正在等待自动暂存');
      if(learningPractice||libraryOpen||deletingRef.current)return;
      const generation=fileGeneration.current,timer=setTimeout(()=>{
        if(mounted.current&&generation===fileGeneration.current&&!saveConflictRef.current&&!deletingRef.current)void checkpointDraft(projectWithPendingCaptions(),true);
      },750);
      return()=>clearTimeout(timer);
    }
    else setStorageMessage(!documentIdRef.current?'尚未保存到文档库':manuallySavedProject.current&&sameDiagramProjectContent(snapshot,manuallySavedProject.current)?'已保存到文档库':'草稿已暂存');
  },[project,draftTitle,draftDescription,libraryOpen]);

  useEffect(()=>{
    if(!active)return;
    const key=(e:KeyboardEvent)=>{
      if(!learningPractice&&document.querySelector('[data-tutorial-practice]'))return;
      if(e.defaultPrevented||e.isComposing||e.keyCode===229||document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]')||confirmReplace||fileOpening||pdfOpen||!(e.ctrlKey||e.metaKey))return;
      const name=e.key.toLowerCase();if(!['z','y','s','o'].includes(name))return;
      if(learningPractice&&['s','o'].includes(name)){e.preventDefault();message('当前操作仅作用于练习工程，请退出教学后再打开或保存作品');return;}
      if(libraryOpen&&['z','y'].includes(name))return;
      if(['z','y'].includes(name)&&(e.target as Element)?.closest('input,textarea,select,[contenteditable="true"]'))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(name==='z')e.shiftKey?redo():undo();if(name==='y')redo();if(name==='s'){if(window.desktop?.isDesktop||e.shiftKey)void saveFile(e.shiftKey);else void save();}if(name==='o')open();
    };
    const scoped=(ev:Event)=>{const cmd=(ev as CustomEvent<string>).detail;if(cmd==='undo')undo();else if(cmd==='redo')redo();else message('请退出教学后再使用作品窗口的文件与设置命令');};
    if(learningPractice)window.addEventListener('tutorial-practice-command',scoped);
    window.addEventListener('keydown',key);return()=>{window.removeEventListener('keydown',key);window.removeEventListener('tutorial-practice-command',scoped);};
  },[active,libraryOpen,editCP,confirmReplace,fileOpening,pdfOpen,historyVersion,!!learningPractice]);

  function switchStep(id:string){flushFields();cancelTask();setEditCP(null);commit(selectDiagramStep(projectRef.current,id),false);setOverview(false);clearDrawingSelection();}
  function chooseBranchStep(id:string){
    flushFields();cancelTask();setEditCP(null);clearDrawingSelection();
    try{commit(selectDiagramBranchStep(projectRef.current,id),false);setOverview(false);if(tablet)setTabletPanel('');}
    catch(e){message(errorText(e));}
  }
  function addStepBranch(){
    if(busy||imageBusy||projectRef.current.insertion)return;
    flushFields();cancelTask();setEditCP(null);clearDrawingSelection();
    try{
      const current=projectRef.current;
      commit(addDiagramBranch(current,current.activeStepId));setOverview(false);setTool('select');
      if(tablet)setTabletPanel('');
    }catch(e){message(errorText(e));}
  }

  function addStepAt(leafId:string,anchorId:string,position:'before'|'after'){
    const current=projectRef.current;
    if(current.insertion)throw Error('请先完成或取消正在编辑的插入段。');
    const route=current.branchSteps?.length?selectDiagramBranchStep(current,leafId):current;
    const index=route.steps.findIndex(candidate=>candidate.id===anchorId);
    if(index<0||route.steps.at(-1)?.id!==leafId)throw Error('插入位置已变化，请重新选择。');
    const target=route.steps[position==='before'?index:index+1];
    const next=target?beginDiagramInsertion(current,target.id,undefined,leafId):insertDiagramStepOnBranch(current,{leafId,anchorId,position});
    cancelTask();setEditCP(null);clearDrawingSelection();commit(next);setInsertTarget(null);setBranchInsert(null);setOverview(false);setTabletPanel('');
    if(next.insertion){
      setInsertionFailure(null);setTool('select');setTab('drawing');
      const first=next.steps[0];
      if(!first.pose&&!first.simulationSurface)pendingNext.current={stepId:first.id,stateId:first.beforeId,history:false};
      message('已开始插入步骤。完成当前操作后，可继续添加下一步或结束插入。');
      return;
    }
    message('已添加第 '+diagramBranchNumbering(next).stepLabels.get(next.activeStepId)+' 步，可撤销。');
  }
  function requestStepInsertion(position:'before'|'after'){
    if(busy||imageBusy||projectRef.current.insertion)return;
    flushFields();
    const current=projectRef.current;
    if(current.branchSteps?.length&&position==='after'){
      setInsertTarget(null);setBranchInsert({stepId:current.activeStepId,generation:fileGeneration.current,position});return;
    }
    try{addStepAt(current.steps.at(-1)!.id,current.activeStepId,position);}catch(cause){message(errorText(cause));}
  }
  function discardInsertedSteps(){
    const current=projectRef.current;
    if(!current.insertion||discardInsertion!==current.insertion)return;
    cancelTask();setEditCP(null);resetDrawingSelection();setDiscardInsertion(undefined);setInsertionFailure(null);
    commit(cancelDiagramInsertion(current),true,'cancel');setOverview(false);setTool('select');
    message('已取消插入，恢复原折序。');
  }
  async function completeInsertedSteps(){
    if(busy||imageBusy||!activeRef.current)return;
    flushFields();
    const draft=projectRef.current,last=draft.steps.at(-1)!;
    if(!draft.insertion||draft.activeStepId!==last.id)return;
    cancelTask();setInsertionFailure(null);
    const request=++ticket.current;
    setBusy({stepId:last.id,stateId:last.afterId,kind:'join'});
    try{
      const next=await geometry('finishInsertion',[draft],request,'正在核对 CP 折痕的位置和类型，并更新后续步骤的已有折痕…');
      if(!activeRef.current||projectRef.current!==draft)throw Error('核对期间草稿发生了变化，请重试。');
      commit(next,true,'apply');setInsertionFailure(null);resetDrawingSelection();setEditCP(null);setOverview(false);setTool('select');
      message('插入完成，已回到承接步骤。后续步骤的已有折痕已更新。');
    }catch(cause){
      if(mounted.current&&ticket.current===request){
        const text=errorText(cause);setInsertionFailure({owner:draft.insertion,text});message(text);
      }
    }finally{if(mounted.current&&ticket.current===request){task.current=null;setBusy(null);setComputeMessage('');}}
  }
  function exchangeCP(stateId:string|null){
    if(busy||confirmReplace||fileOpening||drawingDialogOpen)return;
    flushFields();clearDrawingSelection();setOverview(false);setPropertiesOpen(false);setEditCP(stateId);
  }
  function editSourceStep(stateId:string){
    const current=projectRef.current,s=current.steps.find(item=>item.id===current.activeStepId)!,access=getDiagramCPEditAccess(current,s.id,stateId);
    if(!access.ownerStepId)return;
    switchStep(access.ownerStepId);setEditCP(stateId);
    message('已切到来源步骤的操作后 CP；修改会同步到相邻步骤，原折图保留，来源变化后需重新计算。');
  }
  function unlockInitialCP(){
    const current=projectRef.current,s=current.steps.find(item=>item.id===current.activeStepId)!;
    if(current.insertion||current.steps[0].id!==s.id||busy)return;
    commit(updateDiagramFoldLink(current,s.id,{...(s.foldLink??defaultDiagramFoldLink()),enabled:false}));clearDrawingSelection();
    message('已停用本步 CP 联动，可编辑初始 CP；修改后请重新计算操作前 CP，再启用联动。原折图与操作后 CP 保留，可撤销。');
  }
  function deleteStep(){
    if(busy)return;
    flushFields();cancelTask();
    try{const current=projectRef.current,s=current.steps.find(s=>s.id===current.activeStepId)!,next=removeDiagramStep(current,s.id),cleared=next.steps.filter(st=>!st.pose&&current.steps.find(old=>old.id===st.id)?.pose).length;
      commit(next);setOverview(false);setTool('select');setSelection(emptySelection());setSelectedAnnotationIds([]);setCPHovered(null);setCPSelected(null);
      message('步骤已删除，CP 状态链已衔接，可撤销。'+(cleared?'来源 CP 已移除的折图需重新计算，原绘图标注已保留。':''));
    }catch(e){message(errorText(e));}
  }
  function hoverCP(stateId:string,hit:DiagramCPHit|null,point?:Point){queuePaperHover(hit?.kind==='face'?{kind:'cp',point}:null);setCPHovered(previous=>hit?(previous?.stateId===stateId&&previous.hit.kind===hit.kind&&previous.hit.index===hit.index?previous:{stateId,hit}):null);}
  function selectCP(stateId:string,hit:DiagramCPHit,point?:Point,fromDrawing=false){
    setSelectedImageId(null);setFixedHighlightShown(false);setLayerScopeEditing(false);
    const state=projectRef.current.states.find(item=>item.id===stateId);
    let edge:DiagramCPEdgeGeometry|undefined;
    try{if(hit.kind==='edge'&&state){const segment=diagramCPEdgeSegment(state,hit.index);edge={a:segment.a,b:segment.b};}}catch{}
    setCPSelected({stateId,hit,point,fromDrawing,...(edge?{edge}:{})});setSelectedAnnotationIds([]);setSelectedLineFaces({});setTab('drawing');setOverview(false);
    if(hit.kind==='edge')setTool('select');
  }
  function changeCPEdge(assignment:DiagramCPEdgeAssignment,action:'fold'|'precrease'='fold'){
    if(!cpSelected||cpSelected.hit.kind!=='edge'||busy)return;
    if(paperPulled){message('请切回平整状态或立体状态后再修改折痕。');return;}
    try{
      const current=projectRef.current,s=current.steps.find(item=>item.id===current.activeStepId)!;
      const source=current.states.find(item=>item.id===cpSelected.stateId)!,edge=diagramCPEdgeSegment(source,cpSelected.hit.index);
      const next=editDiagramCPEdge(current,s.id,source.id,cpSelected.hit.index,assignment,action);
      commit(next);
      const target=next.states.find(item=>item.id===s.afterId)!,index=findDiagramCPEdge(target,edge);
      if(index>=0)setCPSelected({stateId:target.id,hit:{kind:'edge',index},edge:{a:edge.a,b:edge.b},point:cpSelected.point});
      setSelectedAnnotationIds([]);
      message('操作后 CP 的此段已设为'+({V:'谷折',M:'峰折',F:'已有折痕'}[assignment])+(assignment!=='F'&&action==='precrease'?' · 预折后展开':'')+'，主图同步更新。');
    }catch(e){message(errorText(e));}
  }
  function resetDrawingSelection(){
    setFixedPrompt(null);
    setSelectedCalloutId(null);
    setSelectedImageId(null);setSelection(emptySelection());setSelectedAnnotationIds([]);setSelectedLineFaces({});setCPSelected(null);setCPHovered(null);
    setFixedHighlightShown(false);setFoldFaceCandidates([]);setFoldPickPoint(null);setLayerScopeEditing(false);setLayerOrderFace(undefined);
  }
  function clearDrawingSelection(preserveLineTool=false){
    resetDrawingSelection();setCommandActivation(n=>n+1);
    if(!preserveLineTool||tool!=='line'&&tool!=='polyline')setTool('select');
    message('已取消选择和当前绘制操作。');
  }
  function startFixedGuide(mode:'paper'|'cp'){
    resetDrawingSelection();setScopeCard(null);setLayerOrderEditing(false);setOrbitMode(false);
    setTab('drawing');setOverview(false);setPropertiesOpen(false);setEditCP(null);
    if(tablet)setTabletPanel('');
    if(mode==='cp'){
      setCPCollapsed(false,false);if(tablet)setTabletPanel('cp');
    }
    setTool(mode==='cp'?'select':'fixed');
    setFixedPrompt(fixedGuideOwner(projectRef.current,fileGeneration.current,mode));message('');
  }
  function startFacePick(){
    if(fixedUnavailable){message(fixedUnavailable);return;}
    startFixedGuide(paperVisible?'paper':'cp');
    if(!foldLink.enabled)message('选定固定纸面后将开启 CP 联动。');
    else if(foldLink.fixed)message('请点选新的固定纸面。确认之前会保留原来的固定面。');
  }
  // Selecting a fixed face can update startingFace in the after CP. This
  // specific committed edit is a prerequisite of the pending Next command.
  // It must not invalidate the button itself. Geometry keeps its real revision.
  const fixedControlRevisions=useRef(new WeakMap<DiagramCPState,number>());
  function finishFixedPick(){
    learnerOperation(guideDocumentId,window.event)?.('business.fixed',{stepId:projectRef.current.activeStepId});
    if(learningPractice?.tutorial&&fixedGuide){
      const chosen=projectRef.current.states.find(st=>st.id===after.id);
      if(chosen)fixedControlRevisions.current.set(chosen,fixedControlRevisions.current.get(after)??after.revision);
    }
    if(fixedGuide)setFixedPrompt(fixedGuideOwner(projectRef.current,fileGeneration.current,'ready'));
    setCPSelected(null);setCPHovered(null);
    setFixedHighlightShown(true);setTool('select');setFoldFaceCandidates([]);setFoldPickPoint(null);
  }
  function dismissFixedGuide(){
    setFixedPrompt(null);
    if(fixedGuide?.mode!=='ready'){
      setTool('select');setFoldFaceCandidates([]);setFoldPickPoint(null);
      setCPSelected(null);setFixedHighlightShown(!!foldLink.fixed);
    }
  }
  function linkedForFix(current:DiagramProject,s:DiagramProject['steps'][number],basis:DiagramCPState){
    if(s.foldLink?.enabled)return current;
    const enabled=updateDiagramFoldLink(current,s.id,{...(s.foldLink??defaultDiagramFoldLink()),enabled:true});
    const initialAfter=enabled.states.find(st=>st.id===s.afterId)!;
    return diffDiagramFoldCP(basis.doc,initialAfter.doc).length?adoptDiagramFoldCP(enabled,s.id,initialAfter.doc):
      reconcileDiagramFoldAnnotations(enabled,s.id,s.annotations??[],enabled.steps.find(st=>st.id===s.id)!.foldLink!);
  }
  function fixCP(face:number,pick:typeof cpSelected=cpSelected){
    if(!pick||!pose||busy||paperPulled||stale)return;
    try{
      const current=projectRef.current,s=current.steps.find(s=>s.id===current.activeStepId)!,state=current.states.find(st=>st.id===pick.stateId)!;
      if(s.pose?.sourceStateId!==s.beforeId)throw new Error('请计算操作前 CP，再固定本步的纸面或顶点。');
      const beforeState=current.states.find(st=>st.id===s.beforeId)!;
      let next=linkedForFix(current,s,beforeState);
      const config=next.steps.find(st=>st.id===s.id)!.foldLink!;
      const afterState=next.states.find(st=>st.id===s.afterId)!,fixed=fixedDiagramCPSelection(s.pose,state,pick.hit,face,afterState.doc,pick.point,beforeState);
      const doc=setStartingFace(afterState.doc,diagramFoldStartingFace(afterState.doc,fixed));
      next=updateDiagramFoldLink(next,s.id,{...config,fixed});if(JSON.stringify(doc)!==JSON.stringify(afterState.doc))next=updateDiagramCP(next,afterState.id,doc);
      commit(next);finishFixedPick();message(`${pick.hit.kind==='face'?'纸面 F':'顶点 V'}${pick.hit.index+1} 已固定，参考主图纸面 F${face+1}；下一步沿用其位置和朝向。`);
    }catch(e){message(errorText(e));}
  }
  function unfixCP(){
    if(busy)return;
    setFixedHighlightShown(false);
    try{const current=projectRef.current,s=current.steps.find(s=>s.id===current.activeStepId)!,{fixed:_fixed,...settings}=s.foldLink??defaultDiagramFoldLink();let next=updateDiagramFoldLink(current,s.id,settings);const state=next.states.find(st=>st.id===s.afterId)!,doc=clearStartingFace(state.doc);if(doc!==state.doc)next=updateDiagramCP(next,state.id,doc);commit(next);if(fixedGuide&&!projectRef.current.steps.find(item=>item.id===s.id)?.foldLink?.fixed)startFixedGuide(paperVisible?'paper':'cp');message('已取消固定，可重新选择纸面或顶点。');}catch(e){message(errorText(e));}
  }
  function stepCommand(event:Event,action?:()=>void){
    const command=action===deleteStep?'delete':action?'other':'next';
    const blocked=blockedDiagramCommand(guideDocumentId,command);
    if(blocked){message(blocked);return;}
    const finish=beginStepCommand(guideDocumentId,event,command);
    const previous=projectRef.current.activeStepId;
    const settle=(success:StepOutcome)=>{
      if(success==='fixed-required'){finish(success);return;}
      const target=projectRef.current.activeStepId;
      if(!success||target===previous){finish(false);return;}
      // The step effect owns the receipt until the inherited fold has committed.
      if(pendingNext.current?.stepId===target)pendingNext.current.finish=finish;
      else finish(true);
    };
    if(!action)return void nextStep(settle);
    let success=false;
    try{action();success=true;}finally{settle(success);}
  }
  async function nextStep(settle?:(success:StepOutcome)=>void){
    if(busy){settle?.(false);return;}
    if(fixedGuide?.fixed&&fixedGuide.mode!=='ready'){
      message('请先选择新的固定纸面，或取消重选以沿用原固定面。');settle?.(false);return;
    }
    let success=false;
    flushFields();cancelTask();
    let stage='validate';const request=++ticket.current;
    recordActivity('diagram.next.start',{count:projectRef.current.steps.findIndex(s=>s.id===projectRef.current.activeStepId)+1,stage});
    try{
      const current=projectRef.current,currentStep=current.steps.find(s=>s.id===current.activeStepId)!,source=current.states.find(s=>s.id===currentStep.afterId)!;
      const basis=current.states.find(state=>state.id===currentStep.beforeId)!;
      const returnTarget=getDiagramReturnTarget(current,currentStep.id);
      if(!returnTarget&&hasCPSourceBindings(currentStep)&&currentStep.pose&&(currentStep.pose.sourceStateId!==basis.id||currentStep.pose.sourceRevision!==basis.revision))throw Error('操作前 CP 已变化，请重新计算操作前 CP 后再进入下一步。');
      // Next reads the existing CP; its permission is independent of the
      // editing lock on a pulled illustration. Source freshness is still checked.
      if(currentStep.foldLink?.enabled&&!currentStep.simulationSurface&&!returnTarget&&!isDiagramPaperPulled(currentStep)){const access=getDiagramCPEditAccess(current,currentStep.id,source.id);if(!access.editable)throw Error(access.reason);}
      if(returnTarget){
        stage='return-step';
        const next=advanceDiagramReturnStep(current),number=current.steps.findIndex(candidate=>candidate.id===returnTarget.id)+1;
        pendingNext.current=null;setEditCP(null);commit(next,true,'autoNext');setOverview(false);setTool('select');setSelection(emptySelection());
        success=true;recordActivity('diagram.next.success',{stage,count:next.steps.findIndex(candidate=>candidate.id===next.activeStepId)+1,target:number});
        message(`已进入下一步，恢复第 ${number} 步的聚合状态；期间产生的折痕已保留为已有折痕。`);
        return;
      }
      setEditCP(null);
      if(currentStep.foldLink?.enabled&&!currentStep.simulationSurface){
        stage='cp-source';
        const beforeState=current.states.find(s=>s.id===currentStep.beforeId)!;
        if(!currentStep.pose||currentStep.pose.sourceStateId!==beforeState.id)throw new Error('请先计算操作前 CP 再执行本步折叠。');
        // The after CP is authoritative for the next solve. Generating an
        // unused drawing overlay here made its preview budget block Next.
        // Source revisions are checked above; normalization and the full fold
        // calculation below retain their geometry/topology validation.
      }
      const beforeState=current.states.find(s=>s.id===currentStep.beforeId)!;
      setBusy({stepId:currentStep.id,stateId:source.id,kind:'fold'});
      const fixed=currentStep.foldLink?.enabled?currentStep.foldLink.fixed:undefined;
      const {cleaned,activeFold}=await geometry('prepare',[fixed?undefined:beforeState.doc,source.doc],request,'正在整理操作后 CP，准备进入下一步…');
      if(projectRef.current!==current)throw Error('工程在准备期间发生变化，请重试下一步。');
      if(currentStep.foldLink?.enabled&&!currentStep.simulationSurface&&activeFold&&!currentStep.foldLink.fixed){
        recordActivity('diagram.next.wait',{stage:'fixed-side',result:'requires-fixed-side'});
        if((!learningPractice||learningPractice.tutorial)&&!isDiagramPaperPulled(currentStep)&&activeRef.current&&mounted.current&&ticket.current===request){
          const canUseCP=afterDetached!==currentStep.id;
          if(!paperVisible&&!canUseCP){message('请先显示主图纸面，或将操作后 CP 收回当前窗口，再选择固定侧。');return;}
          startFixedGuide(!paperVisible?'cp':'paper');
          settle?.('fixed-required');settle=undefined;
        }else{
          setTab('drawing');setTool('fixed');message('请在主图点选本次保持不动的部分，再进入下一步。');
        }
        return;
      }
      stage='step-chain';
      const base=cleaned.changed?updateDiagramCP(current,source.id,cleaned.doc):current;
      let next=advanceDiagramStep(base);
      const created=next.steps.length>current.steps.length;
      if(!next.steps.find(item=>item.id===next.activeStepId)?.pose&&currentStep.pose&&!currentStep.simulationSurface&&
          JSON.stringify(currentStep.pose.sourceDoc)===JSON.stringify(cleaned.doc))next=inheritDiagramCurrentPose(next,currentStep.id,next.activeStepId);
      const target=next.steps.find(s=>s.id===next.activeStepId)!,origin=next.states.find(s=>s.id===target.pose?.sourceStateId);
      const needsFold=!target.simulationSurface&&(!target.pose||target.pose.result.geometry.status!=='ready'||target.pose.sourceRevision!==origin?.revision||!!currentStep.foldLink?.enabled&&target.pose.sourceStateId!==target.beforeId);
      if(needsFold){
        const lessonFold=lessonResults?.lookup(base,cleaned.doc);
        let inheritedFixed=fixed;
        if(!lessonFold?.result&&!inheritedFixed&&!activeFold&&currentStep.pose&&!isDiagramPaperPulled(currentStep)&&!await geometry('activeFold',[currentStep.pose.sourceDoc,cleaned.doc],request,'正在核对预折材料…'))inheritedFixed=await geometry('anchor',[currentStep.pose,cleaned.doc],request,'正在定位预折后的固定纸面…');
        if(projectRef.current!==current)throw Error('计算期间步骤内容发生了变化，请重试。');
        const inherit={stepId:target.id,stateId:target.beforeId,history:!created,lessonFold,fixed:inheritedFixed,view:getDiagramStepInitialView(next,target.id),sourcePose:currentStep.pose??undefined,sourceFixed:fixed,
          normalizedDoc:!cleaned.changed&&target.beforeId===source.id?source.doc:undefined};
        pendingNext.current=inherit;
      }
      commit(next,created||cleaned.changed,'autoNext');setOverview(false);setTool('select');setSelection(emptySelection());
      success=true;recordActivity('diagram.next.success',{stage:needsFold?'pending-fold':'existing-pose',count:next.steps.findIndex(s=>s.id===target.id)+1});
      message(needsFold?(pendingNext.current?.lessonFold?.result?'已核对本步操作，正在载入随课折图。':'已进入下一步，正在根据上一操作后 CP 生成平折图。'):'已进入下一步，保留本步已有折图。');
    }catch(e){if(!mounted.current||ticket.current!==request)return;pendingNext.current=null;recordActivity('diagram.next.error',{stage,reason:errorText(e)},'error');message(errorText(e));}
    finally{if(mounted.current&&ticket.current===request){task.current=null;setBusy(null);setComputeMessage('');}settle?.(success);}
  }
  useEffect(()=>{if(editorCPTarget&&(!active||libraryOpen||editorCPTarget.owner!==project))setEditorCPTarget(null);},[active,libraryOpen,project,editorCPTarget]);
  function applyCP(stateId:string,next:Doc,warnings:string[]=[]):boolean{try{
    const current=projectRef.current,currentStep=current.steps.find(s=>s.id===current.activeStepId)!,access=getDiagramCPEditAccess(current,currentStep.id,stateId);
    if(!access.editable)throw Error(access.reason);
    const cleaned=normalizeDiagramCP(next),updated=applyDiagramCPEdit(current,currentStep.id,stateId,cleaned.doc);
    cancelTask();commit(updated);clearDrawingSelection();
    message('CP 已更新'+(stateId===currentStep.afterId&&currentStep.foldLink?.enabled?'，主图折痕已同步。':'，已有折图保留；来源变化的步骤请重新计算。')+[...cleaned.warnings,...warnings].join(''));return true;
  }catch(e){message(errorText(e));return false;}}
  function updateAfterCreases(){
    flushFields();cancelTask();
    try{
      const current=projectRef.current,s=current.steps.find(item=>item.id===current.activeStepId)!,source=current.states.find(state=>state.id===s.beforeId)!;
      if(isDiagramPaperPulled(s))throw Error('请切回平整状态或立体状态后更新主图折痕。');
      if(!s.pose||s.pose.sourceStateId!==source.id||s.pose.sourceRevision!==source.revision)throw Error('请先计算操作前 CP，再更新主图折痕。');
      commit(updateDiagramFoldDrawingFromCP(current,s.id));clearDrawingSelection();
      message('操作后 CP 的新增与修改折痕已更新到主图；纸张姿态保留，下一步再计算折后结果。');
    }catch(e){message(errorText(e));}
  }
  function adoptCurrent(stateId:string){
    if(paperPulled){message('请切回平整状态或立体状态后再采用新的 CP 模型。');return;}
    if(!model?.result.geometry.vertices.length||model.result.geometry.status!=='ready'){message('折痕编辑区还没有可采用的平折模型。');return;}
    cancelTask();try{
      const current=projectRef.current,s=current.steps.find(item=>item.id===current.activeStepId)!,access=getDiagramCPEditAccess(current,s.id,stateId);
      if(!access.editable)throw Error(access.reason);
      const cleaned=normalizeDiagramCP(model.doc);
      let next=applyDiagramCPEdit(current,s.id,stateId,cleaned.doc);
      // A linked step always keeps its before pose as the mapping basis.
      if(s.foldLink?.enabled&&stateId===s.afterId){commit(next);clearDrawingSelection();message('操作后 CP 已采用，主图折痕同步；操作前纸面姿态保留。');return;}
      if(cleaned.changed){commit(next);setSelection(emptySelection());message('来源 CP 已自动整理，正在重新计算本步折图。');void compute(stateId);return;}
      next=adoptDiagramPose(next,s.id,stateId,model.result);
      if(stateId===s.beforeId&&hasCPSourceBindings(s)&&s.pose){
        const sourceChanged=s.pose.sourceStateId!==stateId||s.pose.sourceRevision!==next.states.find(state=>state.id===stateId)!.revision;
        if(sourceChanged)next=adoptDiagramFoldCP(next,s.id,next.states.find(state=>state.id===s.afterId)!.doc,s.pose);
        else if(s.foldLink?.enabled)next=refreshDiagramFoldDrawing(next,s.id,undefined,false,s.pose);
      }
      commit(next);setSelection(emptySelection());message('已将当前平折模型及其来源 CP 复制到本步骤。');
    }catch(e){message(errorText(e));}
  }
  function regenerateCleanPose(){
    if(busy)return;
    if(paperPulled){message('请切回平整状态或立体状态后再整理来源 CP。');return;}
    flushFields();
    const current=projectRef.current.steps.find(item=>item.id===projectRef.current.activeStepId)?.pose;
    if(!current){message('请先为本步骤生成折图。');return;}
    if(!projectRef.current.states.some(state=>state.id===current.sourceStateId)){message('折图来源 CP 不存在，无法重新生成。');return;}
    void compute(current.sourceStateId,false,true,true);
  }
  async function changeSpatialCamera(camera:DiagramSpatialPose['camera'],prepared?:DiagramSpatialCameraJob):Promise<boolean>{
    if(busy||paperPulled||stale)return false;
    flushFields();cancelTask();
    const original=projectRef.current,s=original.steps.find(item=>item.id===original.activeStepId)!,snapshot=s.pose;
    if(!snapshot?.spatial)return false;
    if(sameSpatialCamera(snapshot.spatial.camera,camera))return true;
    const request=++ticket.current,generation=fileGeneration.current;
    const history=original.steps.slice(0,original.steps.findIndex(item=>item.id===s.id)).flatMap(item=>item.paperStates?.spatial?[item.paperStates.spatial]:item.paperStates?.flat?[item.paperStates.flat]:item.pose?[item.pose]:[]);
    history.push(snapshot);
    let answer:Awaited<ReturnType<typeof startDiagramSpatialReprojection>['promise']>|undefined;
    try{
      const job=prepared??startDiagramSpatialReprojection(snapshot,camera,history);
      const pending:FlatFoldTask={promise:job.promise.then(value=>{answer=value;return value.result;}),cancel:job.cancel};
      task.current=pending;setBusy({stepId:s.id,stateId:snapshot.sourceStateId,kind:'camera'});setComputeMessage('正在确认新视角下的纸面遮挡，折角保持不变…');
      await pending.promise;
      if(!mounted.current||ticket.current!==request)return false;
      task.current=null;setBusy(null);setComputeMessage('');
      const latest=projectRef.current,current=latest.steps.find(item=>item.id===s.id);
      if(generation!==fileGeneration.current||latest.activeStepId!==s.id||current?.pose!==snapshot){message('工程或纸面已变化，未应用旧视角。');return false;}
      const next=applyDiagramSpatialCamera(latest,s.id,answer!);
      commit(next);resetDrawingSelection();
      message('视角已保存，折痕角度与固定纸面保持不变。');return true;
    }catch(error){
      if(mounted.current&&ticket.current===request){task.current=null;setBusy(null);setComputeMessage('');message('视角未更新，已保留原视角。'+errorText(error)+captureSpatialDiagnostic(error,original));}
      return false;
    }
  }
  async function compute(stateId:string,reanalyse=false,history=true,preserveView=false,inherit?:DiagramNextInheritance,camera?:DiagramSpatialPose['camera'],mode?:'flat'|'spatial'){
    const report=!inherit&&!reanalyse?learnerOperation(guideDocumentId,window.event):undefined;
    const record=!inherit&&!reanalyse?recordingGesture(guideDocumentId,window.event,'diagram-main'):undefined;
    cancelTask();setFoldFailure(null);let p=projectRef.current,state=p.states.find(item=>item.id===stateId);
    const rememberFailure=(text:string)=>{
      if(reanalyse||learningPractice||p!==projectRef.current)return;
      const row=p.steps.find(item=>item.id===p.activeStepId);
      if(!row||row.beforeId!==stateId)return;
      const beforeCP=p.states.find(item=>item.id===row.beforeId),afterCP=p.states.find(item=>item.id===row.afterId);
      if(beforeCP&&afterCP)setFoldFailure({id:row.id,before:beforeCP,after:afterCP,pose:row.pose,message:text,inherited:!!inherit});
    };
    const source=inherit?'autoNext':undefined;
    if(!state){message('找不到本次计算的 CP 状态。');return;}
    const operation=reanalyse?'layers':'fold';
    recordActivity('diagram.compute.start',{stage:operation,count:p.steps.findIndex(s=>s.id===p.activeStepId)+1,segments:state.doc.segments.length});
    if(!reanalyse&&inherit?.normalizedDoc!==state.doc){const preparationRequest=++ticket.current;
      if(record){const phase=p.steps.find(step=>step.id===p.activeStepId)?.beforeId===stateId?'before':'after',revision=state.revision;
        recordedComputation.current={request:preparationRequest,end:outcome=>record({kind:'solve',phase,state:stateId,revision,solved:false,outcome})};}
      setBusy({stepId:p.activeStepId,stateId,kind:'fold'});try{
      const cleaned=await geometry('normalize',[state.doc],preparationRequest,'正在整理本步 CP…');
      if(ticket.current!==preparationRequest||!mounted.current)return;
      if(projectRef.current!==p)throw Error('工程在准备期间发生变化，请重新计算。');
      if(cleaned.changed&&!(p.insertion&&p.steps[0].beforeId===stateId)){p=updateDiagramCP(p,stateId,cleaned.doc);commit(p,history,source);state=p.states.find(item=>item.id===stateId)!;}
    }catch(e){if(recordedComputation.current?.request===preparationRequest){recordedComputation.current.end('failed');recordedComputation.current=undefined;}if(mounted.current&&ticket.current===preparationRequest){task.current=null;setBusy(null);setComputeMessage('');recordActivity('diagram.compute.error',{stage:'normalize-cp',reason:errorText(e)},'error');rememberFailure(errorText(e));message(errorText(e));}return;}}
    const s=p.steps.find(item=>item.id===p.activeStepId)!;
    if(mode==='spatial'&&!hasNonFlatFoldAngles(state.doc)){recordedComputation.current?.end('failed');recordedComputation.current=undefined;task.current=null;setBusy(null);setComputeMessage('');message('折痕角度均为 0° 或 180°，请使用平整状态。');return;}
    let fixed=!reanalyse?(inherit?.fixed??(stateId===s.afterId&&s.foldLink?.enabled?s.foldLink.fixed:undefined)):undefined;
    if(mode==='flat'&&fixed?.spatialTransform)fixed=undefined;
    const request=++ticket.current,revision=state.revision,snapshot=s.pose,diagnosticSource=projectRef.current;
    if(record)recordedComputation.current={request,end:outcome=>record({kind:'solve',phase:s.beforeId===stateId?'before':'after',solved:false,outcome,state:stateId,revision})};
    try{
      // A view lock also preserves the material frame when the same folds are
      // solved again; a different default root must not turn the saved drawing.
      // Restoring a legacy pulled illustration deliberately replaces its shape.
      setBusy({stepId:s.id,stateId,kind:reanalyse?'layers':'fold'});
      if(!reanalyse&&!fixed&&s.orientationLocked&&snapshot&&!isDiagramPaperPulled(s)&&!await geometry('activeFold',[snapshot.sourceDoc,state.doc],request,'正在核对固定侧折痕…'))fixed=await geometry('anchor',[snapshot,state.doc],request,'正在定位保持不动的纸面…');
      const origin=reanalyse&&snapshot?null:fixed?{face:diagramFoldStartingFace(state.doc,fixed),stale:false}:resolveStartingFace(state.doc,buildDiagramFold(state.doc).graph),sourceWarning=origin?.stale?'原起始面设置已失效，本次采用默认起始面。':'';
      let spatial:DiagramSpatialPose|undefined;
      const spatialMode=mode?mode==='spatial':reanalyse&&snapshot?!!snapshot.spatial:hasSpatialFoldAngles(state.doc)||!!snapshot?.spatial||!!inherit?.sourcePose?.spatial;
      const branchPreference=!spatialMode&&!reanalyse?diagramBranchFoldPreference(p,s,state,fixed||state.doc.flatFold?origin?.face:undefined):undefined;
      const prepared=inherit?.lessonFold?.result;
      let result:FlatFoldResult,layerInheritance='';
      if(prepared){
        if(spatialMode||reanalyse)throw Error('随课平折姿态不适用于当前操作。');
        result=prepared;
        layerInheritance='已采用随课保存的折图和纸层顺序。';
      }else{
      const nextTask:FlatFoldTask=spatialMode?(()=>{
        const root=origin?.face??snapshot?.result.geometry.startingFace??0;
        const stepPosition=p.steps.findIndex(step=>step.id===s.id),priorStep=p.steps[stepPosition-1];
        const retryAnchor=!fixed&&!inherit&&!reanalyse&&!origin?.stale?diagramSpatialRetryAnchor(p,stepPosition,stateId,state!.doc,root):undefined;
        if(retryAnchor)inherit={fixed:retryAnchor,sourceFixed:retryAnchor,sourcePose:priorStep.pose??undefined};
        const stationary=fixed??retryAnchor??(snapshot?.spatial?{point:[0,0] as Point,matrix:[1,0,0,1,0,0] as import('../app/diagramFoldLinkTypes').DiagramFoldMatrix,spatialTransform:snapshot.spatial.faceTransforms[root]}:undefined);
        // Manual retry on an empty step needs the same contact ancestry as Next.
        const previous=inherit?.sourcePose??snapshot??(priorStep?.afterId===s.beforeId?priorStep.pose:undefined)??undefined;
        const history=p.steps.slice(0,stepPosition+1).flatMap(step=>step.paperStates?.spatial?[step.paperStates.spatial]:step.paperStates?.flat?[step.paperStates.flat]:step.pose?[step.pose]:[]);
        if(previous&&history.at(-1)!==previous)history.push(previous);
        const job=startDiagramSpatialPose([state!.doc,root,stationary,previous,hasNonFlatFoldAngles(state!.doc)?camera??previous?.spatial?.camera??spatialCamera:DEFAULT_DIAGRAM_SPATIAL_CAMERA],history);
        return {promise:job.promise.then(answer=>{spatial=hasNonFlatFoldAngles(state!.doc)?answer.spatial:undefined;return answer.result;}),cancel:job.cancel};
      })():reanalyse&&snapshot?startFlatLayerReanalysis(snapshot.result,{timeoutMs:Infinity,solutionIndex:requestedDiagramLayerSolutionIndex(snapshot),constraints:snapshot.result.layers.constraints},snapshot.sourceDoc):startFlatFold(state.doc,{flatCreases:'marks',solutionIndex:branchPreference?.solutionIndex??0,startingFace:branchPreference?.startingFace??origin?.face??0,timeoutMs:Infinity,onProgress:r=>{if(mounted.current&&ticket.current===request)setComputeMessage(sourceWarning+r.geometry.message);}});
      task.current=nextTask;setBusy({stepId:s.id,stateId,kind:reanalyse?'layers':'fold'});setComputeMessage(spatialMode?'正在按设定折角构建空间纸面并确认遮挡…':reanalyse?'正在分析修改后模型的遮挡关系…':sourceWarning+'正在构建平折几何…');
      result=await nextTask.promise;
      let checkAlignedLayers=false;
      if(!spatialMode&&mounted.current&&ticket.current===request&&fixed&&result.geometry.status==='ready'){
        const vertices=result.geometry.vertices;
        result=await geometry('align',[state.doc,result,fixed],request,'正在对齐固定侧纸面…');
        // Even a tiny rotation can create new positive-area overlap cells.
        checkAlignedLayers=result.layers.status==='unknown'||result.layers.status==='solved'&&result.geometry.vertices.some(([x,y],i)=>x!==vertices[i][0]||y!==vertices[i][1]);
      }
      if(!spatialMode&&mounted.current&&ticket.current===request&&inherit?.sourcePose&&result.geometry.status==='ready'){
        let retainedAfterFailure=false;
        try{
          const {stationary,turned}=await geometry('layerPlan',[inherit.sourcePose,state.doc,result,!branchPreference&&!result.layers.constraints?.length],request,'正在匹配固定纸层与共同翻折的纸层…');
          if(!mounted.current||ticket.current!==request)return;
          const preferences=turned.length?[...stationary,...turned]:stationary;
          if(preferences.length){
            const matches=(answer:FlatFoldResult,wanted:FlatLayerPreference[])=>answer.layers.status==='solved'&&answer.layers.selfDiagnosis?.status==='verified'&&
              relativeLayerConstraintsMatch(answer.geometry.vertices,answer.geometry.faces,answer.layers.faceOrders??[],wanted);
            const choose=(wanted:FlatLayerPreference[])=>{
              if(!checkAlignedLayers&&!result.layers.constraints?.length&&result.layers.solutionIndex===0&&matches(result,wanted))return result;
              const candidate=startFlatLayerReanalysis(result,{solutionIndex:0,layerPreferences:wanted,constraints:result.layers.constraints,timeoutMs:Infinity},state.doc);
              task.current=candidate;setComputeMessage('正在核对本步的合法层序…');
              return candidate.promise;
            };
            let answer=await choose(preferences);
            if(!mounted.current||ticket.current!==request)return;
            // A soft preference may yield a valid fallback that does not
            // preserve stationary layers. Give those their original priority.
            const together=turned.length>0&&matches(answer,preferences);
            if(turned.length&&!together&&stationary.length&&!matches(answer,stationary)){
              answer=await choose(stationary);
              if(!mounted.current||ticket.current!==request)return;
            }
            if(answer.layers.status==='solved'){
              result=answer;checkAlignedLayers=false;
              layerInheritance=together?'重叠纸层已一起翻折。':answer.warnings.find(warning=>warning.startsWith('[纸层继承]'))?.replace(/^\[纸层继承\]\s*/,'')??
                (turned.length?'共同翻折的偏好未能确认，已按原有纸层关系选解。':'已沿用未改动纸面的纸层顺序。');
            }else {retainedAfterFailure=true;layerInheritance='原纸层偏好未能确认，已保留本步计算结果。'+answer.layers.message;}
          }
        }catch(cause){
          retainedAfterFailure=true;layerInheritance='纸层偏好未能继承，已保留本步计算结果。'+errorText(cause);
        }
        if(retainedAfterFailure)result={...result,warnings:[...result.warnings,'[纸层继承] '+layerInheritance]};
      }
      if(checkAlignedLayers&&mounted.current&&ticket.current===request){
        const layerTask=startFlatLayerReanalysis(result,{timeoutMs:Infinity,solutionIndex:result.layers.solutionIndex??0},state.doc);
        task.current=layerTask;setComputeMessage('已保持固定侧，正在确认折后纸层顺序…');result=await layerTask.promise;
      }
      }
      if(!mounted.current||ticket.current!==request)return;
      task.current=null;setBusy(null);setComputeMessage('');
      const latest=projectRef.current,current=latest.steps.find(item=>item.id===s.id),cp=latest.states.find(item=>item.id===stateId);
      if(latest.activeStepId!==s.id||cp?.revision!==revision||!current||(reanalyse&&current.pose!==snapshot)){message('计算来源已变化，未覆盖当前折图。');return;}
      if(result.geometry.status!=='ready'||!result.geometry.vertices.length){recordActivity('diagram.compute.error',{stage:'fold-geometry',status:result.geometry.status,reason:result.geometry.message},'error');rememberFailure(sourceWarning+result.geometry.message);message(sourceWarning+result.geometry.message);return;}
      const completed=sourceWarning?{...result,warnings:[...result.warnings,sourceWarning]}:result;
      let next=reanalyse?updateDiagramPoseResult(latest,s.id,completed,spatial):adoptDiagramPose(latest,s.id,stateId,completed,inherit?.view??{...getDiagramStepInitialView(latest,s.id),cameras:{}},spatial);
      if(preserveView&&current.pose&&!reanalyse)next=updateDiagramPoseView(next,s.id,{...poseView(current.pose),cameras:{}});
      const linkedStep=next.steps.find(st=>st.id===s.id)!,sourceChanged=!!current.pose&&(current.pose.sourceStateId!==stateId||current.pose.sourceRevision!==revision);
      const hasLinkedDrawing=hasCPSourceBindings(linkedStep);
      if(stateId===s.beforeId&&hasLinkedDrawing){
        if(!reanalyse&&linkedStep.foldLink){const {fixed:_oldFixed,...settings}=linkedStep.foldLink;next=updateDiagramFoldLink(next,s.id,{...settings,selectedFaces:sourceChanged?[]:settings.selectedFaces});setFoldFaceCandidates([]);setFoldPickPoint(null);}
        try{
          if(sourceChanged||linkedStep.foldLink?.enabled){
            const selected=next.steps.find(st=>st.id===s.id)!,beforeCP=next.states.find(st=>st.id===s.beforeId)!,afterCP=next.states.find(st=>st.id===s.afterId)!;
            const drawingPose=!reanalyse&&selected.annotations?.some(mayExtendBeyondPaper)?current.pose??undefined:undefined;
            setBusy({stepId:s.id,stateId,kind:'fold'});
            if(sourceChanged){
              const answer=await geometry('adoptCP',[selected,beforeCP,afterCP,drawingPose],request,'正在同步当前步骤的折痕…');
              if(answer.changed)next=updateDiagramCP(next,afterCP.id,answer.doc);
              next=updateDiagramFoldLink(updateDiagramAnnotations(next,s.id,answer.annotations),s.id,answer.settings);
            }else{
              const annotations=await geometry('refresh',[selected,beforeCP,afterCP,reanalyse,drawingPose],request,'正在生成当前步骤的折痕显示…');
              next=updateDiagramAnnotations(next,s.id,annotations);
            }
          }
        }
        catch(cause){
          if(!mounted.current||ticket.current!==request)return;
          // Keep the drawing and its original paper together on projection
          // failure. Unlock the after CP so the user can repair it.
          const recovery=current.pose?latest:next;
          const settings=recovery.steps.find(st=>st.id===s.id)!.foldLink??defaultDiagramFoldLink();
          const {fixed:_fixed,generated:_generated,...rest}=settings;
          task.current=null;setBusy(null);setComputeMessage('');
          commit(updateDiagramFoldLink(recovery,s.id,{...rest,enabled:false,selectedFaces:[]}),history);clearDrawingSelection();
          recordActivity('diagram.compute.error',{stage:'cp-sync',result:'link-disabled',reason:errorText(cause)},'error');
          message('折痕同步失败，已暂时停用 CP 联动，请检查操作后 CP。'+errorText(cause));return;
        }
      }
      let fixedInheritance='';
      const completedStep=next.steps.find(st=>st.id===s.id)!;
      if(inherit?.sourcePose&&inherit.sourceFixed&&!completedStep.foldLink?.fixed&&completedStep.pose){
        setBusy({stepId:s.id,stateId,kind:'fold'});
        const inherited=await geometry('fixed',[inherit.sourcePose,completedStep.pose,inherit.sourceFixed,completedStep.afterId,next.states.find(st=>st.id===completedStep.afterId)!.doc],request,'正在核对固定纸面的继承…');
        if(inherited){next=updateDiagramFoldLink(next,s.id,{...(completedStep.foldLink??defaultDiagramFoldLink()),fixed:inherited});fixedInheritance='已沿用未改动的固定纸面。';}
        else fixedInheritance='纸面已重新分区，下次折叠时需重新选固定侧。';
      }
      // Layer analysis updates only the active snapshot; it never changes the paper state.
      if(!reanalyse)next=retainDiagramPaperStates(next,s.id,current);
      task.current=null;setBusy(null);setComputeMessage('');commit(next,history,source);
      const committed=projectRef.current.steps.find(row=>row.id===s.id)?.pose;
      if(inherit?.lessonFold&&committed?.sourceStateId===stateId&&committed.sourceRevision===revision)
        lessonResults?.rememberFold(inherit.lessonFold.key,state.doc,committed.result);
      if((report||record)&&projectRef.current.activeStepId===s.id&&ticket.current===request){
        const phase=s.beforeId===stateId?'before':'after',solved=result.geometry.status==='ready'&&result.layers.status==='solved'&&committed?.sourceStateId===stateId&&committed?.sourceRevision===revision&&committed.result.layers.status==='solved';
        report?.('business.solve',{phase,solved});if(recordedComputation.current?.request===request)recordedComputation.current=undefined;record?.({kind:'solve',state:stateId,revision,phase,solved});
      }
      const calibrated=result.layers.calibratedContactPairs;
      recordActivity(result.layers.status==='solved'?'diagram.compute.success':'diagram.compute.result',{stage:operation,status:result.layers.status,count:result.geometry.faces.length,...(spatial?.flatHingeCalibration?{method:'flat-hinge-calibration'}:calibrated?{method:'contact-calibration'}:{}),...(result.layers.status!=='solved'?{reason:result.layers.message}:{})},result.layers.status==='solved'?'info':'warning');
      const calibration=spatial?.flatHingeCalibration?'已按平折铰链自动校准纸面位置，并验证了层序。':calibrated?`已自动校准并确认 ${calibrated} 对纸面的接触。`:'';
      const notice=spatial?'本步空间姿态已生成，纸面实际停在设定折角。'+calibration+layerInheritance:
        diagramLayerNotice(result,numbering.stepLabels.get(s.id)??String(stepIndex+1),calibration,layerInheritance);
      setSelection(emptySelection());message(sourceWarning+notice+fixedInheritance);
      return committed?.sourceStateId===stateId&&committed.sourceRevision===revision&&committed.result.geometry.status==='ready';
    }catch(e){if(mounted.current&&ticket.current===request){setBusy(null);task.current=null;setComputeMessage('');recordActivity('diagram.compute.error',{stage:operation,reason:errorText(e)},'error');rememberFailure(errorText(e));message(errorText(e)+captureSpatialDiagnostic(e,diagnosticSource));}}
    finally{if(recordedComputation.current?.request===request){recordedComputation.current.end('failed');recordedComputation.current=undefined;}}
  }
  function move(selection:FoldedVertexSelection,destination:Point,view?:ModelViewState,editPose?:DiagramPose){
    const p=projectRef.current,s=p.steps.find(item=>item.id===p.activeStepId)!;if(!s.pose)return;
    try{
      if(s.paperStates?.spatial&&s.paperStates.active==='flat')throw Error('已有立体状态，请先切换到立体状态再拖角。');
      const previous=editPose??s.pose;
      if(previous.result!==s.pose.result||previous.sourceStateId!==s.pose.sourceStateId||previous.sourceRevision!==s.pose.sourceRevision)throw Error('拖角期间纸面已变化，请重新选择这个点。');
      const moved=moveDiagramPaperVertices(previous,selection,destination);if(moved===previous)return;
      let next=updateDiagramPaperPose(p,s.id,moved);
      if(view)next=updateDiagramPoseView(next,s.id,view);
      const nextPose=next.steps.find(st=>st.id===s.id)!.pose!;
      next=updateDiagramAnnotations(next,s.id,followDiagramPaperAnnotations(previous,nextPose,s.annotations??[]));
      // A drawing-only pull does not move the operation's fixed material face.
      if(s.foldLink?.enabled)next=refreshDiagramFoldDrawing(next,s.id);
      next=recordDiagramPaperPull(next,s.id,previous,s.annotations??[]);
      commit(next);setSelectedAnnotationIds([]);
      const first=selection.selected[0];if(first!==undefined)setSelection({...selectFoldedVertex(diagramPaperVertices(moved),emptySelection(),first,'folded'),selected:[...selection.selected]});
      message('纸角与纸面折线已一起更新；模型层序需要重新分析。');
    }catch(e){message(errorText(e));}
  }
  async function restoreLegacyPaper(){
    const p=projectRef.current,s=p.steps.find(st=>st.id===p.activeStepId)!;if(!s.pose||busy)return;
    const pulled=structuredClone(s.pose),oldAnnotations=structuredClone(s.annotations??[]);
    await compute(s.pose.sourceStateId,false,true,true);
    const latest=projectRef.current,current=latest.steps.find(st=>st.id===s.id),flat=current?.pose;
    if(latest.activeStepId!==s.id||!flat||flat===s.pose||flat.sourceStateId!==pulled.sourceStateId||flat.sourceRevision!==pulled.sourceRevision||JSON.stringify(flat.sourceDoc)!==JSON.stringify(pulled.sourceDoc))return;
    try{const marks=followDiagramPaperAnnotations(pulled,flat,oldAnnotations);commit(initializeDiagramPaperStates(latest,s.id,flat,pulled,'flat',marks),false);setTool('select');setSelectedAnnotationIds([]);message('已恢复平整状态，可以编辑折痕；上次拖角造型已保留。');}catch(e){message(errorText(e));}
  }
  function switchPaperState(state:'flat'|'spatial'|'pulled'){
    if(busy)return;flushFields();
    if(state==='pulled'&&!restoreDepthForDrag())return;
    if(state==='spatial'&&!hasNonFlatFoldAngles(pose?.sourceDoc??before.doc)){message('折痕角度均为 0° 或 180°，请使用平整状态。');return;}
    // Entering the vertex tool alone does not create a pulled snapshot.
    if(tool==='vertex'&&pose&&!paperPulled&&state===(pose.spatial?'spatial':'flat')){
      chooseTool('select');return;
    }
    if(state==='pulled'&&!step.paperStates?.pulled){
      if(step.paperStates?.spatial&&step.paperStates.active==='flat'){commit(switchDiagramPaperState(projectRef.current,step.id,'spatial'));}
      chooseTool('vertex');message('拖动画布上的纸角，保存拖角状态。');return;
    }
    if(!step.paperStates?.[state]||state==='flat'&&!isDiagramPaperPoseIsometric(step.paperStates.flat!)){
      if(state==='flat'&&paperPulled&&!step.paperStates){void restoreLegacyPaper();return;}
      if(state!=='pulled')void compute(pose?.sourceStateId??before.id,false,true,true,undefined,undefined,state);return;
    }
    if(step.paperStates.active===state){if(state==='pulled')chooseTool('vertex');return;}
    try{commit(switchDiagramPaperState(projectRef.current,step.id,state));chooseTool(state==='pulled'?'vertex':'select');setSelection(emptySelection());setSelectedAnnotationIds([]);message(state==='pulled'?'已恢复拖角造型，可继续拖动画布上的纸角。':state==='spatial'?'已切换到立体状态，可在此状态上拖角。':'已切换到平整状态。');}catch(e){message(errorText(e));}
  }
  function updateView(view:ModelViewState){
    const current=projectRef.current,target=current.steps.find(item=>item.id===step.id);if(!target?.pose)return;
    try{
      const {cameras:previousCameras,...previousAppearance}=target.pose.view??defaultModelView(),{cameras,...appearance}=view;
      const viewportOnly=JSON.stringify(previousAppearance)===JSON.stringify(appearance);
      commit(viewportOnly?updateDiagramPoseViewport(current,step.id,cameras):updateDiagramPoseView(current,step.id,view),false);
    }catch(e){message(errorText(e));}
  }
  function restoreDepthForDrag():boolean {
    const current=projectRef.current,s=current.steps.find(item=>item.id===current.activeStepId);
    if(!s?.pose||!diagramDepthActive(s.pose))return true;
    try{commit(updateDiagramDepth(current,s.id,{...s.pose.view!.depth!,amount:0}));return true;}
    catch(error){message(errorText(error));return false;}
  }
  function changeDepth(depth:DiagramDepth){
    if(busy)return;
    const current=projectRef.current,source=current.steps.find(s=>s.id===current.activeStepId)?.pose,viewport=depthViewport.current;
    try{commit(updateDiagramDepth(current,step.id,depth,viewport&&source===viewport.pose?viewport.cameras:undefined));if(tool==='vertex')setTool('select');setSelection(emptySelection());setSelectedAnnotationIds([]);}
    catch(error){message(errorText(error));}
    finally{previewDepth(null);}
  }
  function updateLayerVisibility(hiddenFaces:number[]){
    if(!pose||busy)return;
    try{
      if(selectedTearWindow){
        const current=projectRef.current,currentStep=current.steps.find(item=>item.id===step.id)!;
        const hidden=[...new Set(hiddenFaces)].filter(face=>Number.isInteger(face)&&face>=0&&face<pose.result.geometry.faces.length).sort((a,b)=>a-b);
        // Local visibility is illustration data. Do not reapply any linked
        // crease or change the pose's whole-paper visibility preferences.
        commit(updateDiagramStepSymbols(current,step.id,(currentStep.annotations??[]).map(annotation=>annotation.id===selectedTearWindow.id?{...annotation,cutawayFaces:hidden}:annotation)));
      }else commit(updateDiagramHiddenFaces(projectRef.current,step.id,hiddenFaces));
      setCPHovered(null);
    }
    catch(e){message(errorText(e));}
  }
  function toggleLayerVisibility(face:number){
    const current=projectRef.current.steps.find(item=>item.id===step.id)?.pose;
    if(!current)return;
    if(selectedTearWindow&&current.hiddenFaces?.includes(face))return;
    const hidden=new Set(selectedTearWindow?selectedTearWindow.cutawayFaces??[]:current.hiddenFaces??[]);if(hidden.has(face))hidden.delete(face);else hidden.add(face);
    updateLayerVisibility([...hidden]);
  }
  function applyAnnotations(next:DiagramAnnotation[],convertedSources?:ReadonlyMap<string,string>,scopeAlreadyIsolated=false):boolean {
    if(preDraw){
      const line=next.find((item):item is DiagramLineAnnotation=>item.kind==='line'&&!annotations.some(old=>old.id===item.id));
      if(line){
        clearPreDraw();
        if(scopeReason||!pose){message(scopeReason||'请先计算操作前 CP。');return false;}
        setPreDrawLine(line);setPreDrawPending(true);
        const job=startDiagramGeometry('previewLineFaces',[pose,{a:line.a,b:line.b},before]);preDrawTask.current=job;
        void job.promise.then(faces=>{if(preDrawTask.current===job){setPreDrawFaces(faces);message(faces.length?`预画线涉及 ${faces.length} 个纸面，已在操作后 CP 高亮。`:'预画线未穿过纸面。');}})
          .catch(error=>{if(preDrawTask.current===job)message(errorText(error));})
          .finally(()=>{if(preDrawTask.current===job){preDrawTask.current=null;setPreDrawPending(false);}});
      }
      return false;
    }

    const newZoom=next.find((annotation):annotation is DiagramSymbolAnnotation=>annotation.kind==='symbol'&&annotation.symbol==='zoom'&&!annotation.zoomArea&&!annotations.some(old=>old.id===annotation.id&&old.kind==='symbol'&&old.symbol==='zoom'));
    if(newZoom){
      const original=new Map(annotations.map(annotation=>[annotation.id,annotation]));
      const added=!original.has(newZoom.id),singleChange=next.length===annotations.length+(added?1:0)&&next.every(annotation=>annotation.id===newZoom.id||original.get(annotation.id)===annotation||JSON.stringify(original.get(annotation.id))===JSON.stringify(annotation));
      // Multi-object copies stay a complete transaction; an old unconfigured
      // glyph can be configured from its selection panel afterwards.
      if(singleChange){openZoomSelection(newZoom,added);return true;}
    }
    try{
      const edit=prepareDiagramAnnotations(projectRef.current,step.id,annotations,next,{selectedLineFaces,convertedSources,scopeAlreadyIsolated,paperPulled});
      commit(edit.project);
      if(!learningPractice&&!edit.sink&&projectRef.current.states.find(item=>item.id===after.id)?.revision===after.revision){
        const arrow=next.length===annotations.length+1?next[next.length-1]:undefined;
        if(arrow?.kind==='symbol'&&['fold','foldSmall','mountainFold','unfold','unfoldDouble','swivel','swivelDouble'].includes(arrow.symbol)&&
          !annotations.some(item=>item.id===arrow.id)&&projectRef.current.steps.find(item=>item.id===step.id)?.annotations?.some(item=>item.id===arrow.id)){
          setPlacedArrow(arrow.id);message('');
        }
      }
      if(edit.sink)message(edit.sink==='closed'?'已生成闭合沉折，所选闭合线段已保留。':'已生成开放沉折边界，区域内的峰谷线已互换。');
      return true;
    }catch(e){message(errorText(e));return false;}
  }
  function chooseFoldAction(action:NonNullable<DiagramLineAnnotation['foldAction']>){
    // Selected creases use the same controls without changing the next drawing action.
    if(selectedLines.length||cpEdgeChosen){
      if(creaseActionEditable&&!overview)changeSelectedCreaseAction(action);
      return;
    }
    setPreDraw(false);clearPreDraw();
    setSinkStep(null);
    if(!paperVisible){setFoldAction(action);chooseTool('line');message('图片上的折线仅作标注，不修改 CP。');return;}
    if(busy||paperPulled)return;
    try{
      if(action==='precrease'){
        if(!pose||pose.sourceStateId!==before.id||stale)throw Error('请先计算操作前 CP，再绘制预折痕。');
        if(!foldLink.enabled){
          const config={...foldLink,enabled:true},current=projectRef.current;
          const enabled=updateDiagramFoldLink(current,step.id,config);
          commit(diffDiagramFoldCP(before.doc,after.doc).length?adoptDiagramFoldCP(enabled,step.id,after.doc):reconcileDiagramFoldAnnotations(enabled,step.id,annotations,config));
        }
      }
      setFoldAction(action);if(lineStyle!=='valley'&&lineStyle!=='mountain')chooseLine('valley');else chooseTool('line');
      message(action==='precrease'?'预折后展开：本步画山谷线示意；下一步保留已有折痕，纸面保持展开。':'本步折叠：山谷线参与下一步平折。');
    }catch(e){message(errorText(e));}
  }
  function changeSelectedFoldAction(action:NonNullable<DiagramLineAnnotation['foldAction']>){
    if(busy||paperPulled||!selectedFoldLines.length)return;
    const selectedIds=new Set(selectedFoldLines.map(line=>line.id));
    const changed=annotations.map(annotation=>{
      if(annotation.kind!=='line'||!selectedIds.has(annotation.id))return annotation;
      const line={...annotation,foldAction:action};
      if(action==='precrease'||!paperVisible){delete line.sinkFold;delete line.sinkCreases;delete line.sinkGroup;delete line.sinkAssignment;}
      if(!paperVisible)line.foldFaces=[];
      return line;
    });
    if(!paperVisible){applyAnnotations(changed);return;}
    const next=isolateDiagramLineEdits(annotations,changed,selectedLineFaces);
    try{
      if(action==='precrease'&&!foldLink.enabled){
        if(!pose||pose.sourceStateId!==before.id||stale)throw Error('请先计算操作前 CP，再设置预折痕。');
        const config={...foldLink,enabled:true};commit(reconcileDiagramFoldAnnotations(projectRef.current,step.id,next,config));
      }else applyAnnotations(next,undefined,true);
    }catch(e){message(errorText(e));}
  }
  function changeSelectedAnimationTiming(timing:DiagramLineAnimationTiming|undefined){
    if(busy||paperPulled||!selectedSourceFoldLines.length)return;
    try{
      const current=projectRef.current,s=current.steps.find(item=>item.id===step.id)!;
      const next=setDiagramLineAnimationTiming(s.annotations??[],selectedSourceFoldLines.map(line=>line.id),timing);
      commit(updateDiagramAnnotations(current,step.id,next));
      message(timing?`已设置折叠时序：参考折痕完成 ${Math.round(timing.startAfter*100)}% 后开始。`:'已恢复同时开始。');
    }catch(e){message(errorText(e));}
  }
  function changeSelectedFoldAngle(magnitude:number|null){
    if(busy||paperPulled)return false;
    if(cpSelected?.hit.kind==='edge'&&selectedCPEdge){
      const assignment=selectedCPEdgeProperties?.assignment;
      if(assignment!=='M'&&assignment!=='V')throw Error('请先将所选折痕设为谷折或峰折。');
      try{
        const next=editDiagramCPEdge(projectRef.current,step.id,cpSelected.stateId,cpSelected.hit.index,assignment,selectedCPEdgeProperties?.foldAction??'fold',magnitude);commit(next);
        const target=next.states.find(item=>item.id===step.afterId)!,index=findDiagramCPEdge(target,selectedCPEdge);
        if(index>=0)setCPSelected({stateId:target.id,hit:{kind:'edge',index},edge:{a:selectedCPEdge.a,b:selectedCPEdge.b},point:cpSelected.point});
        message(magnitude===null?'已设为自适应，计算时根据其他已知折角推算。':`已设置折角 ${magnitude}°，下一步按实际角度生成纸面。`);return true;
      }catch(e){message(errorText(e));return false;}
    }
    const ids=new Set(selectedFoldLines.map(line=>line.id));
    if(!ids.size)return false;
    const next=isolateDiagramLineEdits(annotations,annotations.map(a=>a.kind==='line'&&ids.has(a.id)?{...a,foldAngle:magnitude}:a),selectedLineFaces);
    return applyAnnotations(next,undefined,true);
  }
  function selectDrawingAnnotations(ids:string[],faces:DiagramLineFaceSelection={}){
    setSelectedCalloutId(null);
    if(effectiveZoom&&ids.length){
      const bounds=diagramZoomRegionBounds(effectiveZoom.region),requested=new Set(ids);
      const visible=new Set(prepareDiagramZoomInteraction(effectiveZoom.region).boxIds(annotations.filter(annotation=>requested.has(annotation.id)),[bounds.x,bounds.y],[bounds.x+bounds.width,bounds.y+bounds.height]));
      // Symbols describe the next action and remain visible beside cropped
      // paper. Only hidden crease geometry is excluded from selection.
      for(const annotation of annotations)if(annotation.kind==='symbol'&&requested.has(annotation.id))visible.add(annotation.id);
      ids=ids.filter(id=>visible.has(id));faces=Object.fromEntries(Object.entries(faces).filter(([id])=>visible.has(id)));
    }
    if(!paperVisible){const visible=new Set(annotations.filter(isDiagramImageAnnotationVisible).map(annotation=>annotation.id));ids=ids.filter(id=>visible.has(id));faces=Object.fromEntries(Object.entries(faces).filter(([id])=>visible.has(id)));}
    setSelectedImageId(null);setFixedHighlightShown(false);setLayerScopeEditing(false);setSelectedAnnotationIds(ids);setSelectedLineFaces(faces);setCPSelected(null);setCPHovered(null);if(ids.length)setTab('drawing');
    else if(tool==='fixed'||tool==='layer')setTool('select');
  }
  function changeSelectedCreaseType(style:DiagramLineStyle){
    if(busy||paperPulled)return;
    if(cpSelected?.hit.kind==='edge'){
      if(style==='auxiliary'||style==='boundary')return;
      changeCPEdge(style==='valley'?'V':style==='mountain'?'M':'F',selectedCPEdgeProperties?.foldAction??'fold');return;
    }
    if(!selectedLines.length||style==='auxiliary'&&selectedExisting.length)return;
    // Linked F lines are physical marks in the after CP. Preserve that route
    // when an active fold is changed to an existing crease.
    if(paperVisible&&style==='crease'&&foldLink.enabled&&pose&&pose.sourceStateId===before.id&&!stale&&!selectedLines.some(line=>line.sinkFold)){
      try{
        const routes=selectedCreaseEdges.after.map(index=>diagramCPEdgeSegment(after,index)).filter(edge=>edge.assignment!=='B'&&edge.assignment!=='A');
        if(routes.length){
          const drawingOnly=selectedLines.filter(line=>!diagramCreaseCPEdges(pose,[line],foldLink,after,before).length);
          let next=projectRef.current;
          for(const route of routes){const target=next.states.find(state=>state.id===after.id)!,index=findDiagramCPEdge(target,route);if(index>=0)next=editDiagramCPEdge(next,step.id,target.id,index,'F');}
          if(next!==projectRef.current){
            if(drawingOnly.length){
              const drawings=next.steps.find(item=>item.id===step.id)!.annotations??[],ids=new Set(drawingOnly.map(line=>line.id));
              const converted=drawingOnly.map(line=>{const {foldAction:_action,foldAngle:_angle,...mark}=line;return {...mark,style:'crease' as const};});
              next=updateDiagramAnnotations(next,step.id,[...drawings.filter(a=>!ids.has(a.id)),...converted]);
            }
            commit(next);
            const changed=next.steps.find(item=>item.id===step.id)!,tolerance=Math.max(before.doc.paper.width,before.doc.paper.height)*1e-6;
            const overlaps=(a:DiagramLineAnnotation,b:DiagramLineAnnotation)=>{
              if(a.foldFaces?.length&&b.foldFaces?.length&&!a.foldFaces.some(face=>b.foldFaces!.includes(face)))return false;
              const dx=a.b[0]-a.a[0],dy=a.b[1]-a.a[1],length=Math.hypot(dx,dy);if(length<=tolerance)return false;
              const off=(p:Point)=>Math.abs(dx*(p[1]-a.a[1])-dy*(p[0]-a.a[0]))/length;
              if(off(b.a)>tolerance||off(b.b)>tolerance)return false;
              const along=(p:Point)=>((p[0]-a.a[0])*dx+(p[1]-a.a[1])*dy)/length;
              return Math.min(length,Math.max(along(b.a),along(b.b)))-Math.max(0,Math.min(along(b.a),along(b.b)))>tolerance;
            };
            const retained=(changed.annotations??[]).filter((a):a is DiagramLineAnnotation=>a.kind==='line'&&a.style==='crease'&&selectedLines.some(line=>overlaps(line,a)));
            setSelectedAnnotationIds(retained.map(a=>a.id));
            setSelectedLineFaces(Object.fromEntries(retained.flatMap(a=>{
              const scope=selectedLines.filter(line=>Object.hasOwn(selectedLineFaces,line.id)&&overlaps(line,a)).flatMap(line=>line.foldFaces??[]);
              return scope.length?[[a.id,[...new Set(scope)].filter(face=>!a.foldFaces||a.foldFaces.includes(face))]]:[];
            })));
            message('已保留为已有折痕，本步不沿此痕折叠。');return;
          }
        }
      }catch(e){message(errorText(e));return;}
    }
    const drawingOnly=style==='auxiliary'||style==='boundary';
    const ids=new Map(selectedLines.map(line=>[line.id,isExistingCrease(line)&&style!=='crease'||isDiagramCPLine(line)&&drawingOnly?crypto.randomUUID():line.id]));
    const modified=annotations.map(a=>{
      if(a.kind!=='line'||!ids.has(a.id))return a;
      const line:DiagramLineAnnotation=changeDiagramLineCategory(a,style,lineDefaults);
      if(style==='valley'||style==='mountain'){
        line.foldAction=a.style==='valley'||a.style==='mountain'?a.foldAction??'fold':'fold';
      }else {delete line.foldAction;delete line.foldAngle;delete line.sinkFold;delete line.sinkCreases;delete line.sinkGroup;delete line.sinkAssignment;}
      return line;
    });
    const next=isolateDiagramLineEdits(annotations,modified,selectedLineFaces).map(a=>{
      if(!ids.has(a.id))return a;
      const next={...a,id:ids.get(a.id)!};if(next.kind==='line'&&drawingOnly)delete next.foldFaces;return next;
    });
    const sourceIds=new Map([...ids].map(([oldId,id])=>[id,oldId]));
    if(applyAnnotations(next,sourceIds,true)){setSelectedAnnotationIds([...ids.values()]);setSelectedLineFaces(Object.fromEntries([...ids].flatMap(([oldId,id])=>Object.hasOwn(selectedLineFaces,oldId)?[[id,selectedLineFaces[oldId]]]:[])));setTool('select');}
  }
  function changeSelectedCreaseAction(action:'fold'|'precrease'){
    if(cpSelected?.hit.kind==='edge'){
      const assignment=selectedCPEdgeProperties?.assignment;
      if(assignment==='V'||assignment==='M')changeCPEdge(assignment,action);
    }else changeSelectedFoldAction(action);
  }
  function changeFoldLink(patch:Partial<DiagramFoldLinkSettings>){
    if(busy)return;if(paperPulled){message('请切回平整状态或立体状态后再修改折痕的作用纸层。');return;}
    try{
      const current=projectRef.current,s=current.steps.find(s=>s.id===current.activeStepId)!,config={...(s.foldLink??defaultDiagramFoldLink()),...patch};
      if(config.enabled){
        const access=getDiagramCPEditAccess(updateDiagramFoldLink(current,s.id,config),s.id,s.afterId);
        if(!access.editable)throw Error(access.reason);
      }
      let next=updateDiagramFoldLink(current,s.id,config);
      if(config.enabled){
        const beforeState=current.states.find(st=>st.id===s.beforeId)!,afterState=current.states.find(st=>st.id===s.afterId)!;
        if(patch.layers!==undefined||patch.selectedFaces!==undefined){
          const targets=(s.annotations??[]).filter(a=>a.kind==='line'&&(a.style==='valley'||a.style==='mountain')&&selectedAnnotationIds.includes(a.id)).map(a=>a.id);
          if((selectedAnnotationIds.length||cpSelected?.hit.kind==='edge')&&!targets.length){message('请先选中谷折或峰折，再设置作用纸层。');return;}
          next=changeDiagramFoldLayerScope(current,s.id,config,targets);
          setSelectedLineFaces(previous=>Object.fromEntries(Object.entries(previous).filter(([id])=>!targets.includes(id))));
        }
        else if(config.layers!=='selected'||config.selectedFaces.length)next=patch.enabled&&diffDiagramFoldCP(beforeState.doc,afterState.doc).length?adoptDiagramFoldCP(next,s.id,afterState.doc):reconcileDiagramFoldAnnotations(next,s.id,s.annotations??[],config);
      }
      commit(next);if(!config.enabled)setLayerScopeEditing(false);else if(patch.layers!==undefined||patch.selectedFaces!==undefined)setLayerScopeEditing(true);message(!config.enabled?'已关闭折线联动，保留当前 CP。':patch.layers!==undefined||patch.selectedFaces!==undefined?selectedSourceFoldLines.length?'已更新选中折痕的作用纸层；新画线的默认范围保持不变。':'已设置之后画线的作用纸层；已画折线保持不变。':'折线联动已更新；主图山谷线与操作后 CP 同步。');
    }catch(e){message(errorText(e));}
  }
  function toggleFoldFace(face:number){
    if(!pose||!foldLink.enabled||busy||paperPulled||stale||pose.sourceStateId!==before.id||(selectedAnnotationIds.length>0&&!selectedSourceFoldLines.length)||cpSelected?.hit.kind==='edge')return;
    // Reopening an inactive scope first reveals its existing range. It must
    // not silently remove a saved face that appeared unselected while idle.
    if(!layerScopeActive){setLayerScopeEditing(true);return;}
    const faces=selectedFoldLines.length?selectedFoldFaces:foldLink.layers==='selected'?foldLink.selectedFaces:[];
    const selected=selectedSourceFoldLines.length?commonFoldFaces.includes(face):faces.includes(face);
    changeFoldLink({layers:'selected',selectedFaces:selected?faces.filter(f=>f!==face):[...new Set([...faces,face])]});
  }
  function chooseLayerFace(face:number,event?:Event){
    if(!pose)return;
    if(layerOrderEditing){if(!reportLayerChange(event,'selectLayer',face))return;setLayerOrderFace(face);setLayerChoice(null);selectCP(pose.sourceStateId,{kind:'face',index:face},undefined,true);return;}
    if(selectedTearWindow){toggleLayerVisibility(face);return;}
    if(tool==='fixed'){fixCP(face,{stateId:pose.sourceStateId,hit:{kind:'face',index:face}});return;}
    if(selectedFoldLines.length||layerScopeEditing||tool==='layer'||foldLink.enabled&&foldLink.layers==='selected'){toggleFoldFace(face);return;}
    selectCP(pose.sourceStateId,{kind:'face',index:face},undefined,true);
  }
  function pickPaperFace(point:Point){
    if(!pose||!localLayerModel||!originState||stale)return;
    const probe=localLayerModel.at(point);
    if(!probe)return;
    const material=localLayerModel.materialPoint(probe.face,point);
    if(!material)return;
    const source=buildDiagramFold(originState.doc).graph;
    const faces=source.faces_vertices??[];
    const face=faces[probe.face]&&materialFaceInside(source,probe.face,material)?probe.face:
      faces.findIndex((_,id)=>materialFaceInside(source,id,material));
    if(face>=0)selectCP(originState.id,{kind:'face',index:face},material,true);
  }
  function pickFixed(point:Point,face?:number,clearance=0){
    if(!pose||busy||paperPulled||stale)return;
    try{
      if(pose.sourceStateId!==before.id)throw new Error('请先计算操作前 CP 再选择固定侧。');
      const faces=face===undefined?diagramFoldFacesAtPoint(pose,point,before):[];
      let fixed:NonNullable<DiagramFoldLinkSettings['fixed']>;
      try{fixed=pickDiagramFoldAnchor(pose,point,face,before,!!fixedGuide);}catch(e){if(face===undefined&&faces.length>1){setFoldFaceCandidates(faces);setFoldPickPoint(point);foldPickClearance.current=clearance;setFoldPickKind('fixed');setTab('drawing');message('此处有重合纸层，请明确选择固定纸面。');return;}throw e;}
      const current=linkedForFix(projectRef.current,step,before),s=current.steps.find(s=>s.id===current.activeStepId)!,target=current.states.find(st=>st.id===s.afterId)!;
      if(fixedGuide&&clearance>0){
        const check=(target===after&&fixedProbe)||prepareDiagramFixedPreview(pose,before,target);
        check(point,clearance,face);
      }
      const config={...s.foldLink!,fixed};
      const doc=setStartingFace(target.doc,diagramFoldStartingFace(target.doc,fixed));
      let next=updateDiagramFoldLink(current,s.id,config);if(JSON.stringify(doc)!==JSON.stringify(target.doc))next=updateDiagramCP(next,target.id,doc);
      commit(next);finishFixedPick();message('已固定这部分纸面，下一步沿用它的位置、正背和观察方向。');
    }catch(e){message(errorText(e));}
  }
  function pickFoldLayer(point:Point){
    if(!pose||busy)return;
    try{const faces=diagramFoldFacesAtPoint(pose,point,before);if(!faces.length)throw new Error('请点击纸面内部。');setLayerScopeEditing(true);setFoldFaceCandidates(faces);setFoldPickPoint(point);setFoldPickKind('layer');setTab('drawing');message('左侧已列出此处的纸面，请勾选参与折叠的层。');}catch(e){message(errorText(e));}
  }
  function editAnnotation(patch:Partial<DiagramAnnotation>){
    if(!selectedAnnotation)return;
    applyAnnotations(annotations.map(a=>{
      if(a.id!==selectedAnnotation.id)return a;
      const next={...a,...patch} as DiagramAnnotation;
      if(next.kind==='line'&&next.style!=='valley'&&next.style!=='mountain'){delete next.foldAction;delete next.foldAngle;}
      return next;
    }));
  }
  function deleteAnnotation(){if(!busy&&selectedAnnotations.length){if(selectedExisting.length){message('已有折痕保留在操作前 CP 中；选中后可沿此痕折叠。');return;}applyAnnotations(annotations.filter(a=>!selectedAnnotationIds.includes(a.id)));setSelectedAnnotationIds([]);}}
  function deleteInBox(ids:string[]){
    if(busy||!ids.length)return;
    try{
      const targets=new Set(ids),next=annotations.filter(a=>!targets.has(a.id)||isExistingCrease(a)||paperPulled&&a.kind==='line');
      if(next.length===annotations.length)return;
      const current=projectRef.current;
      if(!paperVisible||sameDiagramDrawingLines(annotations,next)){if(!applyAnnotations(next))return;}
      else commit(paperPulled?updateDiagramAnnotations(current,step.id,next):reconcileDiagramFoldAnnotations(current,step.id,next));
      clearDrawingSelection(true);message(`已删除框内 ${annotations.length-next.length} 个绘图对象，可撤销。`);
    }catch(e){message(errorText(e));}
  }
  function chooseTool(next:DiagramDrawingTool){setOrbitMode(false);if(next==='vertex'&&!restoreDepthForDrag())return;const currentStep=projectRef.current.steps.find(item=>item.id===projectRef.current.activeStepId)!;if(next==='vertex'&&currentStep.paperStates?.spatial&&currentStep.paperStates.active==='flat'){try{commit(switchDiagramPaperState(projectRef.current,currentStep.id,'spatial'));}catch(error){message(errorText(error));return;}}setSelectedCalloutId(null);if(paperPulled&&['line','polyline','erase','perpendicular','parallel','bisector','trim','fixed','ratio-point','special-point'].includes(next)){message('请切回平整状态或立体状态后再编辑折痕。');return;}if(['line','polyline','perpendicular','parallel','bisector','trim'].includes(next)){const appearance=lineDefaults[lineStyle];setDrawingColor(appearance.color);setDrawingWidth(appearance.width);setDrawingPattern(appearance.strokePattern);}setLayerScopeEditing(next==='layer');setFixedHighlightShown(next==='fixed');setTool(next);setOverview(false);setSelection(emptySelection());if(!['select','pan','layer','mirror-copy'].includes(next))setSelectedAnnotationIds([]);setTab(next==='vertex'?'model':'drawing');if(next==='vertex')setPropertiesOpen(true);if(propertyScroll.current)propertyScroll.current.scrollTop=0;}
  function drawFromArrow(){
    if(!arrowTip||busy||paperPulled||!foldLink.enabled||stale||!paperVisible||pose?.sourceStateId!==before.id)return;
    setPreDraw(false);clearPreDraw();setSinkStep(null);setPlacedArrow(null);setPropertiesOpen(false);setTabletPanel('');
    setFoldAction(arrowTip.symbol==='unfold'||arrowTip.symbol==='unfoldDouble'?'precrease':'fold');
    chooseLine(arrowTip.symbol==='mountainFold'?'mountain':'valley');
  }
  function chooseLine(next:DiagramLineStyle){
    chooseTool('line');const appearance=lineDefaults[next];setLineStyle(next);setDrawingColor(appearance.color);setDrawingWidth(appearance.width);setDrawingPattern(appearance.strokePattern);
  }
  function changeLineDefault(style:DiagramLineStyle,patch:Partial<DiagramLineAppearance>){
    const current=withBasicSettings(projectRef.current);commit({...current,basicSettings:{...current.basicSettings!,lineDefaults:changeGlobalDiagramLineStyle(current.basicSettings!.lineDefaults,style,patch)}});
    if(style===lineStyle){if(patch.color!==undefined)setDrawingColor(patch.color);if(patch.width!==undefined)setDrawingWidth(patch.width);if(patch.strokePattern!==undefined)setDrawingPattern(patch.strokePattern);}
  }
  function openZoomSelection(annotation:DiagramSymbolAnnotation,isNew=false){
    if(busy||!active)return;
    flushFields();
    const basis=diagramZoomPaperBounds(pose,images,paperVisible,before.doc.paper,step.simulationSurface);
    const bounds=basis;
    resetDrawingSelection();setOverview(false);setTool('select');
    setZoomDialog({stepId:step.id,generation:fileGeneration.current,annotation:structuredClone(annotation),isNew,basis,bounds,initial:annotation.zoomArea?tryMapDiagramZoomArea(annotation.zoomArea,basis)??undefined:undefined});
  }
  async function confirmZoomRegion(region:DiagramZoomRegion,onProgress:(message:string)=>void,signal:AbortSignal){
    const target=zoomDialog;if(!target)return;
    try{
      if(!activeRef.current||target.generation!==fileGeneration.current||projectRef.current.activeStepId!==target.stepId)throw new Error('工程或步骤已切换，请在目标步骤重新选择放大区域。');
      const current=projectRef.current,s=current.steps.find(item=>item.id===target.stepId)!,old=s.annotations??[];
      if(!target.isNew&&!old.some(annotation=>annotation.id===target.annotation.id))throw new Error('放大符号已不存在，请重新放置。');
      const annotation={...target.annotation,zoomArea:{region,basis:target.basis}};
      const next=updateDiagramStepSymbols(current,s.id,target.isNew?[...old,annotation]:old.map(item=>item.id===annotation.id?annotation:item));
      await validateDiagramZoomProject(next,signal,onProgress);
      signal.throwIfAborted();
      if(!activeRef.current||target.generation!==fileGeneration.current||projectRef.current!==current)throw new Error('工程或步骤已更新，请重新确认放大区域。');
      onProgress('正在更新放大画面…');
      await new Promise<void>(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
      signal.throwIfAborted();
      if(!activeRef.current||target.generation!==fileGeneration.current||projectRef.current!==current)throw new Error('工程或步骤已更新，请重新确认放大区域。');
      commit(next);setZoomDialog(null);selectDrawingAnnotations([annotation.id]);
      message('放大区域已保存：从下一步开始放大，后续保持；放置缩小符号后于下一步恢复完整视图。');
    }catch(error){message(errorText(error));throw error;}
  }
  function chooseSymbol(next:DiagramSymbolKind){setSymbol(next);chooseTool('symbol');}
  function chooseCallout(type:'paper'|'cp',sourcePoint?:Point){
    if(busy)return;
    if(type==='paper'&&!pose&&!simulationSurface&&!annotations.length&&!images.length){message('请先添加纸面或绘图内容，再创建局部放大框。');return;}
    resetDrawingSelection();setOverview(false);setCalloutDialog({type,sourcePoint});
  }
  function changeCallouts(next:DiagramCallout[]){
    if(busy)return;
    try{commit(updateDiagramCallouts(projectRef.current,step.id,next));}catch(error){message(errorText(error));}
  }
  function createCallout(draft:Omit<DiagramCallout,'id'>){
    const current=projectRef.current,s=current.steps.find(item=>item.id===current.activeStepId)!;
    try{
      const id=calloutDialog?.editId??crypto.randomUUID(),callout={...draft,id};
      if(!calloutDialog?.editId){
        const occupied=(s.callouts??[]).flatMap(item=>diagramCalloutTargets(item)).map(item=>({...item.circle,radius:item.circle.radius*(item.label?1.4:1)}));
        for(const display of diagramCalloutTargets(callout)){
          let circle=display.circle;
          const radius=circle.radius*(display.label?1.4:1);
          for(let attempt=0;attempt<occupied.length;attempt++){
            const overlap=occupied.find(item=>Math.hypot(item.center[0]-circle.center[0],item.center[1]-circle.center[1])<item.radius+radius+Math.max(item.radius,radius)*.15);
            if(!overlap)break;
            const separation=(overlap.radius+radius+Math.max(overlap.radius,radius)*.15)*(1+1e-12);
            circle={...circle,center:[circle.center[0],overlap.center[1]+separation]};
          }
          if(display.part==='target')callout.target=circle;
          else callout.comparison={...callout.comparison!,target:circle};
          occupied.push({...circle,radius});
        }
      }
      const next=calloutDialog?.editId?(s.callouts??[]).map(item=>item.id===id?callout:item):[...(s.callouts??[]),callout];
      commit(updateDiagramCallouts(current,s.id,next));setCalloutDialog(null);resetDrawingSelection();setSelectedCalloutId(id);setTool('select');setImageFitToken(token=>token+1);
      message(draft.source.kind==='paper'?'已添加局部放大框；拖动圆框移动，蓝点调整大小。':'已添加 CP 前后对照放大框；小圆可独立定位，两个大圆分别显示操作前后结构。');
    }catch(error){message(errorText(error));}
  }
  function deleteCallout(){if(selectedCalloutId){changeCallouts((step.callouts??[]).filter(callout=>callout.id!==selectedCalloutId));setSelectedCalloutId(null);}}
  function updateCanvas(patch:Partial<DiagramCanvasSettings>,history=true){try{commit(updateDiagramCanvas(projectRef.current,step.id,{...canvasSettings,...patch}),history);}catch(e){message(errorText(e));}}
  function toggleOrientationLock(){try{commit(updateDiagramOrientationLock(projectRef.current,step.id,!step.orientationLocked),false);}catch(e){message(errorText(e));}}
  function updateGridDivisions(gridDivisions:number){
    updateCanvas({gridDivisions,gridSpacing:Math.max(.1,Math.min(10_000,canvasGrid.stepX*canvasGrid.divisions/gridDivisions)),gridSubdivisions:1});
  }
  function addPrecisionPoint(point:Point):boolean {
    if(paperPulled)return false;
    const current=projectRef.current,s=current.steps.find(st=>st.id===current.activeStepId)!,settings=s.canvas??defaultDiagramCanvas(current.states.find(state=>state.id===s.beforeId)!.doc.paper.width),points=settings.constructionPoints??[];
    if(points.some(p=>Math.hypot(p[0]-point[0],p[1]-point[1])<1e-8))return true;
    try{commit(updateDiagramCanvas(current,s.id,{...settings,constructionPoints:[...points,[...point]]}));return true;}catch(e){message(errorText(e));return false;}
  }
  function anchoredSymbol(next:DiagramSymbolAnnotation){
    if(selectedAnnotation?.kind!=='symbol')return;
    try{
      const previous=selectedSymbolBase!,base=diagramSymbolAnchor(resolveDiagramSymbolGeometry(next,symbolStyles));
      next={...next,position:[next.position[0]+previous[0]-base[0],next.position[1]+previous[1]-base[1]]};
      applyAnnotations(annotations.map(a=>a.id===next.id?next:a));
    }catch(e){message(errorText(e));}
  }
  function editSymbolParameter(key:keyof DiagramSymbolParams,value:number){
    if(selectedAnnotation?.kind!=='symbol')return;
    const next={...selectedAnnotation,params:{...selectedAnnotation.params,[key]:key==='count'?Math.round(value):value}};
    if(key==='curve')delete next.curveControl;
    anchoredSymbol(next);
  }
  function setReturnStep(targetId:string){
    if(!selectedReturnSymbol||busy)return;
    const next={...selectedReturnSymbol};
    if(targetId)next.returnStepId=targetId;else delete next.returnStepId;
    if(applyAnnotations(annotations.map(annotation=>annotation.id===next.id?next:annotation)))
      message(targetId?'已设置返回目标。'+returnTargetHint:'已取消自动返回，符号仅作图示。');
  }
  function editCadProperty(key:string,value:number){
    if(selectedAnnotation?.kind==='symbol')anchoredSymbol({...selectedAnnotation,cadProperties:{...selectedAnnotation.cadProperties,[key]:value}});
  }
  function editCadAttribute(key:string,value:string){
    if(selectedAnnotation?.kind!=='symbol')return false;
    try{
      if(selectedAnnotation.symbol==='equalDivision'){
        const next=editDiagramSymbolGeometry(selectedAnnotation,symbolStyles,shown=>editDiagramEqualDivisionRatio(shown,key,value));
        applyAnnotations(annotations.map(annotation=>annotation.id===next.id?next:annotation));
      }else anchoredSymbol({...selectedAnnotation,cadAttributes:{...selectedAnnotation.cadAttributes,[key]:value}});
      return true;
    }catch(error){message(errorText(error));return false;}
  }
  function adoptCadSymbol(symbol:DiagramSymbolKind,keepBaseline:boolean){
    if(selectedAnnotation?.kind!=='symbol')return;
    try{
      const next:DiagramSymbolAnnotation={...selectedAnnotation,symbol,params:{},cadProperties:{},cadAttributes:{}};
      if(!canBindDiagramArrow(next))delete next.paperBinding;
      if(symbol==='tearWindow'){delete next.cadProperties;delete next.cadAttributes;next.cutawayFaces=selectedAnnotation.symbol==='tearWindow'?selectedAnnotation.cutawayFaces??[]:[];}
      else delete next.cutawayFaces;
      if(!isDiagramRotationSymbol(symbol))delete next.turnAngle;
      if(symbol!=='zoom')delete next.zoomArea;
      if(symbol!=='return')delete next.returnStepId;
      delete next.curveControl;
      if(keepBaseline&&selectedSymbolBaseline){
        const baseline=symbolNativeBaseline(resolveDiagramSymbolGeometry(next,symbolStyles)),start=baseline?.start,end=baseline?.end;
        if(start&&end){
          const length=Math.hypot(end[0]-start[0],end[1]-start[1]);
          if(length>1e-8){next.size*=selectedSymbolBaseline.length/length;next.rotation+=selectedSymbolBaseline.angle-Math.atan2(end[1]-start[1],end[0]-start[0])*180/Math.PI;}
        }
      }
      anchoredSymbol(next);
    }catch(error){message(errorText(error));}
  }
  function resizeSymbolBaseline(length:number){
    if(selectedAnnotation?.kind==='symbol'&&selectedSymbolBaseline)anchoredSymbol({...selectedAnnotation,size:selectedAnnotation.size*length/selectedSymbolBaseline.length});
  }
  function rotateSymbol(rotation:number){
    if(selectedAnnotation?.kind==='symbol')anchoredSymbol({...selectedAnnotation,rotation:selectedSymbolBaseline?selectedAnnotation.rotation+rotation-selectedSymbolBaseline.angle:rotation});
  }
  function resetSymbolComponents(symbol?:DiagramSymbolKind){
    if(selectedAnnotation?.kind!=='symbol')return;
    adoptCadSymbol(symbol??selectedAnnotation.symbol,!!symbol||!selectedIsCad);
  }
  function positionSymbolBase(point:Point){
    if(selectedAnnotation?.kind!=='symbol'||!selectedSymbolBase)return;
    editAnnotation({position:[selectedAnnotation.position[0]+point[0]-selectedSymbolBase[0],selectedAnnotation.position[1]+point[1]-selectedSymbolBase[1]]});
  }
  function drawingStyle(patch:Partial<DiagramLineAppearance>){
    if(selectedAnnotations.length)applyAnnotations(annotations.map(a=>!selectedAnnotationIds.includes(a.id)?a:a.kind==='line'?overrideDiagramLineAppearance(a,patch):overrideDiagramSymbolStyle(a,{...(patch.color!==undefined?{color:patch.color}:{}),...(patch.width!==undefined?{width:patch.width}:{})})));
    else if(tool==='symbol')changeSymbolPen(patch);
    else {if(patch.color)setDrawingColor(patch.color);if(patch.width!==undefined)setDrawingWidth(patch.width);}
  }
  function resetSelectedSymbolPens(){
    applyAnnotations(annotations.map(a=>a.kind==='symbol'&&selectedAnnotationIds.includes(a.id)?{...a,...DEFAULT_DIAGRAM_SYMBOL_PEN,appearanceOverrides:[]}:a));
  }
  function useGlobalDrawingStyle(){
    applyAnnotations(annotations.map(a=>a.kind==='line'&&selectedAnnotationIds.includes(a.id)?resetDiagramLineAppearance(a,lineDefaults):a));
  }
  function copySelection(){
    if(!selectedAnnotations.length||busy)return;
    if(selectedExisting.length){message('已有折痕来自 CP，直接沿此痕折叠即可；复制请只选本步绘图对象。');return;}
    try{const next=copyDiagramAnnotations(selectedAnnotations,selectedAnnotationIds,[canvasGrid.stepX/2,canvasGrid.stepY/2]);applyAnnotations([...annotations,...next.annotations.filter(a=>next.ids.includes(a.id))]);setSelectedAnnotationIds(next.ids);setSelectedLineFaces({});setTool('select');}catch(e){message(errorText(e));}
  }
  function rotateSelectionCopy(){
    const angle=Number(rotateCopyAngle);
    if(!rotateCopyAngle?.trim()||!Number.isFinite(angle)||busy||selectedExisting.length||(paperPulled&&selectedLines.length))return;
    const bounds=annotationBounds(selectedAnnotations,{symbolStyles});
    if(!bounds)return;
    const center:Point=[bounds.x+bounds.width/2,bounds.y+bounds.height/2];
    try{
      const duplicate=copyDiagramAnnotations(selectedAnnotations,selectedAnnotationIds,[0,0]);
      const ids=new Set(duplicate.ids);
      const copies=transformDiagramAnnotations(duplicate.annotations.filter(item=>ids.has(item.id)),duplicate.ids,{kind:'rotate',center,angle});
      for(const copy of copies)if(copy.kind==='line')delete copy.foldFaces;
      if(!applyAnnotations([...annotations,...copies]))return;
      selectDrawingAnnotations(duplicate.ids);
      setSelection(emptySelection());
      setTool('select');
      setRotateCopyAngle(null);
    }catch(error){message(errorText(error));}
  }
  function beginMirrorCopy(){
    if(busy)return;
    if(!selectedAnnotations.length){message('请先选择要镜像复制的折线或符号，可拖框多选。');return;}
    if(paperPulled&&selectedLines.length){message('请切回平整状态或立体状态后镜像复制折痕；拖角状态可复制符号。');return;}
    flushFields();chooseTool('mirror-copy');
  }
  function mirrorSelection(a:Point,b:Point):boolean {
    if(busy||!selectedAnnotations.length)return false;
    if(paperPulled&&selectedLines.length){message('请切回平整状态或立体状态后镜像复制折痕。');return false;}
    try{
      const source=annotations.map(annotation=>selectedAnnotations.find(item=>item.id===annotation.id)??annotation);
      const reflected=mirrorCopyDiagramAnnotations(source,selectedAnnotationIds,a,b),ids=new Set(reflected.ids);
      const copies=reflected.annotations.filter(annotation=>ids.has(annotation.id)).map(annotation=>{
        if(annotation.kind!=='line')return annotation;
        // A new drawing chooses the paper under its destination. Source face
        // identities belong to the original position, even on a shared handle.
        const {foldFaces:_sourceFaces,...copy}=annotation;return copy;
      });
      if(!applyAnnotations([...annotations,...copies]))return false;
      selectDrawingAnnotations(reflected.ids);setSelection(emptySelection());setTool('select');
      message(`已镜像复制 ${copies.length} 个对象，原对象保留；可独立编辑或一次撤销。`);return true;
    }catch(e){message(errorText(e));return false;}
  }
  function focusDrawingCanvas(){
    const focus=()=>workspaceElement.current?.querySelector<SVGSVGElement>('[data-diagram-model]')?.focus({preventScroll:true});
    if(workspaceElement.current?.querySelector('[data-diagram-model]'))focus();else requestAnimationFrame(focus);
  }
  function runDiagramCommand(command:DiagramCommand){
    if(!active||busy||libraryOpen||editCP||confirmReplace||fileOpening||pdfOpen||drawingDialogOpen)return;
    if(paperPulled&&(command.startsWith('line:')||command.startsWith('action:')||['line','polyline','erase','perpendicular','parallel','bisector','trim','fixed','ratio-point','special-point'].includes(command))){message('请切回平整状态或立体状态后再编辑折痕。');return;}
    if(['vertex','fixed','layer'].includes(command)&&!paperVisible){message('请先恢复显示折图纸面，再操作纸角或纸层。');return;}
    if(['vertex','fixed','layer'].includes(command)&&!pose){message('请先计算操作前 CP，再操作纸角或纸层。');return;}
    if(command==='fixed'&&!foldLink.enabled){message('请先启用“折线与 CP 联动”，再选择固定侧。');return;}
    flushFields();setCommandActivation(value=>value+1);
    if(command==='mirror-copy'){beginMirrorCopy();return;}
    if(command==='copy-selection'){if(!selectedAnnotations.length)message('请先选择要复制的折线或符号。');else if(paperPulled&&selectedLines.length)message('请切回平整状态或立体状态后复制折痕。');else copySelection();return;}
    if(command==='clear-selection'){clearDrawingSelection();chooseTool('select');return;}
    if(command==='delete-selection'){if(selectedCalloutId){deleteCallout();return;}if(!selectedAnnotations.length)message('请先选择要删除的折线或符号。');else deleteAnnotation();return;}
    if(command.startsWith('line:')){chooseLine(command.slice(5) as DiagramLineStyle);return;}
    if(command.startsWith('symbol:')){chooseSymbol(command.slice(7) as DiagramSymbolKind);return;}
    if(command==='action:precrease'||command==='action:fold'){chooseFoldAction(command==='action:precrease'?'precrease':'fold');return;}
    if(isDiagramDrawingCommand(command))chooseTool(command);
  }
  function transformSelection(kind:'rotate'|'scale'|'mirror-x'|'mirror-y'){
    if(selectedExisting.length){message('已有折痕的位置跟随纸面；请只选择本步绘图对象进行变换。');return;}
    const bounds=annotationBounds(selectedAnnotations,{symbolStyles});if(!bounds)return;
    const center:Point=[bounds.x+bounds.width/2,bounds.y+bounds.height/2];
    try{applyAnnotations(transformDiagramAnnotations(annotations,selectedAnnotationIds,kind==='rotate'?{kind:'rotate',center,angle:transformAngle}:kind==='scale'?{kind:'scale',center,factor:transformScale}:{kind:'mirror',center,axis:kind==='mirror-x'?'x':'y'}));}catch(e){message(errorText(e));}
  }
  useEffect(()=>{
    if(!active||libraryOpen||editCP||confirmReplace||fileOpening||pdfOpen||busy)return;
    const key=(e:KeyboardEvent)=>{
      if(!learningPractice&&document.querySelector('[data-tutorial-practice]'))return;
      if(e.defaultPrevented||e.isComposing||e.keyCode===229||document.querySelector('dialog[open],[role="dialog"][aria-modal="true"]')||(e.target as Element)?.closest('input,textarea,select,[contenteditable]'))return;
      const character=directCommands?toolCommandCharacter(e):null;
      if(character){e.preventDefault();commandBar.current?.begin(character);return;}
      if((e.key==='Delete'||e.key==='Backspace')&&selectedCalloutId&&tool==='select'){e.preventDefault();deleteCallout();return;}
      if((e.key==='Delete'||e.key==='Backspace')&&selectedAnnotations.length&&tool==='select'){e.preventDefault();deleteAnnotation();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='a'){e.preventDefault();selectDrawingAnnotations(annotations.map(a=>a.id));setTool('select');setTab('drawing');}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='d'){e.preventDefault();copySelection();}
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[active,libraryOpen,editCP,confirmReplace,fileOpening,pdfOpen,busy,annotations,selectedAnnotationIds,selectedCalloutId,step.callouts,tool,directCommands]);
  function detachedScopeReason(stepId:string){
    if(stepId!==projectRef.current.activeStepId||!active||libraryOpen)return '请回到对应步骤选面。';
    if(busy||fileOpening||confirmReplace||editCP)return '请先完成主窗口操作。';
    if(!paperVisible||paperPulled)return '请先显示平整或立体折图。';
    if(!pose||stale||pose.sourceStateId!==before.id||pose.result.geometry.status!=='ready')return '请先计算操作前 CP。';
    if(!foldLink.enabled)return '请在主图启用 CP 联动。';
    return '';
  }
  const scopeReason=detachedScopeReason(step.id);
  useEffect(()=>{
    if(diagramGuard(guideDocumentId)?.layerAction==='inspectLayers'){
      if(paperHover?.kind!=='drawing'||!paperHover.report||localLayerProbe?.order.status!=='ordered'||localLayerProbe.sampled)return;
      const {point,report}=paperHover,order=localLayerProbe.order.topToBottom;
      const timer=window.setTimeout(()=>{
        if(pendingPaperHover.current!==paperHover||projectRef.current.activeStepId!==step.id)return;
        const panel=workspaceElement.current?.querySelector('[data-local-layer-scope="pointer"][data-local-layer-status="ordered"]');
        if(!panel?.getClientRects().length||!panel.checkVisibility({checkVisibilityCSS:true}))return;
        const displayed=Array.from(panel.querySelectorAll('[data-local-layer-face]'),node=>Number(node.getAttribute('data-local-layer-face')));
        if(!displayed.length||!displayed.every((face,i)=>face===order[i]))return;
        report({stepId:step.id,step:stepIndex+1,point,order:order.map(f=>f+1)});
      },180);
      return ()=>window.clearTimeout(timer);
    }
    if(previewPaper||!pose||scopeReason||scopeCard!==after.id||paperHover?.kind!=='drawing'||!paperHover.report||
       !localLayerProbe||localLayerProbe.order.status!=='ordered'||!drawingFaceRegions?.length)return;
    const {face,order}=localLayerProbe,report=paperHover.report;
    if(face!==order.topToBottom[0]||!localPaperHighlight?.faces.includes(face))return;
    const timer=window.setTimeout(()=>{
      const guard=diagramGuard(guideDocumentId);
      if(guard?.paperScope!=='observeTop'||pendingPaperHover.current!==paperHover||projectRef.current.activeStepId!==step.id)return;
      setPreviewPaper({step:step.id,state:after,result:pose.result,face,point:localLayerProbe.point,depth:order.topToBottom.length,report});
      if(tablet)setTabletPanel('cp');
      else if(cpCollapsed)setCPCollapsed(false,false);
    },320);
    return ()=>window.clearTimeout(timer);
  },[previewPaper,paperHover,localLayerProbe,localPaperHighlight,drawingFaceRegions,scopeCard,scopeReason,step.id,after,pose,guideDocumentId,tablet,cpCollapsed]);
  useLayoutEffect(()=>{
    if(!previewPaper)return;
    const {face,depth,report,...snapshot}=previewPaper;
    // Confirm the very contour passed to the after-CP renderer. A hidden
    // drawer, stale pose or a hover over another window cannot acknowledge it.
    const i=drawingFaceIds.split(',').indexOf(String(face));
    const path=workspaceElement.current?.querySelector('[data-teach="cp-after"] [data-cp-drawing-face="'+i+'"]');
    if(i>=0&&path?.getClientRects().length&&path.checkVisibility({checkVisibilityCSS:true})&&
       !scopeReason&&scopeCard===after.id&&snapshot.state===after&&snapshot.result===pose?.result&&snapshot.step===step.id&&
       diagramGuard(guideDocumentId)?.paperScope==='observeTop'){
      observedPaper.current={...snapshot,face};
      if(!report({phase:'after',step:stepIndex+1,stepId:step.id,face,top:face,depth,highlighted:true}))observedPaper.current=null;
    }
    setPreviewPaper(null);
  },[previewPaper,drawingFaceIds,scopeCard,scopeReason,after,pose?.result,step.id,stepIndex,guideDocumentId]);
  const sinkScope=foldLink.layers==='selected'&&foldLink.selectedFaces.length>0;
  const sinkReason=scopeReason||(!sinkScope?'请先在 CP 中选择参与沉折的纸面。':'');
  const drawingSink=sinkStep?.id===step.id&&tool==='line'&&(lineStyle==='valley'||lineStyle==='mountain')&&!sinkReason;
  const sinkCreases=drawingSink?sinkStep?.creases:undefined;
  const sinkPickHint=sinkCreases?.length?`已选 ${sinkCreases.length} 段闭合线，可在主图画线`:'点选闭合线段，Shift + 单击可连选同一直线';
  useEffect(()=>{setSinkStep(null);setScopeCard(null);},[step.id,before.id,before.revision]);
  useEffect(()=>{if(!sinkScope||!foldLink.enabled||tool!=='line'||(lineStyle!=='valley'&&lineStyle!=='mountain'))setSinkStep(null);},[sinkScope,foldLink.enabled,tool,lineStyle]);

  useEffect(()=>{setPreDraw(false);clearPreDraw();},[step.id,before.id,before.revision,after.id,after.revision,pose?.result,pose?.view?.side,pose?.view?.rotation,pose?.spatial,active,centralCP]);
  useEffect(()=>{if(tool!=='line'||scopeReason){setPreDraw(false);clearPreDraw();}},[tool,scopeReason]);
  useEffect(()=>()=>{preDrawTask.current?.cancel();preDrawTask.current=null;},[]);
  function choosePreDraw(checked:boolean){
    clearPreDraw();
    if(checked&&scopeReason){message(scopeReason);return;}
    setPreDraw(checked);
    if(checked){resetDrawingSelection();setSinkStep(null);setScopeCard(null);if(lineStyle!=='valley'&&lineStyle!=='mountain')chooseLine('valley');else chooseTool('line');message('先在主图预画线，再在操作后 CP 选择参与纸面，最后应用折线。');}
  }
  function applyPreDraw(){
    if(scopeReason)throw Error(scopeReason);
    if(!preDraw||!preDrawLine||preDrawPending||!preDrawSelected.length)throw Error('请先预画线并选择参与纸面。');
    const current=projectRef.current,target=current.steps.find(item=>item.id===step.id)!;
    const line={...preDrawLine,foldFaces:preDrawSelected.filter(face=>preDrawFaces.includes(face))};
    if(!line.foldFaces.length)throw Error('请选择预画线涉及的纸面。');
    commit(reconcileDiagramFoldAnnotations(current,step.id,[...(target.annotations??[]),line]));
    setPreDraw(false);clearPreDraw();message(`已将折线应用到 ${line.foldFaces.length} 个纸面。`);
  }
  function chooseSinkDrawing(checked:boolean,closed=false){
    setPreDraw(false);clearPreDraw();
    if(!checked){setSinkStep(null);return;}
    if(sinkReason){message(sinkReason);return;}
    resetDrawingSelection();setScopeCard(null);setFoldAction('fold');
    if(lineStyle==='valley'||lineStyle==='mountain')chooseTool('line');
    else chooseLine('valley');
    setSinkStep({id:step.id,...(closed?{creases:[]}: {})});
    message(closed?'点击 CP 中的闭合线段，再到主图画谷线或峰线。':'在主图横跨所选纸层画一道谷线或峰线。沉折轮廓可以沿纸边闭合。');
  }
  function pickSinkEdge(state:DiagramCPState,index:number,connected=false){
    if(!sinkCreases||sinkReason)throw Error(sinkReason||'请先开启闭合沉折。');
    const graph=buildDiagramFold(state.doc).graph,eps=epsilonFor(state.doc);
    const edge=connected?connectedSinkCrease(graph,index,eps):selectableSinkCrease(graph,index);
    if(!edge)throw Error('请选择折痕或纸边。');
    setSinkStep(old=>old?.id===step.id&&old.creases?{...old,creases:toggleSinkCrease(old.creases,edge,eps)}:old);
  }
  function changeCPDrawScope(state:DiagramCPState,selection:number|DiagramFaceSweep|null,event?:Event,point?:Point){
    const current=projectRef.current,target=current.steps.find(item=>item.id===current.activeStepId)!;
    const source=current.states.find(item=>item.id===target.beforeId)!;
    const reason=detachedScopeReason(target.id);
    if(reason||!target.pose)throw Error(reason||'请先计算操作前 CP。');
    const mode=selection===null?'clear':typeof selection==='number'?'toggle':selection.mode;
    const indices=selection===null?[]:typeof selection==='number'?[selection]:selection.faces;
    const mapped=indices.length?mapDiagramCPFaceScope(target.pose,state,indices,source):[];
    if(preDraw){
      if(preDrawPending||!preDrawLine)throw Error('请先在主图完成预画线。');
      const candidates=new Set(preDrawFaces),eligible=mapped.filter(id=>candidates.has(id));
      if(selection!==null&&!eligible.length){message('所选纸面不在预画线经过的范围内。');return;}
      setPreDrawSelected(old=>updateDiagramScopeFaces(old,eligible,mode));
      return;
    }
    const settings=target.foldLink??defaultDiagramFoldLink();
    const old=settings.layers==='selected'?settings.selectedFaces:[],faces=updateDiagramScopeFaces(old,mapped,mode);
    if(faces===old&&(mode!=='clear'||settings.layers==='top'))return;
    const next=changeDiagramFoldLayerScope(current,target.id,{...settings,layers:faces.length?'selected':'top',selectedFaces:faces});
    commit(next);
    resetDrawingSelection();setLayerScopeEditing(true);
    if(selection!==null&&state.id===target.afterId&&scopeCard===state.id&&
       diagramGuard(guideDocumentId)?.paperScope==='selectSet'){
      learnerOperation(guideDocumentId,event)?.('diagram.scopeChanged',{
        phase:'after',step:stepIndex+1,stepId:target.id,afterId:state.id,mode
      });
    }
    if(typeof selection==='number'&&state.id===target.afterId&&scopeCard===state.id&&point&&
        diagramGuard(guideDocumentId)?.paperScope==='selectTop'){
      const report=learnerOperation(guideDocumentId,event);
      if(!report||projectRef.current.activeStepId!==target.id)return;
      const selected=projectRef.current.steps.find(item=>item.id===target.id)?.foldLink?.selectedFaces??[];
      // Removing an extra selection is also a real correction. Check the
      // layer that remains against the original observed location.
      const corrected=selected.length===1&&selected[0]===observedFace&&priorPaper&&
        old.includes(selected[0])&&!mapped.includes(selected[0])&&mapped.some(face=>old.includes(face));
      const probe=corrected?localLayerModel?.at(priorPaper.point):localLayerModel?.fromCP(point,mapped);
      const layers=probe?.order.status==='ordered'?probe.order.topToBottom:[];
      report('diagram.scopeSelected',{phase:'after',step:stepIndex+1,stepId:target.id,
        face:probe&&(corrected||mapped.length===1&&mapped[0]===probe.face)?probe.face:null,top:layers[0]??null,
        depth:layers.length,observed:observedFace??null,selected:[...selected]});
    }
  }
  function previewData(stepId:string,phase:'before'|'after',previous?:CPPreviewData|null){
    const target=project.steps.find(item=>item.id===stepId);if(!target)return null;
    const before=project.states.find(item=>item.id===target.beforeId);
    const state=phase==='before'?before:project.states.find(item=>item.id===target.afterId);
    if(!before||!state)return null;
    const access=getDiagramCPEditAccess(project,stepId,state.id);
    const reason=busy||fileOpening||confirmReplace||editCP?'请先完成主窗口中的当前操作。':access.reason;
    return {tutorialScope:learningPractice&&!learningPractice.tutorial?undefined:{documentRef:guideDocumentId,businessStepId:stepId,branchId:numbering.ownerForks.get(stepId),stateId:state.id,phase,viewportId:'detached-'+phase,revision:String(state.revision)},stepId,stateId:state.id,revision:state.revision,documentVersion:diagramCPDocumentVersion(state.doc),generation:fileGeneration.current,reason:access.editable?reason:access.reason,cpLabel:numbering.cpLabels.get(state.id)!,title:(phase==='before'?'操作前 ':'操作后 ')+numbering.cpLabels.get(state.id),doc:state.doc,junctions:junctionsEnabled?checkedJunctions(state.doc,!!(target.pose?.spatial||target.paperStates?.spatial||target.simulationSurface),previous?.stateId===state.id&&previous.generation===fileGeneration.current?previous.doc:before.doc):emptyJunctionWarnings,adaptive:adaptiveLines,spatial:!!(target.pose?.spatial||target.paperStates?.spatial||target.simulationSurface),canvasStyle:diagramCanvasStyle,
      canUndo:changesDiagramCP(historyRef.current.past,state),canRedo:changesDiagramCP(historyRef.current.future,state),historyVersion,
      drawingFaceRegions:stepId===step.id?drawingFaceRegions:undefined,scopeReason:detachedScopeReason(stepId),sinkDrawing:stepId===step.id&&drawingSink,sinkCreases:stepId===step.id?sinkCreases:undefined,preDrawing:stepId===step.id&&preDraw,preDrawPending:stepId===step.id&&preDrawPending,preDrawCount:stepId===step.id?preDrawFaces.length:0,scopeFaces:stepId===step.id&&preDraw?preDrawSelected:target.foldLink?.layers==='selected'?target.foldLink.selectedFaces:[],sourceRevision:before.revision,
      afterDoc:project.states.find(item=>item.id===target.afterId)?.doc,
      presentation:{before,phase,pose:target.paperStates?.spatial??target.paperStates?.flat??target.pose,precreases:target.foldLink?.precreases}};
  }
  function editDetachedCP(stepId:string,phase:'before'|'after',edit:CPPreviewEdit){
    const current=projectRef.current,blocked=!!(busy||fileOpening||confirmReplace||editCP);
    const decision=resolveDiagramCPPreview(current,historyRef.current,fileGeneration.current,stepId,phase,edit,blocked,()=>detachedScopeReason(stepId));
    if(decision.kind==='scope'){
      const {state,operation:edit}=decision;
      if(edit.type==='scope')changeCPDrawScope(state,'faces' in edit?edit:edit.face);
      else if(edit.type==='sinkCrease')pickSinkEdge(state,edit.edge,edit.connected);
      else if(edit.type==='preDraw')choosePreDraw(edit.checked);
      else if(edit.type==='applyPreDraw')applyPreDraw();
      else if(edit.type==='selectAllPreDraw'){if(!preDraw||preDrawPending)throw Error('请先完成预画线。');setPreDrawSelected([...preDrawFaces]);}
      else{
        if(edit.checked&&sinkReason)throw Error(sinkReason);
        chooseSinkDrawing(edit.checked,edit.closed);
      }
    }else if(decision.kind==='commit'){
      commit(decision.project);
      if(current.activeStepId===stepId)clearDrawingSelection();
    }else navigateHistory(decision.direction);
    const committed=projectRef.current.states.find(item=>item.id===edit.stateId)!;
    return {revision:committed.revision,documentVersion:diagramCPDocumentVersion(committed.doc),historyVersion:historyRef.current.version};
  }
  function hoverDetachedCP(stateId:string,hit:DiagramCPHit|null,selected=false){
    if(selected){
      setCPSelected(old=>hit===null?(old?.fromDetached&&old.stateId===stateId?null:old):{stateId,hit,fromDetached:true});
      return;
    }
    setCPHovered(old=>hit===null?(old?.fromScope&&old.stateId===stateId?null:old):{stateId,hit,fromScope:true});
  }
  const {open:openBeforeCP,detachedStep:beforeDetached}=useCPPopout('before',(id,last)=>previewData(id,'before',last),message,(id,edit)=>editDetachedCP(id,'before',edit),hoverDetachedCP);
  const {open:openAfterCP,detachedStep:afterDetached}=useCPPopout('after',(id,last)=>previewData(id,'after',last),message,(id,edit)=>editDetachedCP(id,'after',edit),hoverDetachedCP,step.id);
  const sinkToggle=<><label className="checkbox" title={sinkReason||'用谷线或峰线围出沉折区域，也可沿纸边闭合。区域内的峰谷线会互换。'}><input type="checkbox" checked={drawingSink&&!sinkCreases} disabled={!!sinkReason} onChange={event=>chooseSinkDrawing(event.target.checked)}/>开放沉折</label>
    <label className="checkbox" title={sinkReason||'选取闭合线段，沉折外圈每经过它一次就转换峰谷。'}><input type="checkbox" checked={!!sinkCreases} disabled={!!sinkReason} onChange={event=>chooseSinkDrawing(event.target.checked,true)}/>闭合沉折</label>
    {sinkCreases&&<small role="status">{sinkPickHint}</small>}</>;
  const openPracticeCPWindow=(beforePhase:boolean)=>{
    if(learningPractice?.authorRecording){message('独立 CP 窗口暂不支持作者录制，请在当前 CP 卡片中演示。');return;}
    void (beforePhase?openBeforeCP:openAfterCP)(step.id);
  };
  const cpCard=(state:DiagramCPState,which:'before'|'after')=>{
    if((which==='before'?beforeDetached:afterDetached)===step.id)return null;
    const index=project.states.indexOf(state),label=numbering.cpLabels.get(state.id)!,isBefore=which==='before',exchanged=centralCP?.id===state.id,access=getDiagramCPEditAccess(project,step.id,state.id);
    const picking=(scopeCard===state.id||!isBefore&&preDraw)&&!scopeReason;
    return <Semantic key={state.id} anchor="diagram.cp.card" role="container" label="CP 卡片" itemKey={state.id}><section className={'diagram-cp-card'+(exchanged?' is-exchanged':'')} data-teach={isBefore?'cp-before':'cp-after'} aria-label={isBefore?'本步骤操作前 CP':'本步骤操作后 CP'} key={state.id}><header><Semantic anchor={isBefore?"diagram.cp.before":"diagram.cp.after"} role="container" label={isBefore?"操作前 CP":"操作后 CP"}><div><span>{exchanged?'原主图':isBefore?'操作前':'操作后'}</span><strong>{exchanged?'步骤折图':label}</strong></div></Semantic><small>{exchanged?`${label} 已在主画布`:index===0?(learningPractice?'教程起始状态':'绘图起始状态'):index===project.steps.length?(learningPractice?'教程最终状态':'当前绘图末尾'):`步骤 ${numbering.stepLabels.get(project.steps[index-1].id)} → ${numbering.stepLabels.get(project.steps[index].id)} 共享`}</small><DiagramCPPopout title={(isBefore?'操作前 ':'操作后 ')+label} open={()=>openPracticeCPWindow(isBefore)}/></header>
      {exchanged?<div className="diagram-cp-workspace-placeholder"><DiagramThumbnail symbolStyles={symbolStyles} paperPatterns={project.basicSettings?.paperPatterns} step={step} states={project.states} lineDefaults={lineDefaults} adaptiveLines={adaptiveLines} zoom={effectiveZoom?.region}/><small>点击“返回折图”交换回来</small></div>:<DiagramCPInteractive tutorialScope={learningPractice&&!learningPractice.tutorial?undefined:{documentRef:guideDocumentId,businessStepId:step.id,branchId:numbering.ownerForks.get(step.id),stateId:state.id,phase:which,viewportId:'card-'+which,revision:String(state.revision)}} scopePicking={picking} sinkCreases={sinkCreases} pickSinkCrease={sinkCreases&&!picking?(index,connected)=>{try{pickSinkEdge(state,index,connected);}catch(error){message(errorText(error));}}:undefined} scopeFaces={preDraw?preDrawSelected:picking||drawingSink?foldLink.selectedFaces:undefined} drawingFaceRegions={drawingFaceRegions} junctions={isBefore?beforeWarnings:afterWarnings} onDetach={()=>openPracticeCPWindow(isBefore)} adaptiveLineStyle={adaptiveLines} doc={state.doc} presentation={{before,pose:step.paperStates?.spatial??step.paperStates?.flat??pose,phase:isBefore?'before':'after',precreases:foldLink.precreases}} hovered={cpHovered?.stateId===state.id?cpHovered.hit:null} selected={cpSelected?.stateId===state.id?cpSelected.hit:null} highlightedEdges={isBefore?selectedCreaseEdges.before:selectedCreaseEdges.after} fixed={showFixedHighlight&&foldLink.enabled&&fixedTargetState?.id===state.id?fixedCPHit:null} disabled={!!busy||!active||!!centralCP||!!(confirmReplace||fileOpening)} localHover={!pose&&!sinkCreases} onHover={(hit,point)=>hoverCP(state.id,hit,point)} onSelect={(hit,point,event)=>{
        if(!picking){selectCP(state.id,hit,point);return;}
        if(hit.kind==='face'){try{changeCPDrawScope(state,hit.index,event,point);}catch(error){message(errorText(error));}}

      }} onSweepScopeFaces={(faces,mode,event)=>{try{changeCPDrawScope(state,{faces,mode},event);}catch(error){message(errorText(error));}}}/>}
      {!isBefore&&!exchanged&&<div className="diagram-cp-sink-tools wb-switches">
        <Semantic anchor="diagram.cp.faces" role="control" label="选择纸面" itemKey={state.id}><button type="button" disabled={!!scopeReason} title={scopeReason||'单击切换；从未选纸面拖动可连续选中，从已选纸面拖动可连续撤选'} aria-pressed={picking} onClick={e=>{
          const guided=diagramGuard(guideDocumentId)?.paperScope==='openScope';
          const report=guided?learnerOperation(guideDocumentId,e.nativeEvent):undefined;
          if(guided&&!report){message('请等「选择纸面」高亮后再点击。');return;}
          setScopeCard(picking?null:state.id);
          if(!picking)report?.('diagram.scopeOpened',{phase:which,step:stepIndex+1,stepId:step.id,open:true});
        }}>选择纸面{preDraw?` · ${preDrawSelected.length} 层`:sinkScope?` · ${foldLink.selectedFaces.length} 层`:''}</button></Semantic>
        {sinkToggle}
      </div>}
      <div className="diagram-cp-actions"><Semantic anchor="diagram.cp.exchange" role="control" label="切换主画布" itemKey={state.id}><button disabled={!!busy||!active||!!(confirmReplace||fileOpening)} aria-pressed={exchanged} onClick={()=>exchangeCP(exchanged?null:state.id)}>{exchanged?'返回折图':'切换到主画布'}</button></Semantic><button disabled={!!busy||!access.editable} title={access.reason||'导入并替换此 CP'} onClick={()=>{importTarget.current={stateId:state.id,project:projectRef.current};cpInput.current?.click();}}>导入 CP</button><Semantic anchor="diagram.cp.useEditor" role="control" itemKey={state.id} label="采用编辑区 CP"><button disabled={!!busy||!access.editable||!editorCPSources} onClick={()=>setEditorCPTarget({owner:project,stateId:state.id,label:(isBefore?'操作前 ':'操作后 ')+label})} title={access.reason||'从已打开的折痕工程选择 CP'}>采用编辑区 CP</button></Semantic>{isBefore?<Semantic anchor="diagram.cp.compute" role="control" itemKey={state.id} label="计算折图"><button className="diagram-primary" disabled={!!busy||paperPulled} onClick={()=>compute(state.id)}>计算折图</button></Semantic>:<Semantic anchor="diagram.cp.update" role="control" label="更新主图折痕" itemKey={state.id}><button className="diagram-primary" disabled={!!busy||paperPulled||!pose||stale||otherSource||pose.sourceStateId!==before.id} onClick={updateAfterCreases} title={paperPulled?'切回平整状态或立体状态后更新折痕':!pose||stale||otherSource||pose.sourceStateId!==before.id?'请先计算操作前 CP，再更新主图折痕':'将操作后 CP 的新增和修改折痕映射到主图，保留当前纸张姿态'}>更新主图折痕</button></Semantic>}</div>
      <div className="diagram-cp-editor-action"><Semantic anchor="diagram.cp.openInEditor" role="control" itemKey={state.id} label="在折痕编辑中打开"><button disabled={!!busy||!active||!!editCP||!!(confirmReplace||fileOpening)||!onRevealCP||!!project.insertion&&state.id===project.steps[0].beforeId} onClick={()=>revealCPInEditor(state)} title={project.insertion&&state.id===project.steps[0].beforeId?access.reason:'编辑此 CP，完成后点击“应用并返回”更新本步骤'}>在折痕编辑中打开</button></Semantic></div>
    </section></Semantic>;
  };
  const cpEdgeChosen=cpSelected?.hit.kind==='edge'&&!!selectedCPEdge;
  const creaseType=cpEdgeChosen?({V:'valley',M:'mountain',F:'crease'} as const)[selectedCPEdgeProperties?.assignment as 'V'|'M'|'F']:
    selectedLines.length&&selectedLines.every(line=>line.style===selectedLines[0].style)?selectedLines[0].style:undefined;
  const creaseAction=cpEdgeChosen?selectedCPEdgeProperties?.foldAction:
    selectedFoldLines.length&&selectedFoldLines.every(line=>(line.foldAction??'fold')===(selectedFoldLines[0].foldAction??'fold'))?selectedFoldLines[0].foldAction??'fold':undefined;
  const creaseEditable=!busy&&!paperPulled&&(!foldLink.enabled||!stale)&&(!cpEdgeChosen||selectedCPEdge?.assignment!=='B'&&selectedCPEdge?.assignment!=='A');
  const creaseActionEditable=creaseEditable&&(cpEdgeChosen?selectedCPEdgeProperties?.assignment==='M'||selectedCPEdgeProperties?.assignment==='V':selectedFoldLines.length>0);
  const selectedFoldAngle=cpEdgeChosen?selectedCPEdgeAngle:
    selectedFoldLines.length&&selectedFoldLines.every(line=>(line.foldAngle===undefined?180:line.foldAngle)===(selectedFoldLines[0].foldAngle===undefined?180:selectedFoldLines[0].foldAngle))?(selectedFoldLines[0].foldAngle===undefined?180:selectedFoldLines[0].foldAngle):'mixed';
  const pinEdgeType=cpEdgeChosen&&!learningPractice&&!fixedGuide&&selectedCPEdge?.assignment!=='B'&&selectedCPEdge?.assignment!=='A';
  const creaseActions=(selectedLines.length>0||cpEdgeChosen)?<>
    <div className="diagram-crease-action-row diagram-selected-type"><label><span>{pinEdgeType?'选中折痕':'类型'}</span><select aria-label="选中折痕类型" value={creaseType??''} disabled={!creaseEditable} onChange={event=>changeSelectedCreaseType(event.target.value as DiagramLineStyle)}>
      <option value="" disabled>多种类型</option>{([['valley','谷折'],['mountain','峰折'],['crease','已有折痕'],['auxiliary','辅助线'],['boundary','边界线']] as const).filter(([style])=>!cpEdgeChosen||style!=='auxiliary'&&style!=='boundary').map(([style,label])=><option key={style} value={style} disabled={(style==='auxiliary'||style==='boundary')&&selectedExisting.length>0}>{label}</option>)}</select></label>
      <Semantic anchor="diagram.selection.clear" role="control" label="取消选中"><button type="button" aria-label="取消折痕选择" title="取消选择，也可右击画布" onClick={()=>clearDrawingSelection()}>×</button></Semantic>
    </div>
    {paperPulled?<p className="diagram-note">切回平整状态或立体状态后可修改折痕。</p>:creaseType==='crease'?<p className="diagram-note">沿此痕折叠时，先选择谷折或峰折。</p>:creaseAction==='precrease'?<p className="diagram-note">下一步保留为已有折痕，纸面保持展开。</p>:cpEdgeChosen&&selectedCPEdgeProperties===null?<p className="diagram-note">此段在操作后 CP 中有不同属性，选择类型可统一此段。</p>:null}
  </>:undefined;
  const objectPrecisionControls=(<>
          {selectedAnnotation?.kind==='symbol'&&<>
            <div className="diagram-coordinate-row"><NumberField label={selectedSymbolBaseline?.rooted?'根部 X':selectedSymbolBaseline?'中心 X':'基点 X'} value={selectedSymbolBase![0]} disabled={!!busy} onChange={x=>positionSymbolBase([x,selectedSymbolBase![1]])}/><NumberField label={selectedSymbolBaseline?.rooted?'根部 Y':selectedSymbolBaseline?'中心 Y':'基点 Y'} value={selectedSymbolBase![1]} disabled={!!busy} onChange={y=>positionSymbolBase([selectedSymbolBase![0],y])}/></div>
            <div className="diagram-coordinate-row"><NumberField label="符号大小" value={selectedAnnotation.size} min={.001} max={1e6} step={1} disabled={!!busy} onChange={size=>anchoredSymbol({...selectedAnnotation,size})}/><NumberField label={selectedSymbolBaseline?'基线角度':'符号旋转'} value={selectedSymbolBaseline?.angle??selectedAnnotation.rotation} min={-360000} max={360000} suffix="°" disabled={!!busy} onChange={rotateSymbol}/></div>
          </>}
          {selectedAnnotation?.kind==='line'&&<>
            <div className="diagram-coordinate-row"><NumberField label="起点 X" value={selectedAnnotation.a[0]} disabled={!!busy||paperPulled||isExistingCrease(selectedAnnotation)} onChange={x=>editAnnotation({a:[x,selectedAnnotation.a[1]]})}/><NumberField label="起点 Y" value={selectedAnnotation.a[1]} disabled={!!busy||paperPulled||isExistingCrease(selectedAnnotation)} onChange={y=>editAnnotation({a:[selectedAnnotation.a[0],y]})}/></div>
            <div className="diagram-coordinate-row"><NumberField label="终点 X" value={selectedAnnotation.b[0]} disabled={!!busy||paperPulled||isExistingCrease(selectedAnnotation)} onChange={x=>editAnnotation({b:[x,selectedAnnotation.b[1]]})}/><NumberField label="终点 Y" value={selectedAnnotation.b[1]} disabled={!!busy||paperPulled||isExistingCrease(selectedAnnotation)} onChange={y=>editAnnotation({b:[selectedAnnotation.b[0],y]})}/></div>
          </>}
          {!!selectedAnnotations.length&&<><div className="diagram-transform-fields"><NumberField label="选中旋转角" value={transformAngle} min={-360000} max={360000} suffix="°" onChange={setTransformAngle}/><Semantic anchor="diagram.selection.rotate" role="control" label="旋转选中"><button disabled={!!busy||selectedExisting.length>0} onClick={()=>transformSelection('rotate')}>旋转选中</button></Semantic><NumberField label="选中缩放倍数" value={transformScale} min={.001} max={1000} step={.1} suffix="×" onChange={setTransformScale}/><Semantic anchor="diagram.selection.scale" role="control" label="缩放选中"><button disabled={!!busy||selectedExisting.length>0} onClick={()=>transformSelection('scale')}>缩放选中</button></Semantic></div><div className="diagram-button-row"><Semantic anchor="diagram.selection.mirrorY" role="control" label="左右镜像"><button disabled={!!busy||selectedExisting.length>0} onClick={()=>transformSelection('mirror-y')}>左右镜像</button></Semantic><Semantic anchor="diagram.selection.mirrorX" role="control" label="上下镜像"><button disabled={!!busy||selectedExisting.length>0} onClick={()=>transformSelection('mirror-x')}>上下镜像</button></Semantic></div></>}
  </>);
  const objectControls=(<section><header><h3>{selectedLines.length?'外观与位置':'选中对象'}</h3><small>{selectedAnnotations.length>1?`${selectedAnnotations.length} 个对象`:selectedAnnotation?(selectedAnnotation.kind==='line'?LINE_LABELS[selectedAnnotation.style]:SYMBOL_LABELS[selectedAnnotation.symbol]):'折线与符号'}</small></header>
          {selectedLines.length>0&&<><DiagramLineAppearanceControls value={resolveDiagramLineAppearance(selectedLines[0],lineDefaults)} onChange={drawingStyle} disabled={!!busy} ariaLabel="选中线段外观"/>{selectedLines.some(line=>line.appearanceOverrides?.length)&&<Semantic anchor="diagram.selection.lineDefault" role="control" label="使用全局样式"><button type="button" onClick={useGlobalDrawingStyle} disabled={!!busy}>使用全局样式</button></Semantic>}</>}
          {!selectedLines.length&&<><NumberField label="绘图线宽" value={selectedPen?.width??drawingWidth} min={.05} max={1000} step={.1} disabled={!!busy} onChange={width=>drawingStyle({width})}/>
          <label className="diagram-color-field"><span>绘图颜色</span><ColorPicker aria-label="绘图颜色" disabled={!!busy} value={(selectedPen?.color??drawingColor).replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i,'#$1$1$2$2$3$3')} onChange={color=>drawingStyle({color})}/><small>{(selectedPen?.color??drawingColor).toUpperCase()}</small></label></>}
          {selectedAnnotations.some(a=>a.kind==='symbol')&&<Semantic anchor="diagram.selection.symbolDefault" role="control" label="使用工程符号样式"><button type="button" disabled={!!busy} onClick={resetSelectedSymbolPens}>使用工程符号样式</button></Semantic>}
          {selectedLines.length?objectPrecisionControls:<details className="diagram-precision-settings" key={selectedAnnotationIds.join(':')}><Semantic anchor="diagram.selection.transform" role="control" label="精确位置与变换"><summary>精确位置与变换</summary></Semantic>{objectPrecisionControls}</details>}
          {!!selectedAnnotations.length&&<div className="diagram-button-row diagram-selection-actions"><Semantic anchor="diagram.selection.duplicate" role="control" label="复制选中对象"><button disabled={!!busy||selectedExisting.length>0} onClick={copySelection}>复制选中 · Ctrl+D</button></Semantic><button disabled={!!busy||selectedExisting.length>0} onClick={deleteAnnotation}>删除 · Delete</button></div>}
          <p className="diagram-note">空白处拖框选择；Shift 增减选择，Ctrl+A 全选。多个对象可一起移动和变换。</p>
        </section>);
  const layerScopeEditable=!!pose&&pose.sourceStateId===before.id&&foldLink.enabled&&!busy&&!paperPulled&&!stale&&!cpEdgeChosen&&(!selectedAnnotationIds.length||selectedSourceFoldLines.length>0);
  const foldControls=(<section className="diagram-fold-link-controls diagram-visual-layer-controls" aria-label="纸层操作提示">
    {foldLink.fixed&&<button disabled={!!busy||paperPulled||stale} onClick={unfixCP}>取消固定</button>}
    {foldFaceCandidates.length>0&&foldPickPoint&&<p className="diagram-note">此处有 {foldFaceCandidates.length} 个重合纸面，请在叠片或列表中{foldPickKind==='fixed'?'点“固定”':'选择参与纸层'}。</p>}
    {foldPreview.error&&<p className="diagram-note" role="status">{foldPreview.error}{foldPreview.pending&&<button onClick={()=>{foldPreviewTask.current?.cancel();foldPreviewTask.current=null;setFoldPreview({preview:[],error:'已停止折痕显示计算。',valid:false});}}>停止</button>}</p>}
  </section>);
  const cpSelectionControls=(<>{cpSelected&&cpSelected.hit.kind!=='edge'&&<section className="diagram-cp-selection-controls" aria-label="CP 选择操作"><header><h3>{numbering.cpLabels.get(cpSelected.stateId)} · {{face:'纸面 F',vertex:'顶点 V',edge:'线段 E'}[cpSelected.hit.kind]}{cpSelected.hit.index+1}</h3><Semantic anchor="diagram.cp.clear" role="control" label="清除 CP 选择"><button onClick={()=>setCPSelected(null)} title="清除 CP 选择">×</button></Semantic></header>
          <p className="diagram-note">{cpSelectedMap.highlight?.faces.length?`对应主图纸面 ${cpSelectedMap.highlight.faces.map(f=>'F'+(f+1)).join('、')}`:pose?cpSelectedMap.error:'先计算操作前 CP，查看主图对应位置。'}</p>
          {!!foldLink.fixed&&<button className="diagram-full-button" disabled={!!busy} onClick={unfixCP}>取消固定</button>}
          {cpSelected.hit.kind==='vertex'&&cpSelectedMap.highlight&&cpSelectedMap.highlight.faces.length>1&&<p className="diagram-note">顶点连接多个纸面，选择一个邻接纸面来确定固定朝向。</p>}
        </section>}</>);
  const tearWindowControls=selectedTearWindow?<section className="diagram-tear-window-controls" aria-label="撕纸透视设置">
    <NumberField label="透视半径" value={selectedSymbolParameters!.radius*selectedTearWindow.size/100} min={.1} max={10000} step={1} suffix="mm" disabled={!!busy} onChange={radius=>editAnnotation({size:radius*100/selectedSymbolParameters!.radius})}/>
    <p>眼睛按钮只控制圆内纸层。拖动红色定位点移动窗口，拖动蓝色夹点调整大小。</p>
  </section>:undefined;
  const layerContextControls=<div className="diagram-context-content" data-diagram-context="layers">
    {foldControls}
    {cpSelectionControls}
    {!pinEdgeType&&(selectedLines.length>0||cpEdgeChosen)&&<section className="diagram-line-selection" aria-label="选中线段设置"><header><h3>{cpEdgeChosen?'CP 折痕':`已选 ${selectedLines.length} 条线段`}</h3>{selectedLines.length>0&&<Semantic anchor="diagram.selection.properties" role="control" label="外观与坐标"><button className="diagram-selection-properties" onClick={()=>{setTab('drawing');setPropertiesOpen(true);}}>外观与坐标</button></Semantic>}</header>{creaseActions}{!cpEdgeChosen&&selectedSourceFoldLines.length>0&&<DiagramCreaseTimingControls annotations={annotations} selectedIds={selectedSourceFoldLines.map(line=>line.id)} disabled={!!busy||paperPulled||stale} onChange={changeSelectedAnimationTiming} onSelect={id=>{selectDrawingAnnotations([id]);setTool('select');}}/>}</section>}
  </div>;
  const layerSelectionHint=selectedTearWindow?'选中撕纸透视：点眼睛或纸层行隐藏圆内纸层，圆外保持原样。右击退出设置。':!foldLink.enabled?'启用 CP 联动后，可在叠片或列表选作用纸层。':selectedSourceFoldLines.length?`当前修改已选的 ${selectedSourceFoldLines.length} 条折线；点纸层切换其范围。`:selectedLines.length||cpEdgeChosen?'选择谷折或峰折，设置参与纸层。':tool==='fixed'?'点叠片或列表固定纸面。':layerScopeActive?'点叠片或列表，选择之后画线的作用纸层；右击结束选择。':'未选择折痕。此处设置只影响之后画线；选中折线后可修改其作用纸层。';
  const layerFaceActions=(face:number)=>{
    const checked=selectedSourceFoldLines.length?commonFoldFaces.includes(face):layerScopeActive&&foldLink.layers==='selected'&&foldLink.selectedFaces.includes(face);
    const mixed=selectedSourceFoldLines.length>1&&selectedFoldFaces.includes(face)&&!checked;
    const fixed=fixedSourceFaces.includes(face);
    return <>{layerScopeActive&&<label className="diagram-layer-participation" title={mixed?'部分选中折痕作用于此纸面；点击让全部选中折痕参与':`切换纸面 F${face+1} 是否参与折叠`}><input type="checkbox" aria-label={`参与折叠纸面 F${face+1}`} aria-checked={mixed?'mixed':checked} ref={node=>{if(node)node.indeterminate=!!mixed;}} checked={checked} disabled={!layerScopeEditable} onChange={()=>toggleFoldFace(face)}/><span>参与</span></label>}<button type="button" className="diagram-layer-fix" aria-label={`${fixed?'取消固定':'固定'}纸面 F${face+1}`} aria-pressed={fixed} disabled={!pose||!!busy||paperPulled||stale||pose.sourceStateId!==before.id||!!selectedLines.length&&!foldLink.enabled} title={fixed?'取消此固定侧':'固定这张纸面，保留当前选中的折痕'} onClick={()=>fixed?unfixCP():pose&&fixCP(face,{stateId:pose.sourceStateId,hit:{kind:'face',index:face}})}>固定</button></>;
  };
  const precisionControls=<><DiagramPrecisionToolbar showLineStyles={false} tool={tool} lineStyle={lineStyle} disabled={!!busy||paperPulled||overview} angle={canvasSettings.anglePreset??0} pointCount={canvasSettings.constructionPoints?.length??0} precision={precision} onPrecision={setPrecision} onLine={chooseLine} onPointTool={chooseTool} onAngle={angle=>{updateCanvas({anglePreset:angle});chooseTool('line');}} onClearPoints={()=>updateCanvas({constructionPoints:[]})}><Semantic anchor="diagram.precision.sink" role="control" label="开放沉折"><button type="button" disabled={!!sinkReason} title={sinkReason||'用谷线或峰线围出沉折区域，也可沿纸边闭合。区域内的峰谷线会互换。'} aria-pressed={drawingSink&&!sinkCreases} onClick={()=>chooseSinkDrawing(!drawingSink||!!sinkCreases)}><Icon name="sinkfold"/><span>开放沉折</span></button></Semantic><Semantic anchor="diagram.precision.closedSink" role="control" label="闭合沉折"><button type="button" disabled={!!sinkReason} title={sinkReason||'选取闭合线段，沉折外圈每经过它一次就转换峰谷。'} aria-pressed={!!sinkCreases} onClick={()=>chooseSinkDrawing(!sinkCreases,true)}><Icon name="sinkfold"/><span>闭合沉折</span></button></Semantic><Semantic anchor="diagram.precision.preDraw" role="control" label="预画线"><button type="button" disabled={!!scopeReason} title={scopeReason||'画线预览涉及的全部纸面，不添加实际折痕'} aria-pressed={preDraw} onClick={()=>choosePreDraw(!preDraw)}><Icon name="predraw"/><span>预画线</span></button></Semantic></DiagramPrecisionToolbar></>;
  const camera=pose?.spatial?.camera;
  const currentCameraPreset=camera&&!camera.rotation?diagramCameraPresets.find(p=>p.camera.yaw===camera.yaw&&p.camera.elevation===camera.elevation):undefined;
  const paperStateControls=paperVisible&&pose&&<div className="diagram-paper-state-controls">
    <div role="group" aria-label="纸面状态">{(['flat','spatial','pulled'] as const).map(state=><Semantic key={state} anchor="diagram.paper.state" role="control" label="纸面状态" itemKey={state}><button key={state} disabled={!!busy||stale||state==='spatial'&&!hasNonFlatFoldAngles(pose.sourceDoc)} title={state==='spatial'&&!hasNonFlatFoldAngles(pose.sourceDoc)?'折痕角度均为 0° 或 180°，请使用平整状态':undefined} aria-pressed={(paperPulled?'pulled':step.paperStates?.active??(pose.spatial?'spatial':'flat'))===state} onClick={()=>switchPaperState(state)}>{{flat:'平整状态',spatial:'立体状态',pulled:'拖角状态'}[state]}</button></Semantic>)}</div>
    <DiagramDepthControls key={step.id} pose={pose} preview={depthPreview?.stepId===step.id&&depthPreview.pose===pose?depthPreview.value:undefined} disabled={!!busy||stale||paperPulled} onChange={changeDepth} onPreview={previewDepth} onCameraVisibleChange={setDepthCameraVisible}/>
    <div className="diagram-spatial-view-controls">
      <span className={'diagram-pose-badge'+(stale||otherSource?' is-stale':'')}>{stale?'CP 已更新 · 折图保留':paperPulled?'拖角造型 · 折痕锁定':pose.spatial?(currentCameraPreset?.badge??'自定义视角'):otherSource?`${originLabel} 折图副本`:`来源 ${originLabel}`}</span>
      {pose.spatial&&<div role="group" aria-label="立体视角快捷切换">
        <Semantic anchor="diagram.paper.fixed" role="control" label="固定视角"><button disabled={!!busy||stale||paperPulled} onClick={()=>{setOrbitMode(false);setFixedViewStep(step.id);}}>固定视角</button></Semantic>
        {diagramCameraPresets.map(p=><Semantic key={p.name} anchor="diagram.paper.preset" role="control" label="视角预设" itemKey={p.id}><button key={p.name} disabled={!!busy||stale||paperPulled} aria-pressed={p===currentCameraPreset}
          title={p.title} onClick={()=>{setOrbitMode(false);void changeSpatialCamera({...p.camera});}}>{p.name}</button></Semantic>)}
        <Semantic anchor="diagram.paper.orbit" role="control" label="转动视角"><button disabled={!!busy||stale||paperPulled} aria-pressed={orbitMode} title="按住左键自由转动纸面视角，松开应用；Esc 退出" onClick={()=>{resetDrawingSelection();setTool('select');setOrbitMode(value=>!value);}}>转动视角</button></Semantic>
      </div>}
    </div>
  </div>;
  const showPaperView=!centralCP&&paperVisible&&!!(pose||simulationSurface);
  const compactProjectActions=headingWidth<(showPaperView?(pose?.spatial?1380:1210):940);
  const compactPaperView=headingWidth<720||!compactProjectActions&&headingWidth<(pose?.spatial?1550:1410);
  const projectActions=<>
    <Semantic anchor="diagram.project.basic" role="control" label="基本信息"><button className="diagram-basic-trigger" data-teach="basic-info" disabled={!!busy} onClick={()=>{flushFields();setBasicDialog({mode:'edit',name:projectRef.current.name,initial:readDiagramBasicSettings(projectRef.current,lineDefaults,adaptiveLines),project:projectRef.current});}}>基本信息</button></Semantic>
    {onLearning&&(learningPractice&&!learningPractice.tutorial?<button disabled={!!busy} onClick={onLearning}>返回旧版教学</button>:
      <Semantic anchor="diagram.project.learning" role="control" label="使用教程"><button disabled={!!busy||!!learningPractice} onClick={onLearning}>使用教程</button></Semantic>)}
    {currentDiagnostic&&<Semantic anchor="diagram.project.diagnostic" role="control" label="查看问题"><button className="diagram-diagnostic-trigger" disabled={!!busy} onClick={()=>setDiagnosticOpen(true)} title="查看本次计算涉及的纸面与冲突区域">查看问题</button></Semantic>}
    <button disabled={!!busy||imageBusy} onClick={()=>imageInput.current?.click()}>{imageBusy?'正在导入…':'插入图片'}</button>
    <Semantic anchor="diagram.project.simulation" role="control" label="三维模拟"><button disabled={!!busy||imageBusy} onClick={()=>openSimulationCapture()}>三维模拟</button></Semantic>
    <Semantic anchor="diagram.project.seam" role="control" label="对边求折角"><button disabled={!!busy||imageBusy} onClick={openSeamAssembly} title="选择临时切缝，在三维纸面上转动折痕或对接边界">对边求折角</button></Semantic>
    <Semantic anchor="diagram.project.animation" role="control" label="步骤动画"><button disabled={!!busy} onClick={e=>openStepAnimation(e.nativeEvent)} title="根据操作前后 CP 预览当前步骤的折叠动作">步骤动画</button></Semantic>
    <Semantic anchor="diagram.project.fullAnimation" role="control" label="全程演示"><button disabled={!!busy} onClick={openFullAnimation} title="按步骤连续播放整个工程的折叠过程">全程演示</button></Semantic>
    <button onClick={showLibrary} title="返回折序绘图文档库"><Icon name="folder"/>文档库</button>
    <Semantic anchor="diagram.history.undo" role="control" label="撤销"><button title="撤销 Ctrl+Z" disabled={!historyRef.current.past.length} onClick={undo}><Icon name="undo"/></button></Semantic>
    <Semantic anchor="diagram.history.redo" role="control" label="重做"><button title="重做 Ctrl+Y" disabled={!historyRef.current.future.length} onClick={redo}><Icon name="redo"/></button></Semantic>
    <Semantic anchor="diagram.project.export" role="control" label="导出图解"><button onClick={event=>{
      const trigger=event.currentTarget.closest('.header-menu')?.querySelector<HTMLButtonElement>('.header-menu-trigger');
      (trigger??event.currentTarget).focus();openPDFExport();
    }}>导出图解</button></Semantic>
    <Semantic anchor="diagram.view.overview" role="control" label="整页预览"><button aria-pressed={overview} onClick={()=>{setEditCP(null);setOverview(v=>!v);}}>整页预览</button></Semantic>
    <Semantic anchor="diagram.view.properties" role="control" label="更多属性"><button aria-label="更多属性" aria-expanded={propertiesOpen} aria-controls="diagram-advanced-properties" onClick={()=>{setPropertiesOpen(open=>!open);setTabletPanel('');}}>更多属性</button></Semantic>
  </>;
  const paperView=<div className="diagram-view-tools" role="group" aria-label="纸面视图">{paperStateControls}{paperVisible&&simulationSurface&&<div className="diagram-paper-state-controls"><span className="diagram-pose-badge">模拟曲面</span><Semantic anchor="diagram.paper.surfaceOrbit" role="control" label="转动模拟曲面"><button disabled={!!busy} aria-pressed={orbitMode} onClick={()=>{resetDrawingSelection();setTool('select');setOrbitMode(value=>!value);}}>转动视角</button></Semantic></div>}</div>;
  useEffect(()=>{if(learningPractice)learningPractice.onChange(projectWithPendingCaptions(),{cpPanelOpen:tablet?tabletPanel==='cp':!cpCollapsed,editCP,tool,selectedLineCount:selectedLines.length,side:currentView.side,cpSelection:cpSelected?{stateId:cpSelected.stateId,kind:cpSelected.hit.kind,index:cpSelected.hit.index}:null});},[project,tablet,tabletPanel,cpCollapsed,editCP,tool,selectedLines.length,currentView.side,cpSelected,draftTitle,draftDescription]);
  const bothDetached=beforeDetached===step.id&&afterDetached===step.id;
  const showToolsHandle=!tablet&&!centralCP&&!overview;
  const showCPHandle=!tablet&&!bothDetached;
  const cpDrawerClosed=showCPHandle&&cpCollapsed;
  function noteWorkViewport(event:{target:EventTarget|null}){
    if(!(event.target instanceof Element))return;
    const card=event.target.closest<HTMLElement>('.diagram-cp-card');
    if(card)lastWorkViewport.current='card-'+(card.dataset.teach==='cp-after'?'after':'before');
    else if(event.target.closest('.diagram-model-surface,.diagram-drawing-tools'))lastWorkViewport.current='diagram-main';
  }
  // A checkpoint travels with the learner project only. Rebind ownership to
  // the new instance and never retain pointer callbacks or worker handles.
  function practiceControls(){
    const observation=observedPaper.current;
    return {
      fixedMode:fixedGuide?.mode,foldFaceCandidates,foldPickPoint,foldPickKind,clearance:foldPickClearance.current,
      scopeCard,layerChoice,layerFields:layerFields.current,cpHovered,placedArrow,precision,sinkStep,preDraw,preDrawLine,preDrawFaces,preDrawSelected,
      paper:paperHover?.kind==='drawing'?{kind:'drawing' as const,point:paperHover.point,clearance:paperHover.clearance}:paperHover,
      observed:observation&&observation.state===after&&observation.result===pose?.result?
        {face:observation.face,point:observation.point}:null,
      stroke:drawingCamera.current?.captureStroke(),
    };
  }
  type Checkpoint=DiagramWorkState&{practiceControls?:ReturnType<typeof practiceControls>};
  function capturePractice():Checkpoint{
    return {...captureWorkState(),practiceControls:structuredClone(practiceControls())};
  }
  function captureWorkState():DiagramWorkState{
    const ready=readySurfaces('diagram').filter(surface=>surface.view.documentRef===guideDocumentId&&
      workspaceElement.current?.contains(surface.get()?.node??null)).map(surface=>surface.view.viewportId);
    const layout={comparison:false,comparisonPhase:'before',overview,editCP:centralCP===before?'before':centralCP===after?'after':null} as const;
    const viewportId=diagramWorkViewport(ready,layout,lastWorkViewport.current);
    const selectedCP=cpSelected?.stateId===before.id?before:cpSelected?.stateId===after.id?after:null;
    const {grid,snap,diagonalGrid,anglePreset=0,drawingRotation=0}=canvasSettings;
    return parseDiagramWorkState({
      workspace:'diagram',viewportId,stepId:step.id,stepIndex,...layout,
      toolsCollapsed,toolsWidth,cpCollapsed,cpWidth,comparisonCPCollapsed:false,propertiesOpen,tab,tabletPanel,
      lineToolsOpen:lineTools.current?.open??true,lineTypesOpen:lineTypes.current?.open??true,foldToolsOpen:foldTools.current?.open??true,
      precisionOpen:precisionTools.current?.open??true,layersOpen:layerTools.current?.open??true,symbolDock:symbolDock.current?.capture()??null,
      tool,lineStyle,foldAction,newFoldAngle,drawingColor,drawingWidth,drawingPattern,symbol,showSymbolBaseline,
      symbolPen:{color:newSymbolPen.color,width:newSymbolPen.width},
      selection:{group:selection.group,selected:selection.selected},
      selectedAnnotations:selectedAnnotations.map(({id})=>({id,faces:Object.hasOwn(selectedLineFaces,id)?selectedLineFaces[id]:null})),
      selectedImageId,selectedCalloutId,
      cpSelection:cpSelected&&selectedCP?{phase:selectedCP===before?'before':'after',revision:selectedCP.revision,
        kind:cpSelected.hit.kind,index:cpSelected.hit.index,point:cpSelected.point??null,fromDrawing:!!cpSelected.fromDrawing}:null,
      layerScopeEditing,layerOrderEditing,layerOrderFace:layerOrderFace??null,fixedHighlightShown,
      canvas:{grid,snap,diagonalGrid,gridDivisions:canvasGrid.divisions,anglePreset,drawingRotation},
      camera:drawingCamera.current?.capture()??null,zoomed:!!effectiveZoom,
      comparisonCamera:null,cpEditor:cpEditor.current?.capture()??null,
    });
  }
  function restoreWorkState(state:DiagramWorkState){
    if(!learningPractice?.tutorial||busy||fileOpening)throw Error('折序练习尚未就绪。');
    const next=diagramWorkProject(projectWithPendingCaptions(),state);
    const target=next.steps.find(item=>item.id===next.activeStepId)!;
    if(next!==projectRef.current)replaceProjectSnapshot(next);
    // Switch the layout before restoring child cameras. Do not run toolbar
    // actions, emit learner operations or invalidate the in-progress stroke.
    setPracticeView(state.viewportId);setOverview(state.overview);
    setEditCP(state.editCP==='before'?target.beforeId:state.editCP==='after'?target.afterId:null);
    setToolsCollapsed(state.toolsCollapsed,false);setCPCollapsed(state.cpCollapsed,false);
    setTab(state.tab);setTool(state.tool);
    const valid=new Set(target.annotations?.map(item=>item.id));
    setSelectedAnnotationIds(state.selectedAnnotations.map(item=>item.id).filter(id=>valid.has(id)));
    setRestoringWork({...state});
  }
  useLayoutEffect(()=>{
    const state=restoringWork;if(!state)return;
    lastWorkViewport.current=state.viewportId;
    setPropertiesOpen(state.propertiesOpen);setTabletPanel(tablet?(state.viewportId.startsWith('card-')?'cp':state.tabletPanel):'');
    setToolsWidth(state.toolsWidth);setCPWidth(state.cpWidth);
    for(const [ref,open] of [[lineTools,state.lineToolsOpen],[lineTypes,state.lineTypesOpen],[foldTools,state.foldToolsOpen],
      [precisionTools,state.precisionOpen],[layerTools,state.layersOpen]] as const)if(ref.current)ref.current.open=open;
    setLineStyle(state.lineStyle);setFoldAction(state.foldAction);setNewFoldAngle(state.newFoldAngle);
    setDrawingColor(state.drawingColor);setDrawingWidth(state.drawingWidth);setDrawingPattern(state.drawingPattern);
    setSymbol(state.symbol);setShowSymbolBaseline(state.showSymbolBaseline);
    setDraftSymbolPens({generation:projectGeneration,pens:{...symbolPens,[state.symbol]:state.symbolPen}});
    const vertexCount=(pose?.result.geometry.vertices.length??0)+(pose?.paperDeformation?.nodes.length??0);
    setSelection(state.selection.group.every(i=>i<vertexCount)?state.selection:emptySelection());
    setSelectedLineFaces(Object.fromEntries(state.selectedAnnotations.flatMap(({id,faces})=>
      faces&&selectedAnnotationIds.includes(id)?[[id,faces]]:[])));
    setSelectedImageId(images.some(item=>item.id===state.selectedImageId)?state.selectedImageId:null);
    setSelectedCalloutId(step.callouts?.some(item=>item.id===state.selectedCalloutId)?state.selectedCalloutId:null);
    setCPHovered(null);setCPSelected(null);
    const pick=state.cpSelection,source=pick?.phase==='before'?before:after;
    if(pick&&pick.revision===source.revision){
      const hit={kind:pick.kind,index:pick.index};
      try{
        const edge=pick.kind==='edge'?diagramCPEdgeSegment(source,pick.index):undefined;
        setCPSelected({stateId:source.id,hit,fromDrawing:pick.fromDrawing,...(pick.point?{point:pick.point}:{}),...(edge?{edge:{a:edge.a,b:edge.b}}:{})});
      }catch{/* The learner's CP no longer contains this edge. */}
    }
    setFixedHighlightShown(state.fixedHighlightShown);setLayerScopeEditing(state.layerScopeEditing);setLayerOrderEditing(state.layerOrderEditing);
    setLayerOrderFace(state.layerOrderFace!==null&&pose?.result.geometry.faces[state.layerOrderFace]?state.layerOrderFace:undefined);
    if(state.symbolDock)symbolDock.current?.restore(state.symbolDock);
    if(state.camera)drawingCamera.current?.restore(state.camera);
    if(state.cpEditor)cpEditor.current?.restore(state.cpEditor);
  },[restoringWork]);
  useEffect(()=>{
    if(!restoringWork)return;
    // Child mount effects reset transient gestures and probes first.
    const saved=(restoringWork as Checkpoint).practiceControls;
    if(saved&&restoringWork.stepId===step.id){
      setFixedPrompt(saved.fixedMode?fixedGuideOwner(project,fileGeneration.current,saved.fixedMode):null);
      setFoldFaceCandidates(saved.foldFaceCandidates);setFoldPickPoint(saved.foldPickPoint);
      setFoldPickKind(saved.foldPickKind);foldPickClearance.current=saved.clearance;
      setScopeCard(saved.scopeCard);setLayerChoice(saved.layerChoice);setCPHovered(saved.cpHovered);
      setPlacedArrow(saved.placedArrow);setPrecision(saved.precision);setSinkStep(saved.sinkStep);
      setPreDraw(saved.preDraw);setPreDrawLine(saved.preDrawLine);
      setPreDrawFaces(saved.preDrawFaces);setPreDrawSelected(saved.preDrawSelected);
      pendingPaperHover.current=saved.paper;setPaperHover(saved.paper);
      if(saved.observed&&pose)observedPaper.current={...saved.observed,state:after,result:pose.result,step:step.id};
      if(saved.stroke)drawingCamera.current?.restoreStroke(saved.stroke);
    }
    setRestoringWork(null);
  },[restoringWork]);
  const liveWork=useRef({capturePractice,capture:captureWorkState,restore:restoreWorkState});
  useLayoutEffect(()=>{liveWork.current={capturePractice,capture:captureWorkState,restore:restoreWorkState};});
  useLayoutEffect(()=>{
    if(!active||libraryOpen||learningPractice&&!learningPractice.tutorial)return;
    return registerWorkState(guideDocumentId,{
      workspace:'diagram',capture:()=>liveWork.current.capture(),project:projectWithPendingCaptions,
      ...(learningPractice?.tutorial?{capturePractice:()=>liveWork.current.capturePractice(),restore:(state:DiagramWorkState)=>liveWork.current.restore(state)}:{}),
    });
  },[active,libraryOpen,guideDocumentId,!!learningPractice?.tutorial]);
  const guidePick=fixedGuide&&fixedGuide.mode!=='ready'&&cpSelected?.stateId===after.id&&cpSelected.hit.kind!=='edge'&&cpSelectedMap.highlight?.faces.length?
    {kind:cpSelected.hit.kind,index:cpSelected.hit.index,faces:cpSelectedMap.highlight.faces}:undefined;
  // Semantic controls belong to the live document, step and CP revisions.
  // Fitting an initially unmeasured camera and opening a drawer both replace
  // the project object, but neither change the command bound to that control.
  const afterControlRevision=fixedControlRevisions.current.get(after)??after.revision;
  const controlRevision=useMemo(()=>({step:step.id,before:before.id,after:after.id,beforeRevision:before.revision,afterRevision:afterControlRevision}),
    [step.id,before.id,after.id,before.revision,afterControlRevision]);
  const captionInShelf=showToolsHandle&&!toolsCollapsed;
  const pickingFixed=!!fixedGuide&&fixedGuide.mode!=='ready';
  const fixedUnavailable=busy?'计算中，请稍后再试':paperPulled?'请先退出拖角状态':
    stale?'折图已过期，请重新计算操作前 CP':!pose||pose.sourceStateId!==before.id||pose.result.geometry.status!=='ready'?
    '请先计算操作前 CP，生成当前步骤的折图':'';
  const pickUnavailable=fixedUnavailable||(!paperVisible&&afterDetached===step.id?'请先显示主图纸面或收回操作后 CP':
    learningPractice&&!learningPractice.tutorial?(foldLink.fixed?'本步纸面已固定':'请按照教学提示先在 CP 上选择纸面或顶点'):'');
  const pickLabel=pickingFixed?'取消选面':foldLink.fixed?'重选固定纸面':'固定纸面';
  const fixedFaceControl=cpSelected&&(cpSelected.stateId===before.id||cpSelected.stateId===after.id)&&
    cpSelected.hit.kind!=='edge'&&cpSelectedMap.highlight?.faces.length?
    cpSelectedMap.highlight.faces.map(face=>{
      const vertex=cpSelected.hit.kind==='vertex';
      const label=vertex?'固定顶点 · F'+(face+1):'固定纸面'+(cpSelectedMap.highlight!.faces.length>1?' · F'+(face+1):'');
      return <button type="button" key={face} disabled={!!fixedUnavailable}
        title={fixedUnavailable||'固定所选'+(vertex?'顶点':'纸面')+'，参考主图纸面 F'+(face+1)+'，下一步沿用其位置和朝向'}
        data-teach={vertex?'fix-cp-vertex':'fix-cp-face'} onClick={()=>fixCP(face)}>{label}</button>;
    }):
    <Semantic anchor="diagram.paper.pickFixed" role="control" label={pickLabel}>
      <button type="button" aria-pressed={pickingFixed} className={pickingFixed?'active':''} disabled={!!pickUnavailable}
        title={pickUnavailable||(pickingFixed?'退出选面，保留已有固定设置':(paperVisible?'在主图上点击保持不动的一侧':'在操作后 CP 上选择要固定的纸面')+(!foldLink.enabled?'，确认后开启 CP 联动':''))}
        onClick={pickingFixed?dismissFixedGuide:startFacePick}>{pickLabel}</button>
    </Semantic>;
  const stepCaption=(
    <section className="diagram-step-caption" aria-label="本步骤内容">
            <label className="diagram-step-title-field" htmlFor="diagram-step-title"><span>标题</span><textarea rows={2} id="diagram-step-title" aria-label="步骤标题" value={draftTitle} disabled={!!busy} maxLength={200} placeholder="首次放置符号后自动填写" onChange={e=>editCaption('title',e.target.value)} onBlur={e=>finishCaption('title',e.target.value)}/></label>
            <label className="diagram-step-description-field" htmlFor="diagram-step-description"><span>说明</span><textarea id="diagram-step-description" aria-label="本步说明" value={draftDescription} disabled={!!busy} maxLength={5000} rows={1} placeholder="描述本步骤的折叠动作…" onChange={e=>editCaption('description',e.target.value)} onBlur={e=>finishCaption('description',e.target.value)}/></label>
            <div className="diagram-step-navigation"><Semantic anchor="diagram.step.previous" role="control" label="上一步"><button disabled={stepIndex===0||!!busy} onClick={e=>stepCommand(e.nativeEvent,()=>switchStep(projectRef.current.steps[stepIndex-1].id))}>← 上一步</button></Semantic><Semantic anchor="diagram.step.next" role="control" label="下一步"><button className="diagram-primary" disabled={!!busy} title={hasReturnInstruction?'恢复返回目标的聚合状态，并保留期间折痕':paperPulled?'进入下一步；CP 未变化时保留当前拖角造型':'操作后 CP → 下步折图'} data-teach="next" onClick={e=>stepCommand(e.nativeEvent)}>下一步 →</button></Semantic></div>
          </section>
  );
  return <SemanticWorkspace active={active&&!libraryOpen&&(!learningPractice||!!learningPractice.tutorial)} workspaceId="diagram" documentRef={guideDocumentId} windowId={learningPractice?.tutorial?(window.desktop?.documentId??'main'):guideDocumentId} source={learningPractice?.tutorial&&!learningPractice.authorRecording?controlRevision:project}><div ref={workspaceElement} onPointerDownCapture={noteWorkViewport} onWheelCapture={noteWorkViewport} className={'diagram-workspace diagram-compact-workspace'+(libraryOpen?' is-library':'')+(propertiesOpen?' has-properties':'')+(centralCP?' is-cp-workspace':'')} data-tablet-panel={tablet?tabletPanel:undefined} data-diagram-workspace="true" data-diagram-layout="compact" data-model-history="true" style={{'--diagram-cp-width':cpWidth+'px'} as CSSProperties} onContextMenu={e=>{if(centralCP||!(e.target as Element).closest('.diagram-model-surface,.diagram-cp-card,[data-diagram-layer-stack]'))return;e.preventDefault();e.stopPropagation();clearDrawingSelection(true);}}>
    {libraryOpen?<DiagramLibrary onLearning={onLearning} index={libraryIndex} currentId={documentId} currentProject={project} getThumbnail={getLibraryThumbnail} onOpen={openDrawingEntry} onNew={newDrawing} onImport={open} onSaveCurrent={browseOnly?undefined:save} onContinueCurrent={documentId?continueLibraryDocument:undefined} onDelete={requestLibraryDeletion} busy={!!busy||deleting||!!deleteTarget} error={libraryError}
      onCreateFolder={(name,parentId)=>changeLibrary(()=>{library.createFolder(name,parentId);})}
      onMove={(id,folderId)=>changeLibrary(()=>library.moveDocument(id,folderId))}
      onRename={(id,name)=>changeLibrary(()=>{library.renameDocument(id,name);if(id===documentIdRef.current)commit({...projectRef.current,name:name.trim()},false);})}/>:<>
    <DiagramBranchRail project={drawingProject} numbering={numbering} onBranchLabels={(id,mode,labels)=>commit(setDiagramBranchLabels(projectRef.current,id,mode,labels))} railRef={stepRail} disabled={!!busy||imageBusy}
      tabletHeading={tablet?<TabletPanelHeading title="折纸步骤" onClose={()=>setTabletPanel('')}/>:undefined}
      actions={<><Semantic anchor="diagram.step.create" role="control" label="新建步骤" itemKey={project.insertion?'insertion':'normal'}><button type="button" disabled={!!busy||imageBusy} onClick={e=>stepCommand(e.nativeEvent,project.insertion?undefined:()=>requestStepInsertion('after'))}>{project.insertion?'下一步':'新建'}</button></Semantic><Semantic anchor="diagram.step.insert" role="control" label="插入步骤或过程图" itemKey={project.insertion?'figure':'step'}><button type="button" disabled={!!busy||imageBusy} onClick={()=>{flushFields();setInsertTarget(step.id);}}>{project.insertion?'过程图':'插入'}</button></Semantic><Semantic anchor="diagram.step.copy" role="control" label="复制步骤"><button disabled={!!busy||imageBusy} onClick={()=>{flushFields();cancelTask();setEditCP(null);commit(duplicateDiagramStep(projectRef.current,step.id));setOverview(false);}}>复制</button></Semantic><Semantic anchor="diagram.step.delete" role="control" label="删除本步骤"><button className="diagram-delete-step" disabled={!!busy||project.steps.length<=1} onClick={event=>stepCommand(event.nativeEvent,deleteStep)} title={project.steps.length<=1?'至少保留一个步骤':'删除当前步骤，可撤销'} aria-label="删除本步骤">删除</button></Semantic></>} onAddBranch={project.insertion?undefined:addStepBranch} onSelect={chooseBranchStep}
      onFigure={(id,figure)=>{chooseBranchStep(id);openFigure(figure,true);}}
      renderThumbnail={(item,states)=><DiagramThumbnail symbolStyles={symbolStyles} paperPatterns={project.basicSettings?.paperPatterns} deferred="rail" imageCache={thumbnailCache} imageSize={thumbnailImageSizes.get(item.id)} editingSession={item.id===thumbnailEditingId?thumbnailEditingSession:undefined} onVisibility={onThumbnailVisibility} preparation={thumbnailPreparation(item.id)} step={item} states={states} lineDefaults={lineDefaults} adaptiveLines={adaptiveLines} zoom={thumbnailZooms.get(item.id)?.region}/>}/>

    <main className="diagram-main" data-drawing-tool={tool} data-fixed-pick={fixedGuide?.mode}>
      {project.insertion&&<section className="diagram-insertion-session" aria-label="插入步骤状态">
        <div><strong>在{insertionTargetLabel}前插入</strong><p>点“下一步”继续添加。接回时核对末步与原步骤起点的 CP 折痕位置和类型，忽略已有折痕及折角数值。</p></div>
        <div className="diagram-insertion-session-actions">
          <button type="button" disabled={!!busy||imageBusy||diskSaving||backupSaving} onClick={()=>void writeDiagramFile('insertion-draft')} title="将原工程和当前插入段导出为 .zds，对方打开即可继续编辑或检查回接">导出插入草稿…</button>
          <button type="button" disabled={!!busy||imageBusy} onClick={()=>{flushFields();setDiscardInsertion(projectRef.current.insertion);}}>取消插入</button>
          {stepIndex===project.steps.length-1
            ?<button type="button" className="diagram-primary" disabled={!!busy||imageBusy} onClick={()=>void completeInsertedSteps()}>完成并接回</button>
            :<Semantic anchor="diagram.step.lastInserted" role="control" label="前往插入末步"><button type="button" disabled={!!busy||imageBusy} onClick={()=>switchStep(projectRef.current.steps.at(-1)!.id)}>前往插入末步</button></Semantic>}
        </div>
        {insertionFailure?.owner===project.insertion&&<p className="diagram-insertion-error" role="alert">{insertionFailure.text}</p>}
      </section>}
      {tablet&&<TabletPanelBar label="折序工作面板" items={[['steps','步骤'],...(!overview&&!centralCP?[['layers','绘图工具'],['symbols','符号']] as const:[]),['cp','CP'],['styles','样式']]} value={tabletPanel} onChange={value=>{setTabletPanel(value);setPropertiesOpen(false);}}/>}
      {saveConflict&&<section className="diagram-save-conflict" role="alert" aria-label="绘图保存冲突" data-diagram-save-conflict="true"><div><strong>其他窗口已有新版本</strong><p>当前内容仍保留在本窗口，自动暂存已暂停。另存后可继续编辑。</p></div><div><button type="button" onClick={saveAsNewDrawing}>另存当前绘图</button><button type="button" disabled={backupSaving} onClick={()=>void downloadProjectBackup()}>{backupSaving?'正在导出备份…':'导出工程备份'}</button></div></section>}
      <div ref={headingElement} className="diagram-document-heading" aria-label="当前绘图">
        <div className="diagram-document-name"><strong title={project.name}>{project.name}</strong><button disabled={!!busy} onClick={()=>{flushFields();setRenameOpen(true);}}>重命名</button><span className="diagram-step-readout">第 {stepNumber} / {project.steps.length} 步{headingWidth>=550&&<> · {beforeLabel} → {afterLabel}</>}</span></div>
        <div className="diagram-toolbar-end">
          {compactProjectActions?<HeaderMenu semanticAnchor="diagram.project.menu" label="工程操作" align={compactPaperView||!showPaperView?'right':'left'}>{projectActions}</HeaderMenu>:projectActions}
        </div>
        {showPaperView&&(compactPaperView?<div className="diagram-view-menu">
          <Semantic anchor="diagram.paper.menu" role="control" label="纸面视图"><button type="button" popoverTarget={paperViewId}>纸面视图 ▾</button></Semantic>
          <div id={paperViewId} popover="auto" className="diagram-view-popup">{paperView}</div>
        </div>:paperView)}
      </div>
    <div className="diagram-drafting-bar wb-switches">{tablet&&<TabletPanelHeading title="样式" onClose={()=>setTabletPanel('')}/>}<label><Semantic anchor="diagram.cp.link" role="control" label="CP 联动"><input type="checkbox" aria-label="折线联动" checked={foldLink.enabled} disabled={!pose||!!busy||paperPulled||stale||pose.sourceStateId!==before.id} onChange={e=>changeFoldLink({enabled:e.target.checked})}/></Semantic>CP 联动</label><div className="diagram-grid-inline" role="group" aria-label="网格参数">
      <label><Semantic anchor="diagram.grid.visible" role="control" label="网格"><input type="checkbox" disabled={!!busy} checked={canvasSettings.grid} onChange={e=>updateCanvas({grid:e.target.checked})}/></Semantic>网格</label><label title="端点、交点、垂直和角平分线吸附；Alt 临时关闭"><Semantic anchor="diagram.grid.snap" role="control" label="吸附"><input type="checkbox" disabled={!!busy} checked={canvasSettings.snap} onChange={e=>updateCanvas({snap:e.target.checked})}/></Semantic>吸附</label><label><Semantic anchor="diagram.grid.diagonal" role="control" label="对角"><input type="checkbox" disabled={!!busy} checked={canvasSettings.diagonalGrid} onChange={e=>updateCanvas({diagonalGrid:e.target.checked})}/></Semantic>对角</label>
      <div className="diagram-grid-division-controls" role="group" aria-label="纸张网格等分" title="按纸张宽度等分，横向与纵向使用相同格距，保持正方格。"><Semantic anchor="diagram.grid.halve" role="control" label="网格等分减半"><button type="button" aria-label="网格等分减半" title="等分数减半" disabled={!!busy||canvasGrid.divisions<=GRID_MIN} onClick={()=>updateGridDivisions(adjustGridDivisions(canvasGrid.divisions,-1))}>÷2</button></Semantic><DiagramIntegerField label="网格等分" disabled={!!busy} value={canvasGrid.divisions} min={GRID_MIN} max={GRID_MAX} onChange={updateGridDivisions}/><Semantic anchor="diagram.grid.double" role="control" label="网格等分加倍"><button type="button" aria-label="网格等分加倍" title="等分数加倍" disabled={!!busy||canvasGrid.divisions>=GRID_MAX} onClick={()=>updateGridDivisions(adjustGridDivisions(canvasGrid.divisions,1))}>×2</button></Semantic></div>
    </div>
    <div className="diagram-paper-parameters" title="主图新画的谷折和峰折使用此角度。0° 为展开，180° 为平折。">
      <NumberField label="新折痕角度" value={newFoldAngle} min={0} max={180} step="any" suffix="°" preservePrecision disabled={!!busy||paperPulled||overview} onChange={setNewFoldAngle}/>
    </div>
    {tool==='symbol'&&<div className="diagram-new-symbol-style" role="group" aria-label="新符号样式"><NumberField label="新符号线宽" value={newSymbolPen.width} min={.05} max={1000} step={.1} disabled={!!busy} onChange={width=>changeSymbolPen({width})}/><label><span>符号颜色</span><ColorPicker aria-label="新符号颜色" value={newSymbolPen.color.replace(/^#([0-9a-f])([0-9a-f])([0-9a-f])$/i,'#$1$1$2$2$3$3')} disabled={!!busy} onChange={color=>changeSymbolPen({color})}/></label></div>}{pose&&<div className="diagram-paper-parameters"><NumberField label="观察旋转" value={currentView.rotation} min={0} max={359.999} suffix="°" disabled={!!busy||!!step.orientationLocked} onChange={rotation=>updateView({...currentView,rotation,cameras:{}})}/></div>}<div className="diagram-fixed-controls" role="group" aria-label="固定设置"><Semantic anchor="diagram.paper.fixOrientation" role="control" label="固定朝向"><button type="button" aria-label="固定纸面朝向" aria-pressed={!!step.orientationLocked} className={step.orientationLocked?'active':''} disabled={!!busy} title={step.orientationLocked?'已固定当前朝向；翻面和旋转符号仍在下一步生效，点击解除':'固定当前整图朝向；翻面和旋转符号仍在下一步生效'} onClick={toggleOrientationLock}>{step.orientationLocked?'朝向已固定':'固定朝向'}</button></Semantic>{fixedFaceControl}</div><div><Semantic anchor="diagram.selection.copy" role="control" label="复制选中"><button disabled={!selectedAnnotations.length||!!busy} onClick={copySelection} title="复制选中绘图对象 Ctrl+D">复制选中</button></Semantic><label title="仅控制已有折痕的显示，不删除 CP；本步折叠线仍显示"><Semantic anchor="diagram.paper.existing" role="control" label="已有折痕"><input type="checkbox" checked={currentView.showExistingCreases!==false} disabled={!pose||!!busy} onChange={e=>{resetDrawingSelection();updateView({...currentView,showExistingCreases:e.target.checked});}}/></Semantic>显示已有折痕</label><JunctionWarningSwitch/><Semantic anchor="diagram.paper.xray" role="control" label="透视"><button disabled={!pose} aria-pressed={currentView.xray} onClick={()=>updateView({...currentView,xray:!currentView.xray})}>透视</button></Semantic><Semantic anchor="diagram.view.flip" role="control" label="翻面"><button disabled={!pose||!!step.orientationLocked} title={step.orientationLocked?'请先解除固定朝向':undefined} data-teach="flip" onClick={()=>updateView({...currentView,side:currentView.side==='front'?'back':'front',cameras:{}})}>翻面</button></Semantic></div></div>
      {workflowAdvice&&!learningPractice&&!fixedGuide&&!arrowTip&&!libraryOpen&&!overview&&!centralCP&&active&&
        !busy&&!currentDiagnostic&&<DiagramCalculationNotice
          key={[step.id,before.revision,after.revision,workflowAdvice.kind].join('/')} step={stepNumber} advice={workflowAdvice} result={pose?.result}
          onLater={workflowAdvice.kind==='later'&&laterSources[0]?()=>switchStep(laterSources[0].id):undefined}
          laterLabel={laterSources[0]&&numbering.stepLabels.get(laterSources[0].id)}
          onUpdate={(workflowAdvice.kind==='source'||workflowAdvice.kind==='geometry')&&!paperPulled&&!foldError?.inherited?()=>void compute(before.id):undefined}
          stop={layerAnalysing?stopActiveLayerAnalysis:undefined}
          retry={(workflowAdvice.kind==='layers'||workflowAdvice.kind==='surface')&&layerAnalysisKey&&!layerAnalysisUnavailableReason?retryLayerAnalysis:undefined}
          previousLabel={stepIndex>0?numbering.stepLabels.get(project.steps[stepIndex-1].id):undefined}
          onPrevious={stepIndex>0&&project.steps[stepIndex-1].afterId===before.id&&(pose?.sourceStateId===before.id||!!foldError?.inherited)?()=>switchStep(project.steps[stepIndex-1].id):undefined}
          onLocateFace={pose&&originState&&paperVisible&&!stale&&!!layerAnalysisKey?face=>{
            if(projectRef.current!==project||pose.sourceStateId!==originState.id||!pose.result.geometry.faces[face])return;
            setPropertiesOpen(false);setScopeCard(null);setTool('select');setLayerOrderEditing(false);
            selectCP(originState.id,{kind:'face',index:face});
            if(!tablet)setCPCollapsed(false);else setTabletPanel('cp');
          }:undefined}/>}
      {arrowTip&&!fixedGuide&&<section className="diagram-workflow-guide" aria-label="图解符号提示">
        <div className="diagram-workflow-message" role="status"><strong>已添加图解符号，折痕未改变</strong>
          <span>{!paperVisible?'图片上的箭头只用于说明动作。':!foldLink.enabled?'需要实际折叠时，先启用 CP 联动，再画折线。':paperPulled||stale||pose?.sourceStateId!==before.id?'请先恢复可编辑的操作前折图，再画折线。':'箭头说明动作。需要折出纸面时，请用线段工具画折线。'}</span>
        </div>
        {paperVisible&&foldLink.enabled&&!paperPulled&&!stale&&pose?.sourceStateId===before.id&&<Semantic anchor="diagram.arrow.draw" role="control" label="去画折线"><button type="button" disabled={!!busy} className="diagram-primary" onClick={drawFromArrow}>去画折线</button></Semantic>}
        <Semantic anchor="diagram.arrow.close" role="control" label="关闭箭头提示"><button className="diagram-workflow-dismiss" type="button" aria-label="关闭符号提示" onClick={()=>setPlacedArrow(null)}>×</button></Semantic>
      </section>}
      {fixedGuide&&<DiagramFixedGuide mode={fixedGuide.mode} afterLabel={afterLabel}
        chooseCP={afterDetached!==step.id} chooseMain={paperVisible} pending={!!busy}
        layers={foldPickKind==='fixed'&&foldPickPoint?foldFaceCandidates:[]}
        selection={guidePick} selectedWrong={!!cpSelected&&!guidePick}
        onDismiss={dismissFixedGuide} onPickLayer={face=>{if(foldPickPoint)pickFixed(foldPickPoint,face,foldPickClearance.current);}}
        onConfirm={face=>fixCP(face)} onMode={startFixedGuide} onNext={event=>stepCommand(event)} onReset={startFacePick}/>}
      <div className={'diagram-body'+(bothDetached?' cp-shelf-empty':showCPHandle?' has-cp-handle':'')+(cpDrawerClosed?' cp-drawer-closed':'')}><section className="diagram-drawing">{overview&&<header className="diagram-drawing-heading"><h2>{project.name}</h2><span>查看各步骤的折图与说明</span></header>}
        {overview?<div className="diagram-overview">{project.steps.map((item,index)=><Fragment key={item.id}>
          <Semantic anchor="diagram.step.overview" role="list-item" itemKey={item.id} label={item.title||diagramPDFStepLabel(item,index)}><button onClick={()=>switchStep(item.id)}><div><DiagramThumbnail symbolStyles={symbolStyles} paperPatterns={project.basicSettings?.paperPatterns} deferred="overview" imageCache={thumbnailCache} imageSize={thumbnailImageSizes.get(item.id)} editingSession={item.id===thumbnailEditingId?thumbnailEditingSession:undefined} onVisibility={onThumbnailVisibility} preparation={thumbnailPreparation(item.id)} step={item} states={project.states} lineDefaults={lineDefaults} adaptiveLines={adaptiveLines} zoom={thumbnailZooms.get(item.id)?.region}/></div><strong>{diagramPDFStepLabel(item,index,undefined,numbering.stepLabels.get(item.id))}</strong><p>{item.description||'尚未填写说明'}</p></button></Semantic>
          {item.processFigures?.map((figure,figureIndex)=>{
            const drawing=figure.steps[0],settings=figure.basicSettings;
            return <button key={drawing.id} disabled={!!busy} onClick={()=>{switchStep(item.id);openFigure(figure,true);}}>
              <div><DiagramThumbnail symbolStyles={symbolStyles??settings?.symbolStyles} deferred="overview" processFigure step={drawing} states={figure.states} paperPatterns={settings?.paperPatterns} lineDefaults={settings?.lineDefaults??lineDefaults} adaptiveLines={settings?.adaptiveLines??adaptiveLines} zoom={diagramProcessFigureZoom(project,item,figure)??undefined}/></div>
              <strong>过程图 {diagramPanelNumber({stepIndex:index,figureIndex,branchLabel:numbering.stepLabels.get(item.id)})}{drawing.title?' · '+drawing.title:''}</strong>
              {drawing.description&&<p>{drawing.description}</p>}
            </button>;
          })}
        </Fragment>)}</div>:<div className="diagram-edit-layout"><div className="diagram-illustration">
          <div className="diagram-paper-work-area"><aside className="diagram-context-shelf wb-fields wb-switches" aria-label="绘图工具与纸层设置" hidden={showToolsHandle&&toolsCollapsed} style={showToolsHandle?{flexBasis:toolsWidth,width:toolsWidth,maxWidth:'55%'}:undefined}>{tablet&&<TabletPanelHeading title={tabletPanel==='symbols'?'折纸符号':'绘图工具'} onClose={()=>setTabletPanel('')}/>}
            {pinEdgeType&&<section className="diagram-pinned-crease" aria-label="选中线段设置">
              {creaseActions}
              <small>修改操作后 {afterLabel} 中的这一段。</small>
            </section>}
            <div className="diagram-shelf-scroll"><section className="diagram-drawing-tools" aria-label="折序绘图工具"><Semantic anchor="diagram.lineType.group" role="container" label="线段类型"><details open ref={lineTypes}>
              <Semantic anchor="diagram.panel.lineType" role="control" label="线段类型"><summary>{pinEdgeType?'新画线段类型':'线段类型'}</summary></Semantic>
              <div className="diagram-tool-group diagram-type-squares" role="group" aria-label="线段类型">
                {([['valley','谷线'],['mountain','峰线'],['crease','折痕'],['boundary','边界']] as const).map(([style,label])=>
                  <Semantic key={style} anchor={'diagram.lineType.'+style} role="control" label={label} currentValue={lineStyle===style?{anchor:'diagram.lineType.current',label:'当前选中线型'}:undefined}>
                  <button type="button" data-diagram-line-category={style} aria-pressed={lineStyle===style} disabled={!!busy||paperPulled||overview} onClick={()=>chooseLine(style)}>
                    <svg className="icon diagram-category-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12h18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round"/></svg>
                    <span>{label}</span>
                  </button></Semantic>)}
              </div>
            </details></Semantic>
            <details open ref={lineTools}><Semantic anchor="diagram.panel.drawing" role="control" label="绘图"><summary>绘图</summary></Semantic>
              <div className="diagram-tool-group">
                <Semantic anchor="diagram.tool.select" role="control" label="选择"><button aria-pressed={tool==='select'} onClick={()=>chooseTool('select')}><Icon name="select"/><span>选择</span></button></Semantic>
                <TutorialEditTarget diagramLine active={active&&!libraryOpen&&(!learningPractice||!!learningPractice.tutorial)} documentRef={guideDocumentId} windowId={learningPractice?.tutorial?(window.desktop?.documentId??'main'):guideDocumentId} revision={guideDocumentId}>{ref=><Semantic anchor="diagram.tool.line" role="control" label="折序线段"><button ref={ref} disabled={paperPulled} data-teach="line" aria-pressed={tool==='line'} onClick={e=>{chooseTool('line');playbackAt(e.currentTarget)?.uiActivated(e.nativeEvent,'diagram.tool.line');}}><Icon name="line"/><span>线段</span></button></Semantic>}</TutorialEditTarget>
                <Semantic anchor="diagram.tool.mirror-copy" role="control" label="镜像复制"><button disabled={!!busy||!selectedAnnotations.length||(paperPulled&&selectedLines.length>0)} aria-pressed={tool==='mirror-copy'} onClick={beginMirrorCopy}><Icon name="mirrorselection"/><span>镜像复制</span></button></Semantic>
                <Semantic anchor="diagram.selection.rotateCopy" role="control" label="旋转复制"><button disabled={!!busy||!selectedAnnotations.length||!!selectedExisting.length||(paperPulled&&selectedLines.length>0)} onClick={()=>setRotateCopyAngle(String(transformAngle))}><Icon name="rotatecopyselection"/><span>旋转复制</span></button></Semantic>
              </div>
            </details>
            <details open ref={foldTools}><Semantic anchor="diagram.panel.fold" role="control" label="折线效果"><summary>折线效果</summary></Semantic>
              <div className="diagram-fold-action-toggle" role="group" aria-label="折线效果">
                <Semantic anchor="diagram.fold.fold" role="control" label="折叠"><button disabled={!!busy||paperPulled||overview||((selectedLines.length>0||cpEdgeChosen)&&!creaseActionEditable)} aria-pressed={selectedLines.length>0||cpEdgeChosen?creaseAction==='fold':!drawingSink&&foldAction==='fold'} onClick={()=>chooseFoldAction('fold')}>折叠</button></Semantic>
                <Semantic anchor="diagram.fold.precrease" role="control" label="预折"><button disabled={!!busy||paperPulled||overview||((selectedLines.length>0||cpEdgeChosen)&&!creaseActionEditable)} aria-pressed={selectedLines.length>0||cpEdgeChosen?creaseAction==='precrease':foldAction==='precrease'} onClick={()=>chooseFoldAction('precrease')}>预折</button></Semantic>
              </div>
            </details>
            <details open ref={precisionTools}><Semantic anchor="diagram.panel.precision" role="control" label="精确构造"><summary>精确构造</summary></Semantic>{precisionControls}{preDraw&&<small role="status">{preDrawPending?'正在查找涉及纸面…':preDrawLine?`涉及 ${preDrawFaces.length} 个纸面，已选 ${preDrawSelected.length} 层`:'在主图画一段线查看涉及纸面'}<Semantic anchor="diagram.preDraw.all" role="control" label="全选纸面"><button disabled={!preDrawFaces.length||preDrawPending} onClick={()=>setPreDrawSelected([...preDrawFaces])}>全选纸面</button></Semantic><Semantic anchor="diagram.preDraw.none" role="control" label="清空选面"><button disabled={!preDrawSelected.length} onClick={()=>setPreDrawSelected([])}>清空选面</button></Semantic><Semantic anchor="diagram.preDraw.apply" role="control" label="应用折线"><button disabled={!preDrawSelected.length||preDrawPending||!!scopeReason} onClick={()=>{try{applyPreDraw();}catch(error){message(errorText(error));}}}>应用折线</button></Semantic><Semantic anchor="diagram.preDraw.clear" role="control" label="清除预画线"><button onClick={()=>{clearPreDraw();}}>清除预画线</button></Semantic></small>}</details>
            <DiagramSymbolDock tutorialSymbols={symbolDock} symbolStyles={symbolStyles} selectedSymbol={symbol} placing={tool==='symbol'} symbolSelected={selectedAnnotation?.kind==='symbol'} disabled={!!busy||!active||!!editCP||!!(confirmReplace||fileOpening)} forceExpanded={tablet&&tabletPanel==='symbols'} onChoose={value=>{chooseSymbol(value);if(tablet)setTabletPanel('');}} onChooseCallout={value=>{chooseCallout(value);if(tablet)setTabletPanel('');}} onGenerateArrow={generateMainArrow} autoArrowUnavailable={!pose||!paperVisible?'先计算并显示操作前折图':paperPulled?'先切回平整状态或立体状态':stale||otherSource||pose.sourceStateId!==before.id?'先计算最新的操作前折图':undefined}/>
                  {selectedCallout&&<>{selectedCallout.source.kind==='cp'&&<label className="checkbox"><input type="checkbox" disabled={!!busy} checked={selectedCallout.hideExistingCreases??false} onChange={e=>changeCallouts((step.callouts??[]).map(c=>c.id===selectedCallout.id?{...c,hideExistingCreases:e.target.checked}:c))}/>屏蔽已有折痕</label>}<button disabled={!!busy} onClick={()=>setCalloutDialog({type:selectedCallout.source.kind,editId:selectedCallout.id})}>重新选区</button><button disabled={!!busy} onClick={deleteCallout}>删除圆框</button></>}</section>
            {(effectiveZoom||zoomIssue||selectedZoomSymbol||selectedAnnotation?.kind==='symbol'&&selectedAnnotation.symbol==='zoomOut')&&<section className="diagram-zoom-controls" aria-label="局部放大设置">
              <header><h3>{effectiveZoom?'局部放大视图':'下一步视图'}</h3></header>
              {zoomIssue&&<p role="alert">{zoomIssue}</p>}
              {selectedZoomSymbol?.zoomArea&&!selectedZoomRegion&&<p role="alert">当前纸幅无法使用此选区，请重新选择放大区域。</p>}
              {effectiveZoom&&<><p>由第 {numbering.stepLabels.get(effectiveZoom.sourceStepId)} 步启用，后续步骤保持放大。</p><Semantic anchor="diagram.zoom.out" role="control" label="放置缩小符号"><button type="button" disabled={!!busy} onClick={()=>chooseSymbol('zoomOut')}>放置缩小符号</button></Semantic></>}
              {selectedZoomSymbol&&<><p>{selectedZoomSymbol.zoomArea?(selectedZoomSymbol.zoomArea.region.kind==='circle'?'圆形选区已设置。':'波浪线分区已设置。'):'请先选择需要放大的区域。'}下一步开始生效。</p><button type="button" disabled={!!busy} onClick={()=>openZoomSelection(selectedZoomSymbol)}>{selectedZoomSymbol.zoomArea?'重新选择放大区域':'选择放大区域'}</button></>}
              {selectedAnnotation?.kind==='symbol'&&selectedAnnotation.symbol==='zoomOut'&&<p>此步仍保持当前视图；下一步恢复完整纸面。</p>}
            </section>}
            {!!images.length&&<DiagramImageControls images={images} selectedId={selectedImageId} paperVisible={paperVisible} disabled={!!busy||imageBusy} onSelect={selectImage} onChange={changeImages} onPaperVisible={visible=>{resetDrawingSelection();changeImages(images,visible);setImageFitToken(value=>value+1);}}/>}
            <details className="diagram-layers-disclosure" open ref={layerTools}><Semantic anchor="diagram.panel.layers" role="control" label="纸层顺序"><summary>纸层顺序</summary></Semantic>
            {paperVisible&&pose?<DiagramLayerStack fieldMemory={learningPractice?.tutorial?layerFields:undefined} showPreview={false} pose={pose} hoveredFaces={localPaperHighlight?.faces??cpHoverMap.highlight?.faces} selectedFaces={selectedTearWindow?.cutawayFaces??(selectedSourceFoldLines.length?selectedFoldFaces:cpSelectedMap.highlight?.faces??displayedFoldFaces)} fixedFaces={fixedSourceFaces} disabled={!!busy||!active||!!editCP||!!(confirmReplace||fileOpening)||stale} visibilityContext={selectedTearWindow?{id:selectedTearWindow.id,label:'撕纸透视 · 圆内',hiddenFaces:selectedTearWindow.cutawayFaces??[]}:undefined} controls={selectedTearWindow?tearWindowControls:layerContextControls} faceActions={selectedTearWindow?undefined:layerFaceActions} selectionHint={layerSelectionHint} analysing={layerAnalysing} analysisError={layerAnalysisError??localSurfaceIssue} analysisUnavailableReason={layerAnalysisUnavailableReason} adjustmentMode={layerOrderEditing} adjustmentFace={layerOrderFace} onLayerField={(field,face,event)=>reportLayerChange(event,field==='above'?'chooseAbove':'chooseBelow',face)} onAdjustmentModeChange={(enabled,event)=>{if(!reportLayerChange(event,enabled?'openOrder':'closeOrder'))return;resetDrawingSelection();setLayerChoice(null);setLayerOrderEditing(enabled);setTool('select');}} onAdjustLayer={adjustLayerOrder} onRelativeConstraints={changeRelativeLayerConstraints} adjustingLayer={!!busy&&layerChoice?.key===layerAnalysisKey&&!layerChoice.error} layerAdjustmentError={layerChoice?.key===layerAnalysisKey?layerChoice.error:undefined} layerAdjustmentFeedback={layerChoice?.key===layerAnalysisKey?layerChoice.feedback:undefined} onAnalyse={retryLayerAnalysis} onHoverFace={face=>{setCPHovered(null);queuePaperHover(face===null?null:{kind:'layer',face});}} onSelectFace={chooseLayerFace} onToggleVisible={toggleLayerVisibility} onShowAll={()=>updateLayerVisibility([])} onHideAll={()=>updateLayerVisibility(pose.result.geometry.faces.map((_,face)=>face))}/>:paperVisible&&simulationSurface?<p className="diagram-context-empty">当前显示保存的模拟曲面。可转动视角、添加符号和说明；重新计算 CP 会替换此姿态。</p>:paperVisible?<><p className="diagram-context-empty">先计算操作前 CP，显示纸层示意并选择作用纸层。</p>{layerContextControls}</>:<p className="diagram-context-empty">本步以图片展示，右侧 CP 保持原有折叠数据。需要继续折纸时，可恢复显示折图纸面。</p>}
            </details>
            </div>
            {captionInShelf&&stepCaption}
          </aside>
          {showToolsHandle&&<DiagramDrawerRail side="left" name="绘图工具与纸层" label="绘图工具与纸层宽度" collapsed={toolsCollapsed} onToggle={()=>setToolsCollapsed(v=>!v)} value={toolsWidth} min={176} max={420} onChange={setToolsWidth} onReset={()=>setToolsWidth(252)}/>}
          <div className="diagram-model-surface" hidden={!!centralCP}><DiagramDrawingCanvas tutorialCamera={drawingCamera} tutorialLineById={id=>{
            const current=projectRef.current;
            if(current.activeStepId!==step.id)return null;
            const saved=current.steps.find(s=>s.id===step.id)?.annotations?.find(a=>a.id===id);
            if(saved?.kind!=='line')return null;
            const [line]=resolveDiagramPaperBindings(pose,[saved],symbolStyles);
            return line.kind==='line'?{a:line.a,b:line.b,style:line.style,foldAction:saved.foldAction??'fold'}:null;
          }} tutorialProbe={localLayerModel} tutorialScope={!centralCP&&(!learningPractice||learningPractice.tutorial)?{practiceStep:learningPractice?.tutorial?stepIndex+1:undefined,documentRef:guideDocumentId,businessStepId:step.id,branchId:numbering.ownerForks.get(step.id),stateId:before.id,phase:'main',viewportId:'diagram-main',revision:JSON.stringify([step.id,before.id,before.revision])}:undefined} onInkViewport={reportInkViewport} symbolStyles={symbolStyles} newSymbolPens={symbolPens} onImageGestureChange={moving=>thumbnailCache.setPaused(moving)} paperPatterns={project.basicSettings?.paperPatterns} depthPreview={depthPreview?.stepId===step.id&&depthPreview.pose===pose?depthPreview.value:undefined} depthCameraVisible={depthCameraVisible&&!busy&&!stale&&!paperPulled} onDepthPreview={previewDepth} onDepthCommit={changeDepth} onDepthViewport={rememberDepthViewport} key={`drawing:${step.id}`} showCursorHint={showCursorHint} onCursorHintChange={onCursorHintChange} zoomRegion={effectiveZoom?.region} zoomSelectionRegion={selectedZoomRegion} callouts={step.callouts} selectedCalloutId={selectedCalloutId??undefined} onSelectCallout={id=>{resetDrawingSelection();setSelectedCalloutId(id);}} onCalloutsChange={changeCallouts} onCreateCallout={chooseCallout} calloutCPMarkup={calloutCPMarkup} adaptiveLineStyle={adaptiveLines} lineDefaults={lineDefaults} commandToken={commandActivation} pose={pose} simulationSurface={simulationSurface} annotations={annotations} images={images} paperVisible={paperVisible} onImagesChange={changeImages} selectedImageId={selectedImageId??undefined} onSelectImage={selectImage} fitToken={imageFitToken} tool={tool} lineStyle={lineStyle} foldAction={foldAction} sinkDrawing={drawingSink} sinkCreases={sinkCreases} previewLine={preDrawLine} foldAngle={newFoldAngle} symbol={symbol} color={drawingColor} width={drawingWidth} strokePattern={drawingPattern} selection={selection} onSelect={setSelection} onMove={move} onViewChange={updateView} onDrawingRotationChange={drawingRotation=>updateCanvas({drawingRotation},false)} orientationLocked={!!step.orientationLocked} onAnnotationsChange={applyAnnotations} canvas={canvasSettings} gridPaper={before.doc} paperLocked={paperPulled} precision={precision} onPrecisionPoint={addPrecisionPoint} selectedIds={selectedAnnotationIds} selectedLineFaces={selectedLineFaces} onSelectedIds={selectDrawingAnnotations} onQuickSelect={()=>chooseTool('select')} onClearSelection={resetDrawingSelection} onDeleteInBox={deleteInBox} mirrorSource={selectedAnnotations} onMirrorCopy={mirrorSelection} onCancelMirrorCopy={()=>setTool('select')} onSymbolPlaced={()=>{setTool('select');setTab('drawing');}} onCancelSymbolPlacement={()=>setTool('select')} disabled={!!busy||sinkCreases?.length===0} active={active&&!basicDialog&&!orbitMode&&!libraryOpen&&!pdfOpen&&!editCP&&!confirmReplace&&!drawingDialogOpen&&!captureTarget&&!calloutDialog&&!zoomDialog} showSymbolBaseline={showSymbolBaseline} foldLinkEnabled={foldLink.enabled&&foldPreview.valid} foldLinkPreview={foldCanvasPreview} foldLinkCP={foldLink.enabled?{before,after:after.doc,precreases:foldLink.precreases,openingDrawing}:undefined} foldLinkFixed={showFixedHighlight?fixedCanvasPoint:undefined} drawingFoldFaces={foldLink.layers==='selected'?foldLink.selectedFaces:undefined} selectedFoldFaces={showFoldScope?displayedFoldFaces:[]} onPickPaperFace={pickPaperFace} onPickFixed={(point,clearance)=>pickFixed(point,undefined,clearance)} onPickLayerPoint={pickFoldLayer} onHoverPaper={showPaperLayerHover?(point,clearance,event)=>{
            if(point)setCPHovered(null);
            const guard=point&&event?diagramGuard(guideDocumentId):undefined;
            const report=event&&guard?.layerAction==='inspectLayers'?learnerPaperHover(guideDocumentId,event,'diagram.layersObserved'):
              event&&scopeCard===after.id&&guard?.paperScope==='observeTop'?learnerPaperHover(guideDocumentId,event):undefined;
            queuePaperHover(point?{kind:'drawing',point,clearance,report}:null);
          }:undefined} cpHighlight={fixedGuide?.mode==='paper'&&paperHover?.kind==='drawing'?fixedPreview:cpHovered?.fromScope?cpHoverMap.highlight:localPaperHighlight??cpHoverMap.highlight} scopeHover={!!cpHovered?.fromScope} cpSelectedHighlight={cpSelectedMap.highlight} cpFixedHighlight={showFixedHighlight&&foldLink.enabled?cpFixedMap.highlight:undefined}/>
            {orbitMode&&simulationSurface&&<DiagramSimulationSurfaceOrbit patterns={project.basicSettings?.paperPatterns} key={`surface-orbit:${step.id}`} surface={simulationSurface} drawingRotation={canvasSettings.drawingRotation??0} onCommit={changeSimulationView} onExit={()=>setOrbitMode(false)}/>}
            {active&&fixedViewStep===step.id&&pose?.spatial&&!paperPulled&&!stale&&<DiagramFixedViewPicker pose={pose} face={fixedSourceFaces[0]??pose.result.geometry.startingFace??0} fixedMatrix={fixedSourceFaces.length?foldLink.fixed?.matrix:undefined} drawingRotation={(canvasSettings.drawingRotation??0)+(pose.view?.rotation??0)} disabled={!!busy} onClose={()=>setFixedViewStep(null)} onApply={changeSpatialCamera}/>}
            <DiagramLocalLayers probe={localLayerProbe} hidden={pose?.hiddenFaces} guided={paperHover?.kind==='drawing'&&diagramGuard(guideDocumentId)?.layerAction==='inspectLayers'}/>{preloadOrbit&&pose&&<DiagramSpatialOrbit key={`orbit:${step.id}`} interactive={orbitMode} pose={pose} history={orbitHistory} drawingRotation={canvasSettings.drawingRotation??0} disabled={!!busy} onCommit={changeSpatialCamera} onExit={()=>{if(busy?.kind==='camera')cancelTask();setOrbitMode(false);}}/>}
            <FoldAnglePanel value={selectedFoldAngle} selectionKey={cpSelected??selectedAnnotationIds} selectedCount={cpEdgeChosen?(selectedCPEdgeProperties?.assignment==='M'||selectedCPEdgeProperties?.assignment==='V'?1:0):selectedFoldLines.length} ignoredCount={cpEdgeChosen?0:selectedAnnotationIds.length-selectedFoldLines.length} disabled={!creaseActionEditable} disabledReason={busy?'正在计算，完成后可修改。':paperPulled?'切回平整状态或立体状态后可修改。':stale?'请先重新计算操作前 CP。':undefined} onApply={changeSelectedFoldAngle} allowUnknown unknownLabel="自适应"/>
            {!pose&&!simulationSurface&&!annotations.length&&!images.length&&!step.callouts?.length&&['select','pan','vertex'].includes(tool)&&<div className="diagram-empty diagram-empty-overlay"><div className="diagram-empty-paper"><Icon name="grid"/></div><p className="diagram-eyebrow">从真实 CP 开始绘制</p><h3>这一页还没有折图</h3><p>计算右侧 CP 或采用已有平折模型，<br/>也可以直接画折线、拖入折纸符号。</p><div><Semantic anchor="diagram.paper.compute" role="control" label="计算操作前 CP"><button className="diagram-primary" disabled={!!busy} onClick={()=>compute(before.id)}>计算操作前 CP</button></Semantic></div></div>}
          </div>{centralCP&&centralCPAccess&&<DiagramCPWorkspace tutorialEditor={cpEditor} tutorialScope={active&&(!learningPractice||learningPractice.tutorial)?{documentRef:guideDocumentId,businessStepId:step.id,branchId:numbering.ownerForks.get(step.id),stateId:centralCP.id,phase:centralCP.id===before.id?'before':'after',viewportId:centralCP.id===before.id?'main-before':'main-after',revision:String(centralCP.revision)}:undefined} junctions={centralCP.id===before.id?beforeWarnings:afterWarnings} adaptiveLineStyle={adaptiveLines} key={`${step.id}:${centralCP.id}`} showToolGuide={showToolGuide} onToolGuideChange={onToolGuideChange} showCursorHint={showCursorHint} onCursorHintChange={onCursorHintChange} doc={centralCP.doc} presentation={{before,pose:step.paperStates?.spatial??step.paperStates?.flat??pose,phase:centralCP.id===before.id?'before':'after',precreases:foldLink.precreases}} gridSettings={{grid:canvasSettings.grid,snap:canvasSettings.snap,diagonalGrid:canvasSettings.diagonalGrid,divisions:canvasGrid.divisions}} onGridSettings={updateCanvas} cpLabel={numbering.cpLabels.get(centralCP.id)!} editable={centralCPAccess.editable} reason={centralCPAccess.reason} disabled={!!busy||!active||!!(confirmReplace||fileOpening)||pdfOpen||drawingDialogOpen} onCommit={next=>applyCP(centralCP.id,next)} onReturn={()=>exchangeCP(null)} onMessage={message} recovery={centralCPAccess.ownerStepId?{label:'到上一步修改',onClick:()=>editSourceStep(centralCP.id)}:!project.insertion&&centralCP.id===before.id&&stepIndex===0&&foldLink.enabled&&!paperPulled?{label:'停用联动并编辑初始 CP',onClick:unlockInitialCP}:centralCP.id===after.id&&foldLink.enabled&&!paperPulled&&!centralCPAccess.editable?{label:'重新计算操作前 CP',onClick:()=>void compute(before.id)}:undefined}/>}</div>
          <div className={'diagram-layer-status'+(pose&&pose.result.layers.status!=='solved'?' is-unconfirmed':'')} role="status"><span className="diagram-tool-hint">{tool==='symbol'?`点击放置「${SYMBOL_LABELS[symbol]}」，或从符号库拖入`:TOOL_HINTS[tool]}{['line','polyline'].includes(tool)&&(lineStyle==='valley'||lineStyle==='mountain')?' · '+(sinkCreases?`闭合沉折 · ${sinkPickHint}`:drawingSink?`开放沉折 · 已选 ${foldLink.selectedFaces.length} 层`:foldAction==='precrease'?'预折后展开':'本步折叠'):''}{pose?' · '+paperDisplayStatus:''}</span><span>滚轮缩放 · 中键平移</span></div>
          {!captionInShelf&&stepCaption}
        </div></div>}
        {busy&&<div className="diagram-compute-status" role="status"><span className="diagram-spinner"/><div><strong>{busy.kind==='join'?'核对插入步骤':busy.kind==='camera'?'更新观察视角':busy.kind==='layers'?(layerChoice?'切换纸层方案':'重分析模型层序'):'计算本步平折'}</strong><p>{computeMessage}</p></div><button onClick={()=>{cancelTask();message('已停止本次折序计算。');}}>停止</button></div>}
      </section>{showCPHandle&&<DiagramDrawerRail side="right" name="前后 CP" label="折图与 CP 区宽度" collapsed={cpDrawerClosed} onToggle={()=>{setCPCollapsed(v=>!v);setCPHovered(null);queuePaperHover(null);}} value={cpWidth} min={210} max={420} onChange={setCPWidth} onReset={()=>setCPWidth(280)}/>}{!bothDetached&&!cpDrawerClosed&&(<aside className="diagram-cp-shelf">{tablet&&<TabletPanelHeading title="CP" onClose={()=>setTabletPanel('')}/>}{cpCard(before,'before')}{cpCard(after,'after')}</aside>)}</div>
      <ToolCommandBar<DiagramCommand> ref={commandBar} tool={tool==='symbol'?`symbol:${symbol}`:tool} commands={commands} onTool={runDiagramCommand} onFocusCanvas={focusDrawingCanvas} ariaLabel="折序工具命令" placeholder="L 折线 · MI 镜像 · SFOLD 谷折箭头" disabled={!active||!!busy||!!editCP||!!(confirmReplace||fileOpening)||pdfOpen||drawingDialogOpen}/>
      <footer className="diagram-footer"><JunctionWarnings issues={beforeWarnings} label={'操作前 '+beforeLabel}/><JunctionWarnings issues={afterWarnings} label={'操作后 '+afterLabel}/><span>{localMessage||'当前步骤独立编辑；相邻步骤共享中间 CP。'}</span><small>{storageMessage}</small></footer>
    </main>
    <aside id="diagram-advanced-properties" className="diagram-properties wb-fields wb-switches" hidden={!propertiesOpen}><header className="diagram-inspector-heading"><strong>更多属性</strong><Semantic anchor="diagram.properties.close" role="control" label="关闭属性"><button type="button" aria-label="关闭更多属性" onClick={()=>setPropertiesOpen(false)}><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button></Semantic></header><nav className="wb-segment" aria-label="折序属性"><Semantic anchor="diagram.properties.drawing" role="control" label="绘图与符号"><button aria-pressed={tab==='drawing'} onClick={()=>{setTab('drawing');if(propertyScroll.current)propertyScroll.current.scrollTop=0;}}>绘图与符号</button></Semantic><Semantic anchor="diagram.properties.model" role="control" label="纸层与顶点"><button aria-pressed={tab==='model'} onClick={()=>setTab('model')}>纸层与顶点</button></Semantic><Semantic anchor="diagram.properties.step" role="control" label="步骤属性"><button aria-pressed={tab==='step'} onClick={()=>setTab('step')}>步骤</button></Semantic><Semantic anchor="diagram.properties.project" role="control" label="工程属性"><button aria-pressed={tab==='project'} onClick={()=>setTab('project')}>工程</button></Semantic></nav><div ref={propertyScroll} className="diagram-property-scroll">
      {tab==='drawing'&&<>
        {legacyPaperFaces&&<section className="diagram-legacy-faces-notice" role="status"><h3>更新预折痕纸面划分</h3><p className="diagram-note">此折图采用旧纸面划分。重新计算操作前 CP 后，已有和预折痕只保留标记，不再增加纸面。</p><Semantic anchor="diagram.paper.recompute" role="control" label="重新计算操作前 CP"><button className="diagram-full-button" disabled={!!busy||paperPulled} onClick={()=>compute(before.id)}>重新计算操作前 CP</button></Semantic></section>}
        
        
        
        {selectedAnnotation?.kind==='symbol'&&selectedSymbolDefinition&&selectedSymbolParameters&&<section className="diagram-symbol-components"><header><h3>符号设置</h3><small>{selectedSymbolDefinition.label}</small></header>
          <label className="diagram-text-field"><span>符号类型</span><select aria-label="选中符号类型" disabled={!!busy} value={selectedAnnotation.symbol} onChange={e=>resetSymbolComponents(e.target.value as DiagramSymbolKind)}>{SYMBOL_CATALOG.map(item=><option key={item.kind} value={item.kind}>{item.label}</option>)}</select></label>
          <DiagramArrowBindingControls pose={pose} annotation={selectedSymbolGeometry!} disabled={!!busy} onChange={next=>applyAnnotations(annotations.map(a=>a.id===next.id?{...selectedAnnotation,paperBinding:next.paperBinding}:a))} onMessage={message}/>
          {selectedReturnSymbol&&<div role="group" aria-label="返回步骤设置">
            <label className="diagram-text-field"><span>返回目标步骤</span><select aria-label="返回目标步骤" disabled={!!busy} value={selectedReturnSymbol.returnStepId??''} onChange={event=>setReturnStep(event.target.value)}>
              <option value="">仅图示，不自动返回</option>
              {project.steps.slice(0,stepIndex).map(candidate=>{const ready=returnTargetReady(candidate);return <option key={candidate.id} value={candidate.id} disabled={!ready}>第 {numbering.stepLabels.get(candidate.id)} 步{candidate.title?' · '+candidate.title:''}{ready?'':'（请先生成折图）'}</option>;})}
            </select></label>
            <p className="diagram-note">{stepIndex===0?'当前没有更早的步骤可返回。':selectedReturnSymbol.returnStepId?returnTargetHint+'符号编号随步骤顺序更新。':'选择一个目标步骤，启用自动返回。'}</p>
            {project.steps.find(candidate=>candidate.id===selectedReturnSymbol.returnStepId)?.paperStates?.active==='pulled'&&<p className="diagram-note">目标正在显示拖角图示，将采用它保存的平整或立体聚合状态。</p>}
          </div>}
          <p className="diagram-note">拖动画布上的控制点调整形状，拖动红点移动位置。Alt 临时暂停吸附。</p>
          {isDiagramRepeatSymbol(selectedAnnotation.symbol)&&<div className="diagram-coordinate-row"><NumberField label="重复符号画面角度" value={diagramRepeatVisualAngle(selectedSymbolGeometry!,canvasSettings.drawingRotation??0)} min={-360000} max={360000} suffix="°" disabled={!!busy} onChange={angle=>anchoredSymbol(editDiagramSymbolGeometry(selectedAnnotation,symbolStyles,shown=>setDiagramRepeatVisualAngle(shown,angle,canvasSettings.drawingRotation??0)))}/><button type="button" disabled={!!busy} onClick={()=>anchoredSymbol(editDiagramSymbolGeometry(selectedAnnotation,symbolStyles,shown=>setDiagramRepeatVisualAngle(shown,0,canvasSettings.drawingRotation??0)))}>摆正</button></div>}
          {isDiagramRotationSymbol(selectedAnnotation.symbol)&&<><NumberField label="旋转角度" value={diagramSymbolTurnAngle(selectedAnnotation)} min={0} max={360} step={1} suffix="°" disabled={!!busy} onChange={turnAngle=>editAnnotation({turnAngle})}/><p className="diagram-note">双击符号中央的角度可直接编辑；下一步自动按箭头方向旋转。</p></>}
          {!selectedReturnSymbol?.returnStepId&&(selectedCadDefinition?selectedCadDefinition.attributes.map((attribute,index)=><DiagramCadAttributeField key={selectedAnnotation.id+':'+attribute.key} label={attribute.label} value={selectedAnnotation.cadAttributes?.[attribute.key]??(index===0?selectedAnnotation.text:undefined)??attribute.defaultValue} disabled={!!busy||attribute.editable===false} onChange={value=>editCadAttribute(attribute.key,value)}/>):selectedSymbolDefinition.textLabel&&<label className="diagram-text-field"><span>{selectedSymbolDefinition.textLabel}</span><input aria-label="符号编号文字" value={draftSymbolText} maxLength={200} placeholder="留空使用默认编号" onChange={e=>setDraftSymbolText(e.target.value)} onBlur={e=>{if(e.target.value!==(selectedAnnotation.text??''))editAnnotation({text:e.target.value});}}/></label>)}
          <div className="diagram-button-row"><button disabled={!!busy} aria-pressed={!!selectedAnnotation.mirrored} onClick={()=>anchoredSymbol({...selectedAnnotation,mirrored:!selectedAnnotation.mirrored})}>反向符号</button><button disabled={!!busy} onClick={()=>resetSymbolComponents()}>恢复默认形状</button></div>
          <details className="diagram-precision-settings" key={selectedAnnotation.id+':'+selectedAnnotation.symbol}><summary>精确形状参数</summary>
          <div className="diagram-component-fields">
            {selectedSymbolBaseline&&<NumberField label="基线长度" value={selectedSymbolBaseline.length} min={.001} max={1e6} step={1} disabled={!!busy} onChange={resizeSymbolBaseline}/>}
            {selectedCadDefinition?selectedCadDefinition.parameters.map(parameter=>{
              const value=selectedSymbolGeometry?.cadProperties?.[parameter.key]??parameter.defaultValue,disabled=!!busy||!parameter.editable;
              return parameter.type==='boolean'?<label className="diagram-cad-flip-field" key={parameter.key} title={parameter.description}><span>{parameter.label}</span><input type="checkbox" aria-label={parameter.label} disabled={disabled} checked={value===1} onChange={e=>editCadProperty(parameter.key,e.target.checked?1:0)}/></label>:parameter.type==='choice'?<label className="diagram-text-field" key={parameter.key} title={parameter.description}><span>{parameter.label}</span><select aria-label={parameter.label} disabled={disabled} value={value} onChange={e=>editCadProperty(parameter.key,Number(e.target.value))}>{parameter.values!.map(option=><option key={option} value={option}>{option}</option>)}</select></label>:<NumberField key={parameter.key} label={parameter.label} value={value} min={parameter.min} max={parameter.max} step={parameter.step} suffix={parameter.unit} disabled={disabled} onChange={value=>editCadProperty(parameter.key,value)}/>;
            }):selectedSymbolDefinition.parameters.filter(parameter=>!selectedSymbolBaseline||parameter.key!=='length'&&parameter.key!=='height').map(parameter=>parameter.key==='count'?<DiagramIntegerField key={parameter.key} label={parameter.label} value={selectedSymbolParameters[parameter.key]} min={parameter.min} max={parameter.max} disabled={!!busy} onChange={value=>editSymbolParameter(parameter.key,value)}/>:<NumberField key={parameter.key} label={parameter.label} value={selectedSymbolParameters[parameter.key]} min={parameter.min} max={parameter.max} step={parameter.step} disabled={!!busy} onChange={value=>editSymbolParameter(parameter.key,value)}/>)}
          </div>
          {selectedSymbolBaseline&&<label className="diagram-guide-toggle"><input type="checkbox" checked={showSymbolBaseline} onChange={e=>setShowSymbolBaseline(e.target.checked)}/>显示符号基线</label>}
          {!selectedIsCad&&!selectedTearWindow&&<button className="diagram-full-button" disabled={!!busy} onClick={()=>adoptCadSymbol(selectedAnnotation.symbol,true)}>使用标准符号结构</button>}
          {!selectedIsCad&&selectedAnnotation.curveControl&&<p className="diagram-note">旧格式曲线已保留；输入弧度可恢复预设曲线。</p>}
          </details>
        </section>}
        {selectedAnnotations.length>0&&objectControls}
        {!!annotations.length&&<section><header><h3>本步绘图对象</h3><small>{annotations.length} 个</small></header><div className="diagram-object-list">{annotations.map((a,index)=><button key={a.id} aria-pressed={selectedAnnotationIds.includes(a.id)} onClick={e=>{setTool('select');selectDrawingAnnotations(e.shiftKey?(selectedAnnotationIds.includes(a.id)?selectedAnnotationIds.filter(id=>id!==a.id):[...selectedAnnotationIds,a.id]):[a.id]);setSelection(emptySelection());setOverview(false);}}><span>{String(index+1).padStart(2,'0')}</span>{a.kind==='line'?LINE_LABELS[a.style]+(a.foldAction==='precrease'?' · 预折后展开':''):SYMBOL_LABELS[a.symbol]}</button>)}</div></section>}
      </>}
      {tab==='model'&&<>{(pose?.spatial||hasNonFlatFoldAngles(before.doc)||hasNonFlatFoldAngles(after.doc))&&<section aria-label="空间视角"><header><h3>空间视角</h3></header><div className="diagram-coordinate-row"><NumberField label="空间旋转" value={spatialCamera.yaw} min={-360} max={360} suffix="°" disabled={!!busy||paperPulled||stale} onChange={yaw=>setSpatialCamera(camera=>({...camera,yaw}))}/><NumberField label="空间俯仰" value={spatialCamera.elevation} min={-360} max={360} suffix="°" disabled={!!busy||paperPulled||stale} onChange={elevation=>setSpatialCamera(camera=>({...camera,elevation}))}/></div><div className="diagram-button-row"><button disabled={!!busy||paperPulled||stale} onClick={()=>{setOrbitMode(false);void (pose?.spatial?changeSpatialCamera(spatialCamera):compute(pose?.sourceStateId??before.id,false,true,true,undefined,spatialCamera));}}>应用空间视角</button><button disabled={!!busy||paperPulled||stale} onClick={()=>{setOrbitMode(false);void (pose?.spatial?changeSpatialCamera({...DEFAULT_DIAGRAM_SPATIAL_CAMERA}):compute(pose?.sourceStateId??before.id,false,true,true,undefined,{...DEFAULT_DIAGRAM_SPATIAL_CAMERA}));}}>固定面俯视</button></div><p className="diagram-note">默认垂直固定纸面俯视。点画布上方“转动视角”后按住左键旋转，松开应用；也可在此输入角度。折角保持不变。</p></section>}<section><header><h3>模型来源</h3><small>{pose?.spatial?'空间折叠结果':'平折结果'}</small></header>{pose?<div className="diagram-source-box"><Icon name="grid"/><div><strong>{originLabel} · {paperPulled?'拖角状态':pose?.spatial?'空间模型':'平整模型'}</strong><small>{stale?'来源 CP 已变化，可重新计算更新。':otherSource?'复制自其他步骤的 CP；可计算本步前后 CP 更新。':'保留独立顶点与视图副本。'}</small></div></div>:<p className="diagram-note">先计算 CP 或采用已有平折模型。</p>}<p className="diagram-field-caption">采用折痕编辑区当前平折模型</p><div className="diagram-button-row"><button disabled={!model||!!busy||!getDiagramCPEditAccess(project,step.id,before.id).editable} title={getDiagramCPEditAccess(project,step.id,before.id).reason} onClick={()=>adoptCurrent(before.id)}>采用到操作前 CP</button><button disabled={!model||!!busy||!getDiagramCPEditAccess(project,step.id,after.id).editable} title={getDiagramCPEditAccess(project,step.id,after.id).reason} onClick={()=>adoptCurrent(after.id)}>采用到操作后 CP</button></div><p className="diagram-note">会将该模型的来源 CP 复制到选定状态；相邻步骤共享此 CP 的更新。</p>{pose&&<button className="diagram-full-button" disabled={!!busy} onClick={()=>compute(pose.sourceStateId,true)}>重分析修改后的层序</button>}</section>
      <section><header><h3>重合顶点</h3><small>{selection.group.length?`${selection.group.length} 个成员`:'尚未选择'}</small></header><p className="diagram-note">点击折图上的角，选择要移动的原始顶点成员。</p>{selection.group.length?<><div className="diagram-members">{selection.group.map(index=><label key={index} className={selection.selected.includes(index)?'is-selected':''}><input type="checkbox" checked={selection.selected.includes(index)} disabled={!!busy} onChange={()=>setSelection(previous=>({...previous,selected:previous.selected.includes(index)?previous.selected.filter(i=>i!==index):[...previous.selected,index]}))}/><span>顶点 V{index+1}</span><small>{graph?.vertices_coords[index]?.map(round).join(', ')}</small></label>)}</div><div className="diagram-button-row"><button onClick={()=>setSelection(previous=>({...previous,selected:[...previous.group]}))}>选择全部</button><button onClick={()=>setSelection(previous=>({...previous,selected:previous.group.slice(0,1)}))}>只选一个</button></div></>:<div className="diagram-property-empty">在主画面选中一个纸角</div>}{graph&&pose&&<details className="diagram-unfolded"><summary>在展开 CP 上选择顶点</summary><UnfoldedVertexMap source={graph} selection={selection} disabled={!!busy} onChoose={index=>{setTool('vertex');setSelection(previous=>selectFoldedVertex(diagramPaperVertices(pose),previous,index,'unfolded'));}}/><button className="diagram-full-button" disabled={!!busy||paperPulled} onClick={regenerateCleanPose}>合点并重新生成折图</button><p className="diagram-note">合并来源 CP 的多余共线点、删除重复线段，再更新此顶点图和折图。会替换本步二维修形，可撤销；独立材料切口保留。</p></details>}</section>
      {selectionPoint&&<section><header><h3>纸角位置</h3><small>二维模型坐标</small></header><div className="diagram-coordinate-row"><NumberField label="X 坐标" value={selectionPoint[0]} disabled={!!busy} onChange={x=>move(selection,[x,selectionPoint[1]])}/><NumberField label="Y 坐标" value={selectionPoint[1]} disabled={!!busy} onChange={y=>move(selection,[selectionPoint[0],y])}/></div><p className="diagram-note">修改选中成员，不改变 CP。修形会使原层序失效。</p></section>}
      <section><h3>立体姿态</h3><p className="diagram-note">为谷折或峰折设置 0～180°，下一步主图与步骤动画按目标角度折叠。空间视角可调整观察方向；拖角用于图示修形，可恢复到原折叠姿态。</p></section></>}
      {tab==='step'&&<section><h3>CP 连续关系</h3><div className="diagram-state-chain"><strong>{beforeLabel}</strong><span>→ 第 {stepNumber} 步 →</span><strong>{afterLabel}</strong></div><p className="diagram-note">共 {project.steps.length} 个步骤、{project.states.length} 个 CP 状态。中间状态由相邻两步共享。</p></section>}
      {tab==='project'&&<><section><h3>折序工程</h3><label className="diagram-text-field"><span>工程名称</span><input aria-label="折序工程名称" value={draftName} onChange={e=>setDraftName(e.target.value)} maxLength={200} onBlur={e=>{const name=e.target.value.trim();if(name)commit({...projectRef.current,name});else setDraftName(project.name);}}/></label><div className="diagram-button-row"><button onClick={open}>打开工程</button><button className="diagram-primary" onClick={()=>void saveFile()}>保存工程</button></div><button className="diagram-full-button" onClick={openPDFExport}>导出图解 / 步骤图片</button><div className="diagram-button-row"><button disabled={backupSaving} onClick={()=>void downloadProjectBackup()}>{backupSaving?'正在导出备份…':'导出工程备份'}</button><button disabled={svgExporting||!pose&&!annotations.length&&!images.length&&!step.callouts?.length} onClick={()=>void exportDrawing()}>{svgExporting?"正在导出…":"当前步骤 SVG"}</button></div><p className="diagram-note">折序工程独立保存，包含 CP 状态链、步骤说明、模型修形、绘图折线、折纸符号与观察视图。</p></section><section><h3>本地草稿</h3><p className="diagram-note">{storageMessage}。切换工作区保留内容，重新打开应用时恢复本地暂存。</p><button className="diagram-full-button" onClick={newFromCurrentCP}>从当前 CP 新建折序工程</button></section></>}
    </div><footer>{project.steps.length} 个步骤 / {project.states.length} 个 CP 状态</footer></aside></>}
    <input ref={openInput} hidden type="file" accept=".zds,.json,.diagram.json" onChange={e=>{const file=e.target.files?.[0];e.target.value='';if(file)void readDiagramFile(file);}}/>
    <input ref={imageInput} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void importImage(file);}}/>
    <input ref={processImageInput} hidden type="file" aria-label="导入过程图图片" accept="image/png,image/jpeg,image/webp" onChange={event=>{const file=event.target.files?.[0],target=processImageTarget.current;event.target.value='';processImageTarget.current=null;if(file&&target)void importImage(file,target);}}/>
    {branchInsert?.stepId===step.id&&branchInsert.generation===projectGeneration&&active&&!libraryOpen&&<DiagramBranchInsertDialog
      project={drawingProject} numbering={numbering} position={branchInsert.position} onClose={()=>setBranchInsert(null)}
      onApply={(leafId,anchorId)=>addStepAt(leafId,anchorId,branchInsert.position)}/>}
    {insertTarget===step.id&&active&&!libraryOpen&&<AppDialog title={`在第 ${stepNumber} 步插入`} size="small" bodyClassName="diagram-step-insert-options" onClose={()=>setInsertTarget(null)}>
      {!project.insertion&&<section aria-label="插入步骤"><h3>折叠步骤</h3>
        <p>从承接步骤的起始状态开始，可连续插入多步。</p>
        <button className="primary" onClick={()=>requestStepInsertion('before')}>在此步前插入步骤</button>
        <button onClick={()=>requestStepInsertion('after')}>在此步后{stepIndex===project.steps.length-1&&!project.branchSteps?.length?'新建一步':'插入步骤'}</button>
      </section>}
      <section aria-label="添加过程图"><h3>过程图</h3><p>排在本步后面，沿用本步编号，可单独画箭头和写说明。</p>
        <button disabled={!pose&&!simulationSurface&&!annotations.length&&!images.length&&!step.callouts?.length} onClick={copyCurrentFigure}>复制当前折图</button>
        <button onClick={()=>{setInsertTarget(null);openStepAnimation();}}>从步骤动画截取</button>
        <button disabled={!!busy||imageBusy} onClick={()=>openSimulationCapture(true)}>从三维模拟截取</button>
        <button onClick={()=>{processImageTarget.current={stepId:step.id,generation:fileGeneration.current};flushSync(()=>setInsertTarget(null));processImageInput.current?.click();}}>从本地图片导入</button>
      </section>
    </AppDialog>}
    {discardingInsertion&&active&&!libraryOpen&&<AppDialog title="取消插入步骤？" size="small" onClose={()=>setDiscardInsertion(undefined)}
      footer={<><button type="button" onClick={()=>setDiscardInsertion(undefined)}>继续编辑</button><button type="button" onClick={discardInsertedSteps}>放弃插入段</button></>}>
      <p>放弃本次插入的 {project.steps.length} 个步骤，返回{insertionTargetLabel}。如需将当前进度发给他人，请点“继续编辑”，再选“导出插入草稿”。</p>
    </AppDialog>}
    {figureEditor&&figureEditor.ownerId===step.id&&figureEditor.generation===projectGeneration&&active&&!libraryOpen&&<DiagramProcessFigureEditor parent={project} host={step} symbolStyles={symbolStyles}
      key={figureEditor.figure.activeStepId} initial={figureEditor.figure} label={`第 ${stepNumber} 步`} onClose={()=>setFigureEditor(null)}
      onSave={finishFigure} onRemove={figureEditor.existing?()=>finishFigure():undefined}/>}
    <input ref={cpInput} hidden type="file" accept={CREASE_FILE_ACCEPT} onChange={async e=>{const file=e.target.files?.[0],target=importTarget.current;importTarget.current=null;e.target.value='';if(!file||!target)return;try{const result=await readCreaseSource(file);if(!mounted.current)return;if(!activeRef.current||projectRef.current!==target.project){message('读取期间工程或步骤已变化，未覆盖当前 CP；请重新导入。');return;}applyCP(target.stateId,result.doc,result.warnings);}catch(cause){message(errorText(cause));}}}/>
    {basicDialog&&active&&<DiagramBasicSettingsDialog initial={basicDialog.initial} name={basicDialog.name} creating={basicDialog.mode!=='edit'} project={basicDialog.mode==='edit'?basicDialog.project:undefined} currentPaper={basicDialog.mode==='new'?doc:undefined} paperEditable={basicDialog.mode==='new'||basicDialog.mode==='edit'&&canChangeDiagramBasicPaper(project)&&basicDialog.initial.paper.shape!=='custom'} busy={basicBusy} error={basicDialog.mode==='new'?libraryError:''} onSubmit={applyBasicDialog} onClose={()=>setBasicDialog(null)}/> }
    {renameOpen&&active&&<RenameDiagramDialog name={project.name} onRename={renameCurrentProject} onClose={()=>setRenameOpen(false)}/>}
    {diagnosticOpen&&currentDiagnostic&&active&&!libraryOpen&&<DiagramSpatialDiagnosticView diagnostic={currentDiagnostic} onClose={()=>setDiagnosticOpen(false)}/>}
    {rotateCopyAngle!==null&&active&&<AppDialog title="旋转复制" size="small" onClose={()=>setRotateCopyAngle(null)}
      footer={<><button onClick={()=>setRotateCopyAngle(null)}>取消</button><button className="diagram-primary" disabled={!rotateCopyAngle.trim()||!Number.isFinite(Number(rotateCopyAngle))||!!busy} onClick={rotateSelectionCopy}>复制</button></>}>
      <label>绕选区中心旋转（°） <input type="number" step="any" value={rotateCopyAngle} onChange={event=>setRotateCopyAngle(event.target.value)}/></label>
    </AppDialog>}
    {deleteTarget&&active&&<AppDialog title="删除绘图" aria-label="删除绘图确认" data-delete-document="diagram" data-delete-document-id={deleteTarget.id} size="small" className="diagram-library-window" onClose={cancelLibraryDeletion} initialFocusRef={deleteCancel} busy={deleting} closeDisabled={deleting} footer={<><button ref={deleteCancel} type="button" className="ui-button" onClick={cancelLibraryDeletion} disabled={deleting}>取消</button><button type="button" className="ui-button is-danger" onClick={()=>void deleteLibraryDocument()} disabled={deleting||!!busy}>删除绘图</button></>}><p>确定删除绘图「<strong className="document-delete-name">{deleteTarget.name}</strong>」？</p><p>此绘图的草稿和手动保存版本都会删除，且无法恢复。建议先下载工程备份。</p>{libraryError&&<p role="alert">删除未完成：{libraryError}</p>}</AppDialog>}
    {fileOpening&&active&&<DiagramFileOpeningDialog state={fileOpening} onCancel={cancelFileImport}/>}
    {fileSaving&&active&&<DiagramFileSavingDialog state={fileSaving} onClose={()=>setFileSaving(null)}/>}
    {confirmReplace&&active&&<ReplaceProjectDialog name={confirmReplace.name} onCancel={()=>{const {action,...details}=replacementLog.current;recordActivity(`${action}.cancel`,{...details,stage:'replace'});setConfirmReplace(null);}} onSave={diskBinding.current?()=>void saveFile():save} onOpen={()=>void (confirmReplace instanceof File?loadDiagramFile(confirmReplace):completeProjectReplacement(confirmReplace))}/>}
    {zoomDialog&&active&&!libraryOpen&&zoomDialog.stepId===step.id&&<DiagramZoomRegionDialog svg={drawingSVG(pose,annotations.filter(annotation=>annotation.id!==zoomDialog.annotation.id),'','',foldPreview.valid?foldPreview.preview:undefined,images,paperVisible,lineDefaults,step.callouts,calloutCPMarkup,{enabled:adaptiveLines,symbolStyles},undefined,0,simulationSurface,project.basicSettings?.paperPatterns)} bounds={zoomDialog.bounds} initial={zoomDialog.initial} onConfirm={confirmZoomRegion} onClose={()=>setZoomDialog(null)}/>}
    {calloutDialog&&active&&<DiagramCalloutDialog type={calloutDialog.type} initialSourcePoint={calloutDialog.sourcePoint} initialCallout={calloutDialog.editId?step.callouts?.find(item=>item.id===calloutDialog.editId):undefined} pose={pose} annotations={annotations} images={images} lineDefaults={lineDefaults} before={before} after={after} mainSVG={calloutMainSVG} onConfirm={createCallout} onClose={()=>setCalloutDialog(null)}/>}
    {editorCPTarget&&editorCPSources&&active&&!libraryOpen&&editorCPTarget.owner===project&&<DiagramEditorCPSourceDialog sources={editorCPSources} target={editorCPTarget.label} onClose={()=>setEditorCPTarget(null)} onApply={source=>{
      if(activeRef.current&&mounted.current&&projectRef.current===editorCPTarget.owner)applyCP(editorCPTarget.stateId,source);
      setEditorCPTarget(null);
    }}/>}
    {pdfOpen&&active&&<WorkspaceExportDialog key={projectGeneration} editorDoc={doc} project={exportDrawingProject} lineDefaults={lineDefaults} readSettings={()=>projectRef.current.exportSettings} onSettingsChange={changeExportSettings} onSaveProject={saveFile} onClose={closePDFExport} onMessage={message}/>}
    {captureTarget&&active&&!libraryOpen&&captureTarget.stepId===step.id&&<DiagramSimulationCapture patterns={project.basicSettings?.paperPatterns??readPaperPatterns(before.doc.metadata?.paperPatterns)} colors={currentView.colors??defaultModelColors()} onApplyAngles={applySimulationAngles} onApplySurface={applySimulationSurface} before={before.doc} after={after.doc} title={step.title||`第 ${stepNumber} 步`} onClose={()=>setCaptureTarget(null)} figureOnly={captureTarget.figureOnly}
      onCapture={(capture,name,signal)=>insertSimulationImage(capture,name,captureTarget.stepId,captureTarget.generation,signal)}
      onCaptureFigure={(capture,name,signal)=>insertSimulationImage(capture,name,captureTarget.stepId,captureTarget.generation,signal,true)}
      onCaptureFigures={(figures,signal)=>insertCaptureFigures(figures,project,captureTarget.stepId,captureTarget.generation,signal)}/>}
    {seamAppearance&&<DiagramSeamAssembly doc={after.doc} beforeDoc={before.doc} previousPose={seamPreviousPose} fixed={seamFixed} appearance={seamAppearance} stepLabel={`第 ${stepNumber} 步${step.title?' · '+step.title:''}`} onApply={applySeamAssembly} onClose={()=>setSeamTarget(null)}/>}
    {fullAnimation&&active&&!libraryOpen&&fullAnimation===project&&<DiagramFullAnimation project={fullAnimation} initialIndex={stepIndex} onClose={closeFullAnimation}
      onLocateStep={id=>{
        if(!active||busy||projectRef.current!==fullAnimation||!diagramBranchNumbering(fullAnimation).stepLabels.has(id))return;
        closeFullAnimation();chooseBranchStep(id);
      }}/>}
    {stepAnimation&&active&&!libraryOpen&&animationOwner===project&&<DiagramStepAnimation
      tutorialAnimation={lessonResults?.animation(stepAnimation.source,stepAnimation.stepId)}
      onTutorialPrepared={lessonResults?.recording?lessonResults.rememberAnimation:undefined}
      key={stepAnimation.revision} project={stepAnimation.source} blenderDocumentId={documentId??`draft:${window.desktop?.documentId??project.states[0].id}`} stepId={stepAnimation.stepId}
      onPlayPrevious={id=>{switchStep(id);openStepAnimation();}}
      onCaptureFigures={async(figures,signal)=>{
        await insertCaptureFigures(figures,animationOwner,stepAnimation.stepId,projectGeneration,signal);
        setStepAnimation({...stepAnimation,afterFigures:projectRef.current});
      }}
      onChangeInsideReverseSpine={closed=>{
        commit(updateDiagramStep(projectRef.current,stepAnimation.stepId,{insideReverseSpine:closed?'closed':'open'}));
        openStepAnimation();
      }}
      patterns={project.basicSettings?.paperPatterns??readPaperPatterns(before.doc.metadata?.paperPatterns)} revision={stepAnimation.revision} title={stepAnimation.title}
      onPlaybackComplete={stepAnimation.watch?()=>{stepAnimation.watch!.complete=true;}:undefined}
      onClose={()=>{
        const {watch,stepId,source}=stepAnimation;
        closeStepAnimation();
        if(watch&&projectRef.current===source&&source.activeStepId===stepId)
          watch.report('business.animationClosed',{step:watch.step,stepId,complete:watch.complete});
      }} onCapture={(capture,name,signal)=>insertSimulationImage(capture,name,stepAnimation.stepId,projectGeneration,signal)} onCaptureFigure={(capture,name,signal)=>insertSimulationImage(capture,name,stepAnimation.stepId,projectGeneration,signal,true)}/>}
  </div></SemanticWorkspace>;
});
export {DiagramWorkspace as DiagramEditor};
export default forwardRef<DiagramWorkspaceHandle,DiagramWorkspaceProps>(function DiagramWorkspaceWithLearning(props,ref){return <TutorialTargetLibrary><DiagramLearningHost {...props} Editor={DiagramWorkspace} ref={ref}/></TutorialTargetLibrary>;});
