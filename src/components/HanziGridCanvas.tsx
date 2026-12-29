import {useLayoutEffect,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {blankRows,brushStroke,gridInkPath,gridLines,gridPoint,shapePath,type GridBrush,type GridPoint,type MaskBrush} from '../app/hanziGrid';
import {snapVertex,type GridShape,type GridVertex} from '../app/hanziGridShape';
import {applyMask,shapeFilled} from '../app/hanziGridPaint';
import {PolygonGuide,PolygonTools,type PolygonDraft} from './HanziPolygon';
import HanziTrace from './HanziTrace';

type Drag={pointer:number;from:GridPoint;last:GridPoint;brush:MaskBrush;remove:boolean;mask:string[];preview:GridShape};
export const brushes:[GridBrush,string,string,string][]=[
  ['cell','整格','M4 4h16v16H4ZM4 12h16M12 4v16M4 4h8v8H4Z','点击填入或去掉整格，按住拖动可连涂。'],
  ['stroke','一格笔','M4 20 20 4M4 16v4h4M16 4h4v4','沿格线拖动，两侧各占半格。沿格心拖动，填满一行或一列。'],
  ['half','半格','M3 3h18v18H3ZM12 3v18M3 9l6-6M3 15l9-9M3 21l9-9M9 21l3-3','点靠近某条边的位置，可填入或擦除对应的半格。'],
  ['triangle','三角区','M3 3h18v18H3ZM3 3l18 18M21 3 3 21','每格分上、右、下、左四区，点击增减一块。'],
  ['erase','橡皮','M3 14 14 3l7 7-10 10H9ZM8 9l7 7M9 20h12','点击或拖动擦除整格。'],
  ['detail','细修','M3 3h18v18H3ZM12 3v18M3 12h18M3 3l9 9M12 3l-9 9','在半格内逐个修整小三角，每次可改原格的 1/16。'],
  ['polygon','连点成面','M3 18 8 4l13 5-4 11ZM6 4h4M3 16v4M19 9h4M15 20h4','依次点击网格交点，点回起点闭合。右键退一点，Esc 取消。'],
];
export const Ink=({shape}:{shape:GridShape})=><path transform="scale(.5)" fill="#152f3a" d={shapePath(shape)}/>;
export const Mark=({d}:{d:string})=><svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><path d={d}/></svg>;

export function Paper({shape,brush,locked,commit,draft,reference,trace,hideGrid=false}:{
  shape:GridShape;brush:GridBrush;locked:boolean;commit:(shape:GridShape)=>void;
  draft:PolygonDraft;reference?:GridShape;trace?:{char:string;opacity:number};hideGrid?:boolean;
}){
  const {rows,regions}=shape,mirror=draft.mirror,n=rows.length/2;
  const drag=useRef<Drag|null>(null);
  const [stroke,setStroke]=useState<GridShape>();
  const [hover,setHover]=useState<GridPoint|null>(null);
  const [tip,setTip]=useState<GridVertex|null>(null);
  const [guides,setGuides]=useState(false);
  const poly=brush==='polygon',fine=brush==='detail',tri=brush==='triangle'||fine,steps=fine?n*2:n;
  const cancel=()=>{drag.current=null;setStroke(undefined);};
  useLayoutEffect(()=>{cancel();setHover(null);setTip(null);},[rows,regions,locked,brush,mirror]);
  function locate(e:PointerEvent<SVGSVGElement>){
    const r=e.currentTarget.getBoundingClientRect();
    return gridPoint((e.clientX-r.left)*steps/r.width,(e.clientY-r.top)*steps/r.height,steps);
  }
  function vertex(e:PointerEvent<SVGSVGElement>){
    const r=e.currentTarget.getBoundingClientRect();
    return snapVertex((e.clientX-r.left)*n/r.width,(e.clientY-r.top)*n/r.height,n);
  }
  function begin(e:PointerEvent<SVGSVGElement>){
    if(locked||!e.isPrimary||drag.current||e.button!==0&&e.button!==2)return;
    e.preventDefault();
    e.currentTarget.focus({preventScroll:true});
    if(brush==='polygon'){
      const point=vertex(e);setTip(point);
      if(e.button===2)draft.back();else draft.add(point);
      return;
    }
    const point=locate(e),eraser=e.button===2||brush==='erase';
    const mode=eraser&&!fine?'cell':brush;
    const remove=eraser||mode!=='stroke'&&shapeFilled(shape,point,mode);
    const mask=brushStroke(blankRows(rows.length),point,point,mode);
    e.currentTarget.setPointerCapture(e.pointerId);
    const preview=applyMask(shape,mask,remove,mirror);
    drag.current={pointer:e.pointerId,from:point,last:point,brush:mode,remove,mask,preview};
    setStroke(preview);setHover(point);
  }
  function move(e:PointerEvent<SVGSVGElement>){
    if(locked||!e.isPrimary)return;
    if(poly){
      const point=vertex(e);
      if(!tip||point[0]!==tip[0]||point[1]!==tip[1])setTip(point);
      return;
    }
    const point=locate(e),state=drag.current;
    setHover(point);
    if(!state||state.pointer!==e.pointerId)return;
    const old=state.last;
    if(point.x===old.x&&point.y===old.y&&point.d===old.d&&point.u===old.u&&point.v===old.v)return;
    state.mask=state.brush==='stroke'?brushStroke(blankRows(rows.length),state.from,point,'stroke'):
      brushStroke(state.mask,state.last,point,state.brush);
    state.last=point;
    state.preview=applyMask(shape,state.mask,state.remove,mirror);
    setStroke(state.preview);
  }
  function finish(e:PointerEvent<SVGSVGElement>){
    const state=drag.current;
    if(!state||state.pointer!==e.pointerId)return;
    move(e);cancel();
    if(!locked)commit(state.preview);
  }
  function key(e:KeyboardEvent<SVGSVGElement>){
    if(locked||e.ctrlKey||e.altKey||e.metaKey)return;
    const arrows=['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];
    const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
    const dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
    if(brush==='polygon'){
      const [x,y]=tip??draft.points.at(-1)??[0,0];
      if(arrows.includes(e.key))setTip(snapVertex(x+dx,y+dy,n));
      else if(e.key==='Enter'&&draft.points.length>=3)draft.close();
      else if(e.key===' '||e.key==='Enter')draft.add([x,y]);
      else return;
      e.preventDefault();return;
    }
    const p=hover??{x:0,y:0,d:0};
    if(e.key==='Escape'){cancel();return;}
    if(e.key===' '||e.key==='Enter'||e.key==='Delete'){
      e.preventDefault();
      const erase=e.key==='Delete'||brush==='erase',mode=erase&&!fine?'cell':brush;
      const mask=brushStroke(blankRows(rows.length),p,p,mode);
      commit(applyMask(shape,mask,erase||mode!=='stroke'&&shapeFilled(shape,p,mode),mirror));return;
    }
    if(e.key.toLowerCase()==='r'){setHover({...p,d:(p.d+1)%4});return;}
    if(!arrows.includes(e.key))return;
    e.preventDefault();
    const clamp=(i:number)=>Math.max(0,Math.min(steps-1,i));
    setHover({d:p.d,x:clamp(p.x+dx),y:clamp(p.y+dy)});
  }
  let diagonal='';
  if(tri||guides)for(let i=0;i<steps*steps;i++)diagonal+='M'+i%steps+' '+Math.floor(i/steps)+'l1 1m0 -1l-1 1';
  const cursor=hover&&tri?gridInkPath(blankRows(steps).map((r,y)=>y!==hover.y?r:r.slice(0,hover.x)+(1<<hover.d).toString(16)+r.slice(hover.x+1))):'';
  const half=brush==='half';
  const last=draft.points.at(-1);
  const angle=tip&&last&&(tip[0]!==last[0]||tip[1]!==last[1])?
    Math.atan2(Math.abs(tip[1]-last[1]),Math.abs(tip[0]-last[0]))*180/Math.PI:undefined;
  return <div className="hg-work">
    <div className="hg-mat">
      <div className="hg-sheet">
        <svg className={'hg-grid'+(poly?' hg-poly-grid':'')} viewBox={'0 0 '+n+' '+n} tabIndex={locked?-1:0} role="application"
          aria-label={poly?'字形编辑网格，方向键移到交点，空格选点，Enter 闭合，Esc 取消':'字形编辑网格，方向键移动，空格修改，R 换三角区，Delete 擦除'}
          onPointerDown={begin} onPointerMove={move} onPointerUp={finish} onPointerCancel={cancel}
          onLostPointerCapture={cancel} onPointerLeave={()=>{if(!drag.current){setHover(null);setTip(null);}}}
          onFocus={()=>poly?setTip(t=>t??draft.points.at(-1)??[0,0]):setHover(p=>p??{x:0,y:0,d:0})}
          onBlur={()=>{cancel();setHover(null);setTip(null);}}
          onKeyDown={key} onContextMenu={e=>e.preventDefault()}>
          {poly&&<rect className="hg-snap-border" x="-.14" y="-.14" width={n+.28} height={n+.28} fill="transparent"/>}
          {reference&&<path transform="scale(.5)" d={shapePath(reference)} fill="#85aca4" fillOpacity=".52"/>}
          {trace&&<HanziTrace char={trace.char} size={n} opacity={trace.opacity}/>}
          <Ink shape={stroke??shape}/>
          {!hideGrid&&<>
          <path d={gridLines(n)} stroke="#a4b6ba" strokeWidth=".018" fill="none"/>
          {(half||fine||brush==='stroke')&&<path transform="scale(.5)" d={gridLines(n*2)} stroke="#90a7aa" strokeDasharray=".13 .13" strokeWidth=".024" fill="none" opacity=".6"/>}
          {diagonal&&<path transform={fine?'scale(.5)':undefined} d={diagonal} stroke="#97afaf" strokeWidth={fine?'.022':'.012'} opacity=".55"/>}
          </>}
          {mirror!=='none'&&<path d={(mirror!=='y'?'M'+n/2+' 0V'+n:'')+(mirror!=='x'?'M0 '+n/2+'H'+n:'')}
            stroke="#e39736" strokeWidth=".045" strokeDasharray=".18 .11"/>}
          {poly&&!locked&&<PolygonGuide draft={draft} n={n} hover={tip}/>}
          {!poly&&hover&&!locked&&<g stroke="#168761" strokeWidth=".066" fill="#67c9a7" fillOpacity=".3">
            {tri?<path transform={fine?'scale(.5)':undefined} d={cursor}/>:half?<rect x={hover.x+(hover.d===1?.5:0)} y={hover.y+(hover.d===2?.5:0)}
              width={hover.d%2?.5:1} height={hover.d%2?1:.5}/>:
              brush==='stroke'?<rect x={((hover.u??2*hover.x+1)-1)/2} y={((hover.v??2*hover.y+1)-1)/2} width="1" height="1"/>:
              <rect x={hover.x} y={hover.y} width="1" height="1"/>}
          </g>}
        </svg>
        {Array.from({length:n+1},(_,i)=>i%2&&i!==n||i===n-1&&n%2?null:<span key={i} aria-hidden="true">
          <span className="hg-x" style={{left:(100*i/n)+'%'}}>{i}</span>
          <span className="hg-y" style={{top:(100*i/n)+'%'}}>{i}</span>
        </span>)}
      </div>
    </div>
    <div className="hg-caption">
      <span>{poly&&tip?'交点 ('+tip[0]+', '+tip[1]+')':hover?'第 '+(Math.floor(hover.y*n/steps)+1)+' 行，第 '+(Math.floor(hover.x*n/steps)+1)+' 列'+(tri||half?' · '+['上','右','下','左'][hover.d]+(half?'半格':'区'):''):n+' × '+n+' 格'}
        {poly&&angle!==undefined&&<span title="预览边与水平线的夹角"> · {Number(angle.toFixed(2))}°</span>}
      </span>
      {poly&&<PolygonTools draft={draft} locked={locked}/>}
      <label><input type="checkbox" checked={guides||tri} disabled={tri} onChange={e=>setGuides(e.target.checked)}/>对角辅助线</label>
    </div>
  </div>;
}
