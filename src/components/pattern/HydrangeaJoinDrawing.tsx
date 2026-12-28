import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {PROCESSING_ASSIGNMENTS,PROCESSING_COLORS,PROCESSING_LABELS} from '../../app/cpProcessingSettings';
import type {JoinAssembly,JoinEdit,JoinFrame,JoinLayout} from '../../app/hydrangeaJoinTypes';
import type {Assignment,Doc,Point} from '../../core/types';
import './HydrangeaJoinDrawing.css';

type Mode='before'|'changes'|'cp';
const fit={scale:1,x:0,y:0};
function zoom(view:typeof fit,factor:number,x=0,y=0){
  const scale=Math.min(128,Math.max(.25,view.scale*factor));
  return {scale,x:x+(view.x-x)*scale/view.scale,y:y+(view.y-y)*scale/view.scale};
}

function ink(type:Assignment){
  return `var(--hyd-${type}, ${PROCESSING_COLORS[type]})`;
}
const edits={
  remove:{label:'删线',color:'var(--danger)',dash:'5 4'},
  add:{label:'加线',color:ink('A'),dash:undefined},
  swap:{label:'山谷互换',color:'var(--warn)',dash:'1 4'},
  seam:{label:'纸边变折线',color:ink('V'),dash:'9 4 1 4'}
};
function editType({before,after}:JoinEdit){
  if(after===null)return 'remove';
  if(before===null)return 'add';
  if(before==='B')return 'seam';
  return 'swap';
}
function line({a,b}:{a:Point;b:Point}){
  return `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`;
}
function cpPaths(doc:Doc){
  const paths=new Map(PROCESSING_ASSIGNMENTS.map(type=>[type,[] as string[]]));
  for(const s of doc.segments)paths.get(s.assignment)?.push(line(s));
  return Array.from(paths,([type,lines])=>({
    type,label:PROCESSING_LABELS[type],color:ink(type),dash:undefined,d:lines.join(''),count:lines.length
  })).filter(p=>p.count);
}
// Custom overlaps are already split at common endpoints by frameJoin.
// Alternate the inks where the valley would otherwise hide an entire mountain.
function overlappingFolds(doc:Doc){
  const mountains=new Set(doc.segments.filter(s=>s.assignment==='M').map(line));
  const both=doc.segments.filter(s=>s.assignment==='V'&&
    (mountains.has(line(s))||mountains.has(line({a:s.b,b:s.a})))).map(line);
  return both.length?{d:both.join(''),count:both.length}:null;
}
function changePaths(changes:JoinEdit[]){
  const paths={remove:[] as string[],add:[] as string[],swap:[] as string[],seam:[] as string[]};
  for(const change of changes)paths[editType(change)].push(line(change));
  return (Object.keys(edits) as (keyof typeof edits)[]).map(type=>({
    type,...edits[type],d:paths[type].join(''),count:paths[type].length
  }));
}

function FrameGuides({frame,right,scale}:{frame:JoinFrame;right:boolean;scale:number}){
  const {first,second,width,height}=frame;
  const axis=right?0:1;
  const firstNear=first[axis]+first[2]/2<=second[axis]+second[2]/2;
  return [first,second].map(([x,y,side],index)=>{
    // Put the two labels on opposite paper margins, even when the boxes overlap.
    const near=index===0?firstNear:!firstNear;
    const margin=near?-12:12;
    const start=near?0:side;
    const end=near?0:right?width:height;
    const mid=(right?y+side/2:x+side/2)*scale;
    const label=index===0?'A':'B';
    return <g key={label} stroke="currentColor" strokeWidth={1.25} strokeDasharray={index?'1 3':'5 3'}>
      <rect x={x*scale} y={y*scale} width={side*scale} height={side*scale} opacity={0.62}/>
      <line x1={right?(x+start)*scale:mid} y1={right?mid:(y+start)*scale}
        x2={right?end*scale+margin/2:mid} y2={right?mid:end*scale+margin/2} opacity={0.55}/>
      <text x={right?end*scale+margin:mid} y={right?mid:end*scale+margin} fill="currentColor" stroke="none"
        textAnchor="middle" dominantBaseline="central">{label}</text>
    </g>;
  });
}

export default function HydrangeaJoinDrawing({assembly,layout,comparing=false}:{assembly:JoinAssembly;layout:JoinLayout;comparing?:boolean}){
  const modes=comparing?{before:'基准',changes:'差异',cp:'当前'}:{before:'接前',changes:'变化',cp:'接后'};
  const [mode,setMode]=useState<Mode>('changes');
  const [view,setView]=useState(fit);
  const [size,setSize]=useState({w:380,h:160});
  const stage=useRef<SVGSVGElement>(null);
  const drag=useRef<{id:number;x:number;y:number}|null>(null);
  const reset=()=>{drag.current=null;setView(fit);};
  const right=layout.direction==='right';
  const {frame}=layout;
  const framed=!!frame;
  const {width,height}=frame??assembly.before.paper;
  useLayoutEffect(reset,[right,width,height,framed]);
  useLayoutEffect(()=>{
    const el=stage.current!;
    const observer=new ResizeObserver(([{contentRect}])=>setSize({w:contentRect.width,h:contentRect.height}));
    observer.observe(el);
    return ()=>observer.disconnect();
  },[]);
  useEffect(()=>{
    const el=stage.current!;
    function wheel(e:WheelEvent){
      e.preventDefault();
      if(drag.current)return;
      const box=el.getBoundingClientRect();
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?box.height:1);
      const factor=Math.exp(Math.max(-1,Math.min(1,-delta*.002)));
      setView(v=>zoom(v,factor,e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2));
    }
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>el.removeEventListener('wheel',wheel);
  },[]);

  const paths=useMemo(()=>({
    before:cpPaths(assembly.before),cp:cpPaths(assembly.cp),changes:changePaths(assembly.changes)
  }),[assembly]);
  const overlap=useMemo(()=>framed?overlappingFolds(assembly.before):null,[framed,assembly.before]);
  const diff=mode==='changes';
  // Keep one fit across all three modes. Labels always sit outside the paper.
  const padX=frame?(right?44:16):(right?16:74);
  const padY=frame?(right?16:44):(right?48:16);
  const scale=view.scale*Math.max(0,Math.min((size.w-padX)/width,(size.h-padY)/height));
  const w=width*scale,h=height*scale;
  const labelOffset=Math.max(20,(right?w:h)/4);
  const x=size.w/2+view.x,y=size.h/2+view.y;
  return <div className="hyd-join-drawing">
    <div className="hyd-join-bar">
      <div role="group" aria-label="连接折痕图">
        {(Object.keys(modes) as Mode[]).map(key=>
          <button key={key} type="button" aria-pressed={mode===key} onClick={()=>setMode(key)}>{modes[key]}</button>)}
      </div>
      <div role="group" aria-label="缩放折痕图">
        <button type="button" aria-label="缩小折痕图" disabled={view.scale<=.25} onClick={()=>setView(v=>zoom(v,.8))}>−</button>
        <span>{Math.round(view.scale*100)}%</span>
        <button type="button" aria-label="放大折痕图" disabled={view.scale>=128} onClick={()=>setView(v=>zoom(v,1.25))}>＋</button>
        <button type="button" onClick={reset}>适合画布</button>
      </div>
    </div>
    <svg ref={stage} className="hyd-join-stage" role="img" aria-label={`${modes[mode]}折痕图，${frame?'自定义布局':right?'左 A 右 B':'上 A 下 B'}`}
      onDoubleClick={reset}
      onPointerDown={e=>{
        if(e.button!==0||drag.current)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current={id:e.pointerId,x:e.clientX-view.x,y:e.clientY-view.y};
      }}
      onPointerMove={e=>{
        const d=drag.current;
        if(d?.id===e.pointerId)setView({...view,x:e.clientX-d.x,y:e.clientY-d.y});
      }}
      onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)drag.current=null;}}>
      <title>滚轮缩放，拖动平移，双击适合画布</title>
      {frame&&mode!=='cp'&&<g transform={`translate(${x-w/2} ${y-h/2})`} fill="none" strokeLinecap="round">
        <FrameGuides frame={frame} right={right} scale={scale}/>
      </g>}
      <g transform={`translate(${x-w/2} ${y-h/2}) scale(${scale})`} fill="none" strokeLinecap="round">
        {(mode==='before'?paths.before:paths.cp).map(p=>
          <path key={p.type} d={p.d} stroke={p.color} strokeWidth={1.35} vectorEffect="non-scaling-stroke"
            opacity={diff?(p.type==='B'?0.55:0.21):1}/>)}
        {mode==='before'&&overlap&&<g strokeWidth={2} strokeLinecap="butt">
          <path d={overlap.d} stroke={ink('V')} vectorEffect="non-scaling-stroke"/>
          <path d={overlap.d} stroke={ink('M')} strokeDasharray="4 4" vectorEffect="non-scaling-stroke"/>
        </g>}
        {diff&&paths.changes.map(p=>p.count>0&&
          <path key={p.type} d={p.d} stroke={p.color} strokeDasharray={p.dash} strokeWidth={2.75} vectorEffect="non-scaling-stroke"/>)}
      </g>
      {!frame&&<g transform={right?`translate(${x} ${y-h/2})`:`translate(${x-w/2} ${y})`} fill="currentColor"
        textAnchor="middle" dominantBaseline="central">
        <text x={right?-labelOffset:-20} y={right?-13:-labelOffset}>A</text>
        <text x={right?labelOffset:-20} y={right?-13:labelOffset}>B</text>
        <text x={right?0:-21} y={right?-16:0}>接缝</text>
        <path d={right?'M-4 -8H4L0 -3Z':'M-8 -4V4L-3 0Z'}/>
      </g>}
    </svg>
    <div className="hyd-join-legend" aria-live="polite">
      {paths[mode].map(p=><span key={p.type} data-empty={!p.count}>
        <svg width="18" height="6" aria-hidden="true">
          <path d="M2 3H16" stroke={p.color} strokeDasharray={p.dash} strokeWidth={diff?2.75:2} strokeLinecap="round"/>
        </svg>
        {p.label} {p.count}
      </span>)}
      {mode==='before'&&overlap&&<span title="同一位置同时有山折和谷折，已分别计入山折和谷折段数">
        <svg width="18" height="6" aria-hidden="true">
          <path d="M1 3H17" stroke={ink('V')} strokeWidth={2}/>
          <path d="M1 3H17" stroke={ink('M')} strokeDasharray="4 4" strokeWidth={2}/>
        </svg>
        山谷重叠 {overlap.count}
      </span>}
    </div>
  </div>;
}
