import {useEffect,useMemo,useRef,useState} from 'react';
import type {Assignment,Doc} from '../core/types';
import {NAMES} from '../app/state';
import type {DiagramFoldAnchor} from '../app/diagramFoldLinkTypes';
import type {DiagramPose} from '../app/diagramProject';
import type {SeamPreviewAppearance} from '../app/diagramSeamPreviewRender';
import type {SeamAxisLink,SeamBank,SeamModel} from '../app/diagramSeamAssembly';
import {seamAxisInput,setSeamAxisInput,seamResultKinds} from '../app/diagramSeamAngles';
import {createSeamPreviewSession,initializeSeamAssemblyTask,prepareSeamAssemblyTask,runSeamAssemblyTask,type SeamPreview} from '../app/diagramSeamAssemblyTask';
import {coincidentSeamEdges,seamHingeDirection} from '../app/diagramSeamLayers';
import AppDialog from './AppDialog';
import {SeamCreaseMap,SeamSpatialView} from './DiagramSeamAssemblyView';
import {bankId,pairSeamBoundaries,pickSeamBoundary,seamJoinTargets,type JoinPair,type PickedBoundary} from './diagramSeamBoundarySelection';
import {NumberField} from './Fields';
import './DiagramSeamAssembly.css';

interface Props {
  doc:Doc;beforeDoc?:Doc;previousPose?:DiagramPose;fixed?:DiagramFoldAnchor;stepLabel:string;
  appearance:SeamPreviewAppearance;
  onApply:(doc:Doc,signal:AbortSignal)=>Promise<void>;onClose:()=>void;
}
type Draft={angles:number[];kinds:string[]};
type FrameInput={draft:Draft;cuts:number[];model:SeamModel};
type Preview=SeamPreview&FrameInput;
type Axis={driver:number;face:number;links:SeamAxisLink[]};
type Mode='axis'|'join';
const edgeName=(edge:number)=>'E'+(edge+1);
const faceName=(face:number)=>'F'+(face+1);
const kindName=(kind:string)=>NAMES[kind as Assignment]??kind;
const angleLabel=(angle:number)=>(Number(Math.abs(angle).toFixed(5))||Math.abs(angle))+'°';
const edgeState=(draft:Draft,edge:number)=>kindName(draft.kinds[edge])+' '+angleLabel(draft.angles[edge]);
const initialDraft=(model:SeamModel,angles=model.initialAngles):Draft=>({angles,kinds:model.graph.edges_assignment});
const message=(reason:unknown)=>reason instanceof Error?reason.message:'计算失败，请检查当前折痕。';

export default function DiagramSeamAssembly({doc,beforeDoc,previousPose,fixed,appearance,stepLabel,onApply,onClose}:Props){
  const [model,setModel]=useState<SeamModel|null>(null),[cuts,setCuts]=useState<number[]>([]);
  const [spatial,setSpatial]=useState(false),[draft,setDraft]=useState<Draft>({angles:[],kinds:[]}),[lastFrame,setRendered]=useState<Preview|null>(null);
  const {angles,kinds}=draft;
  const rendered=spatial&&lastFrame&&lastFrame.model===model&&lastFrame.cuts===cuts?lastFrame:null;
  const [failedFrame,setFailedFrame]=useState<(FrameInput&{message:string})|null>(null);
  const currentFrame=(frame:FrameInput|null)=>frame?.draft===draft&&frame.cuts===cuts&&frame.model===model;
  const validPreview=currentFrame(rendered);
  const previewError=spatial&&currentFrame(failedFrame)?failedFrame?.message:'';
  const refreshing=spatial&&!!model&&!validPreview&&!previewError;
  const [loading,setLoading]=useState(true),[busy,setBusy]=useState(''),[error,setError]=useState(''),[note,setNote]=useState('');
  const [mode,setMode]=useState<Mode>('axis'),[axes,setAxes]=useState<Axis[]>([]),[active,setActive]=useState<number|null>(null);
  const [start,setStart]=useState<PickedBoundary|null>(null),[pairs,setPairs]=useState<JoinPair[]>([]),[hits,setHits]=useState<SeamBank[]>([]);
  const [draftEdge,setDraftEdge]=useState(''),[retry,setRetry]=useState(0);
  const [joinedEdges,setJoinedEdges]=useState<number[]>([]);
  const invalidApplyClick=useRef(false);
  const job=useRef<AbortController|null>(null);
  const requestFrame=useRef<((draft:Draft)=>void)|null>(null);
  useEffect(()=>{
    const controller=new AbortController();setModel(null);setLoading(true);setError('');
    prepareSeamAssemblyTask(doc,beforeDoc,previousPose,fixed,controller.signal).then(value=>{
      if(!controller.signal.aborted){setModel(value);setDraft(initialDraft(value));setLoading(false);}
    }).catch(reason=>{if(!controller.signal.aborted){setError(message(reason));setLoading(false);}});
    return()=>controller.abort();
  },[doc,beforeDoc,previousPose,fixed,retry]);
  useEffect(()=>()=>job.current?.abort(),[]);
  useEffect(()=>{
    if(!model||!spatial)return;
    let session:ReturnType<typeof createSeamPreviewSession>|undefined;
    let pending:Draft|null=null,working=false,closed=false;
    const drain=async()=>{
      if(working)return;
      working=true;
      while(pending&&!closed){
        const target=pending;
        pending=null;
        try{
          session??=createSeamPreviewSession(model,cuts);
          const value=await session.render(target.angles,target.kinds);
          if(!closed){setRendered({...value,model,cuts,draft:target});setFailedFrame(null);}
        }catch(reason){
          if(!closed)setFailedFrame({model,cuts,draft:target,message:message(reason)});
        }
      }
      working=false;
    };
    // Finish the frame already in flight so dragging displays movement. Only its
    // successor is replaceable, keeping the queue bounded at any pointer speed.
    requestFrame.current=target=>{pending=target;void drain();};
    return()=>{closed=true;pending=null;requestFrame.current=null;session?.close();};
  },[model,cuts,spatial]);
  useEffect(()=>{requestFrame.current?.(draft);},[model,cuts,spatial,draft]);
  const cutsSet=useMemo(()=>new Set(cuts),[cuts]);
  const interior=useMemo(()=>new Set(model?.owners.flatMap((f,i)=>f.length===2?[i]:[])??[]),[model]);
  const rotatable=(edge:number)=>!!model&&interior.has(edge)&&!cutsSet.has(edge)&&['M','V','F','U'].includes(model.graph.edges_assignment[edge]);
  const boundary=(edge:number)=>cutsSet.has(edge)||model?.owners[edge].length===1;
  const axisEdges=useMemo(()=>new Set(axes.flatMap(a=>[a.driver,...a.links.map(link=>link.edge)])),[axes]);
  const joinTargets=useMemo(()=>seamJoinTargets(pairs),[pairs]);
  const selectedBanks=useMemo(()=>new Set([...(start?.members??[]).map(m=>bankId(m.bank)),...joinTargets.flatMap(j=>[bankId(j.a),bankId(j.b)])]),[joinTargets,start]);
  const bankOptions=useMemo(()=>{
    if(!rendered||!spatial)return [];
    return rendered.pose.banks.filter(b=>mode==='join'?boundary(b.edge):rotatable(b.edge));
  },[rendered,spatial,mode,model,interior,cutsSet]);
  const close=()=>{job.current?.abort();onClose();};
  const clearChoice=()=>{setHits([]);setDraftEdge('');setError('');setNote('');};
  const toggleCut=(edge:number)=>{
    clearChoice();setCuts(s=>s.includes(edge)?s.filter(e=>e!==edge):[...s,edge]);
    setAxes([]);setActive(null);setStart(null);setPairs([]);setJoinedEdges([]);if(model)setDraft(initialDraft(model));
  };
  const toPreview=async()=>{
    if(!model||job.current)return;
    clearChoice();const controller=new AbortController();job.current=controller;setBusy('正在生成初始姿态…');
    try{
      const initial=await initializeSeamAssemblyTask(model,cuts,controller.signal);
      if(controller.signal.aborted)return;
      setDraft(initialDraft(model,initial));setJoinedEdges([]);setActive(null);setAxes([]);setStart(null);setPairs([]);setRendered(null);setSpatial(true);setMode('axis');
    }catch(reason){if(!controller.signal.aborted)setError(message(reason));}
    finally{if(job.current===controller){job.current=null;if(!controller.signal.aborted)setBusy('');}}
  };
  const toMap=()=>{clearChoice();setSpatial(false);setRendered(null);setStart(null);};
  const changeMode=(next:Mode)=>{clearChoice();setMode(next);};
  const select=(bank:SeamBank)=>{
    if(!rendered||!model||busy||refreshing||!validPreview)return;
    clearChoice();
    const related=coincidentSeamEdges(rendered.layers,bank,bankOptions,mode==='axis'?'hinge':'segment');
    if(mode==='axis'){
      const existing=axes.find(a=>a.driver===bank.edge||a.links.some(link=>link.edge===bank.edge));
      if(existing){setActive(existing.driver);return;}
      if(related.some(b=>axisEdges.has(b.edge))){setError('这组折痕与已选转轴共用一条边，请先移出原转轴再选择整组。');return;}
      const seen=new Set([bank.edge]);
      const links:SeamAxisLink[]=[];
      for(const other of related){
        if(seen.has(other.edge))continue;
        seen.add(other.edge);
        links.push({edge:other.edge,driver:bank.edge,sign:seamHingeDirection(bank,other)});
      }
      setAxes(a=>[...a,{driver:bank.edge,face:bank.face,links}]);setActive(bank.edge);
    }else{
      const group=pickSeamBoundary(bank,related);
      if(!start){setStart(group);return;}
      const duplicate=pairs.some(p=>(bankId(p.a.bank)===bankId(start.bank)&&bankId(p.b.bank)===bankId(bank))||(bankId(p.b.bank)===bankId(start.bank)&&bankId(p.a.bank)===bankId(bank)));
      if(duplicate){setError('这对边界已加入对接。');return;}
      const current=bankOptions.find(b=>bankId(b)===bankId(start.bank));
      if(!current){setStart(null);setError('第一条边已失效，请重新选边。');return;}
      try{
        const first=pickSeamBoundary(current,coincidentSeamEdges(rendered.layers,current,bankOptions));
        const pair=pairSeamBoundaries(first,group);
        setPairs(p=>[...p,pair]);setStart(null);
      }catch(reason){setError(message(reason));}
    }
  };
  const pick=(candidates:SeamBank[])=>{
    if(!candidates.length||busy||refreshing||!rendered||!validPreview)return;
    const unique:SeamBank[]=[];
    const seen=new Set<string>();
    for(const bank of candidates){
      // Two sides of the same uncut crease rotate about one material hinge.
      const key=mode==='axis'?coincidentSeamEdges(rendered.layers,bank,bankOptions,'hinge')
        .map(b=>b.edge).sort((a,b)=>a-b).join(','):bankId(bank);
      if(!seen.has(key)){seen.add(key);unique.push(bank);}
    }
    if(unique.length===1)select(unique[0]);
    else {setHits(unique);setError('');}
  };
  const updateAngle=(value:number,chosen?:'M'|'V')=>{
    if(!model||!axis)return;
    try{
      const direction=chosen??selectedDirection;
      const updated=setSeamAxisInput(kinds,angles,axis.driver,axis.links,value,direction);
      const nextKinds=seamResultKinds(kinds,angles,updated);
      // An explicit type survives a flat pose. A previously unassigned flat
      // edge keeps its source type until the user chooses or moves it.
      if(chosen)nextKinds[axis.driver]=chosen;
      setError('');setNote('');setJoinedEdges([]);setDraft({angles:updated,kinds:nextKinds});
    }catch(reason){setError(message(reason));}
  };
  const calculate=async(kind:'join'|'finish')=>{
    if(kind==='finish'&&invalidApplyClick.current){invalidApplyClick.current=false;return;}
    if(!model||!rendered||job.current||refreshing||!validPreview)return;
    const controller=new AbortController();job.current=controller;clearChoice();
    setBusy(kind==='join'?'正在计算对接…':'正在核验完整纸张…');
    try{
      if(kind==='join'){
        const next=await runSeamAssemblyTask('join',model,cuts,angles,[...axisEdges],joinTargets,controller.signal,{links:axes.flatMap(a=>a.links),kinds});
        if(!controller.signal.aborted){
          setDraft({angles:next,kinds:seamResultKinds(kinds,angles,next)});
          setJoinedEdges([...new Set([...axisEdges,...next.flatMap((v,e)=>v!==angles[e]?[e]:[])])].sort((a,b)=>a-b));
          setNote('边界已对齐，可继续调整或应用到本步。');
        }
      }else{
        const result=await runSeamAssemblyTask('finish',model,cuts,angles,[...axisEdges],joinTargets,controller.signal,{kinds});
        controller.signal.throwIfAborted();await onApply(result,controller.signal);
      }
    }catch(reason){if(!controller.signal.aborted)setError(message(reason));}
    finally{if(job.current===controller){job.current=null;if(!controller.signal.aborted)setBusy('');}}
  };
  const stop=()=>{job.current?.abort();job.current=null;setBusy('');setNote('计算已停止。');};
  const layerLabel=(face:number)=>{
    if(!rendered)return faceName(face);
    const layer=rendered.layers.layerOf.get(face),group=layer===undefined?[]:rendered.layers.groups[layer];
    return group?.length>1?faceName(face)+' · 合并层（'+group.length+' 个面）':faceName(face);
  };
  const axis=axes.find(a=>a.driver===active);
  const axisKind=axis?kinds[axis.driver]:undefined;
  const selectedDirection=axisKind==='M'||axisKind==='V'?axisKind:axis&&angles[axis.driver]<0?'M':'V';
  const angleInput=axis&&seamAxisInput(kinds,angles,axis.driver,axis.links,selectedDirection);
  const frameDraft=useMemo(()=>{
    if(!rendered)return;
    const frame=rendered.draft,cuts=rendered.pose.closedAdaptiveCuts;
    if(!cuts?.length)return frame;
    const measured=[...frame.angles];
    for(const {edge,angle} of cuts)measured[edge]=angle;
    return {angles:measured,kinds:seamResultKinds(frame.kinds,frame.angles,measured)};
  },[rendered]);
  const display=validPreview&&frameDraft?frameDraft:draft;
  const changedKinds=useMemo(()=>model?display.kinds.flatMap((kind,edge)=>kind!==model.graph.edges_assignment[edge]?[edge]:[]):[],[model,display.kinds]);
  const labelBank=(b:SeamBank)=>edgeName(b.edge)+' · '+faceName(b.face)+(display.kinds[b.edge]==='B'?' · 纸边':' · '+edgeState(display,b.edge));
  const selectedFaces=new Set<number>();
  if(rendered){
    const focusFaces=mode==='axis'&&axis?[axis.face]:[...(start?[start.bank.face]:[]),...pairs.flatMap(p=>[p.a.bank.face,p.b.bank.face])];
    for(const f of focusFaces){const index=rendered.layers.layerOf.get(f);for(const id of index===undefined?[f]:rendered.layers.groups[index])selectedFaces.add(id);}
  }
  const marks=pairs.map(({a,b,reverse})=>({a:bankId(a.bank),b:bankId(b.bank),reverse}));
  return <AppDialog title={'对边求折角 · '+stepLabel} onClose={close} busy={loading||!!busy||refreshing&&spatial} size="workspace" className="seam-assembly" bodyClassName="seam-assembly-body" footer={<>
    <span className="seam-assembly-status" role="status">{busy|| (loading?'正在读取操作后 CP…':refreshing&&spatial?'正在生成三维预览…':start&&mode==='axis'?'已选第一条边，可回到“对接边界”继续选边。':note)}</span>
    {busy&&<button type="button" onClick={stop}>停止计算</button>}
    <button type="button" onClick={close}>取消</button>
    {spatial?<button type="button" className="seam-assembly-primary" disabled={!validPreview||refreshing||!!busy||!!start} onPointerDown={()=>{
      const input=document.activeElement;
      invalidApplyClick.current=input instanceof HTMLInputElement&&input.closest('.seam-assembly-angle')!==null&&input.type==='number'&&(!input.value||!input.validity.valid);
    }} onClick={()=>void calculate('finish')}>应用到本步</button>
      :<button type="button" className="seam-assembly-primary" disabled={!model||loading||!!busy} onClick={()=>void toPreview()}>生成三维预览</button>}
  </>}>
    <div className="seam-assembly-main">
      <section className="seam-assembly-viewport">
        <header><strong>{spatial?'三维预览':'操作后 CP'}</strong><span>{spatial?'拖动旋转 · 滚轮缩放':'点击折痕选择或取消切缝'}</span></header>
        {!spatial&&model&&<SeamCreaseMap graph={model.graph} eligible={interior} cuts={cuts} onToggle={e=>{if(!busy)toggleCut(e);}}/>}
        {spatial&&rendered&&frameDraft&&model&&<SeamSpatialView pose={rendered.pose} angles={frameDraft.angles} kinds={frameDraft.kinds} priorAngles={model.priorAngles} graph={model.graph} appearance={appearance} cuts={cutsSet} axisEdges={axisEdges} selectedBanks={selectedBanks} selectedFaces={selectedFaces} marks={marks} eligible={b=>mode==='axis'?rotatable(b.edge):boundary(b.edge)} onPick={pick}/>}
        {spatial&&rendered&&!refreshing&&!validPreview&&<div className="seam-assembly-fallback"><span>图中保留了上一次有效姿态</span><button type="button" onClick={()=>{clearChoice();setDraft(rendered.draft);setJoinedEdges([]);}}>恢复该姿态</button></div>}
        {(!model||spatial&&!rendered)&&<div className="seam-assembly-placeholder">{loading?'正在读取折痕…':refreshing?'正在生成三维预览…':error||previewError?'预览不可用':''}</div>}
      </section>
      <aside className="seam-assembly-panel">
        {!spatial?<section><h3>选择切缝</h3><p>选择需要暂时分开的折痕，其余纸面按已知折角生成。也可以直接使用纸张外边进行对接。</p>
          <label>按折痕编号选择<select value="" disabled={!model||!!busy} onChange={e=>{if(e.target.value!=='')toggleCut(Number(e.target.value));}}><option value="">选择折痕</option>{Array.from(interior,edge=><option key={edge} value={edge}>{edgeName(edge)} · {model&&kindName(model.graph.edges_assignment[edge])}{cutsSet.has(edge)?' · 已选':''}</option>)}</select></label>
          <h4>已选切缝（{cuts.length}）</h4><div className="seam-assembly-chips">{cuts.map(e=><button type="button" key={e} disabled={!!busy} onClick={()=>toggleCut(e)} aria-label={'移除切缝 '+edgeName(e)}>{edgeName(e)} ×</button>)}</div>
          {!model&&!loading&&<button type="button" onClick={()=>setRetry(v=>v+1)}>重新读取</button>}
        </section>:<>
          <div className="seam-assembly-panel-title"><h3>调整立体姿态</h3><button type="button" disabled={!!busy} onClick={toMap}>重选切缝</button></div>
          {rendered&&<p className="seam-assembly-count">{rendered.pose.faces.length} 个纸面 · {rendered.layers.groups.length} 个操作层</p>}
          <fieldset disabled={!!busy||!rendered}><div className="seam-assembly-tools"><button type="button" aria-pressed={mode==='axis'} onClick={()=>changeMode('axis')}>转动折痕</button><button type="button" aria-pressed={mode==='join'} onClick={()=>changeMode('join')}>对接边界</button></div>
          <p>{mode==='axis'?'点击要转动的折痕。可以选择多根转轴参与对接。':start?'已选择第一条边，请点要接上的第二条边。':'依次点选两条切缝边界或纸张外边。'}</p>
          <label>{mode==='axis'?'按编号选转轴':'按编号选边界'}<select value={draftEdge} disabled={refreshing||!validPreview} onChange={e=>{const v=e.target.value;setDraftEdge(v);const b=bankOptions.find(s=>bankId(s)===v);if(b)select(b);}}><option value="">请选择</option>{bankOptions.map(b=><option key={bankId(b)} value={bankId(b)}>{labelBank(b)}</option>)}</select></label>
          {hits.length>0&&<section className="seam-assembly-hits"><h4>此处有多条边，请选择</h4>{hits.map(b=><button type="button" key={bankId(b)} onClick={()=>select(b)}>{labelBank(b)} · {layerLabel(b.face)}</button>)}</section>}
          {mode==='axis'&&<>
            <h4>活动转轴（{axes.length}）</h4><div className="seam-assembly-chips">{axes.map(a=><button type="button" key={a.driver} aria-pressed={a.driver===active} onClick={()=>setActive(a.driver)}>{edgeName(a.driver)}{a.links.length?' ×'+(a.links.length+1):''} · {edgeState(draft,a.driver)}</button>)}</div>
            {axis&&axisKind&&angleInput&&<div className="seam-assembly-angle">
              <div className="seam-assembly-kind" role="group" aria-label="折痕类型">
                {(['M','V'] as const).map(kind=><button key={kind} type="button" aria-pressed={axisKind===kind} onClick={()=>updateAngle(angleInput.value,kind)}>{NAMES[kind]}</button>)}
              </div>
              {(axisKind==='F'||axisKind==='U')&&<p>{kindName(axisKind)}，调角时默认按{NAMES[selectedDirection]}转动。</p>}
              <NumberField key={axis.driver} label="转轴折角" suffix="°" min={angleInput.min} max={angleInput.max} step="any" value={angleInput.value} onChange={updateAngle} preservePrecision restoreOnInvalid/>
              <input aria-label="连续转动折痕" type="range" min={angleInput.min} max={angleInput.max} step=".5" value={angleInput.value} onChange={e=>updateAngle(Number(e.target.value))}/>
              <p>{layerLabel(axis.face)}{axis.links.length>0?' · 同步转动 '+axis.links.map(link=>edgeName(link.edge)).join('、'):''}</p>
              {(angleInput.min>0||angleInput.max<180)&&<p>联动范围 {angleLabel(angleInput.min)} 至 {angleLabel(angleInput.max)}</p>}
              <button type="button" onClick={()=>{setAxes(v=>v.filter(a=>a.driver!==active));setActive(axes.find(a=>a.driver!==active)?.driver??null);clearChoice();}}>移出活动转轴</button></div>}
          </>}
          {mode==='join'&&<>
            {start&&<div className="seam-assembly-pair"><span>第一条边 {labelBank(start.bank)}</span><button type="button" onClick={()=>setStart(null)}>重选</button></div>}
            <h4>对接边（{pairs.length} 对）</h4>
            {pairs.map((pair,i)=><div className="seam-assembly-pair" key={bankId(pair.a.bank)+'-'+bankId(pair.b.bank)}><strong>{labelBank(pair.a.bank)} ↔ {labelBank(pair.b.bank)}</strong>
              {pair.a.bank.edge===pair.b.bank.edge?<span>按原切缝端点接回</span>:<label><input type="checkbox" checked={pair.reverse} onChange={()=>{clearChoice();setPairs(ps=>ps.map((p,j)=>j===i?{...p,reverse:!p.reverse}:p));}}/>交换端点</label>}
              <button type="button" onClick={()=>{setPairs(p=>p.filter((_,j)=>j!==i));clearChoice();}}>移除</button></div>)}
            {pairs.length>0&&!axes.length&&<p>在“转动折痕”中点选允许参与对接的转轴。</p>}
            <button type="button" className="seam-assembly-primary" disabled={!axes.length||!pairs.length||refreshing||!!start||!validPreview} onClick={()=>void calculate('join')}>计算对接</button>
          </>}</fieldset>
          {joinedEdges.length>0&&<section className="seam-assembly-result" aria-label="对接结果"><h4>对接结果</h4><ul>{joinedEdges.map(edge=><li key={edge}>{edgeName(edge)} · {edgeState(display,edge)}</li>)}</ul></section>}
          {validPreview&&!!rendered?.pose.closedAdaptiveCuts?.length&&<section className="seam-assembly-result" aria-label="已归位切缝"><h4>已归位切缝</h4><ul>{rendered.pose.closedAdaptiveCuts.map(({edge})=><li key={edge}>{edgeName(edge)} · {edgeState(display,edge)}</li>)}</ul></section>}
          {changedKinds.length>0&&model&&<section className="seam-assembly-result" aria-label="折痕类型变更"><h4>折痕类型变更（{changedKinds.length}）</h4><ul>{changedKinds.map(edge=><li key={edge}>{edgeName(edge)} · {kindName(model.graph.edges_assignment[edge])} → {edgeState(display,edge)}</li>)}</ul></section>}
        </>}
        {(error||previewError)&&<div role="alert" className="seam-assembly-error">{error||previewError}</div>}
      </aside>
    </div>
  </AppDialog>;
}
