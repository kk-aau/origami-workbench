import {useLayoutEffect,useState} from 'react';
import {blankRows,hanziGridSizes,type GridBrush,type GridSize} from '../app/hanziGrid';
import {sameShape,type GridShape,type GridVertex} from '../app/hanziGridShape';
import type {MirrorMode} from '../app/hanziGridTransform';
import type {ReliefDrawingDesign} from '../app/reliefLetterDesign';
import {brushes,Mark,Paper} from './HanziGridCanvas';
import {usePolygonDraft} from './HanziPolygon';
import type {Pane} from './GenerationStage';
import './HanziGridEditor.css';
import './HanziGridStudio.css';
import './ReliefDrawingBoard.css';

const blank:GridShape={rows:blankRows(24)};
const mirrors:[MirrorMode,string][]=[['none','关闭'],['x','左右'],['y','上下'],['xy','双轴']];

export function useReliefDrawing(owner:string,design:ReliefDrawingDesign|undefined,save:(d:ReliefDrawingDesign)=>void){
  const [brush,setBrush]=useState<GridBrush>('cell');
  const [mirror,setMirror]=useState<MirrorMode>('none');
  const [hideGrid,hide]=useState(false);
  const [painting,setPainting]=useState(false);
  const shape=design?.shape??blank;
  const empty=!shape.regions?.length&&!shape.rows.some(r=>/[1-9a-f]/i.test(r));
  function commit(next:GridShape){
    if(design&&!sameShape(shape,next))save({...design,shape:next});
  }
  const draft=usePolygonDraft(owner,shape,!!design&&brush==='polygon',commit,mirror);
  useLayoutEffect(()=>{
    setBrush('cell');setMirror('none');hide(false);setPainting(false);
  },[owner,!!design]);
  function shortcut(e:KeyboardEvent){
    if(!design)return false;
    if(draft.shortcut(e))return true;
    if(e.ctrlKey||e.metaKey||!/^[1-7]$/.test(e.key))return false;
    setBrush(brushes[Number(e.key)-1][0]);e.preventDefault();e.stopPropagation();
    return true;
  }
  return {shape,brush,setBrush,mirror,setMirror,draft,commit,shortcut,hideGrid,hide,empty,painting,setPainting};
}
export type DrawingTools=ReturnType<typeof useReliefDrawing>;

export function DrawingControls({tools,locked,size,resize}:{
  tools:DrawingTools;locked:boolean;size:GridSize;resize:(n:GridSize)=>void;
}){
  const {brush,setBrush,mirror,setMirror,draft,empty,commit}=tools;
  return <>
    <div className="relief-drawing-size">
      <label title={empty?'选择空白画板的格数':'清空画板后可更换格数'}>网格自绘
        <select aria-label="画板格数" disabled={locked||!empty||draft.pending} value={size}
          onChange={e=>resize(Number(e.target.value) as GridSize)}>
          {hanziGridSizes.map(n=><option key={n} value={n}>{n} × {n}</option>)}
        </select>
      </label>
      <button disabled={locked||empty&&!draft.pending} onClick={()=>{draft.cancel();commit({rows:blankRows(size*2)});}}>清空画板</button>
    </div>
    <div className="relief-brushes" role="group" aria-label="网格画笔">
      {brushes.map(([id,label,d,tip],i)=><button key={id} disabled={locked} aria-pressed={id===brush}
        title={(i+1)+' · '+tip} aria-keyshortcuts={String(i+1)} onClick={()=>setBrush(id)}>
        <Mark d={d}/>{label}
      </button>)}
    </div>
    <div className="maze-switch relief-mirror" role="group" aria-label="镜像">
      {mirrors.map(([id,label])=><button key={id} disabled={locked} aria-pressed={mirror===id}
        onClick={()=>setMirror(id)}>{id==='none'?'无镜像':label}</button>)}
    </div>
    <p className="maze-sub">{brushes.find(([id])=>brush===id)?.[3]} 数字键 1–7 切换画笔。</p>
  </>;
}

export default function ReliefDrawingBoard({tools,locked,large,onExpand,issuePoint}:{
  tools:DrawingTools;locked:boolean;large?:Pane;onExpand:(pane?:Pane)=>void;issuePoint?:GridVertex;
}){
  const {brush,shape,draft,commit,hideGrid,hide,setPainting}=tools;
  const expanded=large==='board';
  const finish=()=>setPainting(false);
  useLayoutEffect(()=>{if(locked)setPainting(false);},[locked,setPainting]);
  return <section className="maze-pane relief-drawing-board" data-maze-pane="board" aria-label="网格自绘" hidden={!!large&&!expanded}
    onPointerDown={e=>{
      // The shared Paper owns the actual pointer capture and uncommitted mask.
      if(!locked&&e.target instanceof SVGSVGElement&&e.target.hasPointerCapture(e.pointerId))setPainting(true);
    }}
    onLostPointerCapture={finish} onPointerUp={finish} onPointerCancel={finish} onBlur={finish}
    onKeyDown={e=>{if(e.key==='Escape')finish();}}>
    <header>
      <strong>网格自绘</strong>
      <div className="maze-pane-tools">
        <button className="relief-top" aria-pressed={!hideGrid} onClick={()=>hide(!hideGrid)}>{hideGrid?'显示网格':'隐藏网格'}</button>
        <button className="relief-top" onClick={()=>onExpand(expanded?undefined:'board')}>{expanded?'返回三视图':'展开画板'}</button>
      </div>
    </header>
    <Paper shape={shape} brush={brush} locked={locked} commit={commit} draft={draft} hideGrid={hideGrid} allowSquare={false}
      issuePoint={issuePoint}/>
  </section>;
}
