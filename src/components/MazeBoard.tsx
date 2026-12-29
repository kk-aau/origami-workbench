import {memo,useLayoutEffect,useRef,useState,type PointerEvent} from 'react';
import type {MazeGrid,MazeEdge} from '../app/mazeGrid';
import {extendMazeStroke,mazeHit,type MazeStroke} from '../app/mazeHit';
import './MazeBoard.css';

interface Props {
  grid:MazeGrid;
  disabled:boolean;
  mode:'auto'|'draw'|'erase';
  onEdit:(next:MazeGrid,phase:'preview'|'commit'|'cancel')=>void;
}
type Gesture=MazeStroke & {id:number;original:MazeGrid};
type BoardEvent=PointerEvent<SVGSVGElement>;

function segment(row:number,column:number) {
  return 'M'+column+' '+Math.floor(row/2)+(row%2?'v1':'h1');
}

const Tracks=memo(function Tracks({width,height,scale}:{width:number;height:number;scale:number}){
  const lines=[];
  let nodes='';
  for(let y=0;y<=height;y++){
    for(let x=0;x<=width;x++){
      nodes+='M'+x+' '+y+'h0';
      for(const row of [2*y,2*y+1]){
        if(row%2?y===height:x===width)continue;
        const key=row+':'+x;
        lines.push(<path key={key} data-maze-edge={key} d={segment(row,x)}/>);
      }
    }
  }
  return <><g className="maze-tracks" strokeWidth={Math.min(.07,1.2/scale)} strokeDasharray={scale<12?undefined:[3/scale,4/scale].join(" ")}>{lines}</g><path className="maze-joints" strokeWidth={Math.min(.18,4/scale)} d={nodes}/></>;
});

const Walls=memo(function Walls({grid}:{grid:MazeGrid}){
  let path='';
  grid.rows.forEach((line,row)=>{
    for(let x=0;x<line.length;x++)if(line[x]!=='x')path+=segment(row,x);
  });
  return <path className="maze-walls" d={path}/>;
});

export default function MazeBoard({grid,disabled,mode,onEdit}:Props){
  const svg=useRef<SVGSVGElement>(null);
  const gesture=useRef<Gesture|null>(null);
  const [hover,setHover]=useState<MazeEdge|null>(null);
  const {width,height}=grid;
  const [scale,setScale]=useState(32);
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(([entry])=>{
      const {width:w,height:h}=entry.contentRect;
      setScale(Math.max(.01,Math.min(width?(w-32)/width:Infinity,height?(h-32)/height:Infinity, width||height?Infinity:32)));
    });
    observer.observe(svg.current!);
    return ()=>observer.disconnect();
  },[width,height]);

  function finish(cancel:boolean){
    const s=gesture.current;
    if(!s)return;
    gesture.current=null;
    setHover(null);
    if(svg.current?.hasPointerCapture(s.id))svg.current.releasePointerCapture(s.id);
    if(s.grid!==s.original)onEdit(cancel?s.original:s.grid,cancel?'cancel':'commit');
  }

  useLayoutEffect(()=>{
    function cancel(){finish(true)}
    function key(e:KeyboardEvent){
      if(e.key==='Escape'&&gesture.current){
        e.preventDefault();
        e.stopPropagation();
        cancel();
      }
    }
    if(disabled){setHover(null);cancel()}
    window.addEventListener('keydown',key,true);
    window.addEventListener('blur',cancel);
    return ()=>{
      window.removeEventListener('keydown',key,true);
      window.removeEventListener('blur',cancel);
    };
  },[disabled,onEdit]);

  function sample(e:BoardEvent,down=false){
    if(disabled||!e.isPrimary||e.defaultPrevented)return;
    const matrix=e.currentTarget.getScreenCTM();
    if(!matrix)return;
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    if(!Number.isFinite(p.x+p.y))return;
    const hit=mazeHit(grid,p);
    if(down){
      if(e.button!==0||gesture.current)return;
      if(!hit&&(Math.abs(p.x-Math.round(p.x))>.23||Math.abs(p.y-Math.round(p.y))>.23||
        p.x<-.23||p.y<-.23||p.x>width+.23||p.y>height+.23))return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
      gesture.current={grid,original:grid,id:e.pointerId,last:p,wall:mode==='auto'?undefined:mode==='draw'};
    }
    const s=gesture.current;
    if(s){
      if(s.id!==e.pointerId)return;
      const before=s.grid;
      extendMazeStroke(s,p);
      if(before!==s.grid)onEdit(s.grid,'preview');
    }
    setHover(old=>old?.row===hit?.row&&old?.column===hit?.column?old:hit);
  }
  function cancel(e:BoardEvent){
    if(gesture.current?.id===e.pointerId)finish(true);
  }
  const draw=gesture.current?.wall??(mode==='draw'||(mode==='auto'&&hover&&grid.rows[hover.row]?.[hover.column]==='x'));
  const wall=Math.min(.19,10/scale);
  return <svg ref={svg} className="maze-board" aria-label="迷宫墙线编辑区" aria-disabled={disabled}
    viewBox={[-16/scale,-16/scale,width+32/scale,height+32/scale].join(' ')}
    strokeLinecap="round" fill="none" strokeWidth={wall}
    onPointerDown={e=>sample(e,true)} onPointerMove={e=>sample(e)}
    onPointerLeave={()=>setHover(null)} onPointerCancel={cancel} onLostPointerCapture={cancel}
    onPointerUp={e=>{if(gesture.current?.id===e.pointerId){sample(e);finish(disabled)}}}>
    <Tracks width={width} height={height} scale={scale}/>
    <Walls grid={grid}/>
    {!disabled&&hover&&<path className={draw?'maze-add':'maze-remove'} strokeWidth={wall*1.25} d={segment(hover.row,hover.column)}/>}
  </svg>;
}

