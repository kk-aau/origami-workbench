import {useEffect,useId,useMemo,useRef,useState,type PointerEvent} from 'react';
import type {FoldGraph} from '../core/types';
import type {RigidFoldPoint3} from '../core/rigidFoldGeometry';
import type {SeamBank,SeamPose} from '../app/diagramSeamAssembly';
import {arcballCamera} from '../app/diagramArcball';
import type {DiagramSpatialPose} from '../app/diagramSpatialPose';
import {projectSeamPaper,seamBankInk,seamHingePaintOrder,seamPrintAnchors,type SeamProjectedBank,type SeamProjectedFace,type SeamPreviewAppearance} from '../app/diagramSeamPreviewRender';
import {seamCoplanarOrder} from '../app/diagramSeamPaintOrder';
import {bankId} from './diagramSeamBoundarySelection';
import DiagramRotationGizmo from './DiagramRotationGizmo';

const lineColor:Record<string,string>={M:'#ae5144',V:'#426da4',F:'#94a496',U:'#76847b',B:'#43554a'};
const pathFor=(points:readonly number[][])=>points.length?'M'+points.map(p=>p[0]+','+p[1]).join('L')+'Z':'';
type LineProps={a:number[];b:number[];color:string;active?:boolean;dash?:string};
function Stroke({a,b,color,active=false,dash}:LineProps){
  return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={color} strokeWidth={active?3:1.3} strokeDasharray={dash} vectorEffect="non-scaling-stroke"/>;
}
export function SeamCreaseMap({graph,eligible,cuts,onToggle}:{graph:FoldGraph;eligible:Set<number>;cuts:number[];onToggle:(edge:number)=>void}){
  const box=useMemo(()=>{
    let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
    for(const [x,y] of graph.vertices_coords){minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);}
    if(!Number.isFinite(minX))return '0 0 200 200';
    const margin=Math.max(maxX-minX,maxY-minY,1)*.08;
    return [minX-margin,minY-margin,maxX-minX+margin*2,maxY-minY+margin*2].join(' ');
  },[graph]);
  const selected=new Set(cuts);
  return <svg className="seam-assembly-cp" viewBox={box} role="group" aria-label="选择临时切缝的展开图">
    {graph.faces_vertices?.map((ring,f)=><path key={f} d={[ring,...graph.faces_holes?.[f]??[]].map(r=>pathFor(r.map(v=>graph.vertices_coords[v]))).join(' ')} fill="#fffdf6" fillRule="evenodd"/>)}
    {graph.edges_vertices.map(([a,b],i)=><Stroke key={i} a={graph.vertices_coords[a]} b={graph.vertices_coords[b]} color={selected.has(i)?'#be612d':lineColor[graph.edges_assignment[i]]??'#737f77'} active={selected.has(i)} dash={selected.has(i)?'7 3':undefined}/>)}
    {graph.edges_vertices.map(([a,b],edge)=>eligible.has(edge)&&<line key={edge} data-seam-cut={edge} className="seam-assembly-hit" x1={graph.vertices_coords[a][0]} y1={graph.vertices_coords[a][1]} x2={graph.vertices_coords[b][0]} y2={graph.vertices_coords[b][1]} onClick={()=>onToggle(edge)}><title>{'折痕 E'+(edge+1)+(selected.has(edge)?' · 已切开':'')}</title></line>)}
  </svg>;
}

type Camera=DiagramSpatialPose['camera'];
type Props={
  pose:SeamPose;graph:FoldGraph;cuts:Set<number>;axisEdges:Set<number>;selectedBanks:Set<string>;
  appearance:SeamPreviewAppearance;angles:readonly number[];priorAngles:readonly number[];kinds:readonly string[];
  selectedFaces:ReadonlySet<number>;marks:readonly {a:string;b:string;reverse:boolean}[];
  eligible:(b:SeamBank)=>boolean;onPick:(banks:SeamBank[])=>void;
};
const initialCamera:Camera={yaw:-23,elevation:35};
function CoverMask({id,prefix,box,covers,padding}:{id:string;prefix:string;box:readonly number[];covers:SeamProjectedFace['mask'];padding:number}){
  if(!covers.length)return null;
  const region={x:box[0]-padding,y:box[1]-padding,width:box[2]-box[0]+padding*2,height:box[3]-box[1]+padding*2};
  return <>
    {covers.map(({face,polygon})=>polygon&&<clipPath id={id+'-'+face} key={face}><polygon points={polygon.map(p=>p.join(',')).join(' ')}/></clipPath>)}
    <mask id={id} maskUnits="userSpaceOnUse" {...region}>
      <rect {...region} fill="white"/>
      {covers.map(({face,polygon})=><use key={face} href={'#'+prefix+'-shape-'+face} fill="black" clipPath={polygon?'url(#'+id+'-'+face+')':undefined}/>)}
    </mask>
  </>;
}
export function SeamSpatialView({pose,graph,cuts,axisEdges,selectedBanks,selectedFaces,marks,eligible,onPick,appearance,angles,priorAngles,kinds}:Props){
  const svg=useRef<SVGSVGElement>(null),drag=useRef<{id:number;x:number;y:number;camera:Camera;moved:boolean}|null>(null);
  const prefix=useId(),home=appearance.camera??initialCamera,back=appearance.view.side==='back',rotation=appearance.view.rotation+(appearance.drawingRotation??0);
  const [camera,setCamera]=useState(home),[zoom,setZoom]=useState(1),[size,setSize]=useState(600);
  const [gizmoShown,setGizmoShown]=useState(true),[turningAxis,setTurningAxis]=useState(false);
  const bounds=useMemo(()=>{
    const low=[Infinity,Infinity,Infinity],high=[-Infinity,-Infinity,-Infinity];
    for(const {rings} of pose.faces)for(const ring of rings)for(const p of ring)for(let i=0;i<3;i++){low[i]=Math.min(low[i],p[i]);high[i]=Math.max(high[i],p[i]);}
    const center=low.map((v,i)=>(v+high[i])/2) as RigidFoldPoint3;
    if(!Number.isFinite(center[0]))return {center:[0,0,0] as RigidFoldPoint3,radius:1};
    // The bounding sphere fits every orbit angle, including a diagonal view of a cube.
    const radius=Math.hypot(...high.map((v,i)=>v-center[i]));
    return {center,radius:Math.max(1e-8,radius)*1.09};
  },[pose]);
  const anchors=useMemo(()=>seamPrintAnchors(graph),[graph]);
  const inherited=useMemo(()=>seamCoplanarOrder(graph,appearance.materialPose),[graph,appearance.materialPose]);
  const contact=useMemo(()=>seamHingePaintOrder(pose,cuts,angles,inherited),[pose,cuts,angles,inherited]);
  const projected=useMemo(()=>projectSeamPaper(pose,graph,appearance,camera,bounds.center,anchors,contact),[pose,graph,appearance,camera,bounds,anchors,contact]);
  const banks=useMemo(()=>{
    const byFace=new Map<number,SeamProjectedBank[]>(),byId=new Map<string,SeamProjectedBank>();
    const covers=new Set<number>();
    for(const f of projected.faces)for(const mask of f.mask)covers.add(mask.face);
    for(const b of projected.banks){
      byId.set(bankId(b.bank),b);
      for(const mask of b.mask)covers.add(mask.face);
      const row=byFace.get(b.bank.face)??[];row.push(b);byFace.set(b.bank.face,row);
    }
    return {byFace,byId,covers};
  },[projected]);
  const adjustZoom=(factor:number)=>setZoom(z=>Math.max(.2,Math.min(15,z*factor)));
  useEffect(()=>{
    const el=svg.current;if(!el)return;
    const wheel=(event:WheelEvent)=>{event.preventDefault();adjustZoom(event.deltaY<0?1.12:1/1.12);};
    const observer=new ResizeObserver(([entry])=>{const {width,height}=entry.contentRect;setSize(Math.max(1,Math.min(width,height)));});
    observer.observe(el);el.addEventListener('wheel',wheel,{passive:false});
    return()=>{observer.disconnect();el.removeEventListener('wheel',wheel);};
  },[]);
  const extent=bounds.radius/zoom,units=2*extent/size;
  const pen=(b:SeamProjectedBank)=>{
    const id=bankId(b.bank),maskId=prefix+'-edge-'+id,{style,...paint}=seamBankInk(b,graph,angles[b.bank.edge],priorAngles[b.bank.edge],cuts.has(b.bank.edge),appearance,units,kinds[b.bank.edge]);
    return <g key={id} data-seam-bank={id} mask={b.mask.length?'url(#'+maskId+')':undefined}>
      <line data-seam-ink={style} x1={b.a[0]} y1={b.a[1]} x2={b.b[0]} y2={b.b[1]} {...paint} strokeLinecap="round"/>
      {cuts.has(b.bank.edge)&&<line data-seam-cut-bank={id} x1={b.a[0]} y1={b.a[1]} x2={b.b[0]} y2={b.b[1]} stroke="#af663c" strokeWidth="1.5" strokeDasharray="6 3" vectorEffect="non-scaling-stroke"/>}
    </g>;
  };
  const finish=(event:PointerEvent<SVGSVGElement>)=>{
    const d=drag.current;drag.current=null;
    if(!d||d.id!==event.pointerId||d.moved)return;
    const matrix=event.currentTarget.getScreenCTM();if(!matrix)return;
    const at=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse());
    const width=8/Math.hypot(matrix.a,matrix.b);
    const hits=projected.banks.filter(s=>eligible(s.bank)).map(s=>{
      const x=s.b[0]-s.a[0],y=s.b[1]-s.a[1],l=x*x+y*y;
      const t=l?Math.min(1,Math.max(0,((at.x-s.a[0])*x+(at.y-s.a[1])*y)/l)):0;
      return {bank:s.bank,distance:Math.hypot(at.x-s.a[0]-t*x,at.y-s.a[1]-t*y),depth:s.a[2]+t*(s.b[2]-s.a[2])};
    }).filter(hit=>hit.distance<width).sort((a,b)=>a.distance-b.distance||b.depth-a.depth);
    if(hits.length)onPick(hits.filter(h=>h.distance<=hits[0].distance+width*.35).map(h=>h.bank));
  };
  return <div className="seam-assembly-stage">
    <svg ref={svg} className="seam-assembly-orbit" viewBox={[-extent,-extent,2*extent,2*extent].join(' ')} role="group" aria-label="三维对接预览" tabIndex={0}
      onPointerDown={e=>{if(e.button!==0||turningAxis)return;e.currentTarget.setPointerCapture(e.pointerId);drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,camera,moved:false};}}
      onPointerMove={e=>{
        const d=drag.current;if(!d||d.id!==e.pointerId||(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<4))return;
        d.moved=true;const rect=e.currentTarget.getBoundingClientRect();
        setCamera(arcballCamera(d.camera,[d.x-rect.left,d.y-rect.top],[e.clientX-rect.left,e.clientY-rect.top],rect,back,rotation));
      }} onPointerUp={finish} onPointerCancel={()=>{drag.current=null;}} onLostPointerCapture={()=>{drag.current=null;}}
      onKeyDown={e=>{
        const moves:Record<string,[number,number]>={ArrowLeft:[-30,0],ArrowRight:[30,0],ArrowUp:[0,-30],ArrowDown:[0,30]};
        if(moves[e.key]){e.preventDefault();const [x,y]=moves[e.key];setCamera(c=>arcballCamera(c,[150,150],[150+x,150+y],{width:300,height:300},back,rotation));}
        if(e.key==='Home'){setCamera(home);setZoom(1);}
      }}>
      <defs>
        {projected.faces.filter(f=>banks.covers.has(f.id)).map(f=><path key={f.id} id={prefix+'-shape-'+f.id} d={f.path} fillRule="evenodd"/>)}
        {projected.faces.filter(f=>f.mask.length).map(f=><CoverMask key={f.id} id={prefix+'-face-'+f.id} prefix={prefix} box={f.bounds} covers={f.mask} padding={units*8}/>)}
        {projected.banks.filter(b=>b.mask.length).map(b=><CoverMask key={bankId(b.bank)} id={prefix+'-edge-'+bankId(b.bank)} prefix={prefix}
          box={[Math.min(b.a[0],b.b[0]),Math.min(b.a[1],b.b[1]),Math.max(b.a[0],b.b[0]),Math.max(b.a[1],b.b[1])]} covers={b.mask} padding={units*8}/>)}
      </defs>
      {projected.printDefs&&<defs dangerouslySetInnerHTML={{__html:projected.printDefs}}/>}
      {projected.faces.map(f=><g key={f.id} mask={f.mask.length?'url(#'+prefix+'-face-'+f.id+')':undefined}>
        <path data-seam-face={f.id} data-material-side={f.front?'front':'back'} data-selected={selectedFaces.has(f.id)||undefined} d={f.path} fill={f.fill} fillOpacity={appearance.view.xray?.09:1} fillRule="evenodd"/>
        {f.print&&<g data-seam-print={f.id} dangerouslySetInnerHTML={{__html:f.print}}/>}
        {selectedFaces.has(f.id)&&<path data-seam-face-highlight={f.id} d={f.path} fillRule="evenodd" fill="currentColor" className="seam-assembly-face-highlight"/>}
        {f.plane&&banks.byFace.get(f.id)?.map(pen)}
      </g>)}
      {projected.faces.filter(f=>!f.plane).flatMap(f=>banks.byFace.get(f.id)?.map(pen)??[])}
      {projected.banks.map(({bank,a,b})=>{
        const id=bankId(bank),focus=selectedBanks.has(id),axis=axisEdges.has(bank.edge);
        return (focus||axis)&&<g key={id} data-seam-selection={id} pointerEvents="none"><Stroke a={a} b={b} active color={focus?'#be612d':'#13785a'}/></g>;
      })}
      {marks.map(mark=>{
        const first=banks.byId.get(mark.a),second=banks.byId.get(mark.b);
        if(!first||!second)return null;
        const starts=[first.a,mark.reverse?second.b:second.a],ends=[first.b,mark.reverse?second.a:second.b];
        const size=extent*.015;
        return <g key={mark.a+'-'+mark.b} pointerEvents="none" data-seam-pair={mark.a+'-'+mark.b}>
          <Stroke a={starts[0]} b={starts[1]} color="#9d502f" dash="3 5"/>
          <Stroke a={ends[0]} b={ends[1]} color="#9d502f" dash="3 5"/>
          {starts.map((p,i)=><circle key={i} cx={p[0]} cy={p[1]} r={size} fill="#fffdf6" stroke="#8c4128" strokeWidth="2" vectorEffect="non-scaling-stroke"/>)}
          {ends.map((p,i)=><rect key={i} x={p[0]-size} y={p[1]-size} width={2*size} height={2*size} fill="#8c4128" stroke="#fffdf6" strokeWidth="1.5" vectorEffect="non-scaling-stroke"/>)}
        </g>;
      })}
    </svg>
    {gizmoShown&&<DiagramRotationGizmo camera={camera} back={back} drawingRotation={rotation} onStart={()=>{drag.current=null;setTurningAxis(true);}}
      onChange={setCamera} onEnd={next=>{setCamera(next);setTurningAxis(false);}}/>}
    <div className="seam-assembly-camera">
      <button type="button" aria-pressed={gizmoShown} disabled={turningAxis} onClick={()=>setGizmoShown(value=>!value)}>三轴旋转环</button>
      <button type="button" aria-label="缩小三维视图" onClick={()=>adjustZoom(1/1.25)}>−</button>
      <button type="button" aria-label="放大三维视图" onClick={()=>adjustZoom(1.25)}>＋</button>
      <button type="button" disabled={turningAxis} onClick={()=>{setCamera(home);setZoom(1);}}>复位视角</button>
    </div>
  </div>;
}
