import {memo,useId,useLayoutEffect,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {hasVoxel,type ReliefGrid} from '../app/reliefGrid';
import {paintReliefCell,reliefStroke,type ReliefBrush,type ReliefPoint} from '../app/reliefPaint';
import './ReliefBoard.css';

interface Props {
  grid:ReliefGrid;
  brush:ReliefBrush;
  level:number;
  layer?:number;
  disabled?:boolean;
  onPreview:(grid:ReliefGrid|null)=>void;
  onCommit:(grid:ReliefGrid)=>void;
  onHover?:(x:number,y:number)=>void;
}

type BoardEvent=PointerEvent<SVGSVGElement>;
type Gesture={id:number;stroke:ReturnType<typeof reliefStroke>};
const side=40;
const colors=['var(--relief-empty)','#c6eadb','#93d9c4','#59c2ab','#319d8b','#19796e'];

interface RowProps {grid:ReliefGrid;y:number;prefix:string;layer?:number}
const Row=memo(function Row({grid,y,prefix,layer}:RowProps){
  return <g role="row" transform={'translate(0 '+side*y+')'}>
    {grid.cells[y].map((h,x)=>{
      const gap=!!grid.gaps?.[y][x];
      const occupied=layer===undefined?h>0:hasVoxel(grid,x,y,layer-1);
      const below=layer!==undefined&&hasVoxel(grid,x,y,layer-2);
      const above=layer!==undefined&&h>layer;
      const floating=layer!==undefined&&layer>1&&occupied&&!below;
      const info=layer===undefined?h+' 层'+(gap?'，有缺层':''):
        '第 '+layer+' 层'+(occupied?'有方块':'为空')+(layer===1?'，底板':below?'，下层有支撑':'，下层为空')+(above?'，上方有方块':'');
      const label='第 '+(y+1)+' 行第 '+(x+1)+' 列，'+info;
      const color=layer===undefined?h:occupied?5:0;
      return <g key={x} role="gridcell" id={prefix+'-'+x+'-'+y} aria-label={label}
        data-x={x} data-y={y} data-height={h} data-occupied={occupied} data-gap={gap}
        data-below={below} data-above={above} data-floating={floating} transform={'translate('+x*side+' 0)'}>
        <title>{label}</title>
        <rect x=".6" y=".6" width="38.8" height="38.8" rx="2.5"
          fill={colors[color]??`hsl(${171+(color-5)*3} 58% ${28-(color-5)*.46}%)`}/>
        {below&&!occupied&&<rect className="relief-below" x="5" y="5" width="30" height="30" rx="2"/>}
        {(layer===undefined||occupied)&&<text x="20" y="21" fill={color===0?'var(--relief-zero)':color>=5?'#fff':'#092e27'}>{layer??h}</text>}
        {above&&<path d="M27 9l5-5 5 5Z" fill={occupied?'#fff':'var(--relief-zero)'}/>}
        {(floating||layer===undefined&&gap)&&<path className="relief-gap" d="M8 34H32"/>}
      </g>;
    })}
  </g>;
},(a,b)=>a.layer===b.layer&&a.y===b.y&&a.prefix===b.prefix&&
  a.grid.cells[a.y]===b.grid.cells[b.y]&&a.grid.gaps?.[a.y]===b.grid.gaps?.[b.y]);

function location(e:BoardEvent){
  const matrix=e.currentTarget.getScreenCTM();
  if(!matrix)return;
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
  if(Number.isFinite(p.x+p.y))return {x:p.x/side,y:p.y/side};
}

export default function ReliefBoard({grid,brush,level,layer,disabled,onPreview,onCommit,onHover}:Props){
  const prefix=useId();
  const svg=useRef<SVGSVGElement>(null);
  const drag=useRef<Gesture|null>(null);
  const [preview,setPreview]=useState<ReliefGrid|null>(null);
  const [cursor,setCursor]=useState<ReliefPoint>({x:0,y:0});
  const [inside,setInside]=useState(false);
  const {width,height}=grid;
  const x=Math.min(cursor.x,width-1),y=Math.min(cursor.y,height-1);

  function aim(p:ReliefPoint){
    const col=Math.floor(p.x),row=Math.floor(p.y);
    if(col<0||row<0||col>=width||row>=height){
      setInside(false);
      return false;
    }
    setInside(true);
    if(!inside||col!==x||row!==y){
      setCursor({x:col,y:row});
      onHover?.(col,row);
    }
    return true;
  }
  function show(next:ReliefGrid){
    setPreview(next);
    onPreview(next);
  }
  function finish(commit:boolean){
    const current=drag.current;
    if(!current)return;
    drag.current=null;
    if(svg.current?.hasPointerCapture(current.id))svg.current.releasePointerCapture(current.id);
    setPreview(null);
    onPreview(null);
    const {base,grid:next}=current.stroke;
    if(commit&&!disabled&&base===grid&&base!==next)onCommit(next);
  }
  useLayoutEffect(()=>{
    function cancel(){finish(false)}
    function escape(e:globalThis.KeyboardEvent){
      if(e.key==='Escape'&&drag.current){
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }
    }
    if(disabled||drag.current&&(drag.current.stroke.base!==grid||drag.current.stroke.layer!==layer))cancel();
    window.addEventListener('keydown',escape,true);
    window.addEventListener('blur',cancel);
    return ()=>{
      window.removeEventListener('keydown',escape,true);
      window.removeEventListener('blur',cancel);
    };
  },[disabled,grid,layer,onPreview]);

  function down(e:BoardEvent){
    if(disabled||drag.current||!e.isPrimary||e.defaultPrevented||![0,2].includes(e.button))return;
    const p=location(e);
    if(!p||!aim(p))return;
    e.preventDefault();
    e.currentTarget.focus({preventScroll:true});
    e.currentTarget.setPointerCapture(e.pointerId);
    const stroke=reliefStroke(grid,e.shiftKey||e.button===2?'remove':brush,level,p,layer);
    drag.current={id:e.pointerId,stroke};
    if(stroke.grid!==grid)show(stroke.grid);
  }
  function move(e:BoardEvent){
    if(disabled||!e.isPrimary||e.defaultPrevented)return;
    const p=location(e);
    if(!p)return;
    aim(p);
    const current=drag.current;
    if(current?.id!==e.pointerId)return;
    const before=current.stroke.grid;
    const next=current.stroke.move(p);
    if(next!==before)show(next);
  }
  function cancel(e:BoardEvent){
    if(drag.current?.id===e.pointerId)finish(false);
  }
  function key(e:KeyboardEvent<SVGSVGElement>){
    if(disabled||drag.current||e.ctrlKey||e.metaKey||e.altKey)return;
    const arrows:Record<string,number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};
    const delta=arrows[e.key];
    if(delta){
      aim({x:Math.max(0,Math.min(width-1,x+delta[0])),y:Math.max(0,Math.min(height-1,y+delta[1]))});
    }else{
      const tool=e.key==='Enter'?(e.shiftKey?'remove':brush):e.key==='+'||e.key==='='?'add':
        e.key==='-'?'remove':e.key==='Delete'||e.key==='Backspace'?'erase':null;
      if(!tool)return;
      const next=paintReliefCell(grid,x,y,tool,level,layer);
      if(next!==grid)onCommit(next);
    }
    e.preventDefault();
    e.stopPropagation();
  }

  const displayed=drag.current?.stroke.base===grid&&preview?preview:grid;
  return <svg ref={svg} className="relief-board" role="grid" aria-disabled={!!disabled}
    data-layer={layer} aria-label={layer===undefined?'层高画板，方向键移动，回车使用画笔，加减键增减层高，删除键清空单格':
      '第 '+layer+' 层，方向键移动，回车使用画笔，加号放置，减号或删除键移除本层方块'}
    aria-activedescendant={prefix+'-'+x+'-'+y} tabIndex={disabled?-1:0}
    viewBox={`-6 -6 ${side*width+12} ${side*height+12}`}
    onPointerDown={down} onPointerMove={move} onPointerLeave={()=>setInside(false)}
    onPointerUp={e=>{if(drag.current?.id===e.pointerId){move(e);finish(true)}}}
    onPointerCancel={cancel} onLostPointerCapture={cancel} onContextMenu={e=>e.preventDefault()}
    onKeyDown={key} onBlur={()=>{setInside(false);finish(false)}}>
    <rect width={width*side} height={height*side} fill="var(--relief-lines)" rx="2"/>
    {displayed.cells.map((_,row)=><Row key={row} grid={displayed} layer={layer} y={row} prefix={prefix}/>)}
    {!disabled&&<rect className="relief-cursor" data-inside={inside} x={side*x+1} y={side*y+1}
      width="38" height="38" rx="3" fill="none" strokeWidth="2" aria-hidden="true"/>}
  </svg>;
}

