import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {Fields,Resolution} from '../tutorial/contracts';
import type {DrawLease} from '../tutorial/localPlayback';
import {guideRoute,placeText,type Box,type ScreenShape} from '../tutorial/overlayGeometry';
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
export function Guide({row,motion}:{row:RenderRow;motion:boolean}){
  const {spec:s}=row;
  const points=guideRoute(row.targets,s.path as Point[],row.guideOrigin);
  if(!points.length)return null;
  const end=points[points.length-1],route=points.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' '),color=String(s.color);
  const duration=Number(s.duration),hold=Number(s.hold),repeat=s.loop?'indefinite':'1';
  return <g data-guide={String(s.gesture)} data-guide-motion={motion?'animated':'static'}>
    {points.length>1&&<path d={route} fill="none" stroke={color} strokeDasharray="4 4" strokeWidth="1.5"/>}
    {points.slice(0,-1).map(([x,y],i)=><circle key={i} cx={x} cy={y} r="3" fill={color} stroke="white"/>)}
    {points.length>1&&<circle cx={end[0]} cy={end[1]} r="7" fill="none" stroke={color} strokeWidth="1.5"/>}
    <g transform={motion&&points.length>1?undefined:`translate(${end.join(' ')})`}>
      {motion&&points.length>1&&<animateMotion path={route} dur={duration+'ms'} repeatCount={repeat} fill="freeze" calcMode="linear" keyPoints={hold?'0;1;1':'0;1'} keyTimes={hold?'0;'+(1-hold/duration)+';1':'0;1'}/>}
      <circle r="11" stroke={color} fill="none">{motion&&<animate attributeName="r" values="3;3;15" keyTimes="0;0.65;1" dur={duration+'ms'} repeatCount={repeat} fill="freeze"/>}</circle>
      <path d="M0 0l4 16 4-6 7-2Z" fill={color} stroke="white"/>
    </g></g>;
}
export function TextCards({rows,view,control,emphasis}:{rows:RenderRow[];view:Box;control?:Box;emphasis:Box[]}){
  const root=useRef<HTMLDivElement>(null),dismissed=useRef(new WeakSet<Fields>()),[,redraw]=useState(0);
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
  });
  return <div ref={root}>{rows.filter(row=>!dismissed.current.has(row.spec)).map(({spec:s,binding})=><div key={binding.moduleId} tabIndex={0} role="note" data-tutorial-author-input="" data-tutorial-text={binding.moduleId} data-layout={String(s.layout)} className="tutorial-playback-text" style={{maxWidth:Math.max(1,Math.min(view.width-6,Number(s.maxWidth))),maxHeight:Math.max(22,view.height*.45),overflow:'auto',fontSize:Number(s.fontSize),color:String(s.color),background:String(s.background),borderLeft:s.layout==='anchor'?'3px solid currentColor':undefined,borderRadius:s.layout==='bubble'?12:3}}>
    {!!s.title&&<strong>{String(s.title)}</strong>}{String(s.body).length>240?<details className="tutorial-long-text"><summary>阅读全文</summary><div tabIndex={0}>{String(s.body)}</div></details>:String(s.body)}{s.dismissible===true&&<button style={{pointerEvents:'auto'}} data-tutorial-author-input="" aria-label="关闭此提示" onClick={e=>{e.stopPropagation();dismissed.current.add(s);redraw(n=>n+1);}}>×</button>}
  </div>)}</div>;
}
