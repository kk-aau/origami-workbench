import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {flatPresentation} from '../app/flatPresentation';
import {defaultModelColors} from '../app/modelColors';
import type {Doc,FlatFoldResult,FlatFoldOptions} from '../core/types';
import {startFlatLayerReanalysis,type FlatFoldTask} from '../app/flatWorkerClient';
import AppDialog from './AppDialog';
import DiagramLayerSolutions from './DiagramLayerSolutions';
import {TessFlatDrawing} from './TessFlatPane';
import './pattern/HydrangeaFold.css';
import './pattern/HydrangeaLayersDialog.css';

type Side='front'|'back';
export type Props={
  result:FlatFoldResult;side:Side;resolveSide?:(view:Side)=>Side;
  source?:Doc;initialFace?:number;rotation?:number;colors?:ReturnType<typeof defaultModelColors>;modelName?:string;
  close:()=>void;apply:(result:FlatFoldResult)=>void;
};
const defaultColors=defaultModelColors();
const numberOf=({layers}:FlatFoldResult)=>layers.solutionIndex===undefined?'':String(BigInt(layers.solutionIndex)+1n);

function Verified({result,confirm}:{result:FlatFoldResult;confirm:(result:FlatFoldResult)=>void}){
  useLayoutEffect(()=>confirm(result),[confirm,result]);
  return null;
}

export default function FlatLayersDialog({result,side,resolveSide,close,apply,source,initialFace=0,rotation=0,colors=defaultColors,modelName}:Props){
  const [current,show]=useState(result),[verified,confirm]=useState<FlatFoldResult>();
  const [view,flip]=useState(side),[face,select]=useState(initialFace),[editing,edit]=useState(true);
  const [busy,setBusy]=useState(false),[error,fail]=useState(''),[feedback,report]=useState('');
  const [input,type]=useState(numberOf(result)),[fit,refit]=useState(0);
  const task=useRef<FlatFoldTask|null>(null);
  function stop(){
    const job=task.current;task.current=null;job?.cancel();
    setBusy(false);report('已停止计算，原模型未更改。');
  }
  useLayoutEffect(()=>{
    show(result);confirm(old=>old===result?old:undefined);type(numberOf(result));
    select(result.geometry.faces[initialFace]?initialFace:0);flip(side);fail('');report('');setBusy(false);
    // Reopened model files carry geometry and user constraints, not a
    // transferable layer certificate. Obtain one on a private draft.
    if(source&&result.geometry.status==='ready'&&result.layers.status!=='solved')void solve({},result);
    return ()=>{const job=task.current;task.current=null;job?.cancel();};
  },[result,side]);
  const camera=resolveSide?.(view)??view;
  const {layers,geometry}=current,back=camera==='back',index=layers.solutionIndex;
  const total=layers.solutionCountExact??layers.solutionCount?.toString();
  const display=useMemo(()=>flatPresentation(current,camera,rotation),[current,camera,rotation]);
  const rank=display.order.indexOf(face);
  const ready=current===verified&&current.layers.status==='solved';
  async function solve(options:Pick<FlatFoldOptions,'solutionIndex'|'relativeConstraints'|'layerAdjustment'>,restore?:FlatFoldResult){
    if(task.current||(!restore&&!ready))return;
    fail('');report('');setBusy(true);
    let job:FlatFoldTask|undefined;
    try{
      job=startFlatLayerReanalysis(restore??current,{...options,timeoutMs:Infinity},source);
      task.current=job;
      const next=await job.promise;
      if(task.current!==job)return;
      if(next.layers.status!=='solved'||next.geometry.status!=='ready')throw Error(next.layers.message||'无法确认层序。');
      if(!restore&&!options.layerAdjustment&&!options.relativeConstraints&&next.layers.solutionIndex!==options.solutionIndex)throw Error('无法切换到指定解。');
      show(next);type(numberOf(next));report(source?'':next.layers.message);
    }catch(e){
      if(!job||task.current===job){fail(e instanceof Error?e.message:'层序计算失败。');type(numberOf(current));}
    }finally{
      if(!job||task.current===job){task.current=null;setBusy(false);}
    }
  }
  function jump(value:string){
    if(!/^\d+$/.test(value)||BigInt(value)<1n||BigInt(value)-1n>BigInt(Number.MAX_SAFE_INTEGER)||total&&BigInt(value)>BigInt(total)){
      fail('请输入有效范围内的层序解编号。');return;
    }
    void solve({solutionIndex:Number(BigInt(value)-1n)});
  }
  function revert(){
    if(verified){show(verified);type(numberOf(verified));report('已恢复上次确认的层序。');}
    refit(n=>n+1);
  }
  const picker=<label className="model-face-picker">选择纸面 <select value={face} disabled={busy} onChange={e=>select(Number(e.target.value))}>
    {geometry.faces.map((_,i)=><option key={i} value={i}>F{i+1}</option>)}
  </select></label>;
  return <AppDialog title="调整层序" size="large" className="hyd-layers" onClose={close} footer={<>
    {busy&&<button type="button" onClick={stop}>停止计算</button>}
    <button type="button" onClick={close}>取消</button>
    <button type="button" className="primary" disabled={busy||!ready} onClick={()=>apply(current)}>采用层序</button>
  </>}>
    <div className="hyd-layers-grid">
      <section className="hyd-fold">
        <div className="hyd-fold-heading"><strong>{modelName||'平折预览'}</strong>{editing&&<span>选中 F{face+1} · 可点击纸面</span>}</div>
        <div className="hyd-fold-stage">
          <TessFlatDrawing key={fit} standalone result={current} back={back} xray={false} fit={fit} rotation={rotation} colors={colors}
            inspection={editing?{faces:new Set([face]),fill:'#e2ae57',onSelect:busy?undefined:select}:undefined}
            renderReadout={({opaque,issue,cancel})=>layers.status!=='solved'?<div className="hyd-fold-status" role="status">
              {busy?'正在确认当前模型的层序…':feedback||error||layers.message}
              {!busy&&<button type="button" onClick={()=>void solve({},current)}>重新分析</button>}
            </div>:opaque?<Verified result={current} confirm={confirm}/>:<div className="hyd-fold-status" role="status">
              {issue||(cancel?'正在验证纸面遮挡…':'未能确认纸面遮挡。')}
              <button type="button" onClick={()=>{cancel?.();if(!cancel||verified)revert();}}>{cancel?'停止':verified?'恢复上次层序':'重试'}</button>
            </div>}/>
        </div>
        <div className="hyd-fold-tools">
          {(['front','back'] as const).map(s=><button key={s} type="button" disabled={busy} aria-pressed={view===s}
            onClick={()=>{if(s!==view){confirm(undefined);flip(s);}}}>{s==='front'?'正面':'背面'}</button>)}
          <button type="button" onClick={()=>refit(n=>n+1)}>适合窗口</button>
          {source&&<button type="button" aria-pressed={editing} onClick={()=>edit(!editing)}>高亮选中面</button>}
        </div>
      </section>
      <div className="hyd-layers-settings">
        <strong>层序解{total?' · 共 '+total+' 个':index===undefined?' · 未编号':''}</strong>
        <div className="hyd-layers-row">
          <button type="button" disabled={busy||!ready||!index} onClick={()=>jump(String(index))}>上一解</button>
          <input aria-label="层序解编号" inputMode="numeric" maxLength={16} value={input} disabled={busy||!ready} onChange={e=>type(e.target.value)}
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();jump(input);}}}/>
          <button type="button" disabled={busy||!ready} onClick={()=>jump(input)}>跳转</button>
          <button type="button" disabled={busy||!ready||index===undefined||index===Number.MAX_SAFE_INTEGER||!!total&&BigInt(index)+1n>=BigInt(total)} onClick={()=>jump(String(BigInt(index!)+2n))}>下一解</button>
        </div>
        {error&&<p role="alert">{error}</p>}
        {feedback&&<p role="status">{feedback}</p>}
        <DiagramLayerSolutions result={current} side={camera} adjustmentMode={!!source||editing} onAdjustmentModeChange={edit}
          facePicker={source?picker:undefined}
          adjustmentFace={face} disabled={!ready} busy={busy}
          position={display.hasOrder&&rank>=0?display.order.length-rank:undefined}
          onAdjust={(face,direction)=>solve({layerAdjustment:{face,direction,side:camera},solutionIndex:index??0})}
          onRelativeConstraints={relativeConstraints=>solve({relativeConstraints,solutionIndex:0})}/>
        {!source&&editing&&picker}
        {source&&<p className="model-layer-hint">指定的上下关系可随模型快照和完整作品保存。单独保存 CP 只保留折痕。</p>}
      </div>
    </div>
  </AppDialog>;
}

