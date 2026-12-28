import {useEffect,useLayoutEffect,useMemo,useRef,useState,type PointerEvent} from 'react';
import type {PixelBoardModel} from '../app/pixelBoard';
import type {PixelBoardAtlas} from '../app/pixelBoardData';
import {centroid,polyPath,projectedPosition,rotations,type BoardView,type Point,type Trace} from '../app/pixelBoardInteraction';

interface PaperProps {
  model:PixelBoardModel;
  view:BoardView;
  guide:number;
  cell:number;
  linked:boolean;
  traces:Trace[];
  paper:Point[];
  focus:number;
  onCell:(cell:number)=>void;
  onTrace:(p:Point)=>void;
}
type Camera={x:number;y:number;size:number};
type Paths=[string,string,string,string,string,string];
const pathCache=new WeakMap<PixelBoardAtlas,Paths>();
function paths(model:PixelBoardModel,variable:boolean){
  const {atlas,edgeTypes}=model;
  const cached=pathCache.get(atlas);
  if(!variable&&cached)return cached;
  const d:Paths=['','','','','',''];
  for(let i=0;i<atlas.cp.length;i++){
    const e=atlas.cp[i];
    if((e.length===5)!==variable)continue;
    const k=edgeTypes[i];if(!k)continue;
    const [a,b]=atlas.verts[e[1]],[c,f]=atlas.verts[e[2]];
    const x=Math.abs(c-a),y=Math.abs(f-b);
    const non45=k>1&&x>1e-6&&y>1e-6&&Math.abs(x-y)>1e-6;
    d[non45?k+2:k]+='M'+a+' '+b+'L'+c+' '+f;
  }
  if(!variable)pathCache.set(atlas,d);
  return d;
}
const colors=['','#183634','#cc343d','#2064bc','#cc343d','#2064bc'];
function Strokes({data,angle,muted}:{data:Paths;angle:boolean;muted:boolean}){
  return data.map((d,i)=>d?<path key={i} d={d} fill="none" stroke={colors[i]}
    strokeOpacity={i===1?1:angle?i>=4?1:.15:muted?.56:1} strokeWidth={i===1?.4:angle&&i>=4?.41:.17}/>:null);
}
function Grid({n,size}:{n:number;size:number}){
  let d='';
  for(let i=1;i<n;i++){
    const p=size*i/n-size/2;
    d+='M'+p+' '+(-size/2)+'v'+size+'M'+(-size/2)+' '+p+'h'+size;
  }
  return <path d={d} stroke={n>50?'#c2d3cc':'#86ada0'} strokeWidth={n>50?.074:.16}/>;
}

// Reference geometry only. The original private CP is not a runtime asset.
function Example(){
  return <g fill="none" strokeWidth=".075">
    <Grid n={34} size={34}/>
    <rect x="-17" y="-17" width="34" height="34" stroke="#173932" strokeWidth=".12"/>
    <rect x="-4" y="-4" width="8" height="8" fill="#e2f1e9" stroke="#167158" strokeDasharray=".25 .2"/>
    {[0,90,180,270].map(angle=><g key={angle} transform={'rotate('+angle+')'}>
      <path d="M-8 -2L-6 -6L-12 -4Z M-6 -6L-2 -8L-4 -12Z M-8 -2V2" stroke="#cc343d"/>
      <path d="M-3 -15L-1.5 -14.5" stroke="#cc343d"/>
      <path d="M-1.5 -14.5L-2 -13L-3 -15" stroke="#2064bc"/>
      <path d="M-12 -4L-4 0 M-4 -12L0 -4" stroke="#167158" strokeDasharray=".25 .2"/>
    </g>)}
  </g>;
}

function zoom(cam:Camera,scale:number,whole:number,[x,y]:Point=[cam.x,cam.y]){
  const size=Math.max(2.25,Math.min(whole*1.15,cam.size*scale)),k=size/cam.size;
  return {x:x+(cam.x-x)*k,y:y+(cam.y-y)*k,size};
}
const PixelBoardPaper=({model,view,guide,cell,linked,traces,paper,focus,onCell,onTrace}:PaperProps)=>{
  const {atlas}=model,whole=atlas.n+8,r=atlas.n/2;
  const home={x:0,y:0,size:whole};
  const svg=useRef<SVGSVGElement>(null);
  const [cam,setCam]=useState<Camera>(home);
  const [ref,setReference]=useState(false);
  const [angle,setAngle]=useState(false);
  const drag=useRef<{id:number;x:number;y:number;cam:Camera;unit:number;pan:boolean}|null>(null);
  const interaction=useRef({cell,paper});
  interaction.current={cell,paper};
  const fixed=useMemo(()=>paths(model,false),[atlas]);
  const flips=useMemo(()=>paths(model,true),[model]);
  const fit=()=>setCam(home);
  useLayoutEffect(()=>{fit();setReference(false);setAngle(false);drag.current=null;},[atlas,view]);
  useLayoutEffect(()=>{
    if(!focus)return;
    setReference(false);setAngle(false);
    const {cell:i,paper:ps}=interaction.current;
    if(view==='spots'){
      const [x,y]=atlas.tips[i];setCam({x:x*.931,y:y*.931,size:19});
    }else if(view==='depth'&&ps.length){
      const [x,y]=centroid(ps);
      const w=Math.max(...ps.map(p=>Math.hypot(p[0]-x,p[1]-y)));
      setCam(Math.max(8,w*2.5)>=whole?home:{x,y,size:Math.max(8,w*2.5)});
    }
  },[focus]);
  useEffect(()=>{
    const target=svg.current;if(!target)return;
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();
      const p=projectedPosition(target,e.clientX,e.clientY);
      if(Number.isFinite(p[0]))setCam(c=>zoom(c,Math.exp(e.deltaY*(e.deltaMode===1?.03:.002)),whole,p));
    };
    target.addEventListener('wheel',wheel,{passive:false});
    return ()=>target.removeEventListener('wheel',wheel);
  },[whole]);
  function start(e:PointerEvent<SVGSVGElement>){
    if(!e.isPrimary||e.button!==0&&e.button!==1)return;
    const ctm=e.currentTarget.getScreenCTM();if(!ctm)return;
    e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,cam,unit:1/ctm.a,pan:false};
  }
  function move(e:PointerEvent<SVGSVGElement>){
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.pan&&Math.hypot(dx,dy)<3)return;
    d.pan=true;
    setCam({x:d.cam.x-dx*d.unit,y:d.cam.y-dy*d.unit,size:d.cam.size});
  }
  function end(e:PointerEvent<SVGSVGElement>){
    const d=drag.current;if(!d||d.id!==e.pointerId)return;
    drag.current=null;
    if(d.pan||ref)return;
    const p=projectedPosition(e.currentTarget,e.clientX,e.clientY);
    if(view==='trace'){onTrace(p);return;}
    let best=2.5,hit=-1;
    atlas.tips.forEach(([x,y],i)=>{
      const z=Math.hypot(p[0]-x,p[1]-y);
      if(z<best){best=z;hit=i;}
    });
    if(hit!==-1){setAngle(false);onCell(hit);}
  }
  function small(){
    const [x,y]=atlas.centers[0];
    setReference(false);setAngle(true);setCam({x,y,size:9});
  }
  const w=cam.size/146;
  const center=paper.length?centroid(paper):null;
  return <section className="pb-panel pb-left">
    <div className="pb-bar">
      <h3>折痕展开</h3>
      <button aria-pressed={!angle&&!ref} onClick={()=>{setReference(false);setAngle(false);fit();}}>全部</button>
      <button aria-pressed={angle&&!ref} onClick={()=>{setReference(false);setAngle(!angle);fit();}}>非 45°</button>
      {!!atlas.centers.length&&<button onClick={small}>小三角</button>}
      <button aria-pressed={ref} title="显示 8×8 原型中的大小斜三角和中心轮廓" onClick={()=>{setReference(!ref);fit();}}>8 × 8 参考</button>
    </div>
    <div className="pb-stage">
      <svg ref={svg} className="pb-map" role="img" aria-label="向心翻色板展开折痕图，滚轮缩放，拖动平移"
        viewBox={[cam.x-cam.size/2,cam.y-cam.size/2,cam.size,cam.size].join(' ')}
        onPointerDown={start} onPointerMove={move} onPointerUp={end} onLostPointerCapture={()=>{drag.current=null;}}>
        <rect x={-r} y={-r} width={atlas.n} height={atlas.n} fill="#fffefa"/>
        {ref?<g transform={'scale('+r/17+')'}><Example/></g>:<>
          {!!guide&&<Grid n={guide} size={atlas.n}/>}
          <Strokes data={fixed} angle={angle} muted={view==='trace'||view==='depth'}/>
          <Strokes data={flips} angle={angle} muted={false}/>
          {angle&&cam.size>30&&atlas.centers.map(([x,y],i)=>
            <circle key={i} cx={x} cy={y} r={2.8} fill="none" stroke="#bf701f" strokeWidth={.4}/>)}
          {view==='spots'&&(linked?rotations(cell):[cell]).map(i=>
            <circle key={i} cx={atlas.tips[i][0]} cy={atlas.tips[i][1]} r={cam.size/73} strokeWidth={.38*w} stroke="white" fill={cell===i?'#c8650b':'#eda44c'}/>)}
          {view==='depth'&&center&&<g stroke="#a75712">
            <path d={polyPath(paper)} strokeWidth={.35*w} fill="#ec942a" fillOpacity={.8}/>
            {cam.size>24&&<circle cx={center[0]} cy={center[1]} r={cam.size/52} fill="none" strokeWidth={.35*w}/>}
          </g>}
          {view==='trace'&&traces.map(({source:[x,y],target:[a,b],paper},i)=>{
            const c=i?'#13785e':'#b05312';
            return <g key={i} fill={c} stroke={c} strokeWidth={.35*w}>
              <path d={polyPath(paper)} fillOpacity=".27"/>
              <line x1={x} y1={y} x2={a} y2={-b} strokeDasharray={1.35*w+' '+.78*w}/>
              <circle cx={x} cy={y} r={1.1*w} stroke="white"/><circle cx={a} cy={-b} r={.68*w}/>
            </g>;
          })}
        </>}
      </svg>
    </div>
    <div className="pb-statusbar"><span className="pb-key mountain">山折</span><span className="pb-key valley">谷折</span>
      <span className="pb-face">白面朝上打线</span>
      <button aria-label="缩小折痕图" onClick={()=>setCam(c=>zoom(c,1.45,whole))}>−</button>
      <button aria-label="还原折痕图" onClick={fit}>{Math.round(whole/cam.size*100)}%</button>
      <button aria-label="放大折痕图" onClick={()=>setCam(c=>zoom(c,1/1.45,whole))}>＋</button>
    </div>
    <p className="pb-tip">{ref?'8×8 原型的斜三角与收纸方向示意。导出仍使用当前 16×16 图案。':
      angle?'高亮显示非 45° 折痕，其余折线已淡化。':
      view==='trace'?'点选原纸查看折后落点。虚线连接起点与终点，不表示连续折叠路径。':
      '单张正方形双色纸，像素色朝下。滚轮缩放，拖动平移，点纸边定位翻片。'}</p>
  </section>;
};
export default PixelBoardPaper;
