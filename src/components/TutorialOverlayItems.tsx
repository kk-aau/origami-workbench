import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {Fields,Resolution} from '../tutorial/contracts';
import type {DrawLease} from '../tutorial/localPlayback';
import type {StrokeCue,strokeGuide} from '../tutorial/strokeHints';
import {type guideLayout,placeText,type Box,type ScreenShape} from '../tutorial/overlayGeometry';
import {bounds} from '../tutorial/targets/cp';
import type {Affine} from '../tutorial/targets/shapes';
import type {Point} from '../core/types';
import {buildCadSymbolGeometry} from '../app/diagramCadSymbolGeometry';

export type RenderRow=DrawLease&{shapes:ScreenShape[];anchors:Point[]};
function matrix(targets:readonly Resolution[]):Affine{
  const target=targets[0];return target?.status==='resolved'?target.geometry.toClient as unknown as Affine:[1,0,0,1,0,0];
}
export function Marker({row}:{row:RenderRow}){
  const {spec:s,anchors,targets}=row,m=matrix(targets);
  const symbol=String(s.symbol),size=Number(s.size),angle=Number(s.angle)*Math.PI/180;
  const heading=Math.atan2(m[1]*Math.cos(angle)+m[3]*Math.sin(angle),m[0]*Math.cos(angle)+m[2]*Math.sin(angle))*180/Math.PI;
  const cad=useMemo(()=>{
    if(!['valley','mountain','flip'].includes(symbol))return;
    const g=buildCadSymbolGeometry({id:'guide',kind:'symbol',symbol:symbol==='valley'?'fold':symbol==='mountain'?'mountainFold':'flip',position:[0,0],size:1,rotation:0,color:'#000000',width:1});
    const paths=g.primitives.filter(p=>p.kind==='path'),[x,y,r,b]=bounds(paths.flatMap(p=>p.points));
    return {paths,scale:size/Math.max(1,r-x,b-y),center:[(x+r)/2,(y+b)/2]};
  },[symbol,size]);
  return <g data-tutorial-mark={symbol} stroke={String(s.color)} fill="none" strokeWidth={Number(s.width)}>{anchors.map(([x,y],i)=><g key={i} transform={`translate(${x} ${y}) rotate(${heading}) scale(1 ${m[0]*m[3]-m[1]*m[2]<0?-1:1})`}>
    {cad?<g transform={`scale(${cad.scale}) translate(${-cad.center[0]} ${-cad.center[1]})`}>{cad.paths.map((p,i)=><path key={i} d={p.d} stroke={p.stroke?String(s.color):'none'} fill={p.fill==='currentColor'?String(s.color):p.fill} vectorEffect="non-scaling-stroke"/>)}</g>:
    symbol==='circle'?<circle r={size/2}/>:symbol==='label'?<text textAnchor="middle" dominantBaseline="central" fontSize={size} fill={String(s.color)} stroke="none">{String(s.label)}</text>:
    symbol==='dashed-line'?<path d={`M${-size/2} 0h${size}`} strokeDasharray="5 4"/>:<path d={`M${-size/2} 0h${size}l${-size/4} ${-size/5}m${size/4} ${size/5}l${-size/4} ${size/5}`}/>}
  </g>)}</g>;
}
export function StrokeTarget({point:[x,y],cue}:{point:Point;cue:StrokeCue}){
  const color=cue.chosen?'#11674c':'#00797c';
  const brackets='M-13 -6V-9Q-13 -13 -9 -13H-6 M6 -13H9Q13 -13 13 -9V-6 M13 6V9Q13 13 9 13H6 M-6 13H-9Q-13 13 -13 9V6';
  return <g data-stroke-cue={cue.chosen?'chosen':'hover'} transform={`translate(${x} ${y})`}
    fill="none" strokeLinecap="round" strokeLinejoin="round">
    {cue.chosen&&!cue.hover?<circle r="9" stroke={color} strokeWidth="1.6" opacity=".75"/>:<>
      <path d={brackets} stroke="white" strokeWidth="4"/>
      <path d={brackets} stroke={color} strokeWidth="2"/>
    </>}
    {cue.chosen&&<path d="M-22 -12l3 3 6-7" stroke={color} strokeWidth="2.3" paintOrder="stroke"/>}
  </g>;
}
export function Guide({spec:s,points,motion,layout,stroke}:{spec:Fields;points:Point[];motion:boolean;layout:ReturnType<typeof guideLayout>;stroke?:ReturnType<typeof strokeGuide>}){
  if(!points.length)return null;
  const end=points[points.length-1],route=points.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' '),color=String(s.color);
  if(stroke){
    const {remaining}=stroke;
    return <g data-guide={String(s.gesture)} data-guide-motion="interactive" fill="none">
      {remaining.length>1&&<path data-stroke-remaining="" d={remaining.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' ')}
        stroke={color} strokeWidth="1.65" strokeDasharray="5 5" strokeLinecap="round"/>}
      {points.length>1&&!stroke.cues.at(-1)?.hover&&<circle cx={end[0]} cy={end[1]} r="8" stroke={color} strokeWidth="1.7"/>}
    </g>;
  }
  const duration=Number(s.duration),hold=Number(s.hold),repeat=s.loop?'indefinite':'1';
  const travel=points.length>1,drag=s.gesture==='drag',arrival=1-hold/duration;
  return <g data-guide={String(s.gesture)} data-guide-motion={motion?'animated':'static'}>
    {travel&&<>
      <path d={route} fill="none" stroke="white" opacity=".8" strokeWidth="3.5"/>
      <path d={route} fill="none" stroke={color} strokeDasharray={drag?undefined:'5 4'} strokeWidth="1.8"/>
      {points.slice(0,-1).map(([x,y],i)=>i?
        <path key={i} data-guide-stop="via" d={`M${x} ${y-4}l4 4-4 4-4-4Z`} stroke="white" fill={color}/>:
        <rect key={i} data-guide-stop="start" x={x-5} y={y-5} width="10" height="10" rx={drag?2:5} stroke={color} strokeWidth="2" fill="white"/>)}
      <circle data-guide-stop="end" cx={end[0]} cy={end[1]} r="7" fill="none" stroke={color} strokeWidth="2"/>
    </>}
    {layout.labels.map(({x,y,width,height,text})=><g key={text} data-guide-action={text}>
      <rect x={x} y={y} width={width} height={height} rx="5" fill="#203638" stroke="white"/>
      <text x={x+width/2} y={y+height/2} dominantBaseline="central" textAnchor="middle" fontSize="12" fill="white">{text}</text>
    </g>)}
    <g data-guide-tip="" transform={motion&&travel?undefined:`translate(${end.join(' ')})`}>
      {motion&&travel&&<animateMotion path={route} dur={duration+'ms'} repeatCount={repeat} fill="freeze" calcMode="linear" keyPoints={hold?'0;1;1':'0;1'} keyTimes={hold?'0;'+arrival+';1':'0;1'}/>}
      <circle r="11" stroke={color} strokeWidth="1.5" fill={drag?color:'none'} fillOpacity=".16">
        {motion&&s.gesture!=='hover'&&<animate attributeName="r" values="5;5;14" keyTimes={`0;${travel&&hold?arrival:.65};1`} dur={duration+'ms'} repeatCount={repeat} fill="freeze"/>}
      </circle>
      <path transform={`scale(${layout.flip.join(' ')})`} d="M0 0L4 17l4-5 4 6 3-2-4-6 6-1Z" fill={color} stroke="white" strokeWidth="1.4" strokeLinejoin="round" paintOrder="stroke"/>
    </g>
  </g>;
}
export function TextCards({rows,view,control,emphasis,pointer}:{rows:RenderRow[];view:Box;control?:Box;emphasis:Box[];pointer?:Point|null}){
  const root=useRef<HTMLDivElement>(null),dismissed=useRef(new WeakSet<Fields>()),[revision,redraw]=useState(0);
  useLayoutEffect(()=>{
    const el=root.current;if(!el)return;
    const arrange=()=>{
      const occupied:Box[]=[...control?[control]:[],...emphasis];
      for(const row of rows){const card=[...el.children].find(n=>(n as HTMLElement).dataset.tutorialText===row.binding.moduleId) as HTMLElement|undefined;if(!card)continue;
        const points=row.shapes.flat(2),[x,y,r,b]=points.length?bounds(points):[view.x+view.width/2,view.y+view.height/2,view.x+view.width/2,view.y+view.height/2];
        const at=placeText(view,{x,y,width:r-x,height:b-y},{width:card.offsetWidth,height:card.offsetHeight},String(row.spec.layout),String(row.spec.side),Number(row.spec.offset),occupied);
        card.style.left=at.x-view.x+'px';card.style.top=at.y-view.y+'px';occupied.push(at);
      }
    };
    arrange();const observer=new ResizeObserver(arrange);for(const node of el.children)observer.observe(node);return ()=>observer.disconnect();
  },[rows,view,control,emphasis,revision]);
  useLayoutEffect(()=>{
    if(!root.current)return;
    for(const card of root.current.children){
      const rect=card.getBoundingClientRect();
      const close=pointer&&pointer[0]>=rect.left-20&&pointer[0]<=rect.right+20&&pointer[1]>=rect.top-20&&pointer[1]<=rect.bottom+20;
      card.toggleAttribute('data-yield-to-pencil',!!close);
    }
  },[pointer,rows]);
  return <div ref={root}>{rows.filter(row=>!dismissed.current.has(row.spec)).map(({spec:s,binding})=><div key={binding.moduleId} tabIndex={0} role="note" data-tutorial-author-input="" data-tutorial-text={binding.moduleId} data-layout={String(s.layout)} className="tutorial-playback-text" style={{maxWidth:Math.max(1,Math.min(view.width-6,Number(s.maxWidth))),maxHeight:Math.max(22,view.height*.45),overflow:'auto',fontSize:Number(s.fontSize),color:String(s.color),background:String(s.background),borderLeft:s.layout==='anchor'?'3px solid currentColor':undefined,borderRadius:s.layout==='bubble'?12:3}}>
    {!!s.title&&<strong>{String(s.title)}</strong>}{String(s.body).length>240?<details className="tutorial-long-text"><summary>阅读全文</summary><div tabIndex={0}>{String(s.body)}</div></details>:String(s.body)}{s.dismissible===true&&<button style={{pointerEvents:'auto'}} data-tutorial-author-input="" aria-label="关闭此提示" onClick={e=>{e.stopPropagation();dismissed.current.add(s);redraw(n=>n+1);}}>×</button>}
  </div>)}</div>;
}
