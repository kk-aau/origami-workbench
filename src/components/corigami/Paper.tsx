import {useEffect,useId,useMemo,useRef,useState,type PointerEvent} from 'react';
import {Icon,NumberField} from '../Fields';
import {captureGesture,hasGesture} from '../../ui/gestures';
import type {Point} from '../../core/types';
import {edgeKey,type CoLine,type CoMesh,type CoMove,type CoSeam,type CoSelection,type CoTree} from '../../app/corigami/protocol';
import {meshLines} from '../../app/corigami/mesh';
import {addPaperLine,changePaperLine,faceSelection,markedRegions,paperIndex,pickPaper,previewRegions,regionSelection,seamLine,seamMove,snapPaperPoint,type PaperAssignment,type PaperIndex} from '../../app/corigami/paper';
import './Paper.css';

export interface PaperProps {
  mesh:CoMesh; selection:CoSelection; onSelect:(s:CoSelection)=>void;
  disabled:boolean; tree:CoTree; lines:CoLine[]; layout:boolean;
  onEdit:(lines:CoLine[],selection?:CoSelection)=>void;
  seams?:CoSeam[]; onMove?:(move:CoMove)=>void;
  contourEdges?:number[];
  previewMesh?:CoMesh; onMovePreview?:(move:CoMove|null)=>void;
}
const labels={B:'纸边',F:'展平',M:'山折',V:'谷折',U:'未指派'};
const areaNames={flap:'纸瓣',river:'河道',reserved:'预留区'};
const order:PaperAssignment[]=['F','U','V','M','B'];
const initialCamera={x:.5,y:.5,zoom:1};
const segment=({a,b}:Pick<CoLine,'a'|'b'>)=>'M'+a+'L'+b;
const seamName=(s:CoSeam)=>(s.axis==='x'?'竖向分界 X':'横向分界 Y')+' = '+s.position;
const seamDirection=(s:CoSeam,d:number)=>s.axis==='x'?(d<0?'左':'右'):(d<0?'上':'下');
type SeamPreview={seam:CoSeam;delta:number};

function drawing(mesh:CoMesh,lines:CoLine[],index:PaperIndex){
  const folds={B:'',F:'',M:'',V:'',U:''};
  lines.forEach((line,i)=>folds[index.assignments[i]]+=segment(line));
  const shapes=index.polygons.map(poly=>'M'+poly.join('L')+'Z');
  const areas=mesh.regions.map(()=>''),outlines:string[]=[];
  shapes.forEach((d,i)=>{
    const r=mesh.faceRegions[i];
    if(r!=null)areas[r]+=d;
  });
  index.incident.forEach((faces,i)=>{
    if(faces.length===1||faces.some(f=>mesh.faceRegions[f]!==mesh.faceRegions[faces[0]]))outlines.push(segment(lines[i]));
  });
  const grid=mesh.grid;
  const packing=mesh.regions.map(({rects})=>rects.map(([x,y,w,h])=>
    `M${x/grid} ${y/grid}h${w/grid}v${h/grid}h${-w/grid}Z`).join(''));
  const labels=mesh.regions.map(({rects})=>[...rects].sort((a,b)=>b[2]*b[3]-a[2]*a[3])[0]);
  return {folds,shapes,areas,packing,labels,outline:outlines.join('')};
}

export default function Paper({mesh,lines,layout,tree,selection,onSelect,onEdit,disabled,seams,onMove,previewMesh,onMovePreview,contourEdges}:PaperProps) {
  const canvas=useRef<SVGSVGElement>(null);
  const pattern=useId();
  const [size,setSize]=useState({w:0,h:0}),[camera,setCamera]=useState(initialCamera);
  const [showGrid,setShowGrid]=useState(false),[draw,setDraw]=useState(false);
  const [start,setStart]=useState<Point|null>(null),[cursor,setCursor]=useState<Point|null>(null);
  const [issue,setIssue]=useState('');
  const [preview,setPreview]=useState<SeamPreview|null>(null);
  const gesture=useRef<{id:number;x:number;y:number;pan:boolean;origin:typeof camera;finish:()=>void;seam?:CoSeam;unit:number;delta:number;zoom:number;readOnly:boolean}|null>(null);
  const notify=useRef(onMovePreview);
  notify.current=onMovePreview;
  const index=useMemo(()=>paperIndex(mesh,lines),[mesh,lines]);
  const source=useMemo(()=>drawing(mesh,lines,index),[mesh,lines,index]);
  const frame=previewMesh??mesh;
  const paths=useMemo(()=>{
    if(!previewMesh)return source;
    const folds=meshLines(previewMesh);
    return drawing(previewMesh,folds,paperIndex(previewMesh,folds));
  },[previewMesh,source]);
  const locked=disabled||!!previewMesh;
  const areas=previewMesh?previewRegions(mesh,frame,tree,selection,preview?.seam):markedRegions(mesh,tree,selection);
  const edge=previewMesh?undefined:selection.edge,selected=edge==null?undefined:lines[edge];
  const scale=Math.max(1,Math.min(size.w,size.h)-34)*camera.zoom;
  const {grid}=frame;
  const visibleGrid=grid>0&&(showGrid||layout||draw)&&scale/grid>=4;
  const packed=previewMesh?paths.packing.some(Boolean):index.packed;
  const hasRegions=packed||paths.areas.some(Boolean);
  const hasLayout=layout&&hasRegions;
  const packing=layout&&packed;
  // Keep the original coordinate system and pointer owner through every frame.
  const handles=layout&&index.packed&&onMove&&seams?seams.filter(s=>s.min<s.max):[];

  function release(){
    const g=gesture.current;
    gesture.current=null;
    g?.finish();
    if(g?.seam&&g.delta)notify.current?.(null);
  }
  function cancel(){
    release();
    setStart(null);setCursor(null);setDraw(false);setIssue('');setPreview(null);
  }
  useEffect(cancel,[layout,disabled,mesh]);
  useEffect(()=>{
    const active=gesture.current?.seam;
    if(active&&(!onMove||!seams?.includes(active)))cancel();
  },[seams,onMove]);
  useEffect(()=>{
    if(previewMesh&&gesture.current)gesture.current.readOnly=true;
  },[previewMesh]);
  useEffect(()=>{
    const el=canvas.current!;
    const observer=new ResizeObserver(([{contentRect:r}])=>setSize({w:r.width,h:r.height}));
    observer.observe(el);
    function wheel(e:WheelEvent){
      e.preventDefault();e.stopPropagation();
      const g=gesture.current;
      if(g&&!g.seam)return;
      const box=el.getBoundingClientRect(),x=e.clientX-box.left-box.width/2,y=e.clientY-box.top-box.height/2;
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?box.height:1);
      const next=(zoom:number)=>Math.max(.25,Math.min(64,zoom*Math.exp(-delta*.0018)));
      if(g){
        // Zoom around the pointer without changing its grid offset on release.
        const newZoom=next(g.zoom),ratio=newZoom/g.zoom;
        g.x=e.clientX-(e.clientX-g.x)*ratio;
        g.y=e.clientY-(e.clientY-g.y)*ratio;
        g.unit*=ratio;g.zoom=newZoom;
      }
      setCamera(c=>{
        const zoom=next(c.zoom);
        const factor=(1/c.zoom-1/zoom)/Math.max(1,Math.min(box.width,box.height)-34);
        return {x:c.x+x*factor,y:c.y+y*factor,zoom};
      });
      setCursor(null);
    }
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>{observer.disconnect();el.removeEventListener('wheel',wheel);release();};
  },[]);
  function point(e:PointerEvent<SVGSVGElement>):Point{
    const box=e.currentTarget.getBoundingClientRect();
    return [camera.x+(e.clientX-box.left-size.w/2)/scale,camera.y+(e.clientY-box.top-size.h/2)/scale];
  }
  function snap(e:PointerEvent<SVGSVGElement>){
    return snapPaperPoint(point(e),lines,visibleGrid?grid:0,e.altKey?0:7/scale);
  }
  function down(e:PointerEvent<SVGSVGElement>){
    if(gesture.current||e.button>1||previewMesh&&hasGesture(e.currentTarget.ownerDocument))return;
    const handle=e.button===0&&!locked?(e.target as Element).closest<SVGGElement>('[data-seam-index]'):null;
    const seam=handle?handles[Number(handle.dataset.seamIndex)]:undefined;
    (handle??e.currentTarget).focus({preventScroll:true});
    e.preventDefault();
    const kind=seam?(seam.axis==='x'?'resize-x':'resize-y'):draw?'precise':'pan';
    const finish=captureGesture(e,kind,()=>{if(!seam)setCamera(camera);cancel();});
    gesture.current={x:e.clientX,y:e.clientY,id:e.pointerId,pan:e.button===1,origin:camera,finish,seam,unit:scale/mesh.grid,delta:0,zoom:camera.zoom,readOnly:locked};
    if(seam)setPreview({seam,delta:0});
  }
  function move(e:PointerEvent<SVGSVGElement>){
    const g=gesture.current;
    if(!g){if(draw&&!locked)setCursor(snap(e));return;}
    if(g.id!==e.pointerId)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(g.seam){
      const change=seamMove(g.seam,(g.seam.axis==='x'?dx:dy)/g.unit);
      const delta=change?.delta??0;
      if(delta===g.delta||disabled)return;
      g.delta=delta;
      setPreview({seam:g.seam,delta});
      notify.current?.(change);
      return;
    }
    if(!g.pan&&Math.hypot(dx,dy)<4)return;
    g.pan=true;
    setCursor(null);
    setCamera({...g.origin,x:g.origin.x-dx/scale,y:g.origin.y-dy/scale});
  }
  function up(e:PointerEvent<SVGSVGElement>){
    const g=gesture.current;
    if(!g||g.id!==e.pointerId)return;
    g.finish();
    gesture.current=null;
    if(g.seam){
      setPreview(null);
      const offset=g.seam.axis==='x'?e.clientX-g.x:e.clientY-g.y;
      const change=!disabled&&handles.includes(g.seam)?seamMove(g.seam,offset/g.unit):null;
      if(change)onMove?.(change);
      else if(g.delta)notify.current?.(null);
      return;
    }
    if(locked||g.readOnly||g.pan||Math.hypot(e.clientX-g.x,e.clientY-g.y)>=4)return;
    if(!draw){
      onSelect(pickPaper(mesh,tree,lines,index,point(e),e.shiftKey?0:5/scale,layout));
      return;
    }
    if(layout)return;
    const p=snap(e);
    if(!p){setIssue('请在纸面内取点');return;}
    if(!start){setStart(p);setCursor(p);setIssue('');return;}
    const next=addPaperLine(lines,start,p);
    if(typeof next==='string'){setIssue(next);return;}
    cancel();
    onEdit(next,{edge:next.length-1});
  }
  function zoom(factor:number){
    setCamera(c=>({...c,zoom:Math.max(.25,Math.min(64,c.zoom*factor))}));
    setCursor(null);
  }
  const hint=preview?seamName(preview.seam)+(preview.delta?
    ' → '+(preview.seam.position+preview.delta)+' · '+seamDirection(preview.seam,preview.delta)+'移 '+Math.abs(preview.delta)+' 格':
    ' · 可调 '+preview.seam.min+'–'+preview.seam.max):
    previewMesh?'试算预览 · '+grid+' 格':draw?(issue||(start?'点选终点 · 新增谷折':'点选起点 · Alt 关闭吸附')):layout&&!hasRegions?'暂无区域映射':'';
  return <div className="co-paper">
    <div className="co-paper-board">
      <svg ref={canvas} tabIndex={0} aria-label={layout?'纸瓣与河道布局':'二维折痕编辑'} data-draw={draw&&!locked} data-preview={!!previewMesh}
        onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onPointerLeave={()=>setCursor(null)}
        onKeyDown={e=>{
          if(e.ctrlKey||e.metaKey||e.altKey||gesture.current)return;
          if(e.key==='Escape'){if(draw)cancel();else if(!locked)onSelect({});else return;}
          else if(e.key==='0'||e.key==='Home')setCamera(initialCamera);
          else if(e.key==='+'||e.key==='=')zoom(1.25);
          else if(e.key==='-')zoom(.8);
          else if(!locked&&!draw&&['PageUp','PageDown'].includes(e.key)){
            const step=e.key==='PageDown'?1:-1;
            const regions=packing?paths.packing.flatMap((d,i)=>d?[i]:[]):[];
            const n=packing?regions.length:layout?index.polygons.length:lines.length;
            if(!n)return;
            const current=packing?regions.indexOf(selection.region??-1):layout?selection.face:edge;
            const i=((current==null||current<0?(step===1?-1:0):current)+step+n)%n;
            onSelect(packing?regionSelection(mesh,tree,regions[i]):layout?faceSelection(mesh,tree,i):{edge:i});
          }
          else if(e.key==='Delete'&&!layout&&!locked&&!draw&&edge!=null&&selected&&!selected.border)onEdit(changePaperLine(lines,edge,null),{});
          else return;
          e.stopPropagation();e.preventDefault();
        }}>
        <title>{draw?'点两次新增谷折，按 Alt 暂停吸附，Esc 取消':'拖动平移 · 滚轮缩放 · Shift 点选面 · 0 适配 · PageUp / PageDown 依次选择'}</title>
        <g transform={`translate(${size.w/2-camera.x*scale} ${size.h/2-camera.y*scale}) scale(${scale})`}>
          <rect width="1" height="1" className="co-paper-sheet"/>
          {(packing?paths.packing:paths.areas).map((d,i)=>d&&(hasLayout||areas.has(i))&&
            <path key={i} d={d} data-region={i} data-kind={frame.regions[i].kind} data-marked={areas.has(i)}/>)}
          {visibleGrid&&<>
            <defs><pattern id={pattern} patternUnits="userSpaceOnUse" width={1/grid} height={1/grid}>
              <path d={`M0 ${1/grid}V0H${1/grid}`} fill="none" stroke="var(--muted)" strokeWidth={1/scale}/>
            </pattern></defs>
            <rect width="1" height="1" fill={'url(#'+pattern+')'} opacity=".33"/>
          </>}
          {hasLayout&&<path d={packing?paths.packing.join(''):paths.outline} className="co-paper-boundaries"/>}
          {!previewMesh&&!packing&&selection.face!=null&&paths.shapes[selection.face]&&
            <path d={paths.shapes[selection.face]} className="co-paper-face" data-face={selection.face}/>}
          {previewMesh&&<path className="co-paper-reference" d={layout?source.packing.join(''):source.folds.M+source.folds.V}/>}
          <g fill="none" opacity={hasLayout ? (previewMesh ? .58 : .18) : 1}>
            {order.map(a=>paths.folds[a]&&<path d={paths.folds[a]} data-fold={a} key={a}/>)}
          </g>
          {!previewMesh&&contourEdges&&<path className="co-contour" fill="none" pointerEvents="none"
            d={contourEdges.map(i=>segment(lines[i])).join('')}/>}
          {packing&&paths.labels.map((label,i)=>{
            if(!label||Math.min(label[2],label[3])*scale/grid<20)return null;
            const [x,y,w,h]=label;
            const name=areaNames[frame.regions[i].kind];
            return <text key={i} transform={`translate(${(x+w/2)/grid} ${(y+h/2)/grid}) scale(${1/scale})`} textAnchor="middle" dy=".35em">
              {w*scale/grid>=name.length*12+26?name+' ':''}{i+1}
            </text>;
          })}
          {selected&&edge!=null&&<>
            <path d={segment(selected)} className="co-paper-selection" data-edge={edge}/>
            <path d={segment(selected)} data-fold={index.assignments[edge]} fill="none"/>
            {[selected.a,selected.b].map(([x,y],i)=><circle key={i} cx={x} cy={y} r={3.5/scale}/>)}
          </>}
          {draw&&!locked&&start&&cursor&&<path d={'M'+start+'L'+cursor} data-fold="V"/>}
          {draw&&!locked&&[start,cursor].map((p,i)=>p&&<circle key={i} cx={p[0]} cy={p[1]} r={4/scale}/>)}
          {!disabled&&handles.map((seam,i)=>{
            const vertical=seam.axis==='x',active=preview?.seam===seam;
            if(previewMesh&&!active)return null;
            const delta=active?preview.delta:0,position=seam.position+delta;
            const line=seamLine(seam,mesh.grid,delta),[x,y]=line.center;
            const name=seamName(seam)+' · '+seam.first+' / '+seam.second;
            return <g key={i} className="co-paper-seam" data-seam-index={i} data-axis={seam.axis}
              data-moving={active} role="slider" tabIndex={0} aria-label={name}
              aria-orientation={vertical?'horizontal':'vertical'}
              aria-valuemin={seam.min} aria-valuemax={seam.max} aria-valuenow={position}
              aria-valuetext={position+' 格'} onKeyDown={e=>{
                if(gesture.current||locked||e.altKey||e.ctrlKey||e.metaKey)return;
                const step=e.key===(vertical?'ArrowLeft':'ArrowUp')?-1:e.key===(vertical?'ArrowRight':'ArrowDown')?1:0;
                if(!step)return;
                e.preventDefault();e.stopPropagation();
                const change=seamMove(seam,step);
                if(!e.repeat&&change)onMove?.(change);
              }}>
              <title>{name} · 拖动或按{vertical?'左右':'上下'}方向键调节 {seam.min}–{seam.max} 格</title>
              <path className="co-seam-line" d={segment(line)}/>
              <g transform={`translate(${x} ${y}) scale(${1/scale}) rotate(${vertical?0:90})`}>
                <rect x="-14" y="-12" width="28" height="24" fill="transparent"/>
                <rect className="co-seam-grip" x="-12" y="-8" width="24" height="16" rx="6"/>
                <path className="co-seam-arrow" d="M-4 -3L-7 0l3 3" opacity={position>seam.min?1:.32}/>
                <path className="co-seam-arrow" d="M4 -3L7 0L4 3" opacity={position<seam.max?1:.32}/>
              </g>
            </g>;
          })}
        </g>
      </svg>
    </div>
    <div className="co-paper-bar">
      <div className="co-paper-key" role="status">
        {hint?<span title={hint}>{hint}</span>:hasLayout?
          <><span data-kind="flap">纸瓣</span><span data-kind="river">河道</span>
            <span>{!packing?'仅面区':!handles.length?'无可移动分界':disabled?'暂不可调节':'拖动分界调节'}</span></>:
          <><span data-fold="M">山</span><span data-fold="V">谷</span><span data-fold="F">平</span></>}
      </div>
      {!layout&&<>
        {!draw&&grid>0&&<button type="button" aria-pressed={showGrid} title="显示方格" aria-label="显示方格" onClick={()=>setShowGrid(v=>!v)}><Icon name="grid"/></button>}
        <button type="button" aria-pressed={draw} title="点两次新增谷折，Esc 取消" disabled={locked}
          onClick={()=>{if(draw)cancel();else {setDraw(true);canvas.current?.focus();}}}>{draw?'取消':'加线'}</button>
      </>}
      <button type="button" title="缩小" aria-label="缩小纸面" onClick={()=>zoom(.8)}>−</button>
      <button type="button" className="co-paper-fit" title="适配纸面 (0)" aria-label="适配纸面" onClick={()=>setCamera(initialCamera)}>{Math.round(camera.zoom*100)}%</button>
      <button type="button" title="放大" aria-label="放大纸面" onClick={()=>zoom(1.25)}>＋</button>
    </div>
  </div>;
}

export function PaperFields({mesh,tree,lines,selection,onSelect,onEdit,disabled,layout,seams,onMove,previewMesh}:PaperProps){
  const {edge,face}=selection;
  const index=useMemo(()=>paperIndex(mesh,lines),[mesh,lines]);
  if(previewMesh)return <div className="co-paper-fields">
    <strong>试算预览</strong>
    <span>{previewMesh.grid} 格 · {previewMesh.faces.length} 个面 · {previewMesh.edges.length} 条边</span>
    <span>松开后确认调整，按 Esc 取消。</span>
  </div>;
  const region=face!=null?mesh.faceRegions[face]:selection.region;
  const area=index.linked&&region!=null?mesh.regions[region]:null;
  const nodes=new Map(tree.nodes.map(n=>[n.id,n.name]));
  const line=edge!=null?lines[edge]:null;
  const controls=layout&&index.packed&&onMove&&seams?seams.filter(s=>s.min<s.max):[];
  function change(angle:number|null){
    if(edge==null||disabled)return;
    const next=changePaperLine(lines,edge,angle);
    if(next!==lines)onEdit(next,angle==null?{}:{edge});
  }
  return <div className="co-paper-fields">
    {layout&&(controls.length?<div className="co-seam-fields">
      <strong>调节纸瓣分界</strong>
      {controls.map((seam,i)=><div key={i} title={seam.first+' / '+seam.second}>
        <span>{seamName(seam)}</span>
        {[-1,1].map(step=>{
          const change=seamMove(seam,step),name=seamDirection(seam,step)+'移一格';
          return <button key={step} type="button" disabled={disabled||!change}
            aria-label={seamName(seam)+' '+name} onClick={()=>{if(change&&!disabled)onMove?.(change);}}>{name}</button>;
        })}
      </div>)}
    </div>:<span>当前布局无可移动分界</span>)}
    {area&&region!=null&&<>
      <strong>{areaNames[area.kind]} {region+1}</strong>
      {area.sticks.map(stick=>{
        const e=tree.edges.find(e=>edgeKey(e)===stick);
        return <button type="button" key={stick} disabled={disabled||!e} title={stick} onClick={()=>onSelect({stick})}>
          {e?nodes.get(e.n1)+' ↔ '+nodes.get(e.n2):stick+' · 未关联'}
        </button>;
      })}
    </>}
    {index.linked&&face!=null&&mesh.faces[face]&&<span>纸面 {face+1} · {mesh.faces[face].length} 个顶点</span>}
    {line&&edge!=null?<div key={edge}>
      <strong>{labels[index.assignments[edge]]} {edge+1}{index.linked&&mesh.shaping?.[edge]?' · 整形':''}</strong>
      {line.border?<span> · 纸边已锁定</span>:<>
        <NumberField label="有符号折角" value={line.angle} min={-180} max={180} step="any" suffix="°"
          preservePrecision restoreOnInvalid disabled={disabled} onChange={change}/>
        <div className="co-paper-options">
          {(['M','V','F'] as const).map(a=><button key={a} type="button" disabled={disabled}
            data-fold={a} aria-pressed={index.assignments[edge]===a}
            onClick={()=>change(a==='F'?0:(a==='M'?-1:1)*(Math.abs(line.angle)||180))}>{labels[a]}</button>)}
          <button type="button" disabled={disabled} aria-label="删除折线" title="删除折线" onClick={()=>change(null)}><Icon name="trash"/></button>
        </div>
        {index.linked&&mesh.baseAngles?.[edge]!=null&&<span>基形折角 {mesh.baseAngles[edge]}°</span>}
      </>}
      {index.incident[edge]?.length>0&&<div className="co-paper-options">
        <span>相邻面</span>
        {index.incident[edge].map(f=><button type="button" key={f} disabled={disabled} onClick={()=>onSelect(faceSelection(mesh,tree,f))}>{f+1}</button>)}
      </div>}
    </div>:<span>{layout?(area?'切换折痕图可查看对应纸面':'点选区域可查看关联骨枝'):'点折线修改山谷或折角，Shift 点选面'}</span>}
  </div>;
}
