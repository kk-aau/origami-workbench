import {forwardRef,useEffect,useImperativeHandle,useMemo,useRef,useState,type ReactNode} from 'react';
import {safeName,saveDownload} from '../../app/api';
import type {Doc} from '../../core/types';
import {edgeKey,stageLabel,type CoDocument,type CoSelection,type CoStage} from '../../app/corigami/protocol';
import {selectedStick} from '../../app/corigami/recipe';
import {branchLabels,describeBranches,relatedSticks,repairHint} from '../../app/corigami/feedback';
import {meshQuality,meshLines} from '../../app/corigami/mesh';
import {exportAsset,studioCP,type ExportKind} from '../../app/corigami/transfer';
import {useStudio,type StudioHost} from './useStudio';
import {defaultTreeMakerSettings,treeMakerSeeds,type TreeMakerCopy,type TreeMakerLayout} from '../../app/corigami/treeMaker';
import TreeMakerOptions from './TreeMakerOptions';
import {Icon,NumberField} from '../Fields';
import AppDialog from '../AppDialog';
import Skeleton,{SkeletonFields} from './Skeleton';
import Form from './Form';
import Paper,{PaperFields} from './Paper';
import Recipe from './Recipe';
import Advanced from './Advanced';
import Material from './Material';
import {materialProfile} from '../../app/corigami/material';
import Inspection,{errorMm} from './Inspection';
import './Studio.css';

interface Props extends StudioHost {
  onTreeMaker:(copy:TreeMakerCopy|TreeMakerLayout)=>void;
  onAdopt:(doc:Doc)=>void;onExample:()=>void;onSaveCopy:()=>void;
  onAttach:()=>void; onFork:()=>void;
  onUndo:()=>void;onRedo:()=>void;canUndo:boolean;canRedo:boolean;
  onMessage:(text:string)=>void;
}
export interface StudioHandle {currentCP:()=>Doc|null;showExport:()=>void;stop:()=>void}
type Panel='tree'|'cp'|'shape'|'verify'|'material';
type Pane='tree'|'cp'|'form';
const panels={tree:'骨架',cp:'折痕',material:'配纸',shape:'整形',verify:'验证'};
const paneNames={tree:'骨架',cp:'折痕图',form:'三维'};
const errorText=(e:unknown)=>e instanceof Error?e.message:String(e);

function Elapsed(){
  const [seconds,setSeconds]=useState(0);
  useEffect(()=>{
    const start=performance.now();
    const timer=window.setInterval(()=>setSeconds(Math.floor((performance.now()-start)/1000)),1000);
    return ()=>window.clearInterval(timer);
  },[]);
  return seconds>0?<small aria-hidden="true">已用 {seconds} 秒</small>:null;
}

function PaneFrame({name,focus,toggle,children,heading}:{
  name:Pane;focus:Pane|null;toggle:(p:Pane)=>void;children:ReactNode;heading:ReactNode;
}){
  const zoom=focus===name;
  return <section className={'co-frame co-frame-'+name} aria-label={paneNames[name]+'视图'} hidden={!!focus&&!zoom}>
    <header>{heading}<span className="co-flex"/>
      <button aria-label={zoom?'返回联动视图':'放大'+paneNames[name]} title={zoom?'返回联动视图':'单独查看'+paneNames[name]} onClick={()=>toggle(name)}>
        <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.55" aria-hidden="true">
          <path d={zoom?'M2 6h4V2m8 0v4h4m0 8h-4v4m-8 0v-4H2':'M2 7V2h5m6 0h5v5m0 6v5h-5m-6 0H2v-5'}/>
        </svg>
      </button>
    </header>
    <div className="co-frame-body">{children}</div>
  </section>;
}
const Studio=forwardRef<StudioHandle,Props>(function Studio(props,ref){
  const {value:doc,name,onMessage,onAdopt}=props;
  // Selecting a different engine is a view choice. COrigami's cached meshes,
  // manual drawing and strategy stay attached to their original source.
  const [treeMaker,setTreeMaker]=useState(false);
  const [treeOptions,setTreeOptions]=useState(defaultTreeMakerSettings);
  const s=useStudio(props,treeMaker);
  const {tree,stage,selection,imported}=s;
  const useTree=treeMaker&&!imported;
  const mesh=useTree?undefined:s.mesh,solution=useTree?undefined:s.solution,paper=useTree?undefined:s.paper;
  const hasTree=!imported||tree.nodes.length>0;
  const [panel,setPanel]=useState<Panel>(()=>solution?imported?'cp':'shape':'tree');
  const [advanced,setAdvanced]=useState(false);
  const [level,setLevel]=useState<number>();
  const profile=useMemo(()=>solution&&!imported?materialProfile(solution.base,solution.contours):undefined,[solution?.base,solution?.contours,imported]);
  useEffect(()=>setLevel(undefined),[solution?.base,stage]);
  useEffect(()=>{
    if(panel==='material'&&stage!=='base'){
      setPanel(stage==='manual'?'cp':'shape');
      setLayout(false);
    }
  },[panel,stage]);
  const [layout,setLayout]=useState(false);
  const [drawing,onDrawingChange]=useState({length:3,byDistance:false});
  const [solo,setSolo]=useState<Pane|null>(null);
  const [small,setSmall]=useState(false);
  const [openExport,setExport]=useState(false),[saving,setSaving]=useState(false);
  const [showDetails,setShowDetails]=useState(false);
  const labels=useMemo(()=>branchLabels(tree),[tree]);
  useEffect(()=>setShowDetails(false),[s.problem,solution?.base,solution?.shaped]);
  const el=useRef<HTMLDivElement>(null);
  const trial=s.view,display=trial?.mesh??mesh;
  const busy=!!s.status,locked=busy||!!trial,stale=!useTree&&!!doc.solution&&!solution;
  const prior=stale?doc.solution?.shaped??doc.solution?.base:undefined;
  const inactiveLines=useMemo(()=>prior?meshLines(prior):[],[prior]);
  const fallback=prior?{mesh:prior,tree,selection:{},disabled:true,onSelect:()=>{}}:undefined;
  const current=useMemo(()=>useTree?null:studioCP(doc,name,stage),[useTree,doc,name,stage]);
  const quality=useMemo(()=>display?meshQuality(display,doc.paperWidth):null,[display,doc.paperWidth]);
  const leaves=useMemo(()=>{
    const degrees=new Map<number,number>();
    for(const {n1,n2} of tree.edges)for(const i of [n1,n2])degrees.set(i,(degrees.get(i)??0)+1);
    return [...degrees.values()].filter(n=>n===1).length;
  },[tree]);
  useImperativeHandle(ref,()=>({currentCP:()=>locked?null:current,showExport:()=>{if(!locked)setExport(true);},stop:s.stop}),[locked,current,s.stop]);
  useEffect(()=>{
    const root=el.current;
    if(!root)return;
    const observer=new ResizeObserver(([e])=>setSmall(e.contentRect.width<930||e.contentRect.height<565));
    observer.observe(root);return()=>observer.disconnect();
  },[]);
  const prev=useRef(solution);
  const editingSource=useRef(stale);
  useEffect(()=>{
    if(!solution){setPanel('tree');if(!stale)setSolo(null);}
    else if(!editingSource.current&&(!prev.current||prev.current.sourceKey===solution.sourceKey&&prev.current.shaped!==solution.shaped)){
      setPanel(imported?'cp':'shape');setSolo(null);
    }
    editingSource.current=stale;
    prev.current=solution;
  },[solution,imported,stale]);
  useEffect(()=>{if(!props.active)setExport(false);},[props.active]);
  const tabs:Panel[]=!solution?['tree']:imported?hasTree?['tree','cp','verify']:['cp','verify']:['tree','cp','material','shape','verify'];
  const tab=tabs.includes(panel)?panel:tabs[0];
  const focus=stale?(small||solo?'tree':null):solution?(solo??(small?tab==='tree'?'tree':tab==='cp'||tab==='material'?'cp':'form':null)):null;
  const changePanel=(p:Panel)=>{
    setAdvanced(false);setPanel(p);setLevel(undefined);
    if(p==='material'){s.setStage('base');setLayout(true);}
    if(small)setSolo(null);
    else if(solo&&p!=='verify')setSolo(p==='shape'?'form':p==='material'?'cp':p);
  };
  function pick(next:CoSelection,source:Pane){
    setAdvanced(false);s.select(next);
    if(tab==='material'&&stage==='base'){
      if(next.region!=null||next.stick||next.node!=null)setLevel(undefined);
      if(small)setSolo(source);
      return;
    }
    if(source==='cp')setPanel('cp');
    if(source==='tree')setPanel('tree');
    if(source==='form')setPanel(imported?'cp':'shape');
    if(small)setSolo(source);
  }
  async function save(kind:ExportKind){
    if(locked||saving)return;
    setSaving(true);
    try{
      const asset=exportAsset(kind,doc,name,stage,s.check?.doc);
      const out=await saveDownload(new Blob([asset.text],{type:'application/json'}),safeName(name)+asset.suffix);
      if(out.status!=='cancelled'){
        setExport(false);onMessage(out.status==='saved'?'已保存 '+safeName(name)+asset.suffix:'已发起下载，请查看浏览器的下载记录。');
      }
    }catch(e){s.setProblem(errorText(e));setExport(false);}
    finally{setSaving(false);}
  }
  const group=selection.region==null?undefined:mesh?.regions[selection.region]?.sticks;
  const skProps={tree,previewTree:trial?.tree,onPreview:s.previewTree,selection,drawing,onDrawingChange,linked:group,disabled:busy||imported,onChange:imported?()=>{}:s.changeTree,onSelect:(next:CoSelection)=>pick(next,'tree')};
  const paperProps=paper?{tree,selection,disabled:busy,mesh:paper,previewMesh:trial?.mesh,onMovePreview:s.previewSeam,lines:s.lines,layout,onEdit:s.edit,
    contourEdges:!advanced&&tab==='material'&&level!=null&&stage==='base'?profile?.levels.get(level):undefined,
    seams:solution?.seams,onMove:imported?undefined:s.moveSeam,onSelect:(next:CoSelection)=>pick(next,'cp')}:null;
  const chooseStage=(value:CoStage)=>{s.setStage(value);setLayout(false);if(tab==='material'&&value!=='base')setPanel('cp');};
  const toggle=(pane:Pane)=>{setSolo(focus===pane?null:pane);if(focus!==pane)setPanel(pane==='form'&&!imported?'shape':pane==='tree'?'tree':'cp');};
  const stageName=stageLabel(stage,imported);
  const warnings=solution?.warnings.filter(w=>/部分整形|缺少对应|不完整|已舍弃|未产生层移|截断|丢弃|没有对应|无法关联|近似姿态/.test(w))??[];
  const hint=repairHint(s.problem);
  const trialHint=trial?.phase==='error'?describeBranches(repairHint(trial.message),labels):trial?.message;
  const affected=relatedSticks(s.problem||warnings.join(' '),labels);
  function locate(key:string){
    s.select({stick:key});changePanel('tree');
  }
  const staleStep=doc.operations.some(o=>o.enabled&&o.target&&!doc.tree.edges.some(e=>edgeKey(e)===o.target));
  const stick=selectedStick(tree,selection,mesh);
  const area=selection.region===undefined?undefined:mesh?.regions[selection.region];
  const partIds=area?.sticks??(stick?[stick]:[]);
  const status=busy?s.status:useTree&&leaves>=3?'TreeMaker 将用当前骨架和枝长新建二维树形副本。高度、枝宽与整形保留在原稿。':stale?'骨架或布局已改变，原图仅供对照。'+(s.queued&&canAuto()?'停止编辑后自动重算。':'请重新生成基形。'):solution?null:
    !tree.nodes.length?'点画布放置根节点，再向外接出分支。':leaves<3?'选中分叉点，按住 Shift 连点空白，接出至少三个末端。':'骨架已就绪，点「生成基形」计算布局和折痕。';
  function canAuto(){return leaves>=3&&!staleStep&&!s.problem;}
  const canGenerate=tree.edges.length>0&&leaves>=3;
  function switchMethod(method:string){
    s.stop();s.setProblem('');setAdvanced(false);setSolo(null);
    setTreeMaker(method==='treemaker');
    if(method==='treemaker')setPanel('tree');
    else if(method==='auto'||method==='pack'||method==='stack')s.setStrategy(method);
  }
  function buildTree(){
    s.generateTreeMaker(treeOptions,layout=>{
      setAdvanced(false);setTreeMaker(false);
      props.onTreeMaker(layout);
    });
  }
  function adjustTree(){
    try{
      const project=treeMakerSeeds(tree,name,treeOptions)(0);
      setAdvanced(false);setTreeMaker(false);s.setProblem('');
      props.onTreeMaker({project,paperWidth:doc.paperWidth});
    }catch(error){s.setProblem(errorText(error));}
  }
  const items:{kind:ExportKind;label:string;note:string;disabled:boolean}[]=[
    {kind:'flat',label:'二维折痕图 · FOLD',note:'当前'+stageName+'，保留每条线的山谷与折角。',disabled:!current},
    {kind:'model',label:'三维姿态 · FOLD',note:'含原纸、立体顶点与分区，供 COrigami 再次查看。',disabled:!mesh},
    {kind:'tree',label:'骨架 · stick_figure.json',note:'交换长度和方向。工程操作栈请另存设计。',disabled:!tree.edges.length},
  ];
  return <div ref={el} className="co-studio wb-fields wb-switches" data-studio="corigami" data-preview={trial?.phase}>
    <div className="co-bar">
      <div className="co-history">
        <button disabled={busy||!props.canUndo} onClick={props.onUndo} aria-label="撤销" title="撤销 Ctrl+Z"><Icon name="undo"/></button>
        <button disabled={busy||!props.canRedo} onClick={props.onRedo} aria-label="重做" title="重做 Ctrl+Y"><Icon name="redo"/></button>
      </div>
      {imported?hasTree?
        <button className="primary" disabled={busy} onClick={props.onFork} title="用关联的骨架新建设计，不更改参考姿态">用此骨架重新设计</button>:
        <button className="primary" disabled={busy||!!doc.manual} onClick={props.onAttach}
          title={doc.manual?'请先恢复到未手改的导入姿态':'按同名骨枝关联配套的 stick_figure.json，另建副本'}>关联配套骨架</button>:<>
        <select aria-label="布局策略" disabled={busy||!!s.pending} value={useTree?'treemaker':doc.strategy} onChange={e=>switchMethod(e.target.value)}>
          <option value="auto">自动布局（COrigami）</option>
          <option value="treemaker">自动布局（treemaker）</option>
          <option value="pack">紧凑布局</option><option value="stack">堆叠布局</option>
        </select>
        <button className="co-advanced-toggle" title={useTree?'设置树形投影和初始方向':'设置布局、求解与整形参数'} disabled={busy} aria-pressed={advanced} onClick={()=>setAdvanced(!advanced)}>高级选项{!useTree&&doc.options&&Object.keys(doc.options).length>0?<small aria-hidden="true">{Object.keys(doc.options).length}</small>:null}</button>
        {useTree?<><button className="primary" disabled={locked||!canGenerate} onClick={buildTree}
          title="优化树形布局并在可编辑副本中打开完整折痕图">生成基形</button>
          <button disabled={locked||!canGenerate} onClick={adjustTree} title="在树形副本中自行调整节点和约束">手动布局</button></>:<>
        {doc.solution&&<label className="co-live" title="修改骨架后自动更新布局、折痕和整形，撤销一次恢复修改前的图">
          <input type="checkbox" checked={s.live} disabled={busy} onChange={e=>s.setLive(e.target.checked)}/>联动重算
        </label>}
        <button className="primary" disabled={busy||!canGenerate} onClick={()=>s.generate()} title={canGenerate?'计算当前骨架与已启用的整形步骤':'请先接出至少三个末端'}>
          {stale&&doc.operations.some(o=>o.enabled)?'重算并整形':'生成基形'}</button>
        {stale&&doc.operations.some(o=>o.enabled)&&<button disabled={busy} onClick={()=>s.generate(false)}>只生成基形</button>}
        <button disabled={busy||!solution} onClick={s.pose} title="计算骨架的目标姿态，再依次应用手动整形">自动整形</button>
        </>}
      </>}
      {!!solution?.moves?.length&&<button disabled={busy} onClick={s.resetLayout}>重置布局</button>}
      <button disabled={locked||!mesh||!solution||stage!=='manual'&&imported&&!solution.base.baseAngles?.some(v=>v!==0)} onClick={()=>{changePanel('verify');s.verify();}}>{stage==='manual'?'验证手改稿':'验证平折'}</button>
      <span className="co-flex"/>
      <button disabled={busy} onClick={props.onExample}>创意骨架</button>
      <button disabled={locked} onClick={()=>setExport(true)}>导出…</button>
      <button className="co-send" disabled={locked||!current} onClick={()=>current&&onAdopt(current)}>送到折痕编辑</button>
    </div>
    {(status||s.problem)&&<div className={'co-message'+(s.problem?' is-issue':'')} role={s.problem?'alert':'status'}>
      {busy&&<i className="co-loading"/>}<span>{s.problem?describeBranches(hint,labels):status}{staleStep&&!busy&&!s.problem?' 部分整形目标已失效。':''}</span>
      {s.problem&&affected.length>0&&<button onClick={()=>locate(affected[0])}>定位骨枝</button>}
      {s.problem&&hint!==s.problem&&<button aria-expanded={showDetails} onClick={()=>setShowDetails(!showDetails)}>原始诊断</button>}
      {busy?<><Elapsed/><button onClick={s.stop}>停止计算</button></>:s.problem?<button onClick={()=>s.setProblem('')} aria-label="关闭计算提示">×</button>:null}
    </div>}
    {showDetails&&s.problem&&<div className="co-detail">{s.problem}</div>}
    {!status&&!s.problem&&!!warnings.length&&<div className="co-message co-caution" role="status">
      <span>{describeBranches(warnings.join(' '),labels)}</span>
      {!!affected.length&&<button onClick={()=>locate(affected[(affected.indexOf(stick??'')+1)%affected.length])}>{affected.length>1?'逐枝定位':'定位骨枝'}</button>}
      <button onClick={()=>changePanel('verify')}>计算说明</button>
    </div>}
    <div className="co-main" data-inspector={advanced?'advanced':tab}>
      <div className="co-deck" data-layout={focus?'solo':!doc.solution||useTree?'blank':!hasTree?'pair':'triple'}>
        {!useTree&&doc.solution&&<div className="co-viewbar">
          <div className="co-stages" role="group" aria-label="工作状态">
            {stale?<span className="co-hint">上次结果 · 待更新</span>:<>
            {(['base','shaped','manual'] as const).filter(k=>k==='base'||k==='shaped'&&s.shaped||k==='manual'&&doc.manual).map(k=>
              <button key={k} aria-pressed={stage===k} onClick={()=>chooseStage(k)}>{stageLabel(k,imported)}</button>)}
            </>}
          </div>
          {!!doc.manual&&<button disabled={busy} onClick={s.discard}>撤去手改</button>}
          <span className="co-flex"/>
          <div className="co-stages" role="group" aria-label="联动视图">
            {!small&&<button aria-pressed={!focus} onClick={()=>setSolo(null)}>联动</button>}
            {(['tree','cp','form'] as const).filter(p=>(hasTree||p!=='tree')&&(!stale||p==='tree')).map(p=>
              <button key={p} aria-pressed={focus===p} onClick={()=>toggle(p)}>{paneNames[p]}</button>)}
          </div>
        </div>}
        <div className="co-panes">
          {hasTree&&<PaneFrame name="tree" focus={focus} toggle={toggle} heading={<h3>骨架</h3>}>
            <Skeleton {...skProps}/>
          </PaneFrame>}
          {fallback&&!focus&&<>
            <div className="co-stale co-frame" inert><span>上次折痕图</span>
              <Paper {...fallback} lines={inactiveLines} layout={layout} onEdit={()=>{}}/>
            </div>
            <div className="co-stale co-frame co-frame-form" inert><span>上次姿态</span><Form {...fallback}/></div>
          </>}
          {paperProps&&<PaneFrame name="cp" focus={focus} toggle={toggle} heading={<>
            <div className="co-stages" role="group" aria-label="展开图">
              <button aria-pressed={!layout} onClick={()=>setLayout(false)}>折痕图</button>
              <button aria-pressed={layout} onClick={()=>{setLayout(true);setLevel(undefined);if(tab!=='material')setPanel('cp');}}>纸瓣布局</button>
            </div>
            <small>{(trial?.mesh??paper)?.grid} 等分</small></>}>
            <Paper {...paperProps}/>
          </PaneFrame>}
          {solution&&<PaneFrame name="form" focus={focus} toggle={toggle} heading={<><h3>三维 · {trial?.mesh?'试算':stageName}</h3>
            {quality&&quality.maxError>.001?<small className="co-caution" title="原纸与姿态图的最大边长差。请先核对折角。">边长差 {errorMm(quality.maxError)} mm</small>:
              !trial&&stage==='base'&&!imported&&!s.shaped?<small>基形已收拢，点「自动整形」展开纸瓣</small>:null}</>}>
            {display?<Form tree={tree} mesh={mesh??paper??display} previewMesh={trial?.mesh} onBendPreview={s.previewBend} selection={mesh?selection:{}} onSelect={next=>pick(next,'form')} disabled={busy||!mesh}
              onBend={!imported&&mesh?s.bend:undefined}/>:<div className="co-incomplete" role="alert"><strong>手改折痕尚未闭合</strong>
                <p>{doc.manual?.issue||'请检查折角和端点。'}</p><button onClick={s.discard} disabled={busy}>恢复手改前的图</button></div>}
          </PaneFrame>}
        </div>
      </div>
      <aside className="co-inspector" aria-label="设计属性">
        {advanced&&useTree?<TreeMakerOptions value={treeOptions} onChange={setTreeOptions} disabled={busy} onClose={()=>setAdvanced(false)}/>:
        advanced&&!imported?<Advanced value={doc.options??{}} tree={tree} strategy={doc.strategy} disabled={busy}
          onChange={s.changeOptions} onPreview={s.previewOptions} onClose={()=>setAdvanced(false)}/>:<>
        {solution?<div className="co-tabs" role="group" aria-label="设计属性分类">
          {tabs.map(key=><button key={key} aria-pressed={tab===key} onClick={()=>changePanel(key)}>{panels[key]}</button>)}
        </div>:<h3>骨架属性</h3>}
        <div className="co-properties" key={tab}>
          {tab==='tree'&&<>{imported&&<p className="co-hint">已按枝名关联。要调整这副骨架，请点「用此骨架重新设计」。</p>}<SkeletonFields {...skProps}/></>}
          {tab==='cp'&&paperProps&&<PaperFields {...paperProps}/>}
          {tab==='shape'&&solution&&(mesh?<Recipe tree={tree} mesh={mesh} selection={selection} onSelect={s.select} disabled={busy} value={doc.operations} externalBend={trial?.bend} onPreview={s.previewRecipe} onChange={ops=>s.changeOperations(ops)}/>
            :<div className="co-inspection">手改稿尚未闭合。请先修改折痕，或切回基形、整形视图。</div>)}
          {tab==='material'&&stage==='base'&&solution&&<Material tree={tree} selection={selection} solution={solution}
            paperWidth={doc.paperWidth} profile={profile} level={level} disabled={locked}
            onRegion={next=>{s.select(next);setLayout(true);setLevel(undefined);}}
            onLevel={height=>{s.setStage('base');setLevel(height);setLayout(height==null);if(solo||small)setSolo('cp');}}/>}
          {tab==='verify'&&solution&&<Inspection solution={solution} manual={stage==='manual'} mesh={mesh} paperWidth={doc.paperWidth} check={s.check} onVerify={s.verify} disabled={busy} onAdopt={onAdopt} onExport={()=>void save('checked')}/>}
          {partIds.length>1&&<section className="co-part-links"><h3>此区域的骨枝</h3>{partIds.map(id=>{
            const edge=tree.edges.find(e=>edgeKey(e)===id);
            return edge?<button key={id} onClick={()=>s.select({stick:id})}>{tree.nodes.find(n=>n.id===edge.n1)?.name||'#'+edge.n1} → {tree.nodes.find(n=>n.id===edge.n2)?.name||'#'+edge.n2}</button>:<span key={id}>{id}</span>;
          })}</section>}
          <section className="co-width"><NumberField label="纸宽" min={.001} max={1_000_000} value={doc.paperWidth} suffix="mm" disabled={busy} onChange={s.setWidth}/></section>
        </div>
        </>}
      </aside>
    </div>
    <footer className="co-foot">
      {trial?<span className="co-trial" role="status" title={trialHint}>{trialHint}</span>:<>
      <span>{!solution?leaves+' 个末端':(imported?'导入姿态':solution.strategy==='pack'?'紧凑布局':'堆叠布局')+' · '+(paper?.faces.length??0)+' 面 · '+s.lines.length+' 边'}</span>
      <span className="co-focus-info" aria-live="polite">{selection.node!=null?'节点 '+selection.node+'  ':''}{selection.face!=null?'面 '+(selection.face+1)+'  ':''}{selection.edge!=null?'折线 '+(selection.edge+1)+'  ':''}{area?(area.kind==='flap'?'纸瓣':area.kind==='river'?'河道':'预留区')+'  ':''}{partIds.join(' / ')}</span>
      <span className="co-flex"/>
      {solution&&<button className="co-verdict" onClick={()=>changePanel('verify')}>{s.check?
        (stage==='manual'?'手改稿':'基形')+(s.check.variant!=='original'?'副本 · ':' · ')+(s.check.layers==='solved'?'静态层序已确认':'层序未确认'):
        stage==='manual'?(mesh?'手改稿待验证':'手改稿未闭合'):solution.warnings.length?'计算说明 · '+solution.warnings.length:'基形待工坊验证'}</button>}
      </>}
    </footer>
    {openExport&&<AppDialog title="导出立体骨架设计" size="small" onClose={()=>setExport(false)} closeDisabled={saving} bodyClassName="co-downloads">
      <button disabled={saving||busy} onClick={()=>{setExport(false);props.onSaveCopy();}}><strong>保存可编辑工程 · design.json</strong><span>保留骨架、计算结果、整形步骤与手改稿。</span></button>
      {items.map(item=><button key={item.kind} disabled={item.disabled||saving||busy} onClick={()=>void save(item.kind)}>
        <strong>{item.label}</strong><span>{item.note}</span></button>)}
    </AppDialog>}
    {s.pending&&<AppDialog title={s.pending.title} onClose={s.closeConfirm} size="small" footer={<>
      <button onClick={s.closeConfirm}>取消</button><button className="primary" onClick={s.confirm}>继续</button>
    </>}><p>{s.pending.text}</p></AppDialog>}
  </div>;
});
export default Studio;

