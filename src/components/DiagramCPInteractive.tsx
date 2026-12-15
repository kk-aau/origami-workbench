import {startGesture} from '../ui/gestures';
import {cpPanPreview,cpViewBox} from './diagramCPViewport';
import {isTutorialAuthorInput} from '../tutorial/targets/authorInput';
import {playbackAt,type PlaybackSurface} from '../tutorial/localPlayback';
import {screenShapes} from '../tutorial/overlayGeometry';
import {bounds as targetBounds} from '../tutorial/targets/cp';
import TutorialCPPicker,{DenseFeedback} from './TutorialCPPicker';
import type {CPScope} from '../tutorial/targets/cp';
import DiagramCPChangeOverlay from './DiagramCPChangeOverlay';
import type {DiagramCPChange} from '../app/diagramCPPresentation';
import {useContext,useEffect,useId,useMemo,useRef,useState,useLayoutEffect,type RefObject,type CSSProperties,type KeyboardEvent,type MouseEvent} from 'react';
import {containsSinkCrease,nearestSinkCrease,selectableSinkCrease,type SinkCrease} from '../app/diagramSinkSelection';
import {buildDiagramFold,epsilonFor} from '../core/geometry';
import {materialFacePath,materialFaceRings} from '../core/materialRings';
import {hasMaterialTopology} from '../core/materialTopology';
import {diagramCPFaceLabelPoint as faceLabelPoint,layoutDiagramCPLabels} from '../app/diagramCPLabels';
import {getDrawingBounds,getGridReferenceBounds} from '../app/paper';
import {paperGridGeometry} from '../app/gridGeometry';
import type {Assignment,Doc,FoldGraph,Point} from '../core/types';
import {diagramCPFaceSweep,diagramCPHitAreas} from './diagramCPHitAreas';
import {clipDiagramCanvasSegment} from '../app/diagramCreaseToolbar';
import {resolveLineStroke} from '../app/adaptiveLineStyle';
import {useAdaptiveLineStyle} from '../app/useAdaptiveLineStyle';
import {creaseLineSourceSpan} from '../app/creaseLineStyle';
import {DISPLAY_PIXEL_MM} from '../app/creaseDisplay';
import {DiagramCanvasStyleContext} from '../app/workspaceCanvasStyle';
import {COLORS} from '../app/state';
import {createDiagramCPPresentation,type DiagramCPPresentationContext} from '../app/diagramCPPresentation';
import {defaultModelView} from '../app/modelViewState';
import './DiagramCPInteractive.css';
import {DIAGNOSTIC_HIGHLIGHT_COLOR,type DiagnosticHighlights} from '../app/diagnosticHighlights';

import {JunctionMarks} from './JunctionWarnings';
import type {JunctionWarning} from '../core/editedJunctions';
export type DiagramCPHit={kind:'face'|'vertex'|'edge';index:number};
export interface DiagramCPInteractiveProps {
  tutorialScope?:CPScope;
  changes?:readonly DiagramCPChange[];
  junctions?:JunctionWarning[];
  diagnosticHighlights?:DiagnosticHighlights;
  adaptiveLineStyle?:boolean;
  doc:Doc;
  presentation?:DiagramCPPresentationContext;
  graph?:FoldGraph;
  localHover?:boolean;
  hovered?:DiagramCPHit|null;
  selected?:DiagramCPHit|null;
  fixed?:DiagramCPHit|null;
  /** Original atomic CP edge indices linked to the selected main drawing. */
  highlightedEdges?:readonly number[];
  sinkCreases?:readonly SinkCrease[];
  pickSinkCrease?:(index:number,connected:boolean)=>void;
  disabled?:boolean;
  expanded?:boolean;
  dragToPan?:boolean;
  cameraKey?:string;
  labels?:{faces:boolean;edges:boolean};
  gridSettings?:{grid:boolean;divisions:number;diagonalGrid:boolean};
  drawingFaceRegions?:Point[][][];
  scopeFaces?:number[];
  scopePicking?:boolean;
  scopeRevisionKey?:string;
  onSweepScopeFaces?:(faces:number[],mode:'add'|'remove')=>void;
  onDetach?:()=>void;
  onHover:(hit:DiagramCPHit|null,point?:Point)=>void;
  onSelect:(hit:DiagramCPHit,point?:Point)=>void;
}

// Draw only the hovered primitive on the existing composited feedback plane.
function DenseCPHover({svg,doc}:{svg:RefObject<SVGSVGElement|null>;doc:Doc}){
  const [shape,setShape]=useState<SVGElement|null>(null),mark=useRef<SVGGElement>(null);
  useLayoutEffect(()=>{
    setShape(null);
    const root=svg.current;if(!root)return;
    const show=(target:EventTarget|null)=>{
      const group=target instanceof Element&&root.contains(target)?target.closest<SVGElement>('[data-cp-face],[data-cp-edge],[data-cp-vertex]'):null;
      setShape(group?.querySelector<SVGElement>('.diagram-cp-face-region,.diagram-cp-edge-mark,.diagram-cp-vertex-mark')??null);
    };
    const owner=root.ownerDocument.defaultView;
    let restoreFrame=0;
    const cancelRestore=()=>{if(restoreFrame)owner?.cancelAnimationFrame(restoreFrame);restoreFrame=0;};
    const over=(event:PointerEvent)=>{cancelRestore();show(event.target);};
    // A capture can end over the original face without another pointerover.
    // Hit-test after the React handler has replaced the preview with its viewBox.
    const restore=(event:PointerEvent)=>{
      if(!owner||event.pointerType!=='mouse'||!root.hasPointerCapture(event.pointerId))return;
      cancelRestore();
      restoreFrame=owner.requestAnimationFrame(()=>{
        restoreFrame=0;
        show(root.ownerDocument.elementFromPoint(event.clientX,event.clientY));
      });
    };
    const clear=()=>{cancelRestore();setShape(null);};
    root.addEventListener('pointerup',restore);
    root.addEventListener('gotpointercapture',clear);
    root.addEventListener('pointerover',over);root.addEventListener('pointerleave',clear);
    root.ownerDocument.defaultView?.addEventListener('blur',clear);
    return ()=>{cancelRestore();root.removeEventListener('pointerup',restore);root.removeEventListener('gotpointercapture',clear);root.removeEventListener('pointerover',over);root.removeEventListener('pointerleave',clear);root.ownerDocument.defaultView?.removeEventListener('blur',clear);};
  },[svg,doc]);
  useLayoutEffect(()=>{
    const group=shape?.parentElement,layer=mark.current;if(!group||!shape||!layer)return;
    const copy=shape.cloneNode(false) as SVGElement;copy.removeAttribute('class');
    const selected=group.classList.contains('is-selected'),fixed=group.classList.contains('is-fixed');
    if(shape.tagName==='path'){copy.style.fill=fixed?'#b18a38':'#2496b8';copy.style.fillOpacity=selected?'.04':'.12';copy.style.stroke='#498ca3';copy.style.strokeWidth=group.style.getPropertyValue('--cp-face-stroke');}
    else if(shape.tagName==='circle'){copy.style.fill=fixed?'#b28d3b':selected?'#436e56':'#498ca3';copy.style.stroke='#316b80';copy.style.strokeWidth=String(2*Number(group.style.getPropertyValue('--cp-vertex-stroke')));}
    else{copy.style.stroke=selected?'#316b80':'#498ca3';copy.style.strokeWidth=String(2.5*Number(group.style.getPropertyValue('--cp-edge-width')));}
    layer.replaceChildren(copy);return ()=>{layer.replaceChildren();};
  },[shape]);
  return shape&&svg.current?<DenseFeedback business svg={svg.current} group={svg}><g ref={mark}/></DenseFeedback>:null;
}
function DiagnosticMarks({doc,marks,project=(p:Point)=>p,units=1}:{doc:Doc;marks?:DiagnosticHighlights;project?:(point:Point)=>Point;units?:number}){
  if(!marks)return null;
  return <g data-cp-diagnostics="true" pointerEvents="none" stroke={DIAGNOSTIC_HIGHLIGHT_COLOR} fill="none">{doc.segments.filter(s=>marks.segmentIds.has(s.id)).map(s=>{const a=project(s.a),b=project(s.b);return <line key={s.id} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} strokeWidth={units*2.5}/>;})}{marks.points.map((point,i)=>{const p=project(point);return <circle key={i} cx={p[0]} cy={p[1]} r={units*5} strokeWidth={units*1.5}/>;})}</g>;
}
const equal=(a:DiagramCPHit|null|undefined,b:DiagramCPHit)=>a?.kind===b.kind&&a.index===b.index;
const color=(assignment:string)=>COLORS[assignment as keyof typeof COLORS]??COLORS.U;
const assignmentLabel=(assignment:string)=>assignment==='M'?'峰折（山折）':assignment==='V'?'谷折':assignment==='F'?'已有折痕':assignment==='B'?'纸边':'未定折痕';

export default function DiagramCPInteractive({tutorialScope,changes,diagnosticHighlights,junctions,adaptiveLineStyle,doc,presentation,graph:supplied,localHover=false,hovered,selected,fixed,highlightedEdges,sinkCreases,pickSinkCrease,disabled=false,expanded=false,dragToPan=false,cameraKey,labels,gridSettings,drawingFaceRegions,scopeFaces,scopePicking,scopeRevisionKey,onSweepScopeFaces,onDetach,onHover,onSelect}:DiagramCPInteractiveProps){
  const svg=useRef<SVGSVGElement>(null);
  const gridId=useId();
  const {creaseDisplay:cpDisplay,gridAppearance}=useContext(DiagramCanvasStyleContext);
  const [camera,renderCamera]=useState({x:0,y:0,size:256});
  const liveCamera=useRef(camera);
  const dynamicLabels=!!(labels?.faces||labels?.edges);
  function setCamera(next:typeof camera){
    liveCamera.current=next;
    renderCamera(next);
  }
  useLayoutEffect(()=>{
    if(dynamicLabels)renderCamera(liveCamera.current);
  },[dynamicLabels]);
  const cameraScope=JSON.stringify([tutorialScope?.documentRef,tutorialScope?.stateId,tutorialScope?.viewportId,tutorialScope?.revision]);
  const currentScope=useRef(cameraScope);currentScope.current=cameraScope;
  const focusView:PlaybackSurface['focusView']=(targets,zoom,restore)=>{
    finishPan(false);
    const node=svg.current,inverse=node?.getScreenCTM()?.inverse();
    if(!node||!inverse||!expanded)throw Error('当前 CP 视口不能定位');
    const points=screenShapes(targets,false).flat(2);
    const [l,t,r,b]=targetBounds(points),p=new DOMPoint((l+r)/2,(t+b)/2).matrixTransform(inverse);
    const size=Math.max(8,Math.min(2048,256/zoom)),initial=liveCamera.current;
    setCamera({x:p.x-size/2,y:p.y-size/2,size});
    return ()=>{if(restore&&svg.current===node&&node.isConnected&&currentScope.current===cameraScope){finishPan(false);setCamera(initial);}};
  };
  const pan=useRef<{
    id:number;x:number;y:number;button:number;capture:Element;node:SVGSVGElement;
    preview:ReturnType<typeof cpPanPreview>;dragging:boolean;end?:()=>void;
  }|null>(null);
  const blockClick=useRef(false);
  const sweep=useRef<{id:number;start:Point;last:Point;firstFace:number|null;end:()=>void;mode:'add'|'remove';dragging:boolean;visited:Set<number>}|null>(null);
  function finishPan(commit:boolean){
    const p=pan.current;
    if(!p)return;
    pan.current=null;
    p.end?.();
    if(!commit)blockClick.current=true;
    if(p.dragging){
      const next=p.preview.finish(commit);
      // The exact SVG viewBox has already been committed. Only labels
      // need a new layout for a translation at constant scale.
      if(svg.current===p.node){
        liveCamera.current=next;
        if(dynamicLabels)renderCamera(next);
      }
    }
    if(p.capture.hasPointerCapture(p.id))p.capture.releasePointerCapture(p.id);
  }
  function beginPan(e:{pointerId:number;button:number;clientX:number;clientY:number;target:EventTarget;preventDefault():void}){
    const node=svg.current;
    if(!expanded||!node||pan.current||sweep.current)return;
    const inverse=node.getScreenCTM()?.inverse();
    if(!inverse||![inverse.a,inverse.b,inverse.c,inverse.d].every(Number.isFinite))return;
    if(e.button===1)e.preventDefault();
    // A stationary primary press must still click the original face/edge.
    const capture=e.button===0&&e.target instanceof Element?e.target:node;
    capture.setPointerCapture(e.pointerId);
    blockClick.current=false;
    pan.current={node,capture,id:e.pointerId,button:e.button,x:e.clientX,y:e.clientY,dragging:false,preview:cpPanPreview(node,liveCamera.current,inverse)};
    onHover(null);
  }
  function movePan(e:{pointerId:number;clientX:number;clientY:number;stopPropagation():void}){
    const p=pan.current;
    if(!p||p.id!==e.pointerId)return;
    const dx=e.clientX-p.x,dy=e.clientY-p.y;
    if(!p.dragging){
      if(Math.hypot(dx,dy)<3)return;
      p.dragging=true;blockClick.current=true;
      p.end=startGesture({pointerId:p.id,currentTarget:p.capture},'pan',{cancel:()=>finishPan(false)});
    }
    e.stopPropagation();
    // Teaching feedback reads the SVG bounds and viewBox. Large zoom factors
    // avoid promoting an oversized surface. Labels depend on visible bounds.
    const layer=!dynamicLabels&&camera.size>=64&&!playbackAt(p.node)&&!p.node.querySelector('[data-tutorial-cp]');
    const next=p.preview.move(dx,dy,layer);
    if(dynamicLabels)setCamera(next);
  }
  const [sweptFaces,setSweptFaces]=useState<number[]>([]);
  function cancelSweep(node:SVGSVGElement|null){
    const active=sweep.current;
    if(!active)return;
    sweep.current=null;active.end();setSweptFaces([]);
    if(node?.hasPointerCapture(active.id))node.releasePointerCapture(active.id);
  }
  const detachStart=useRef<{id:number;x:number;y:number}|null>(null);
  useEffect(()=>{
    if(!onDetach)return;
    const move=(e:PointerEvent)=>{
      const start=detachStart.current;
      if(!start||start.id!==e.pointerId||!(e.buttons&1)||Math.hypot(e.clientX-start.x,e.clientY-start.y)<12)return;
      const box=svg.current?.getBoundingClientRect();
      if(!box)return;
      if(e.clientX>=box.left&&e.clientX<=box.right&&e.clientY>=box.top&&e.clientY<=box.bottom)return;
      detachStart.current=null;blockClick.current=true;onDetach();
    };
    const end=()=>{detachStart.current=null;};
    window.addEventListener('pointermove',move);window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end);window.addEventListener('blur',end);
    return ()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end);window.removeEventListener('blur',end);};
  },[onDetach]);
  const zoom=(factor:number,anchor?:Point)=>{const old=liveCamera.current,size=Math.max(8,Math.min(2048,old.size*factor)),p=anchor??[old.x+old.size/2,old.y+old.size/2];setCamera({x:p[0]-(p[0]-old.x)*size/old.size,y:p[1]-(p[1]-old.y)*size/old.size,size});};
  useLayoutEffect(()=>{setCamera({x:0,y:0,size:256});},[cameraKey??doc,expanded]);
  const [globalAdaptive]=useAdaptiveLineStyle(),adaptive=adaptiveLineStyle??globalAdaptive,[units,setUnits]=useState(1);
  const pose=presentation?.pose,appearanceKey=JSON.stringify({...pose?.view??defaultModelView(),cameras:undefined});
  // The main drawing's pan/zoom cannot change these CP cards. Retain the
  // presentation (and its graph/label/hit-area cache) across camera-only shells.
  const presented=useMemo(()=>createDiagramCPPresentation(doc,presentation),[doc,presentation?.before,presentation?.phase,presentation?.precreases,!!pose,pose?.sourceStateId,pose?.sourceRevision,pose?.sourceDoc,pose?.result,pose?.spatial,pose?.displayOrder,pose?.layerSolutionIndex,pose?.hiddenFaces,pose?.paperDeformation,appearanceKey]);
  const preview=useMemo(()=>{
    try {
      const built=supplied?null:buildDiagramFold(doc),graph=supplied??built!.graph,vertices=graph.vertices_coords;
      if(!vertices.length)throw Error('没有可显示的纸面与顶点。');
      let x=Infinity,y=Infinity,maxX=-Infinity,maxY=-Infinity;
      for(const p of vertices){x=Math.min(x,p[0]);y=Math.min(y,p[1]);maxX=Math.max(maxX,p[0]);maxY=Math.max(maxY,p[1]);}
      const width=maxX-x,height=maxY-y,scale=216/Math.max(width,height,1e-6);
      const left=(256-width*scale)/2,top=(256-height*scale)/2;
      const project=(p:Point):Point=>[left+(p[0]-x)*scale,top+(p[1]-y)*scale];
      const unproject=(p:Point):Point=>[(p[0]-left)/scale+x,(p[1]-top)/scale+y];
      const projected=vertices.map(project),faces=(graph.faces_vertices??[]).map((_,f)=>{
        const label=faceLabelPoint(graph,f);
        return {path:materialFacePath(graph,f,project),rings:materialFaceRings(graph,f),label:label?.point??null,clearance:(label?.clearance??0)*scale};
      });
      const sources=new Map(doc.segments.map(segment=>[segment.id,segment]));
      const sourceSpans=graph.edges_vertices.map(([a,b],edge)=>{
        const ids=built?.edgeSourceIds[edge],source=ids?.length===1?sources.get(ids[0]):undefined;
        return source&&source.assignment===graph.edges_assignment[edge]?creaseLineSourceSpan(source,vertices[a],vertices[b],scale):undefined;
      });
      const edgeInfo=graph.edges_vertices.map(([a,b],e)=>presented.describe({id:`edge:${e}`,a:vertices[a],b:vertices[b],assignment:graph.edges_assignment[e] as Assignment,angle:graph.edges_foldAngle[e]}));
      const labelGeometry={graph,edgeSourceIds:built?.edgeSourceIds??[],faces:faces.map(f=>f.label?{point:f.label,clearance:f.clearance/scale}:null)};
      return {graph,vertices:projected,faces,sourceSpans,edgeInfo,labelGeometry,scale,...diagramCPHitAreas(projected,graph.edges_vertices,faces),project,unproject,error:null};
    }catch(error){return {error:error instanceof Error?error.message:'CP 预览暂不可用。'};}
  },[doc,supplied,presented]);
  useLayoutEffect(()=>{
    const node=svg.current,owner=node?.ownerDocument.defaultView;
    const cancel=()=>{finishPan(false);cancelSweep(node);detachStart.current=null;};
    owner?.addEventListener('blur',cancel);
    return ()=>{owner?.removeEventListener('blur',cancel);cancel();};
  },[cameraKey??doc,cameraScope,scopeRevisionKey,scopePicking,disabled,expanded,dragToPan,preview.error]);
  useLayoutEffect(()=>{
    const node=svg.current;
    if(!node||!expanded||preview.error!==null)return;
    const box=cpViewBox(liveCamera.current);
    if(node.getAttribute('viewBox')!==box)node.setAttribute('viewBox',box);
  },[camera,expanded,preview.error]);
  const traceFaces=useMemo(()=>scopePicking&&'graph' in preview&&preview.graph?diagramCPFaceSweep(preview.graph.vertices_coords,preview.faces):null,[scopePicking,preview]);
  useEffect(()=>{
    const node=svg.current;if(!node)return;
    const update=()=>{const matrix=node.getScreenCTM();if(matrix)setUnits(1/Math.hypot(matrix.a,matrix.b));};
    update();const observer=new ResizeObserver(update);observer.observe(node);return()=>observer.disconnect();
  },[preview,camera.size,expanded]);
  useEffect(()=>{
    const node=svg.current;if(!node||!expanded)return;
    const wheel=(e:WheelEvent)=>{e.preventDefault();if(sweep.current)return;finishPan(true);const matrix=node.getScreenCTM();if(!matrix)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());zoom(Math.exp(Math.max(-1,Math.min(1,e.deltaY*.002))),[p.x,p.y]);onHover(null);};
    const frame=node.closest<HTMLElement>('.diagram-cp-viewport');if(!frame)return;
    frame.addEventListener('wheel',wheel,{passive:false});return()=>frame.removeEventListener('wheel',wheel);
  },[expanded,preview]);
  useEffect(()=>{if(disabled)onHover(null);},[disabled,onHover]);
  const visibleLabels=useMemo(()=>{
    if(!("labelGeometry" in preview)||!labels||!(labels.faces||labels.edges))return [];
    const [x,y]=preview.unproject([camera.x,camera.y]),size=camera.size/preview.scale;
    return layoutDiagramCPLabels(preview.labelGeometry,{view:{x,y,w:size,h:size},units:units/preview.scale},labels,new Set());
  },[preview,labels,camera,units]);
  const sourceDoc=presentation?.before?.doc;
  const scopePaths=useMemo(()=>{
    if(!sourceDoc||!scopeFaces?.length||!("graph" in preview))return [];
    try{
      const source=sourceDoc===doc?preview.graph:buildDiagramFold(sourceDoc).graph;
      return scopeFaces.map(face=>materialFacePath(source,face,preview.project));
    }catch{return [];}
  },[scopeFaces,sourceDoc,doc,preview]);
  if(preview.error!==null||!('graph' in preview)){
    const box=getDrawingBounds(doc),pad=Math.max(box.width,box.height,1)*.06;
    return <div className="diagram-cp-image diagram-cp-interactive-error">
      <svg ref={svg} aria-label="原始 CP 和错误位置" viewBox={`${box.x-pad} ${box.y-pad} ${box.width+pad*2} ${box.height+pad*2}`}>
        {doc.segments.map(s=><line key={s.id} x1={s.a[0]} y1={s.a[1]} x2={s.b[0]} y2={s.b[1]} stroke={COLORS[s.assignment]} vectorEffect="non-scaling-stroke"/>)}
        <DiagnosticMarks doc={doc} marks={diagnosticHighlights} units={Math.max(box.width,box.height)/256}/>{junctions&&<JunctionMarks issues={junctions}/>}
      </svg><span>{preview.error}</span>{tutorialScope&&!disabled&&<TutorialCPPicker key={JSON.stringify([tutorialScope.documentRef,tutorialScope.businessStepId,tutorialScope.branchId,tutorialScope.stateId,tutorialScope.phase,tutorialScope.viewportId])} scope={tutorialScope} doc={doc} svg={svg} project={p=>p} scale={1}/>}</div>;
  }
  const {graph,vertices,faces,sourceSpans,edgeInfo,vertexRadii,edgeWidths,project,unproject,scale}=preview;
  // Match CreaseCanvas: visual sizes do not depend on local picking clearance.
  // Convert its millimetre reference to this CP's normalized coordinate space.
  const markerUnits=Math.min(DISPLAY_PIXEL_MM*preview.scale,units);
  const linkedEdges=new Set(highlightedEdges??[]);
  const selectedSinkEdges=new Set<number>();
  if(sinkCreases?.length){
    const eps=epsilonFor(doc);
    graph.edges_vertices.forEach((_,index)=>{
      const edge=selectableSinkCrease(graph,index);
      if(edge&&sinkCreases.some(item=>containsSinkCrease(item,edge,eps)))selectedSinkEdges.add(index);
    });
  }
  const grid=gridSettings?.grid?paperGridGeometry(getGridReferenceBounds(doc),gridSettings.divisions,{pattern:'square'}):null;
  const spacing=grid?grid.stepX*preview.scale:0,origin=grid?project(grid.origin):[0,0];
  const state=(hit:DiagramCPHit)=>[equal(fixed,hit)?'is-fixed':'',equal(selected,hit)?'is-selected':'',equal(hovered,hit)?'is-hovered':''].filter(Boolean).join(' ');
  const edgeMidpoint=(index:number):Point|undefined=>{const edge=graph.edges_vertices[index];if(!edge)return;const a=graph.vertices_coords[edge[0]],b=graph.vertices_coords[edge[1]];return [(a[0]+b[0])/2,(a[1]+b[1])/2];};
  const hitLabel=(hit:DiagramCPHit)=>hit.kind==='face'?`纸面 F${hit.index+1}`:hit.kind==='vertex'?`顶点 V${hit.index+1}`:`线段 E${hit.index+1} · ${edgeInfo[hit.index]?.title??assignmentLabel(graph.edges_assignment[hit.index])}`;
  const hitPoint=(hit:DiagramCPHit)=>hit.kind==='vertex'?graph.vertices_coords[hit.index]:hit.kind==='edge'?edgeMidpoint(hit.index):faces[hit.index]?.label??undefined;
  const pointerPoint=(e:{clientX:number;clientY:number})=>{const matrix=svg.current?.getScreenCTM();if(!matrix)return;const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());return unproject([p.x,p.y]);};
  function sinkEdgeUnderPointer(e:{clientX:number;clientY:number}){
    const p=pointerPoint(e);
    return p?nearestSinkCrease(graph,p,6*units/scale):undefined;
  }
  function hoverHit(hit:DiagramCPHit,e:{clientX:number;clientY:number}){
    if(disabled||pan.current||localHover)return;
    if(pickSinkCrease){
      const index=sinkEdgeUnderPointer(e);
      onHover(index===undefined?null:{kind:'edge',index});
    }else onHover(hit,hit.kind==='face'?pointerPoint(e):hitPoint(hit));
  }
  function startsOnSelectedFace(node:SVGSVGElement,face:number|null,point:Point){
    if(face===null||!scopeFaces?.length)return false;
    // Indexed material banks can coincide in the picture. Keep their identities.
    if(presentation?.phase==='before'||sourceDoc===doc||hasMaterialTopology(doc))return scopeFaces.includes(face);
    // After-CP edits can split or merge cells. Use the highlighted source
    // region underneath the pointer rather than a renumbered display face.
    const [x,y]=project(point),location=new DOMPoint(x,y);
    return Array.from(node.querySelectorAll<SVGPathElement>('[data-cp-scope-face]')).some(path=>path.isPointInFill(location));
  }
  const removingSweep=sweptFaces.length>0&&sweep.current?.mode==='remove';
  function extendSweep(e:PointerEvent){
    const active=sweep.current,node=svg.current,matrix=node?.getScreenCTM();
    if(!active||!traceFaces||!node||!matrix)return;
    const rect=node.getBoundingClientRect(),inverse=matrix.inverse();
    const toPaper=([x,y]:Point)=>{const p=new DOMPoint(x,y).matrixTransform(inverse);return unproject([p.x,p.y]);};
    const size=active.visited.size,wasDragging=active.dragging;
    for(const sample of [...(e.getCoalescedEvents?.()??[]),e]){
      const point:Point=[sample.clientX,sample.clientY];
      if(point[0]===active.last[0]&&point[1]===active.last[1])continue;
      const span=clipDiagramCanvasSegment(active.last,point,rect);
      if(span)traceFaces(toPaper(span[0]),toPaper(span[1]),active.visited);
      if(!active.dragging)active.dragging=Math.hypot(point[0]-active.start[0],point[1]-active.start[1])>=3||[...active.visited].some(id=>id!==active.firstFace);
      active.last=point;
    }
    if(active.dragging&&(!wasDragging||active.visited.size!==size))setSweptFaces([...active.visited]);
  }
  function commitSelection(hit:DiagramCPHit,point:Point|undefined,event:Event){
    const port=playbackAt(svg.current),m=svg.current?.getScreenCTM();
    const xy=point&&m?new DOMPoint(...project(point)).matrixTransform(m):null;
    if(port?.restricted&&(!xy||!port.allowAt(xy.x,xy.y)))return;
    onSelect(hit,point);
    if(port&&xy&&!scopePicking&&!equal(selected,hit))port.selectedAt(event,xy.x,xy.y,hit.kind==='vertex'?'point':hit.kind==='face'?'material-face':'edge');
  }
  const interaction=(hit:DiagramCPHit)=>{
    const canPick=!disabled&&(!pickSinkCrease||hit.kind==='edge'&&!!selectableSinkCrease(graph,hit.index));
    return {
    role:'button',tabIndex:canPick?0:-1,'aria-label':`${hitLabel(hit)}${equal(fixed,hit)?'，已固定':''}`,'aria-pressed':pickSinkCrease?hit.kind==='edge'&&selectedSinkEdges.has(hit.index):equal(selected,hit),'aria-disabled':!canPick,
    onPointerMove:(e:{clientX:number;clientY:number})=>hoverHit(hit,e),
    onPointerEnter:(e:{clientX:number;clientY:number})=>hoverHit(hit,e),onPointerLeave:()=>{if(!localHover)onHover(null);},onFocus:()=>{if(!disabled&&!localHover)onHover(hit);},onBlur:()=>{if(!localHover)onHover(null);},
    onClick:(e:MouseEvent<SVGGElement>)=>{
      if(!canPick)return;
      if(pickSinkCrease){pickSinkCrease(hit.index,e.shiftKey);return;}
      if(hit.kind!=='face'){commitSelection(hit,hitPoint(hit),e.nativeEvent);return;}
      const matrix=svg.current?.getScreenCTM(),p=matrix?new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse()):null;
      commitSelection(hit,p?unproject([p.x,p.y]):faces[hit.index]?.label??undefined,e.nativeEvent);
    },onKeyDown:(e:KeyboardEvent<SVGGElement>)=>{if(canPick&&(e.key==='Enter'||e.key===' ')){e.preventDefault();if(pickSinkCrease)pickSinkCrease(hit.index,e.shiftKey);else commitSelection(hit,hitPoint(hit),e.nativeEvent);}},
    };
  };
  const board=<svg ref={svg} data-gesture={!disabled&&(scopePicking||pickSinkCrease)?'precise':dragToPan?'pan':undefined} data-cp-local-hover={localHover&&!disabled&&doc.segments.length<800||undefined} className="diagram-cp-image diagram-cp-interactive" aria-label="CP 纸面、线段与顶点选择" role="group" data-cp-scope-picking={scopePicking||undefined} data-cp-sink-picking={!!pickSinkCrease||undefined} tabIndex={expanded?0:undefined} data-cp-disabled={disabled||undefined} data-cp-expanded={expanded||undefined} viewBox="0 0 256 256" preserveAspectRatio="xMidYMid meet" onPointerLeave={()=>onHover(null)}
    onPointerDownCapture={e=>{
      if(e.button!==1&&isTutorialAuthorInput(e.nativeEvent))return;
      if(sweep.current||pan.current)return;
      blockClick.current=false;
      if(scopePicking&&!disabled&&onSweepScopeFaces&&e.button===0){
        const point=pointerPoint(e);if(!point)return;
        const face=(e.target as Element).closest('[data-cp-face]')?.getAttribute('data-cp-face');
        const start:Point=[e.clientX,e.clientY];
        const firstFace=face==null?null:Number(face),mode=startsOnSelectedFace(e.currentTarget,firstFace,point)?'remove':'add';
        const node=e.currentTarget;
        const end=startGesture(e,'precise',{cancel:()=>cancelSweep(node)});
        sweep.current={id:e.pointerId,end,start,last:start,firstFace,mode,dragging:false,visited:new Set(firstFace===null?[]:[firstFace])};
        blockClick.current=true;e.currentTarget.setPointerCapture(e.pointerId);e.preventDefault();return;
      }
      if(onDetach&&!disabled&&e.button===0)detachStart.current={id:e.pointerId,x:e.clientX,y:e.clientY};
      if(e.button===1||dragToPan&&e.button===0)beginPan(e);
    }}
    onPointerMoveCapture={e=>{
      if(sweep.current?.id===e.pointerId){extendSweep(e.nativeEvent);e.stopPropagation();return;}
      const p=pan.current;if(!p||p.id!==e.pointerId)return;
      if(!(e.buttons&(p.button===1?4:1))){finishPan(true);return;}
      movePan(e);
    }}
    onClickCapture={e=>{
      if(isTutorialAuthorInput(e.nativeEvent))return;
      if(blockClick.current){e.stopPropagation();blockClick.current=false;return;}
      if(pickSinkCrease&&!disabled&&e.detail){
        e.stopPropagation();
        const index=sinkEdgeUnderPointer(e);
        if(index!==undefined)pickSinkCrease(index,e.shiftKey);
      }
    }}
    onPointerUp={e=>{
      const active=sweep.current;
      if(active?.id===e.pointerId){
        extendSweep(e.nativeEvent);sweep.current=null;active.end();setSweptFaces([]);
        if(active.dragging){if(active.visited.size)onSweepScopeFaces?.([...active.visited],active.mode);}
        else if(active.firstFace!==null)onSelect({kind:'face',index:active.firstFace},pointerPoint(e));
      }
      if(pan.current?.id===e.pointerId){movePan(e);finishPan(true);}
      if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    }}
    onPointerCancel={e=>{if(pan.current?.id===e.pointerId)finishPan(false);if(sweep.current?.id===e.pointerId)cancelSweep(e.currentTarget);}}
    onLostPointerCapture={e=>{if(pan.current?.id===e.pointerId)finishPan(false);if(sweep.current?.id===e.pointerId)cancelSweep(e.currentTarget);}} onAuxClick={e=>{if(expanded)e.preventDefault();}}
    onKeyDown={e=>{if(!expanded||e.target!==e.currentTarget)return;if(e.key==='Home'){e.preventDefault();finishPan(false);setCamera({x:0,y:0,size:256});}else if(e.key==='+'||e.key==='='||e.key==='-'){e.preventDefault();finishPan(true);zoom(e.key==='-'?1.25:.8);}}}>
    {/* Keep the captured root's changing cursor out of the geometry subtree. */}
    <g cursor="auto">
    {faces.map((face,index)=>{const hit:DiagramCPHit={kind:'face',index};return <g key={index} className={`diagram-cp-face ${state(hit)}`} style={{'--cp-face-stroke':Math.min(1.5,face.clearance*.4)} as CSSProperties} data-cp-face={index} data-teach-cp-x={face.label?project(face.label)[0]:undefined} data-teach-cp-y={face.label?project(face.label)[1]:undefined} {...interaction(hit)}>
      <title>{`纸面 F${index+1}${equal(fixed,hit)?' · 固定纸面':''}`}</title>
      <path d={face.path} fillRule="evenodd" className="diagram-cp-face-region"/>
    </g>;})}
    {scopePaths.map((d,i)=><path key={i} d={d} fillRule="evenodd" fill="#57895e" fillOpacity=".25" pointerEvents="none" data-cp-scope-face={scopeFaces![i]}/>)}
    {removingSweep&&<defs><clipPath id={gridId+'-scope'}>{scopePaths.map((path,i)=><path key={i} d={path} clipRule="evenodd"/>)}</clipPath></defs>}
    <g pointerEvents="none" fill={removingSweep?'#b74a37':'#57895e'} fillOpacity=".35" clipPath={removingSweep?'url(#'+gridId+'-scope)':undefined}>
      {sweptFaces.map(face=><path key={face} d={faces[face]?.path} fillRule="evenodd" data-cp-sweep-face={face}/>)}
    </g>
    {drawingFaceRegions?.map((rings,i)=><path key={i} data-cp-drawing-face={i} pointerEvents="none" fillRule="evenodd" fill="#2197b5" fillOpacity=".3"
      d={rings.map(ring=>ring.map((p,v)=>(v?'L':'M')+project(p).join(',')).join(' ')+' Z').join(' ')}/>)} 
    {grid&&spacing>=units*gridAppearance.minGridPixelSize&&<g pointerEvents="none" data-cp-grid="true"><defs><pattern id={gridId} x={origin[0]} y={origin[1]} width={spacing} height={spacing} patternUnits="userSpaceOnUse">
      <path d={`M0 ${spacing}V0H${spacing}`} fill="none" stroke={gridAppearance.gridColor} strokeWidth={units*gridAppearance.lineWidth}/>
      {gridSettings?.diagonalGrid&&<path d={`M0 0L${spacing} ${spacing}M0 ${spacing}L${spacing} 0`} fill="none" stroke={gridAppearance.diagonalColor} strokeWidth={units*gridAppearance.lineWidth}/>}
    </pattern></defs>{faces.map((face,i)=><path key={i} d={face.path} fillRule="evenodd" fill={`url(#${gridId})`}/>)}</g>}
    {changes&&<DiagramCPChangeOverlay changes={changes} units={units} project={project}/>}
    <g className="diagram-cp-edges">{graph.edges_vertices.map(([a,b],index)=>{
      if(!vertices[a]||!vertices[b])return null;
      const hit:DiagramCPHit={kind:'edge',index},points={x1:vertices[a][0],y1:vertices[a][1],x2:vertices[b][0],y2:vertices[b][1]};
      const source=sourceSpans[index],stroke=resolveLineStroke(Math.hypot(vertices[b][0]-vertices[a][0],vertices[b][1]-vertices[a][1]),cpDisplay.lineWidth,undefined,{enabled:adaptive,units,pen:'pixels',span:source?.span,linecap:'butt'});
      const markPoints=adaptive&&source?.reverse?{x1:points.x2,y1:points.y2,x2:points.x1,y2:points.y1}:points;
      return <g key={index} className={`diagram-cp-edge ${state(hit)}${linkedEdges.has(index)?' is-linked-selected':''}`} style={{'--cp-edge-hit-width':edgeWidths[index],'--cp-edge-width':stroke.width} as CSSProperties} data-cp-edge={index} data-sink-selected={selectedSinkEdges.has(index)||undefined} data-cp-step-emphasis={edgeInfo[index]?.emphasis||undefined} data-cp-linked-selected={linkedEdges.has(index)||undefined} {...interaction(hit)}>
        <title>{`${hitLabel(hit)}${stroke.limited?' · 线段过短，请放大查看完整线型。':''}`}</title>
        <line {...points} className="diagram-cp-edge-hit"/>
        {linkedEdges.has(index)&&<line {...points} className="diagram-cp-edge-linked-halo" pointerEvents="none"/>}
        <line {...markPoints} className="diagram-cp-edge-mark" data-adaptive-line-limited={stroke.limited||undefined} stroke={color(graph.edges_assignment[index])} strokeDasharray={stroke.dash} strokeDashoffset={stroke.dashOffset} pathLength={stroke.pathLength} pointerEvents="none"/>
      </g>;
    })}{doc.segments.filter(s=>s.assignment==='A').map(s=>{const a=project(s.a),b=project(s.b),stroke=resolveLineStroke(Math.hypot(b[0]-a[0],b[1]-a[1]),cpDisplay.auxLineWidth,undefined,{enabled:adaptive,units,pen:'pixels',linecap:'butt'});return <line key={s.id} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke={s.displayColor??COLORS.A} style={{strokeWidth:stroke.width}} pointerEvents="none"/>;})}</g>
    {vertices.map((p,index)=>{const hit:DiagramCPHit={kind:'vertex',index};return <g key={index} className={`diagram-cp-vertex ${state(hit)}`} style={{'--cp-vertex-stroke':markerUnits} as CSSProperties} data-cp-vertex={index} {...interaction(hit)}>
      <title>{`顶点 V${index+1}${equal(fixed,hit)?' · 固定顶点':''}`}</title>
      <circle className="diagram-cp-vertex-hit" cx={p[0]} cy={p[1]} r={vertexRadii[index]}/>
      <circle className="diagram-cp-vertex-mark" cx={p[0]} cy={p[1]} r={2.15*markerUnits} pointerEvents="none"/>
    </g>;})}
    {visibleLabels.length>0&&<g className="diagram-cp-main-labels" pointerEvents="none" fontSize={12*units} strokeWidth={3*units} textAnchor="middle">{visibleLabels.map(label=>{
      const [x,y]=project(label.point);return <text key={label.text} x={x} y={y} dominantBaseline="central">{label.text}</text>;
    })}</g>}
    <DiagnosticMarks doc={doc} marks={diagnosticHighlights} project={project} units={units}/>{junctions&&<JunctionMarks issues={junctions} units={units} project={project}/>}
    </g>
  </svg>;
  return <>{expanded?<div className="diagram-cp-viewport">{board}</div>:board}{localHover&&!disabled&&doc.segments.length>=800&&<DenseCPHover key={JSON.stringify([cameraKey,expanded])} svg={svg} doc={doc}/>} {tutorialScope&&!disabled&&<TutorialCPPicker key={JSON.stringify([tutorialScope.documentRef,tutorialScope.businessStepId,tutorialScope.branchId,tutorialScope.stateId,tutorialScope.phase,tutorialScope.viewportId])} scope={tutorialScope} doc={doc} svg={svg} project={project} scale={scale} selection={!scopePicking&&!pickSinkCrease} policy={!scopePicking&&!pickSinkCrease} focusView={expanded?focusView:undefined} startPan={beginPan}/>}{expanded&&!dragToPan&&<div className="diagram-cp-zoom" role="group" aria-label="对照 CP 缩放"><span>滚轮缩放 · 中键平移</span><button type="button" aria-label="缩小对照 CP" onClick={()=>zoom(1.25)}>−</button><button type="button" onClick={()=>setCamera({x:0,y:0,size:256})}>适配 CP</button><button type="button" aria-label="放大对照 CP" onClick={()=>zoom(.8)}>＋</button><output>{Math.round(256/camera.size*100)}%</output></div>}</>;
}
