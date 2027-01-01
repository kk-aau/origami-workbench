import {memo,useEffect,useLayoutEffect,useMemo,useState} from 'react';
import {RELIEF_HEIGHT,type ReliefGrid} from '../app/reliefGrid';
import {type ReliefDesign} from '../app/reliefDesign';
import type {ReliefFold} from '../app/reliefFold';
import type {ReliefLetterDesign} from '../app/reliefLetterDesign';
import type {ReliefLetterFold} from '../app/reliefLetter';
import type {ReliefView} from '../app/reliefProjection';
import {reliefStroke} from '../app/reliefExport';
import type {ReliefBrush} from '../app/reliefPaint';
import ReliefBoard from './ReliefBoard';
import ReliefPaper from './ReliefPaper';
import ReliefDrawingBoard,{type DrawingTools} from './ReliefDrawingBoard';
import ReliefModel from './ReliefModel';
import VoxelSequence from './VoxelSequence';
import Stage,{type Pane} from './GenerationStage';
import type {useReliefFold,useReliefLetter} from './useReliefFold';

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

type CreaseProps={design:ReliefDesign;fold:ReliefFold;focus?:number}|{design:ReliefLetterDesign;fold:ReliefLetterFold;focus?:never};
const Creases=memo(function Creases({design,fold,focus,section}:CreaseProps&{section?:{index:number;count:number}}){
  const {width:w,height:h}=fold.doc.paper;
  const color=design.tint?design.color:null;
  const width=section&&w>h?w/section.count:w,height=section&&h>w?h/section.count:h;
  const x=section&&w>h?section.index*width:0,y=section&&h>w?section.index*height:0;
  const grid='grid' in design?design.grid:undefined;
  const areas=useMemo(()=>{
    if(!color)return '';
    const polygons='roof' in fold?fold.roof:fold.tops.filter(t=>grid&&grid.cells[t.y][t.x]>0).map(t=>t.points);
    return polygons.map(points=>'M'+points.join('L')+'Z').join('');
  },[fold,color,grid]);
  const square=focus!==undefined&&grid&&'tops' in fold?fold.tops.find(t=>t.x+t.y*grid.width===focus):undefined;
  const lw=Math.max(.36,Math.min(1,85*fold.verified.unit/Math.max(w,h)));
  const content=<>
    <rect width={w} height={h} fill="#fff"/>
    {color&&areas&&<path fill={color} d={areas}/>}
    {fold.paths.map(({angle,d})=><path key={angle} d={d} fill="none" data-fold-angle={angle}
      stroke={reliefStroke(angle,design.extended)} strokeWidth={!angle?1.7:lw*(Math.abs(angle)===180?1.1:.8)}
      vectorEffect="non-scaling-stroke" strokeLinecap="round"/>)}
    {square&&<polygon points={square.points.join(' ')} fill="#f9af3544" stroke="#ee9510"
      strokeWidth="2" vectorEffect="non-scaling-stroke" data-relief-focus={focus}/>}
  </>;
  return <svg className="maze-crease-map" aria-label={grid?'立方体折痕图':'浮雕字折痕图'} role="img"
    viewBox={[x-width*.008,y-height*.008,width*1.016,height*1.016].join(' ')}>
    {section?<svg x={x} y={y} width={width} height={height} viewBox={[x,y,width,height].join(' ')} overflow="hidden">
      {content}
    </svg>:content}
  </svg>;
});

function CreaseKey({design,fold}:CreaseProps){
  if(design.extended&&'roof' in fold){
    // Many distinct angles share a stroke colour. Group only the legend;
    // the document, view and exported crease angles retain full precision.
    const keys=new Map<string,{direction:string;angles:Set<number>}>();
    for(const {angle} of fold.paths){
      if(!angle)continue;
      const color=reliefStroke(angle,true);
      if(!keys.has(color))keys.set(color,{direction:angle<0?'山':'谷',angles:new Set()});
      keys.get(color)!.angles.add(mm(Math.abs(angle)));
    }
    return <div className="relief-key" aria-label="按折角区分颜色">
      {Array.from(keys,([color,{direction,angles}])=>{
        const a=[...angles].sort((x,y)=>x-y);
        return <span key={color} style={{borderColor:color}}
          title={direction+'折 '+a.map(n=>n+'°').join('、')}>
          {direction} {a.length===1?a[0]+'°':a.length+' 种'}</span>;
      })}
      {design.tint&&<span style={{borderColor:design.color}}>顶面</span>}
    </div>;
  }
  return <div className="relief-key">
    {design.extended?fold.paths.filter(p=>p.angle).map(({angle})=>
      <span key={angle} style={{borderColor:reliefStroke(angle,true)}}>{angle<0?'山':'谷'} {mm(Math.abs(angle))}°</span>):
      <><span style={{borderColor:reliefStroke(-90,false)}}>山折</span><span style={{borderColor:reliefStroke(90,false)}}>谷折</span></>}
    {design.tint&&<span style={{borderColor:design.color}}>顶面</span>}
  </div>;
}

function usePanes(active:boolean,resetKey:string){
  const [large,expand]=useState<Pane>();
  useEffect(()=>{
    if(!large||!active)return;
    const key=(e:KeyboardEvent)=>{
      if(e.key==='Escape'&&!e.defaultPrevented&&!document.querySelector('dialog[open]'))expand(undefined);
    };
    window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key);
  },[large,active]);
  return {active,large,onExpand:expand,resetKey};
}

function FoldStatus({job,drag}:{job:Props['job'];drag:boolean}){
  const {running,error,stopped,nodes,cancel,compute}=job;
  return <div className="relief-process" role={error?'alert':'status'}>
    <span>{drag?'松开鼠标后按新高度计算':error||(
      running?'正在生成折痕并核对逐格高度…':stopped?'计算已停止，方块设计已保留。':
        '展开网格的采样位置约有 '+nodes.toLocaleString()+' 个。生成折痕需要较多内存。')}</span>
    {!drag&&!job.reason&&<button onClick={running?cancel:compute}>{running?'停止计算':error?'重新计算':'生成折痕图'}</button>}
  </div>;
}

export const letterView=():ReliefView=>({yaw:-8,pitch:60});

type LetterProps=Pick<Props,'active'|'view'|'onView'>&{
  design:ReliefLetterDesign;job:ReturnType<typeof useReliefLetter>;
  drawing?:DrawingTools;locked:boolean;editText:()=>void;
};
const Outline=memo(function Outline({fold,text}:{fold:ReliefLetterFold;text:string}){
  const {width,height}=fold.footprint;
  return <svg className="maze-crease-map" role="img" aria-label={text+'字连续斜笔目标轮廓'}
    viewBox={[-width*.02,-height*.02,width*1.04,height*1.04].join(' ')}>
    <rect width={width} height={height} fill="#fff" stroke="var(--line)" vectorEffect="non-scaling-stroke"/>
    <path d={fold.outline.map(p=>'M'+p.join('L')+'Z').join('')} fill="#243d39"/>
  </svg>;
});

export function ReliefLetterViews({active,design,job,view,onView,drawing,locked,editText}:LetterProps){
  const pane=usePanes(active,design.rise);
  const [edges,setEdges]=useState(false);
  const [side,setSide]=useState<ReliefView>();
  const {running,stopped,cancel,compute,issue}=job;
  const error=issue?.message||job.error;
  const hint=drawing?.draft.pending?'闭合轮廓后更新折后纸面与折痕图。':drawing?.painting?'松开鼠标后更新预览。':
    drawing?.empty?'在网格中画出笔画，松开鼠标后自动生成折后纸面与折痕图。':'';
  const fold=hint||error||running||stopped?undefined:job.fold;
  const paper=fold?.doc.paper;
  // Cropping is a viewing choice for one computed sheet only. Any new
  // result starts with its complete CP, including after undo or reloading.
  const [preview,setPreview]=useState<{paper:ReliefLetterFold['doc']['paper'];index:number}>();
  const ratio=paper?Math.max(paper.height,paper.width)/Math.min(paper.height,paper.width):1;
  const count=ratio>3?Math.ceil(ratio):1;
  const wide=paper&&paper.width>paper.height;
  const panel=preview&&preview.paper===paper?{index:preview.index,count}:undefined;
  const seek=(index:number)=>{if(paper&&index>=0&&index<count)setPreview({paper,index});};
  useLayoutEffect(()=>{
    if(drawing&&!fold&&pane.large&&pane.large!=='board')pane.onExpand(undefined);
  },[drawing,fold,pane.large,pane.onExpand]);
  const dimensions=({width,height}:{width:number;height:number})=>mm(width)+' × '+mm(height)+' mm';
  const process=<div className="relief-process" role={!hint&&error?'alert':'status'}>
    <span>{hint||error||(running?'正在生成折痕并重建折后纸面…':stopped?'计算已停止，浮雕设计已保留。':'等待生成浮雕。')}</span>
    {!hint&&error&&<span>当前没有可用的折痕图，无法导出或发送。{drawing&&issue?.point?'请检查红圈位置。':''}
      {issue?.heightRange?'请调整凸起高度或选择快捷档。':drawing?'可以继续改画或先保存设计。':'可以修改文字或先保存设计。'}</span>}
    {!drawing&&(error||stopped)&&<button disabled={locked} onClick={editText}>修改文字</button>}
    {!hint&&<button onClick={running?cancel:compute}>{running?'停止计算':error?'重新计算':'生成折痕图'}</button>}
  </div>;
  if(!drawing&&!fold)return process;
  return <main className={'maze-views relief-views relief-letter'+(drawing?' relief-drawing':'')}
    data-expanded={!!pane.large} data-waiting={!fold}>
    {drawing?<ReliefDrawingBoard {...pane} tools={drawing} locked={locked||!active} issuePoint={issue?.point}/>:
    fold&&<Stage {...pane} name="board" title="目标轮廓" caption={dimensions(fold.footprint)} gesture="中键平移 · 滚轮缩放">
      <Outline fold={fold} text={design.text}/>
    </Stage>}
    {fold?<><Stage {...pane} name="model" title="折后纸面" onReset={()=>{setSide(undefined);onView(letterView());}}
      tools={<>
        <button className="relief-top" aria-pressed={edges} onClick={()=>setEdges(v=>!v)}>面线</button>
        <button className="relief-top" aria-pressed={!!side} title="临时侧视凸起高度，再点一次返回原视角"
          onClick={()=>setSide(side?undefined:{yaw:-8,pitch:8})}>侧视</button>
        <button className="relief-top" onClick={()=>{
          setSide(undefined);onView(!side&&view.pitch===90?letterView():{yaw:0,pitch:90});
        }}>{!side&&view.pitch===90?'斜视':'俯视'}</button>
      </>}>
      <ReliefPaper result={fold.verified} view={side??view} onView={side?setSide:onView} showEdges={edges}/>
    </Stage>
    <Stage {...pane} name="cp" title="折痕图" caption={dimensions(fold.doc.paper)}
      resetKey={design.rise+'-'+(panel?.index??'full')}
      gesture={panel?'分段预览 · 导出整张':count>1?'整张折痕图 · 滚轮放大 · 拖动平移':undefined}
      tools={count===1?<CreaseKey design={design} fold={fold}/>:<div className="letter-strip-nav">
        {panel?<>
          <button className="relief-top" disabled={!panel.index} onClick={()=>seek(panel.index-1)}>{wide?'左段':'上段'}</button>
          <label>第 <select aria-label="定位长纸段" value={panel.index} onChange={e=>seek(Number(e.target.value))}>
            {Array.from({length:count},(_,i)=><option key={i} value={i}>{i+1}</option>)}
          </select> / {count} 段</label>
          <button className="relief-top" disabled={panel.index+1===count} onClick={()=>seek(panel.index+1)}>{wide?'右段':'下段'}</button>
        </>:<>
          <CreaseKey design={design} fold={fold}/>
          <span className="letter-whole">整张 · 可分 {count} 段</span>
        </>}
        <button className="relief-top" onClick={()=>panel?setPreview(undefined):seek(0)}>{panel?'看整张':'分段看'}</button>
      </div>}>
      <Creases design={design} fold={fold} section={panel}/>
    </Stage></>:pane.large!=='board'&&process}
  </main>;
}

export default function ReliefViews(props:Props){
  const {design,drag,active,disabled,view,onView,brush,onBrush,level,job,commit,preview}=props;
  const {layer,placement,onSlice}=props;
  const [focus,point]=useState<number>();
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
  const pane=usePanes(active,size),{large}=pane;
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
      tools={fold&&<CreaseKey design={design} fold={fold}/>}>
      {picture?<Creases design={picture.design} fold={picture.fold} focus={fold?focus:undefined}/>:<FoldStatus job={job} drag={!!drag}/>}
    </Stage>
  </main>;
}
