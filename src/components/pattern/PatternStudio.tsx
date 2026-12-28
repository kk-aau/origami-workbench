import {lazy,Suspense,useEffect,useId,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {Doc} from '../../core/types';
import type {EditorProps,PatternDocument,Tool} from '../../app/pattern/model';
import {evaluatePattern,unsolvedDraft} from '../../app/pattern/evaluate';
import {needsBackgroundCalculation,type Jobs} from '../../app/pattern/tasks';
import {usePatternJob} from './usePatternJob';
import {semanticKey} from '../../app/pattern/document';
import {useConstructionWorkspace} from '../../app/useConstructionWorkspace';
import {createGrid,createUnit,fromCP} from '../../app/pattern/operations';
import {recognizeFaces,deleteSelection} from '../../app/pattern/topology';
import {inferLattice,detachMesh} from '../../app/pattern/array';
import {describeIssue,problemFaces,repairOptions,type PatternOption} from '../../app/pattern/repairs';
import {changeMethod,independent} from '../../app/pattern/methods';
import {designKind} from '../../app/pattern/fieldCommands';
import {recognizeKite} from '../../app/pattern/recognizeKite';
import {solutionChoice,type PatternSolutionInput} from '../../app/pattern/solutions';
import type {DesignControlsProps,DesignTarget,FieldInfo} from '../../app/pattern/fieldTypes';
import {usePatternPreviewInput} from './usePatternPreviewInput';
import {usePatternMotion} from './usePatternMotion';
import PatternStage from './PatternStage';
import {FieldSourceDialog,FieldStart,RuleList,fieldProblem,meshBinding,type WeaveSetup} from './PatternFieldEntry';
import {pendingSegments} from '../../app/pattern/fieldEditing';
import {CanvasGlyph} from '../CanvasSectionTitle';
import {Icon} from '../Fields';
import AppDialog from '../AppDialog';
import type {EditorCPSources} from '../DiagramEditorCPSourceDialog';
import type {PatternController} from './usePatternHistory';
import PatternCanvas from './PatternCanvas';
import PatternInspector from './PatternInspector';
import './PatternStudio.css';

const PatternOutput=lazy(()=>import('./PatternOutput'));
const PatternLivePreview=lazy(()=>import('./PatternLivePreview'));
const PatternSolutions=lazy(()=>import('./PatternSolutions'));
const HydrangeaGardenDialog=lazy(()=>import('./HydrangeaGardenDialog'));
const HydrangeaLibraryDialog=lazy(()=>import('./HydrangeaLibraryDialog'));
const PatternNodes=lazy(()=>import('./PatternNodes'));
import PatternTransform from './PatternTransform';

const titles={mesh:'母结构',cp:'折痕图',fold:'折后图',nodes:'节点'} as const;
type View=keyof typeof titles;
const viewIcons={mesh:'grid',cp:'style',fold:'paper',nodes:'nodes'} as const;
const drawingTools=[
  ['select','选择','selection'],['point','点','point'],['segment','线段','drawing'],
  ['line','直线','line'],['circle','圆','circle'],['face','多边形','polygon'],
] as const;
const glyphs={
  hydrangea:'M12 3 5 3 3 5v7l4 4 5-4-4-5-5 5m0 0v7l2 2h7l4-4-4-5-5 4 5 5m0 0h7l2-2v-7l-4-4-5 4 4 5 5-5m0 0V5l-2-2h-7L8 7l4 5 5-4-5-5',
  point:'M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6ZM12 2v4m0 12v4M2 12h4m12 0h4',
  line:'M2 19 22 5M6 14v4m12-12v4',
  circle:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 12h.01M12 12l7-5',
  polygon:'m12 2 9 7-3 11H6L3 9zM6 20l6-18',
  spiral:'M21 12a9 9 0 1 1-9-9 7 7 0 1 1-7 7 5 5 0 1 1 5 5 3 3 0 1 1 3-3',
  pan:'M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3m14-6 3 3-3 3',
  fit:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M7 7h10v10H7z',
  split:'M3 3h18v18H3zM12 3v18M3 12h18M3 21l18-18',
  link:'M2 17 6 6h10l-4 11zM12 17l4-11h6l-4 11z',
  detach:'M9 2 6 8m12 8-3 6M7 17l-3 3m16-16-3 3M4 10l6 6m4-8 6 6',
  panel:'M3 4h18v16H3zM14 4v16',
};
type Glyph=keyof typeof glyphs | Parameters<typeof CanvasGlyph>[0]['name'];
function GlyphIcon({name}:{name:Glyph}){
  if(Object.hasOwn(glyphs,name))return <svg className={'canvas-glyph glyph-'+name} viewBox="0 0 24 24" width="16" height="16" stroke="currentColor" fill="none" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={glyphs[name as keyof typeof glyphs]}/></svg>;
  return <CanvasGlyph name={name as Parameters<typeof CanvasGlyph>[0]['name']}/>;
}
const text=(e:unknown)=>e instanceof Error?e.message:String(e);
type Dialog='unit'|'grid'|'transform'|'extract'|'detach';
type Props={
  controller:PatternController;source:Doc|null;online:boolean;loading:boolean;
  editorCPSources?:EditorCPSources;
  onLegacy:()=>void;onNew:()=>void;onOpen:()=>void;onSave:()=>void;onExport:()=>void;
  onAdopt:(doc:Doc)=>Promise<void>;
  onEditSolution:(item:PatternSolutionInput)=>Promise<void>;
};

function SourceDialog({kind,close,create,existing}:{kind:Exclude<Dialog,'transform'>;close:()=>void;create:(columns:number,rows:number)=>void;existing:boolean}){
  const form=useId();
  const [a,setA]=useState(kind==='unit'?'4':'2'),[b,setB]=useState('2');
  const [error,setError]=useState('');
  const title=({grid:'建立方格',unit:'建立单元',extract:'提取当前折痕图',detach:'解除关联'})[kind];
  return <AppDialog title={title} onClose={close} size="small" footer={<>
    <button type="button" onClick={close}>取消</button><button type="submit" form={form} className="primary">{title}</button>
  </>}>
    <form id={form} className="pattern-source-form wb-fields" onSubmit={event=>{
      event.preventDefault();
      try{create(Number(a),Number(b));}catch(e){setError(text(e));}
    }}>
      {kind==='unit'&&<label>正多边形边数<input type="number" aria-label="单元边数" min={3} max={24} required value={a} onChange={e=>setA(e.target.value)}/></label>}
      {kind==='grid'&&<><label>列数<input aria-label="方格列数" type="number" min={1} max={47} required value={a} onChange={e=>setA(e.target.value)}/></label>
        <label>行数<input aria-label="方格行数" type="number" min={1} max={47} required value={b} onChange={e=>setB(e.target.value)}/></label></>}
      {kind==='extract'&&<p>读取纸边和折痕围成的真实面，忽略辅助线、山谷和折角。原折痕图保持不变。</p>}
      {kind==='detach'&&<p>将当前所有实例转换为独立、可编辑的点和面。坐标会固定为当前数值，原草图的几何约束与递推关系可以通过撤销恢复。</p>}
      {existing&&kind!=='detach'&&<p>将用新草图替换当前几何、变量和折法设置。可以撤销，也可以先点「新建」另开一个设计。</p>}
      {error&&<p role="alert">{error}</p>}
    </form>
  </AppDialog>;
}

export default function PatternStudio({controller,source,editorCPSources,online,loading,onLegacy,onNew,onOpen,onSave,onExport,onAdopt,onEditSolution}:Props){
  const {history,current}=controller,original=history.present.doc;
  const [comparison,compare]=useState<PatternOption&{base:PatternDocument}>();
  const trial=comparison?.base===original?comparison:undefined;
  const [previous,setPrevious]=useState<{doc:PatternDocument;key:string}>();
  const [tool,setTool]=useState<Tool>('select'),[selection,select]=useState<string[]>([]);
  const [grid,setGrid]=useState(true),[snap,setSnap]=useState(true),[fit,setFit]=useState(0);
  const [view,setView]=useState<View>(()=>independent(original.fold.method)&&!original.points.length?'cp':'mesh'),[message,notice]=useState('');
  const output=view==='cp'||view==='fold';
  const doc=trial?.candidate??original;
  const field=doc.fold.method==='local'||doc.fold.method==='weave';
  const [designMode,editDesign]=useState(field);
  const [focused,focus]=useState<{key:string;targets:DesignTarget[]}>();
  const [live,setLive]=useState(true);
  const [setup,configure]=useState<WeaveSetup>();
  const [library,openLibrary]=useState(false);
  const [garden,openGarden]=useState(false);
  const [hydrangea,openHydrangea]=useState<'unit'|'work'>();
  const [outputFit,setOutputFit]=useState(0);
  const isSketch=doc.source==='sketch';
  const hasMother=!isSketch||!!doc.faces.length;
  const showLive=view==='mesh'&&live&&(hasMother||independent(doc.fold.method));
  const [dialog,setDialog]=useState<Dialog>(),[busy,setBusy]=useState(false);
  const [preview,setPreview]=useState<PatternDocument>(),[docked,setDocked]=useState(true);
  const host=useRef<HTMLElement>(null);
  const [small,setSmall]=useState(false),[overlay,setOverlay]=useState(false);
  const showPanel=small?overlay:docked;
  useLayoutEffect(()=>{
    const element=host.current!;
    let narrow=false;
    const measure=(width:number)=>{
      if(!width||narrow===(width<=650))return;
      narrow=width<=650;setSmall(narrow);setOverlay(false);
    };
    measure(element.clientWidth);
    const sizes=new ResizeObserver(([size])=>measure(size.contentRect.width));
    sizes.observe(element);return()=>sizes.disconnect();
  },[]);
  const [title,rename]=useState<string>();
  const mounted=useRef(false);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const identity=useMemo(()=>semanticKey(doc),[doc]);
  const background=needsBackgroundCalculation(doc);
  const [retry,restart]=useState(0);
  const input=useMemo(()=>background?{doc}:undefined,[identity,background,retry]);
  const assessment=usePatternJob('evaluate',input);
  const evaluated=useMemo(()=>assessment.value??(background?unsolvedDraft(doc):evaluatePattern(doc)),[identity,background,assessment.value]);
  const [movement,move]=useState<{input:Jobs['solve']['input'];start:typeof history}>();
  const [division,divide]=useState<Jobs['faces']['input']>();
  const solve=usePatternJob('solve',movement?.start===history?movement.input:undefined);
  const faces=usePatternJob('faces',division?.doc===doc?division:undefined);
  const solving=solve.pending||faces.pending||assessment.pending;
  const stop=solve.pending?solve.stop:faces.pending?faces.stop:assessment.stop;
  useLayoutEffect(()=>{
    if(!movement||solve.pending)return;
    if(movement.start===current()){
      if(solve.value)commit(solve.value);
      else if(solve.error)notice(solve.error);
    }
    move(undefined);
  },[movement,solve.pending,solve.value,solve.error]);
  useLayoutEffect(()=>{
    if(!division||faces.pending)return;
    if(division.doc===current().present.doc){
      if(faces.value)setPreview(faces.value);
      else if(faces.error)notice(faces.error);
    }
    divide(undefined);
  },[division,faces.pending,faces.value,faces.error]);
  const {coords,values,mesh,spiralInfo,dof,residual}=evaluated;
  const active=output||showLive;
  const edits=usePatternPreviewInput(doc,evaluated,active,!trial&&!busy&&!preview,view);
  const adjustment=edits.draft;
  const params=edits.output?.params??null;
  const engine=useConstructionWorkspace({active,online,controlled:params,scope:String(history.epoch),
    settleChanges:field&&!trial&&(!adjustment||!!edits.instant),fitCanvas:()=>setOutputFit(n=>n+1)});
  const motion=usePatternMotion(engine,edits.instant,active&&online&&!trial&&!preview);
  const ready=edits.output?.stage==='ready'&&online;
  const binding=useMemo(()=>mesh?meshBinding(mesh,doc):'',[mesh,doc.source,doc.fold.method]);
  const targets=focused?.key===binding?focused.targets:[];
  function pick(next:DesignTarget[]){
    focus(next.length?{key:binding,targets:next}:undefined);
    notice('');
  }
  function openOrigin(next:DesignTarget[]){
    if(!field||!mesh||preview||trial||adjustment||solving)return;
    if(view!=='mesh')changeView('mesh');
    setTool('select');select([]);editDesign(true);pick(next);
  }
  // Only remember a result accepted by the real generator. Reapplying the
  // design always goes through the usual current-input validation again.
  useEffect(()=>{
    if(!trial&&!adjustment&&ready&&active&&engine.tessAdoptable&&engine.tessSignature===engine.tessParamKey){
      setPrevious({doc,key:identity});
    }
  },[trial,adjustment,ready,active,engine.tessAdoptable,engine.tessSignature,engine.tessParamKey,doc,identity]);
  useEffect(()=>{compare(undefined);},[original]);
  const error=edits.output?.error&&describeIssue(edits.snapshot,edits.output.error,edits.output.mesh);
  const evaluationError=assessment.pending||edits.waiting?'正在求解草图约束…':assessment.error??edits.error??error??(!params?'先绘制闭合面，或用「识别面」将现有线段转为面。':!online?'计算服务未连接，仍可编辑设计。':undefined);
  const liveIds=useMemo(()=>new Set([...doc.points,...doc.edges,...doc.circles,...doc.faces].map(p=>p.id).concat(mesh?.faceIds??[])),[doc,mesh]);
  useEffect(()=>{
    if(!adjustment&&!assessment.pending)select(ids=>ids.every(id=>liveIds.has(id))?ids:ids.filter(id=>liveIds.has(id)));
  },[liveIds,adjustment,assessment.pending]);
  useEffect(()=>{setPreview(undefined);},[doc]);
  function commit(next:PatternDocument){
    try{
      controller.commit(next);notice('');
      if(next.fold.method!==doc.fold.method){
        const designing=next.fold.method==='local'||next.fold.method==='weave';
        editDesign(designing);focus(undefined);select([]);setTool('select');
        if(designing)setLive(true);
      }
      return true;
    }
    catch(e){notice(text(e));return false;}
  }
  function changeView(next:View){
    if(preview){notice('请先确认或取消识别结果。');return;}
    if(next==='mesh'||next==='nodes')compare(undefined);
    setView(next);setOverlay(false);setTool('select');notice('');
  }
  function locate(ids:string[]){
    changeView('mesh');select(ids);setFit(n=>n+1);
  }
  function discardSelection(){
    select([]);focus(undefined);setTool('select');setPreview(undefined);notice('');
  }
  function visit(action:'undo'|'redo'){
    discardSelection();controller.travel(action);
  }
  function invoke(action:()=>void){
    try{action();}catch(e){notice(text(e));}
  }
  function replace(next:PatternDocument){
    if(!commit(next))return;
    discardSelection();setView('mesh');setFit(n=>n+1);
    editDesign(next.fold.method==='local'||next.fold.method==='weave');
  }
  function chooseTool(value:Tool){
    if(value!=='select')select([]);
    if(value!=='select'&&value!=='pan')editDesign(false);
    setTool(value);notice('');
  }
  function remove(){
    if(selection.length)invoke(()=>{if(commit(deleteSelection(doc,selection)))discardSelection();});
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||e.isComposing||busy||dialog||setup||library||document.querySelector('dialog[open],[data-tutorial-practice]')||
        (e.target as Element)?.closest?.('input,textarea,select,[contenteditable]'))return;
      const shortcut=e.key.toLowerCase();
      if(solving&&e.key==='Escape'){e.preventDefault();stop();return;}
      if(trial&&e.key==='Escape'){e.preventDefault();compare(undefined);return;}
      if(e.key==='Escape'&&small&&overlay){e.preventDefault();setOverlay(false);return;}
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&(shortcut==='z'||shortcut==='y')){
        e.preventDefault();visit(shortcut==='y'||e.shiftKey?'redo':'undo');return;
      }
      if(preview&&e.key==='Escape'){e.preventDefault();discardSelection();return;}
      if(view!=='mesh'||e.ctrlKey||e.metaKey||e.altKey||preview||solving)return;
      if(designMode&&field&&mesh){
        if(shortcut==='f'){e.preventDefault();setFit(n=>n+1);}
        if(e.key==='Escape'&&!adjustment)pick([]);
        return;
      }
      if(e.key==='Delete'&&isSketch){e.preventDefault();remove();}
      if(e.key==='Escape')discardSelection();
      if(shortcut==='f'){e.preventDefault();setFit(n=>n+1);}
      if(isSketch&&['v','l','p','c'].includes(shortcut)){e.preventDefault();chooseTool(({v:'select',l:'segment',p:'point',c:'circle'} as const)[shortcut as 'v'|'l'|'p'|'c']);}
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  });
  function beginSource(kind:Exclude<Dialog,'transform'>,cols:number,rows:number){
    if(kind==='extract'){
      if(!source)throw Error('请先从折痕编辑打开一张 CP。');
      const request=current();setBusy(true);
      void fromCP(source).then(next=>{
        if(!mounted.current||current()!==request)return;
        replace(next);
        notice('已提取 '+next.faces.length+' 个面，仅保留纸边与折痕几何。'+(next.faces.length===1?'单面请使用逐块扭转或先做阵列。':''));
      }).catch(e=>{if(mounted.current)notice(text(e));}).finally(()=>{if(mounted.current)setBusy(false);});
    }else if(kind==='detach'){
      if(!mesh)throw Error('没有可转换的母结构。');
      replace(detachMesh(doc,mesh));
    }else replace(kind==='grid'?createGrid(cols,rows):createUnit(cols));
    setDialog(undefined);
  }
  const common:EditorProps={doc,commit,selection,select,tool,setTool:chooseTool,notice,coords,values,mesh};
  const muted=busy||!!preview||solving;
  const editing=field&&designMode&&!!mesh;
  const loose=useMemo(()=>view==='mesh'&&!preview&&!solving?pendingSegments(doc,coords):0,
    [view,preview,solving,doc,coords]);
  function recognize(){
    switchMode(false);
    if(background)divide({doc,coords});
    else setPreview(recognizeFaces(doc,coords));
  }
  const sourceInfo=engine.tessResult?.source;
  const currentSample=!adjustment||!edits.instant&&edits.snapshot===adjustment.doc;
  const committedInfo=currentSample&&sourceInfo?.output==='field'&&engine.tessParamKey===engine.tessSignature
    &&!engine.tessBusy&&!engine.tessCancelled&&!engine.tessError?sourceInfo.design as FieldInfo:undefined;
  const liveDrawing=edits.drawing;
  const canvas=liveDrawing?{...common,doc:liveDrawing.doc,coords:liveDrawing.solution.coords,
    values:liveDrawing.solution.values,mesh:liveDrawing.solution.mesh}:common;
  const liveBinding=useMemo(()=>liveDrawing?.solution.mesh?meshBinding(liveDrawing.solution.mesh,liveDrawing.doc):
    liveDrawing?'':binding,[liveDrawing,binding]);
  const design:DesignControlsProps|undefined=field&&mesh?{
    doc:adjustment?.doc??doc,base:doc,mesh,values,targets,pick,commit,preview:edits.handle,notice,
    disabled:muted||!!trial||!!setup,info:liveBinding===binding?committedInfo:undefined,
  }:undefined;
  // A transient change of the ring count can reuse a former face index for a
  // cap. The canvas follows its own evaluated frame, while selection and the
  // inspector's gesture continue to belong to the committed document.
  const canvasDesign=design&&liveDrawing?(canvas.mesh?{...design,doc:canvas.doc,mesh:canvas.mesh,
    values:canvas.values,targets:binding===liveBinding?targets:[],info:committedInfo}:undefined):design;
  const targetProblem=field&&mesh?fieldProblem(error||engine.tessError,mesh):undefined;
  function enter(method:'weave'|'local'){
    if(doc.fold.method!==method&&!commit(changeMethod(doc,method)))return;
    discardSelection();setLive(true);editDesign(true);
    if(!small)setDocked(true);
  }
  function switchMode(editing:boolean){
    if(editing&&!field){enter('local');return;}
    setTool('select');select([]);notice('');editDesign(editing);
  }
  const problem=problemFaces(doc,mesh,engine.tessError);
  const options=useMemo(()=>{
    if(!output||trial)return [];
    const choices=repairOptions(doc,coords,mesh,selection);
    if(previous&&previous.key!==identity){
      choices.push({label:'上次有效设计',detail:'复核同一源稿内上次可以采用的结构与参数。',candidate:{...previous.doc,name:doc.name}});
    }
    return choices;
  },[output,trial,doc,coords,mesh,selection,previous,identity]);
  const empty=!doc.points.length&&isSketch;
  const focusPreview=field&&!adjustment&&!preview&&!trial&&!solving?openOrigin:undefined;
  const previewDock=showLive?<Suspense fallback={<p role="status" className="ps-loading">正在打开预览…</p>}>
    <PatternLivePreview engine={engine} motion={motion} error={preview?'请确认母面切分后预览。':evaluationError}
      design={editing&&focusPreview?design:undefined} openOrigin={focusPreview} fitToken={outputFit}
      adjusting={!!adjustment} expand={changeView}/>
  </Suspense>:undefined;
  const archive=library?solutionChoice(doc,mesh,engine,
    trial||adjustment||preview||solving||busy?'请先结束当前试算或编辑。':evaluationError):undefined;
  const single=mesh?.faces.length===1&&doc.fold.method==='uniform';
  const info=adjustment?(error||motion.frame?.note||'调整中 · 松开后提交，Esc 取消。'):solving?(faces.pending?'正在识别面…':'正在求解草图约束…'):message||assessment.error||trial?.detail||error||(busy?'正在读取当前 CP 的面域…':preview?'确认后将替换面环，原草稿可撤销恢复。':
    loose&&hasMother?loose+' 条线段还未参与母面切分，CP 仍按已确认的面生成。':
    output&&engine.tessError?'请检查参数或试算其他方案。试算不会改变源稿。':
    view==='nodes'?'从输出端拖向输入端建立关联。选择连线后可断开，参数保留当前数值。':
    view==='cp'?(field?'点折痕区域定位母网，Shift 点线查看折痕属性。':'单击折线查看属性，按住拖动可平移。逐块扭转支持从折痕定位母面。'):
    view==='fold'?'折痕副本独立保存，后续修改源稿不会改写副本。':
    independent(doc.fold.method)?'此方法使用独立行列参数，当前草图保留。':
    editing?({local:'选面拖动旋转或缩放手柄，选共边调宽。Shift 多选同类对象。',grid:'点交点选择，重复点击切换穿压。拖动母边改变整条带的宽度。',radial:'选风筝格调节缩放和转角。相邻层反向扭转，中心单独收口。'})[designKind(doc)]:
    !isSketch?'螺旋由递推四边形和独立中心过渡面组成。解除关联后可逐点修改。':
    empty?'选择「点」或「多边形」开始绘制，也可以直接建立方格。':single?'单面统一扭转可能只生成纸边，试试推导格阵或逐块扭转。':
    !doc.faces.length?'用「识别面」检查闭合区域，或直接绘制多边形。':'Shift 多选 · 滚轮缩放 · 空格拖动画布 · F 适合视图');
  function action(name:string,icon:Glyph,fn:()=>void,disabled=false,pressed?:boolean){
    return <button type="button" disabled={muted||disabled} aria-pressed={pressed} onClick={()=>invoke(fn)}><GlyphIcon name={icon}/><span>{name}</span></button>;
  }
  return <section ref={host} className="pattern-studio" aria-label="参数化镶嵌设计" data-pattern-view={view}
    data-field-editing={view==='mesh'&&editing} data-live={showLive} id="pattern-studio" tabIndex={-1}>
    <header className="ps-header">
      <div className="ps-document" inert={!!trial}>
        <GlyphIcon name="generation"/>
        <input aria-label="镶嵌设计名称" maxLength={256} value={title??doc.name} onChange={e=>rename(e.target.value)}
          onKeyDown={e=>{if(e.nativeEvent.isComposing)return;if(e.key==='Escape'){rename(undefined);e.preventDefault();}
            if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}
          onBlur={()=>{if(title!==undefined&&title.trim()&&title.trim()!==doc.name)commit({...doc,name:title.trim()});rename(undefined);}}/>
        <button aria-label="撤销镶嵌操作" title="撤销 Ctrl+Z" disabled={!history.past.length||muted} onClick={()=>visit('undo')}><Icon name="undo"/></button>
        <button aria-label="重做镶嵌操作" title="重做 Ctrl+Y" disabled={!history.future.length||muted} onClick={()=>visit('redo')}><Icon name="redo"/></button>
      </div>
      <nav className="ps-views wb-segment" aria-label="设计视图">
        {(Object.keys(titles) as View[]).map(v=><button key={v} aria-pressed={v===view} onClick={()=>changeView(v)} disabled={muted}><CanvasGlyph name={viewIcons[v]}/>{titles[v]}</button>)}
      </nav>
      <div className="ps-files" inert={!!trial}>
        <button disabled={loading||muted} onClick={onNew}>新建</button>
        <button disabled={loading||muted} onClick={onOpen}>打开</button>
        <button type="button" disabled={loading||muted} onClick={()=>openGarden(true)}
          title="指定花位、圈数与间距，生成单张 CP 并核对平折"><GlyphIcon name="hydrangea"/>紫阳花设计</button>
        <button type="button" disabled={loading||muted} onClick={()=>openHydrangea('unit')}
          title="管理紫阳花递归单元，查看 CP 与平折层序"><GlyphIcon name="hydrangea"/>紫阳花单元库</button>
        <button type="button" disabled={loading||muted} onClick={()=>openHydrangea('work')}
          title="收藏完整紫阳花作品，查看整张折痕、层序与所用单元"><GlyphIcon name="paper"/>紫阳花作品库</button>
        <button type="button" disabled={loading||muted} onClick={()=>openLibrary(true)}
          title="把当前母结构、规则和生成的折痕作为独立方案保存"><CanvasGlyph name="group"/>方案库</button>
        <button disabled={loading||muted} title="另存为可编辑的 .pattern.json 文件" onClick={onExport}>导出源稿</button>
        <button className="ps-save" disabled={loading||muted} onClick={onSave}><Icon name="save"/>保存工程</button>
      </div>
    </header>
    <div className={'ps-work'+(view==='mesh'?' has-tools':'')+(showPanel?' has-inspector':'')}>
      {view==='mesh'&&<nav className="ps-tools" aria-label="镶嵌工具">
        <h3>设计源</h3>
        <div role="group" aria-label="母结构来源" className="wb-segment ps-sources">
          {action('草图','edit',()=>replace({...doc,source:'sketch'}),false,isSketch)}
          {action('螺旋','spiral',()=>replace({...doc,source:'spiral'}),false,!isSketch)}
        </div>
        <h3>折法设计</h3>
        {action('局部扭转','generation',()=>enter('local'),!hasMother,editing&&doc.fold.method==='local')}
        {action('母网编织','grid',()=>enter('weave'),!hasMother,editing&&doc.fold.method==='weave')}
        {editing&&<div className="ps-design-note">
          {designKind(doc)==='local'?'选面调角度和大小，选共边调褶宽。':designKind(doc)==='grid'?'选交点改穿压，选母边改带宽。':'拖动风筝格手柄，联动整圈。'}
          <button type="button" onClick={()=>switchMode(false)}>返回绘制</button>
        </div>}
        {editing&&design&&<RuleList {...design}/>}
        {isSketch&&!editing&&<>
          <h3>快速建立</h3>
          <div className="ps-pairs">
            {action('单元','polygon',()=>setDialog('unit'))}
            {action('方格','grid',()=>setDialog('grid'))}
          </div>
          {action('提取当前 CP','upload',()=>setDialog('extract'),!source)}
          <h3>绘制</h3>
          <div className="ps-primitives">
            {drawingTools.map(([value,label,icon])=><button type="button" key={value} aria-pressed={tool===value} disabled={muted} onClick={()=>chooseTool(value)}><GlyphIcon name={icon}/><span>{label}</span></button>)}
          </div>
          <h3>编辑</h3>
          {action('识别面','split',recognize,!doc.edges.length&&!doc.faces.length)}
          {action('几何变换','transform',()=>setDialog('transform'),empty)}
          {action('推导格阵','link',()=>{const basis=inferLattice(doc,coords);replace({...doc,array:{...doc.array,...basis,kind:'grid'}});},!doc.faces.length)}
          {action('删除所选','deletion',remove,!selection.length)}
        </>}
        <h3>编织工具</h3>
        {action('平纹方格…','grid',()=>configure({kind:'plain'}))}
        {action('风筝螺旋…','spiral',()=>configure({kind:'kite'}))}
        {isSketch&&action('识别风筝网','split',()=>configure({kind:'recognized',...recognizeKite(doc,coords,mesh)}),!doc.points.length)}
        {(!isSketch||doc.array.kind!=='single')&&action('解除关联','detach',()=>setDialog('detach'),!mesh)}
        <details className="ps-end">
          <summary>更多构造</summary>
          <button type="button" disabled={muted} aria-label="旧版与专项构造" title="打开曲面、专项构造或兼容旧参数"
            onClick={onLegacy}><CanvasGlyph name="group"/>专项与旧文件</button>
        </details>
      </nav>}
      <main className="ps-center">
        <div className="ps-toolbar">
          {view==='mesh'&&<>
            {hasMother&&<div className="wb-segment ps-modes" aria-label="母网编辑模式" role="group">
              <button type="button" disabled={muted} aria-pressed={!editing} onClick={()=>switchMode(false)}>绘制母网</button>
              <button type="button" disabled={muted} aria-pressed={editing}
                title={field?'编辑当前母网折法':'切换到局部扭转，保留原方法的参数'} onClick={()=>switchMode(true)}>编辑折法</button>
            </div>}
            <button type="button" aria-pressed={tool==='pan'} disabled={muted} onClick={()=>chooseTool(tool==='pan'?'select':'pan')}><GlyphIcon name="pan"/>平移</button>
            {!editing&&<>
              <button type="button" aria-pressed={grid} onClick={()=>setGrid(v=>!v)}><GlyphIcon name="grid"/>网格</button>
              <button type="button" aria-pressed={snap} onClick={()=>setSnap(v=>!v)}>吸附</button>
            </>}
          </>}
          {view!=='nodes'&&<button type="button" onClick={()=>setFit(v=>v+1)}><GlyphIcon name="fit"/>适合视图</button>}
          <span className="ps-spacer"/>
          <span className="ps-summary">{isSketch?'草图':'螺旋'} · {canvas.mesh?.vertices.length??canvas.doc.points.length} 点 · {canvas.mesh?.faces.length??0} 面</span>
          {view==='mesh'&&<button type="button" aria-pressed={live} title={live?'收起同屏预览':'同时查看折痕与平折结果'}
            onClick={()=>setLive(v=>!v)}>实时预览</button>}
          <button type="button" title={showPanel?'收起属性':'展开属性'} aria-label="属性面板" aria-expanded={showPanel} onClick={()=>small?setOverlay(v=>!v):setDocked(v=>!v)}><GlyphIcon name="panel"/></button>
        </div>
        <PatternStage preview={previewDock}>
        <div className="ps-viewport" inert={!!adjustment&&adjustment.origin==='inspector'}>
          <Suspense fallback={<p role="status">正在打开视图…</p>}>
            {view==='mesh'?<PatternCanvas {...canvas} fitToken={fit} preview={preview} grid={grid&&!editing} snap={snap}
              design={editing?canvasDesign:undefined} onDraftChange={showLive?edits.geometry:undefined}
              solving={solving||busy} onSolveMove={background?(moved,pinned)=>move({input:{doc:moved,pinned},start:current()}):undefined}/>:
             view==='nodes'?<PatternNodes {...common}/>:<PatternOutput engine={engine} motion={motion} doc={doc} view={view} fitToken={fit+outputFit} onAdopt={onAdopt} notice={notice} error={evaluationError}
               design={focusPreview?design:undefined} openOrigin={focusPreview}
               mesh={mesh} locate={locate} problem={problem} options={options} trial={trial} adjusting={!!adjustment}
               onTry={option=>{notice('');setOverlay(false);compare({...option,base:original});}}
               onCancel={()=>compare(undefined)} onApply={()=>{
                 if(trial&&current().present.doc===original&&commit(doc)){
                   compare(undefined);discardSelection();notice('已应用试算结果，可撤销。');
                 }
               }}/>}
          </Suspense>
          {view==='mesh'&&empty&&!preview&&!showLive&&tool==='select'&&<FieldStart open={configure} draw={()=>chooseTool('face')}/>}
          {preview&&<div className="ps-confirm" role="group" aria-label="切分预览">
            <span>识别到 {preview.faces.length} 个面</span>
            <button onClick={()=>setPreview(undefined)}>取消</button>
            <button className="ps-save" onClick={()=>{if(commit(preview))discardSelection();}}>确认切分</button>
          </div>}
        </div>
        </PatternStage>
      </main>
      {showPanel&&<div className="ps-properties" inert={muted&&!adjustment||!!trial}>
        <PatternInspector {...common} design={editing&&view==='mesh'?design:undefined}
          {...{spiralInfo,dof,residual}} onPreview={edits.inspector}/>
      </div>}
    </div>
    <footer className="ps-status">
      <div className={evaluated.error||message?'ps-attention':''} role="status">{describeIssue(doc,info,mesh)}</div>
      {!!loose&&hasMother&&!adjustment&&<button type="button" onClick={()=>invoke(recognize)}>预览切分</button>}
      {targetProblem&&focusPreview&&<button onClick={()=>openOrigin([targetProblem])}>定位问题</button>}
      {message&&<button aria-label="关闭设计提示" onClick={()=>notice('')}>×</button>}
      {solving?<button onClick={stop}>停止求解</button>:assessment.error&&<button onClick={()=>restart(n=>n+1)}>重新求解</button>}
      <span className="ps-spacer"/>
      {view==='mesh'&&<button disabled={muted||!ready} className="ps-save" onClick={()=>changeView('cp')}>查看折痕图 →</button>}
      {view!=='mesh'&&<button onClick={()=>changeView('mesh')}>返回母结构</button>}
    </footer>
    {dialog==='transform'?<PatternTransform {...common} close={()=>setDialog(undefined)}/>:dialog&&
      <SourceDialog kind={dialog} close={()=>setDialog(undefined)} existing={history.present.persist} create={(cols,rows)=>beginSource(dialog,cols,rows)}/>}
    {setup&&<FieldSourceDialog setup={setup} doc={original} existing={history.present.persist}
      close={()=>configure(undefined)} create={next=>{replace(next);configure(undefined);setLive(true);}}/>}
    {garden&&<Suspense fallback={<p role="status">正在打开紫阳花设计…</p>}>
      <HydrangeaGardenDialog editorCPSources={editorCPSources} onAdopt={onAdopt} onClose={()=>openGarden(false)}/>
    </Suspense>}
    {hydrangea&&<Suspense fallback={<p role="status">正在打开紫阳花{hydrangea==='unit'?'单元':'作品'}库…</p>}>
      <HydrangeaLibraryDialog key={hydrangea} kind={hydrangea} editorCPSources={editorCPSources} onAdopt={onAdopt} close={()=>openHydrangea(undefined)}/>
    </Suspense>}
    {archive&&<Suspense fallback={<p role="status">正在打开方案库…</p>}>
      <PatternSolutions {...archive} close={()=>openLibrary(false)}
        edit={record=>onEditSolution(record.item)}
        adopt={({item})=>onAdopt({...structuredClone(item.cp),metadata:{patternSource:structuredClone(item.source)}})}/>
    </Suspense>}
  </section>;
}
