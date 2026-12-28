import {useLayoutEffect,useMemo,useRef} from 'react';
import type {Point} from '../../core/types';
import {pointBounds} from '../../core/pointBounds';
import {polygonArea} from '../../core/polygonArea';
import {modelProjection} from '../../app/modelProjection';
import {resolveLineStroke} from '../../app/adaptiveLineStyle';
import {COLORS} from '../../app/state';
import {defaultModelColors,type ModelColors} from '../../app/modelColors';
import type {MotionFrame} from '../../app/pattern/motion';
import {motionSurface} from '../../app/pattern/motionSurface';
import './PatternMotionPicture.css';

type Props={
  frame:MotionFrame;plane:'cp'|'fold';back?:boolean;rotation?:number;colors?:ModelColors;xray?:boolean;
};
const defaults=defaultModelColors();
type Context=CanvasRenderingContext2D;
function path(ctx:Context,points:Point[]){
  ctx.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);
  ctx.closePath();
}
function position(ctx:Context,points:Point[],w:number,h:number,cp:boolean){
  const {minX,minY,maxX,maxY}=pointBounds(points);
  const width=maxX-minX,height=maxY-minY,margin=.2*Math.max(width,height);
  const scale=cp?Math.min(.76*w/width,.78*h/height):Math.min(w/(width+margin),h/(height+margin));
  ctx.translate(w/2,h/2);
  ctx.scale(scale,scale);
  ctx.translate(-(minX+maxX)/2,-(minY+maxY)/2);
  return 1/scale;
}

function paintCP(ctx:Context,{graph,cp}:MotionFrame,w:number,h:number){
  const unit=position(ctx,cp,w,h,true);
  ctx.beginPath();
  for(const face of graph.faces_vertices)path(ctx,face.map(i=>cp[i]));
  ctx.fillStyle='#fff';ctx.fill('evenodd');
  // Match the editor's dash fit, batching symmetric segments by pixel length.
  for(const kind of ['M','V','F','B'] as const){
    const sets=new Map<number,Path2D>();
    const dash=kind==='M'?'10 3 2 3':kind==='V'?'7 4':undefined;
    for(let i=0;i<graph.edges_vertices.length;i++)if(graph.edges_assignment[i]===kind){
      const [a,b]=graph.edges_vertices[i];
      const p=cp[a],q=cp[b];
      // Quantize the style cache key only, never the actual geometry.
      const len=dash?Math.max(.001,Math.round(Math.hypot(q[0]-p[0],q[1]-p[1])/unit*1000)/1000):1;
      let lines=sets.get(len);
      if(!lines){lines=new Path2D();sets.set(len,lines);}
      lines.moveTo(...p);lines.lineTo(...q);
    }
    ctx.strokeStyle=COLORS[kind];
    for(const [len,lines] of sets){
      const style=resolveLineStroke(len,1,dash,{enabled:true,units:1,pen:'pixels'});
      const factor=unit*len/(style.pathLength??len);
      ctx.lineWidth=style.width*unit;
      ctx.setLineDash(style.dash?style.dash.split(' ').map(n=>Number(n)*factor):[]);
      ctx.lineDashOffset=(style.dashOffset??0)*factor;
      ctx.stroke(lines);
    }
  }
}

/** Provisional surfaces use the new reflected coordinates. The last
 * solution supplies only pair directions, never a cached screenshot. */
function paintFold(ctx:Context,frame:MotionFrame,w:number,h:number,back:boolean,rotation:number,
  colors:ModelColors,surface:ReturnType<typeof motionSurface>){
  const {folded,reference,graph}=frame;
  if(!folded)return;
  const {project}=modelProjection(folded,back,rotation);
  const points=folded.map(project);
  const unit=position(ctx,points,w,h,false);
  ctx.lineJoin='round';ctx.lineWidth=.7*unit;ctx.strokeStyle=colors.line;
  if(!surface||!reference){
    ctx.beginPath();
    for(const [a,b] of graph.edges_vertices){ctx.moveTo(...points[a]);ctx.lineTo(...points[b]);}
    ctx.stroke();return;
  }
  const {unknownRings,paths,edges}=surface;
  if(unknownRings.length){
    ctx.beginPath();
    for(const ring of unknownRings)path(ctx,ring.map(project));
    ctx.fillStyle='#ead8ae';ctx.fill();
  }
  const front:Point[][]=[],rear:Point[][]=[];
  for(const {face,rings} of paths){
    const indices=reference.geometry.faces[face];
    const positive=polygonArea(indices.map(i=>folded[i]))>0;
    const group=positive!==back?front:rear;
    for(const ring of rings)group.push(ring);
  }
  for(const [rings,fill] of [[front,colors.front],[rear,colors.back]] as const){
    ctx.beginPath();
    for(const ring of rings)path(ctx,ring.map(project));
    ctx.fillStyle=fill;ctx.fill();
  }
  ctx.beginPath();
  for(const [a,b] of edges){ctx.moveTo(...project(a));ctx.lineTo(...project(b));}
  ctx.stroke();
}

export function PatternMotionPicture({frame,plane,back=false,rotation=0,colors=defaults,xray=false}:Props){
  const canvas=useRef<HTMLCanvasElement>(null);
  const cp=plane==='cp';
  const surface=useMemo(()=>!cp&&!xray&&frame.folded&&frame.reference?
    motionSurface(frame.reference,frame.folded,back):undefined,[frame,cp,xray,back]);
  const note=frame.state==='hold'?(frame.note??'上一帧 · 等待更新'):cp?'实时折痕预览':
    !surface?'几何线框 · 待验证':surface.uncertain?'新遮挡待确认':'实时平折 · 待验证';
  const repaint=useRef<()=>void>(()=>{});
  useLayoutEffect(()=>{
    const el=canvas.current,ctx=el?.getContext('2d');
    if(!el||!ctx)return;
    repaint.current=()=>{
      const w=el.clientWidth,h=el.clientHeight,ratio=window.devicePixelRatio||1;
      if(!w||!h)return;
      const x=Math.round(w*ratio),y=Math.round(h*ratio);
      if(el.width!==x)el.width=x;
      if(el.height!==y)el.height=y;
      ctx.setTransform(x/w,0,0,y/h,0,0);ctx.clearRect(0,0,w,h);ctx.save();
      if(cp)paintCP(ctx,frame,w,h);
      else paintFold(ctx,frame,w,h,back,rotation,colors,surface);
      ctx.restore();
      const t=frame.target;
      if(t.family==='custom')el.dataset.motionFrame=[t.angle,t.scale,t.design?.width,
        ...(t.design?.edges??[]).map(e=>e.width),back,rotation].join('/');
    };
    repaint.current();
  },[frame,cp,back,rotation,colors,surface]);
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(()=>repaint.current());
    if(canvas.current)observer.observe(canvas.current);
    return()=>observer.disconnect();
  },[]);
  return <div className="pattern-motion-box">
    <canvas ref={canvas} className="pattern-motion" data-motion-plane={plane}
      data-motion-state={frame.state} aria-label={note}/>
    {!cp&&<span className="pattern-motion-note">{note}</span>}
  </div>;
}
