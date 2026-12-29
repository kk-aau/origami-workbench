import {memo,useEffect,useLayoutEffect,useMemo,useState} from 'react';
import {RELIEF_HEIGHT,type ReliefGrid} from '../app/reliefGrid';
import {type ReliefDesign} from '../app/reliefDesign';
import type {ReliefFold} from '../app/reliefFold';
import type {ReliefView} from '../app/reliefProjection';
import {reliefStroke} from '../app/reliefExport';
import type {ReliefBrush} from '../app/reliefPaint';
import ReliefBoard from './ReliefBoard';
import ReliefPaper from './ReliefPaper';
import ReliefModel from './ReliefModel';
import VoxelSequence from './VoxelSequence';
import Stage,{type Pane} from './GenerationStage';
import type {useReliefFold} from './useReliefFold';

interface Props {
  design:ReliefDesign;drag:ReliefGrid|null;active:boolean;disabled:boolean;
  preview:(grid:ReliefGrid|null)=>void;commit:(grid:ReliefGrid)=>void;
  view:ReliefView;onView:(view:ReliefView)=>void;
  brush:ReliefBrush;onBrush:(brush:ReliefBrush)=>void;level:number;
  layer?:number;placement:number;onSlice:(n:number)=>void;
  resetKey:number;
  job:ReturnType<typeof useReliefFold>;
}
const mm=(v:number)=>Number(v.toFixed(2));

const Creases=memo(function Creases({design,fold,focus}:{design:ReliefDesign;fold:ReliefFold;focus?:number}){
  const {width}=design.grid;
  const {width:w,height:h}=fold.doc.paper;
  const color=design.tint?design.color:null;
  const areas=useMemo(()=>color?fold.tops.filter(t=>design.grid.cells[t.y][t.x]>0)
    .map(t=>'M'+t.points.join('L')+'Z').join(''):'',[fold,color,design.grid]);
  const square=focus===undefined?undefined:fold.tops.find(t=>t.x+t.y*width===focus);
  const lw=Math.max(.36,Math.min(1,85*fold.verified.unit/Math.max(w,h)));
  return <svg className="maze-crease-map" aria-label="立方体折痕图" role="img"
    viewBox={[-w*.008,-h*.008,w*1.016,h*1.016].join(' ')}>
    <rect width={w} height={h} fill="#fff"/>
    {color&&areas&&<path fill={color} d={areas}/>}
    {fold.paths.map(({angle,d})=><path key={angle} d={d} fill="none" data-fold-angle={angle}
      stroke={reliefStroke(angle,design.extended)} strokeWidth={!angle?1.7:lw*(Math.abs(angle)===180?1.1:.8)}
      vectorEffect="non-scaling-stroke" strokeLinecap="round"/>)}
    {square&&<polygon points={square.points.join(' ')} fill="#f9af3544" stroke="#ee9510"
      strokeWidth="2" vectorEffect="non-scaling-stroke" data-relief-focus={focus}/>}
  </svg>;
});

function FoldStatus({job,drag}:{job:Props['job'];drag:boolean}){
  const {running,error,stopped,nodes,cancel,compute}=job;
  return <div className="relief-process" role={error?'alert':'status'}>
    <span>{drag?'松开鼠标后按新高度计算':error||(
      running?'正在生成折痕并核对逐格高度…':stopped?'计算已停止，方块设计已保留。':
        '展开网格的采样位置约有 '+nodes.toLocaleString()+' 个。生成折痕需要较多内存。')}</span>
    {!drag&&!job.reason&&<button onClick={running?cancel:compute}>{running?'停止计算':error?'重新计算':'生成折痕图'}</button>}
  </div>;
}

export default function ReliefViews(props:Props){
  const {design,drag,active,disabled,view,onView,brush,onBrush,level,job,commit,preview}=props;
  const {layer,placement,onSlice}=props;
  const [large,expand]=useState<Pane>(),[focus,point]=useState<number>();
  const {grid}=design,{width,height}=grid;
  const fold=drag?undefined:job.fold;
  // The last verified picture belongs to this mounted design only. Keep it
  // dimmed while drawing. Export and transfer always require the current fold.
  const [last,remember]=useState<{design:ReliefDesign;fold:ReliefFold}>();
  useLayoutEffect(()=>{
    if(fold)remember({design,fold});
    else if(!drag&&!job.running)remember(undefined);
  },[design,fold,drag,job.running]);
  const pending=!!drag||job.running;
  const picture=fold?{fold,design}:pending?last:undefined;
  const size=width+' × '+height;
  const pane={active,large,onExpand:expand,resetKey:size};
  useEffect(()=>{
    if(!large||!active)return;
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]'))expand(undefined);
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[large,active]);
  useEffect(()=>point(undefined),[size,grid]);
  return <main className="maze-views relief-views" data-expanded={!!large}>
    <Stage {...pane} name="board" title={layer?'分层网格':'高度网格'} caption={size}
      gesture={layer?'左键放置 · 右键删除 · 支持拖画':'左键加层 · 右键减层 · 支持拖画'}
      tools={layer?<><div className="relief-layer">
        <button disabled={layer<=1} aria-label="下一层" onClick={()=>onSlice(layer-1)}>−</button>
        <span>第 {layer} 层</span>
        <button disabled={layer>=RELIEF_HEIGHT} aria-label="上一层" onClick={()=>onSlice(layer+1)}>+</button>
      </div></>:<div className="maze-switch" role="group" aria-label="网格画笔">
        <button aria-pressed={brush==='add'} onClick={()=>onBrush('add')}>加层</button>
        <button aria-pressed={brush==='set'} title="拖动可批量填实到指定高度，右键始终减层" onClick={()=>onBrush(brush==='set'?'add':'set')}>设为 {level}</button>
      </div>}>
      <div className="relief-board-area" onPointerLeave={()=>point(undefined)}>
        <ReliefBoard grid={grid} layer={layer} brush={brush} level={level} disabled={!active||disabled}
          onPreview={preview} onCommit={commit} onHover={(x,y)=>point(y*width+x)}/>
      </div>
    </Stage>
    <ReliefModel {...pane} grid={drag??grid} disabled={disabled||!!drag} cameraKey={props.resetKey}
      placement={placement} onSlice={onSlice} commit={commit} view={view} onView={onView}
      pending={picture&&!fold?drag?'松开更新':'正在更新':undefined}>
      {fold&&fold.batches.length>0?
        <VoxelSequence result={fold.verified} batches={fold.batches} blocks={fold.blocks} input={design}
          active={active&&(!large||large==='model')} view={view} onView={onView}/>:
        picture?<ReliefPaper result={picture.fold.verified} view={view} onView={onView}/>:
          <FoldStatus job={job} drag={!!drag}/>}
    </ReliefModel>
    <Stage {...pane} name="cp" title="折痕图" resetKey={size+'-'+job.terrain+'-'+design.strategy}
      overlay={picture&&!fold&&<div className="relief-updating">上次折痕图 · {drag?'松开更新':'正在更新'}
        {job.running&&!drag&&<button onClick={job.cancel}>停止计算</button>}
      </div>}
      caption={fold?mm(fold.doc.paper.width)+' × '+mm(fold.doc.paper.height)+' mm':undefined}
      tools={fold&&<div className="relief-key">
        {design.extended?fold.paths.filter(p=>p.angle).map(({angle})=>
          <span key={angle} style={{borderColor:reliefStroke(angle,true)}}>{angle<0?'山':'谷'} {mm(Math.abs(angle))}°</span>):
          <><span style={{borderColor:reliefStroke(-90,false)}}>山折</span><span style={{borderColor:reliefStroke(90,false)}}>谷折</span></>}
        {design.tint&&<span style={{borderColor:design.color}}>顶面</span>}
      </div>}>
      {picture?<Creases design={picture.design} fold={picture.fold} focus={fold?focus:undefined}/>:<FoldStatus job={job} drag={!!drag}/>}
    </Stage>
  </main>;
}
