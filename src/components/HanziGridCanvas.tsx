import {useLayoutEffect,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {blankRows,brushFilled,brushStroke,gridInkPath,gridLines,gridPoint,type GridBrush,type GridPoint} from '../app/hanziGrid';
import {mirrorEdit} from '../app/hanziGridTransform';

type Drag={pointer:number;from:GridPoint;last:GridPoint;brush:GridBrush;remove:boolean;rows:string[]};
export const brushes:[GridBrush,string,string,string][]=[
  ['cell','整格','M4 4h16v16H4ZM4 12h16M12 4v16M4 4h8v8H4Z','点击填入或去掉整格，按住拖动可连涂。'],
  ['stroke','一格笔','M4 20 20 4M4 16v4h4M16 4h4v4','沿格线拖动，两侧各占半格。沿格心拖动，填满一行或一列。'],
  ['half','半格','M3 3h18v18H3ZM12 3v18M3 9l6-6M3 15l9-9M3 21l9-9M9 21l3-3','点靠近某条边的位置，可填入或擦除对应的半格。'],
  ['triangle','三角区','M3 3h18v18H3ZM3 3l18 18M21 3 3 21','每格分上、右、下、左四区，点击增减一块。'],
  ['erase','橡皮','M3 14 14 3l7 7-10 10H9ZM8 9l7 7M9 20h12','点击或拖动擦除整格。'],
  ['detail','细修','M3 3h18v18H3ZM12 3v18M3 12h18M3 3l9 9M12 3l-9 9','在半格内逐个修整小三角，每次可改原格的 1/16。'],
];
export const Ink=({rows}:{rows:string[]})=><path transform="scale(.5)" fill="#152f3a" d={gridInkPath(rows)}/>;
export const Mark=({d}:{d:string})=><svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" strokeLinecap="round"><path d={d}/></svg>;

export type MirrorMode='none'|'x'|'y'|'xy';
export function Paper({rows,brush,locked,commit,mirror='none',reference,hideGrid=false}:{
  rows:string[];brush:GridBrush;locked:boolean;commit:(rows:string[])=>void;
  mirror?:MirrorMode;reference?:string[];hideGrid?:boolean;
}){
  const n=rows.length/2;
  const drag=useRef<Drag|null>(null);
  const [stroke,setStroke]=useState<string[]>();
  const [hover,setHover]=useState<GridPoint|null>(null);
  const apply=(next:string[])=>mirror==='none'?next:mirrorEdit(rows,next,mirror);
  const preview=stroke?apply(stroke):rows;
  const [guides,setGuides]=useState(false);
  const fine=brush==='detail',tri=brush==='triangle'||fine,steps=fine?n*2:n;
  const cancel=()=>{drag.current=null;setStroke(undefined);};
  useLayoutEffect(()=>{cancel();setHover(null);},[rows,locked,brush,mirror]);
  function locate(e:PointerEvent<SVGSVGElement>){
    const r=e.currentTarget.getBoundingClientRect();
    return gridPoint((e.clientX-r.left)*steps/r.width,(e.clientY-r.top)*steps/r.height,steps);
  }
  function begin(e:PointerEvent<SVGSVGElement>){
    if(locked||!e.isPrimary||drag.current||e.button!==0&&e.button!==2)return;
    e.preventDefault();
    const point=locate(e),mode=e.button===2&&!fine?'erase':brush;
    e.currentTarget.focus({preventScroll:true});
    e.currentTarget.setPointerCapture(e.pointerId);
    const remove=e.button===2||mode!=='stroke'&&brushFilled(rows,point,mode);
    const next=brushStroke(rows,point,point,mode,remove);
    drag.current={pointer:e.pointerId,from:point,last:point,brush:mode,remove,rows:next};
    setStroke(next);setHover(point);
  }
  function move(e:PointerEvent<SVGSVGElement>){
    if(locked||!e.isPrimary)return;
    const point=locate(e),state=drag.current;
    setHover(point);
    if(!state||state.pointer!==e.pointerId)return;
    state.rows=state.brush==='stroke'?brushStroke(rows,state.from,point,'stroke'):
      brushStroke(state.rows,state.last,point,state.brush,state.remove);
    state.last=point;setStroke(state.rows);
  }
  function finish(e:PointerEvent<SVGSVGElement>){
    const state=drag.current;
    if(!state||state.pointer!==e.pointerId)return;
    move(e);cancel();
    if(!locked)commit(apply(state.rows));
  }
  function key(e:KeyboardEvent<SVGSVGElement>){
    if(locked||e.ctrlKey||e.altKey||e.metaKey)return;
    const p=hover??{x:0,y:0,d:0};
    if(e.key==='Escape'){cancel();return;}
    if(e.key===' '||e.key==='Enter'||e.key==='Delete'){
      e.preventDefault();
      commit(apply(brushStroke(rows,p,p,e.key==='Delete'&&!fine?'erase':brush,e.key==='Delete'||brushFilled(rows,p,brush))));
      return;
    }
    if(e.key.toLowerCase()==='r'){setHover({...p,d:(p.d+1)%4});return;}
    if(!['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();
    const clamp=(i:number)=>Math.max(0,Math.min(steps-1,i));
    setHover({d:p.d,x:clamp(p.x+Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft')),
      y:clamp(p.y+Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))});
  }
  let diagonal='';
  if(tri||guides)for(let i=0;i<steps*steps;i++)diagonal+='M'+i%steps+' '+Math.floor(i/steps)+'l1 1m0 -1l-1 1';
  const cursor=hover&&tri?gridInkPath(blankRows(steps).map((r,y)=>y!==hover.y?r:r.slice(0,hover.x)+(1<<hover.d).toString(16)+r.slice(hover.x+1))):'';
  const half=brush==='half';
  return <div className="hg-work">
    <div className="hg-mat">
      <div className="hg-sheet">
        <svg className="hg-grid" viewBox={'0 0 '+n+' '+n} tabIndex={locked?-1:0} role="application"
          aria-label="字形编辑网格，方向键移动，空格修改，R 换三角区，Delete 擦除"
          onPointerDown={begin} onPointerMove={move} onPointerUp={finish} onPointerCancel={cancel}
          onLostPointerCapture={cancel} onPointerLeave={()=>{if(!drag.current)setHover(null);}}
          onFocus={()=>setHover(p=>p??{x:0,y:0,d:0})} onBlur={()=>{cancel();setHover(null);}}
          onKeyDown={key} onContextMenu={e=>e.preventDefault()}>
          {reference&&<path transform="scale(.5)" d={gridInkPath(reference)} fill="#a9bcb7"/>}
          <Ink rows={preview}/>
          {!hideGrid&&<>
          <path d={gridLines(n)} stroke="#a4b6ba" strokeWidth=".018" fill="none"/>
          {(half||fine||brush==='stroke')&&<path transform="scale(.5)" d={gridLines(n*2)} stroke="#90a7aa" strokeDasharray=".13 .13" strokeWidth=".024" fill="none" opacity=".6"/>}
          {diagonal&&<path transform={fine?'scale(.5)':undefined} d={diagonal} stroke="#97afaf" strokeWidth={fine?'.022':'.012'} opacity=".55"/>}
          </>}
          {mirror!=='none'&&<path d={(mirror!=='y'?'M'+n/2+' 0V'+n:'')+(mirror!=='x'?'M0 '+n/2+'H'+n:'')}
            stroke="#e39736" strokeWidth=".045" strokeDasharray=".18 .11"/>}
          {hover&&!locked&&<g stroke="#168761" strokeWidth=".066" fill="#67c9a7" fillOpacity=".3">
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
      <span>{hover?'第 '+(Math.floor(hover.y*n/steps)+1)+' 行，第 '+(Math.floor(hover.x*n/steps)+1)+' 列'+(tri||half?' · '+['上','右','下','左'][hover.d]+(half?'半格':'区'):''):n+' × '+n+' 格'}</span>
      <label><input type="checkbox" checked={guides||tri} disabled={tri} onChange={e=>setGuides(e.target.checked)}/>对角辅助线</label>
    </div>
  </div>;
}
