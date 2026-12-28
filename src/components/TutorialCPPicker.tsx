import {createContext,useContext,useLayoutEffect,useMemo,useRef,useState,type PointerEvent,type ReactNode,type RefObject} from 'react';
import './TutorialTargets.css';
import {captureGesture} from '../ui/gestures';
import {drawRegion,previewRegion,regionPoints,regionPrompt,type DrawnRegion} from '../tutorial/targets/regionDraft';
import {PickGrip} from './tutorialAuthor/PickGrip';
import {usePanelPosition} from '../ui/usePanelPosition';
import {playbackAt,type PlaybackSurface} from '../tutorial/localPlayback';
import {useAuthorSurface} from './tutorialAuthor/surfaces';
import {PracticeContext} from './tutorialAuthor/PracticeContext';
import TutorialPlayback from './TutorialPlayback';
import {createPortal} from 'react-dom';
import type {Doc,Point} from '../core/types';
import {editGeometryTargets} from '../tutorial/targets/edit';
import type {SnapPoint} from '../app/snapPoints';
import {geometryAdapter,resolveTargetTree} from '../tutorial/targets/adapter';
import type {TargetRef} from '../tutorial/contracts';
import {candidate,cpTargets,reference,sameScope,type Candidate,type CPScope,type GeometryTargetIndex,type PickFilter} from '../tutorial/targets/cp';
import {customGeometry,displayOutlines,type Affine} from '../tutorial/targets/shapes';

type Saved={name:string;ref:TargetRef};
const Library=createContext<ReturnType<typeof useLibrary>|null>(null);
function useLibrary(){return useState<Saved[]>([]);}
export function TutorialTargetLibrary({children}:{children:ReactNode}){
  const library=useLibrary();
  return <Library.Provider value={library}>{children}</Library.Provider>;
}
export const shapePath=(rings:Point[][])=>rings.map(r=>r.map((p,i)=>(i?'L':'M')+p.join(' ')).join(' ')+(r.length>2?'Z':'')).join(' ');
function outline(shape:Point[][],key:string,over=false){
  const color=over?'#a05b00':'#007584';
  return <g key={key} pointerEvents="none">{(over||shape.some(r=>r.length>1))&&<path d={shapePath(shape.filter(r=>r.length>1))} fillRule="evenodd" fill={over?'#f09c29':'#00899b'} fillOpacity=".25" stroke={color} strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
    {shape.filter(r=>r.length===1).map((r,i)=><path key={i} d={'M'+r[0].join(' ')+'l0 0'} fill="none" stroke={color} strokeWidth="10" strokeLinecap="round" vectorEffect="non-scaling-stroke"/>)}</g>;
}
// While picking in a dense CP, repaint only the transparent feedback layer.
export function DenseFeedback({svg,group,children,business=false}:{svg:SVGSVGElement;group:RefObject<SVGGraphicsElement|null>;children:ReactNode;business?:boolean}){
  const plane=useRef<SVGSVGElement>(null),content=useRef<SVGGElement>(null);
  useLayoutEffect(()=>{
    const win=svg.ownerDocument.defaultView!;
    const place=()=>{const box=svg.getBoundingClientRect(),m=group.current?.getScreenCTM();if(!plane.current||!content.current||!m)return;
      Object.assign(plane.current.style,{left:box.x+'px',top:box.y+'px',width:box.width+'px',height:box.height+'px'});
      content.current.setAttribute('transform',`matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e-box.x} ${m.f-box.y})`);};
    place();const size=new ResizeObserver(place),matrix=new MutationObserver(place);size.observe(svg);matrix.observe(svg,{attributes:true,attributeFilter:['viewBox']});
    win.addEventListener('scroll',place,true);win.addEventListener('resize',place);
    return ()=>{size.disconnect();matrix.disconnect();win.removeEventListener('scroll',place,true);win.removeEventListener('resize',place);};
  },[svg,group]);
  return createPortal(<svg aria-hidden="true" data-tutorial-cp-feedback={business?undefined:''} data-cp-hover-feedback={business?'':undefined} ref={plane} style={{position:'fixed',pointerEvents:'none',contain:'strict',overflow:'hidden',willChange:'transform',zIndex:1101}}><g ref={content}>{children}</g></svg>,svg.ownerDocument.body);
}
type Props=Pick<PlaybackSurface,'strokeStart'|'strokeCursor'>&{drawing?:PlaybackSurface['drawing'];modelScene?:RefObject<SVGGElement|null>;modelIndex?:()=>GeometryTargetIndex;focusView?:PlaybackSurface['focusView'];policy?:boolean;selection?:boolean;editPoints?:readonly SnapPoint[];windowId?:string;doc:Doc;scope:CPScope;svg:RefObject<SVGSVGElement|null>;project:(p:Point)=>Point;scale:number;startPan?:(e:PointerEvent<SVGRectElement>)=>void};
export default function TutorialCPPicker({drawing,strokeStart,strokeCursor,modelScene,modelIndex,doc,scope,svg,project,scale,startPan,editPoints,windowId,focusView,policy,selection:canSelect}:Props){
  const edit=scope.workspaceId==='edit';
  const local=useLibrary(),[saved,setSaved]=useContext(Library)??local;
  const [open,setOpen]=useState(false),[filter,setFilter]=useState<PickFilter>(modelIndex?'material-face':edit?'auto':'cp-region'),[grain,setGrain]=useState(edit?'source':'atomic');
  const [selection,setSelection]=useState<Candidate[]>([]),[hover,setHover]=useState<Candidate[]>([]),[cursor,setCursor]=useState(0);
  const practice=useContext(PracticeContext);
  const [playing,setPlaying]=useState(false);
  const [pinned,setPinned]=useState<Candidate[]>([]);
  const [name,setName]=useState(''),[rebind,setRebind]=useState(''),[preview,setPreview]=useState('');
  const [display,setDisplay]=useState('pieces'),[shape,setShape]=useState('rectangle'),[coords,setCoords]=useState('[]'),[closed,setClosed]=useState(false);
  const history=useRef<Candidate[][]>([]),group=useRef<SVGGElement>(null),entry=useRef<HTMLButtonElement>(null);
  const drag=useRef<{id:number;client:Point;from:Point}|null>(null),[frame,setFrame]=useState<Point[][]>([]);
  const panel=useRef<HTMLDivElement>(null);
  const [kinds,setKinds]=useState<readonly string[]>();
  const guidePoint=kinds?.includes('guide-point');
  const author=useAuthorSurface({workspaceId:scope.workspaceId??'diagram',documentRef:scope.documentRef,viewportId:scope.viewportId},JSON.stringify([scope.stateId,scope.branchId,scope.businessStepId,scope.phase]),scope.revision,()=>getSurface(),allowed=>{
      setKinds(allowed);
      if(allowed?.includes('guide-point')){setShape('guide-point');setFilter('region');}
      else {
        if(shape==='guide-point')setShape('rectangle');
        if(allowed&&!allowed.includes(filter)){setFilter((allowed.find(k=>modelIndex?['material-face','point','edge','region'].includes(k):edit?['point','edge','region'].includes(k):['point','edge','material-face','cp-region','region'].includes(k))??'auto') as PickFilter);}
      }
    setPinned([]);setSelection([]);setHover([]);setName('');setRebind('');setPreview('');setCursor(0);setFrame([]);setCoords('[]');setClosed(false);drag.current=null;setOpen(true);history.current=[];
  },()=>reset());
  const origin=project([0,0]);
  const needsGeometry=!!(open||preview||playing||author.active);
  const getIndex=()=>modelIndex?modelIndex():editPoints?editGeometryTargets(doc,editPoints):cpTargets(doc,scope.revision);
  const result=useMemo(()=>{
    if(!needsGeometry)return {};
    try{return {index:getIndex()};}catch(error){return {error:String(error)};}
  },[doc,editPoints,scope.revision,needsGeometry,modelIndex]);
  const index=result.index, localSaved=saved.filter(row=>sameScope(row.ref,scope));
  const active=localSaved.find(row=>row.ref.id===preview);
  const owner=svg.current?.ownerDocument.defaultView??window;
  const ownerId=windowId??new URLSearchParams(owner?.location.search).get('cpPreview')??owner?.desktop?.documentId??'main';
  function viewportOutline():Point[][]{
    const node=svg.current,matrix=modelScene?.current?.getScreenCTM();
    if(!node||!matrix)throw Error('主图画布尚未就绪');
    const {left,top,right,bottom}=node.getBoundingClientRect(),inverse=matrix.inverse();
    return [[[left,top],[right,top],[right,bottom],[left,bottom]].map(([x,y]):Point=>{
      const p=new DOMPoint(x,y).matrixTransform(inverse);return [p.x,p.y];
    })];
  }
  const adapter=geometryAdapter(scope,ownerId,()=>{
    const node=svg.current;if(!node?.isConnected||!node.getClientRects().length||!node.checkVisibility({checkVisibilityCSS:true}))return;
    const m=(modelScene?modelScene.current:node)?.getScreenCTM();if(!m)return;
    return [m.a*scale,m.b*scale,m.c*scale,m.d*scale,m.a*origin[0]+m.c*origin[1]+m.e,m.b*origin[0]+m.d*origin[1]+m.f];
  },()=>{if(result.error)throw Error(result.error);return index??getIndex();},modelScene?viewportOutline:undefined);
  useLayoutEffect(()=>{if(modelScene&&svg.current)playbackAt(svg.current)?.invalidate();},[modelIndex,modelScene,svg]);
  useLayoutEffect(()=>{
    const scene=modelScene?.current,node=svg.current;
    if(!scene||!node)return;
    const observer=new MutationObserver(()=>playbackAt(node)?.invalidate());
    observer.observe(scene,{attributes:true,attributeFilter:['transform']});
    return ()=>observer.disconnect();
  },[modelScene,svg]);
  const getSurface=()=>svg.current?{adapter,node:svg.current,drawing,strokeStart,strokeCursor,focusView,policy,selection:canSelect??edit}:undefined;
  // A batched pointer update may commit after the overlay's animation frame.
  // Notify its visual subscribers once the canvas has published the new snap.
  useLayoutEffect(()=>{
    if(strokeStart||drawing)playbackAt(svg.current)?.strokeRendered();
  });
  const resolution=active&&resolveTargetTree(adapter,active.ref,new Map(localSaved.map(row=>[row.ref.id,row.ref])));
  const candidates=pinned.length?pinned:hover;
  const current=candidates[cursor%Math.max(1,candidates.length)];
  const drawn=useMemo(()=>({points:regionPoints(coords),closed}),[coords,closed]);
  function applyRegion(next:DrawnRegion){setCoords(JSON.stringify(next.points));setClosed(next.closed);}
  function undoPick(){
    if(filter==='region'){
      applyRegion({points:closed?drawn.points:drawn.points.slice(0,-1),closed:false});
    }else if(history.current.length){
      setSelection(history.current.pop()!);setPinned([]);
    }
    setFrame([]);group.current?.focus({preventScroll:true});
  }
  const draft=useMemo(()=>{
    if(filter!=='region'||!open)return {};
    try{if(modelScene&&shape==='viewport')return {cell:candidate('region',{shape},viewportOutline(),'')};
      const loc={shape,points:JSON.parse(coords),closed:shape==='polygon'?closed:true};
      return {cell:candidate('region',loc,customGeometry(loc),'')};
    }catch(error){return {error:error instanceof SyntaxError?'坐标应为 [[x,y],…]':(regionPrompt(shape,drawn)||(error instanceof Error?error.message:String(error)))};}
  },[coords,shape,closed,filter,open,modelScene]);
  const selected=filter==='region'?(draft.cell?[draft.cell]:[]):selection;
  const merged=useMemo(()=>display==='merged'?displayOutlines(selection,true):null,[display,selection]);
  const reset=()=>{setKinds(undefined);author.cancel();setOpen(false);setPinned([]);setHover([]);setSelection([]);setCursor(0);setName('');setRebind('');setFrame([]);setCoords('[]');setClosed(false);drag.current=null;history.current=[];entry.current?.focus();};
  const lastRevision=useRef(scope.revision);
  useLayoutEffect(()=>{
    if(lastRevision.current===scope.revision)return;
    lastRevision.current=scope.revision;
    if(open)reset();
  },[scope.revision,open]);
  const change=(next:Candidate[])=>{history.current.push(selection);setSelection(next);};
  const confirm=()=>{
    if(!selected.length)return;
    const replace=localSaved.find(row=>row.ref.id===rebind)?.ref;
    const isCollection=selected.length>1||replace?.kind==='collection';
    const rows=selected.map((c,i)=>({name:(guidePoint?'鼠标路径点':name.trim()||c.kind)+(isCollection?' '+(i+1):''),ref:reference(c,scope,isCollection?undefined:rebind||undefined)}));
    const groupRef=isCollection?{...reference(candidate('collection',{display},[],''),scope,rebind||undefined),members:rows.map(r=>r.ref.id)}:undefined;
    if(author.commit([...rows,...groupRef?[{name:name.trim()||'目标集合',ref:groupRef}]:[]],groupRef?.id??rows[0].ref.id)){reset();return;}
    setSaved(old=>[...old.filter(row=>row.ref.id!==rebind),...rows,...groupRef?[{name:name.trim()||'目标集合',ref:groupRef}]:[]]);
    setPreview(groupRef?.id??rows[0].ref.id);reset();
  };
  const locate=(event:{clientX:number;clientY:number})=>{
    const m=group.current?.getScreenCTM();if(!m||!(m.a*m.d-m.b*m.c))return;
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(m.inverse());
    return {p:[p.x,p.y] as Point,m:[m.a,m.b,m.c,m.d,m.e,m.f] as Affine};
  };
  function finish(e:PointerEvent<SVGRectElement>){
    if(drag.current?.id!==e.pointerId)return;
    const start=drag.current,at=locate(e);drag.current=null;setFrame([]);
    if(!start||!at||e.button!==0)return;
    if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
    if(filter==='region'){
      if(shape==='viewport')return;
      const moved=Math.hypot(e.clientX-start.client[0],e.clientY-start.client[1])>5;
      applyRegion(drawRegion(shape,drawn,start.from,at.p,moved,at.m));return;
    }
    if(!index)return;
    const box=Math.hypot(e.clientX-start.client[0],e.clientY-start.client[1])>5;
    const hits=box?index.enclosed(start.from,at.p,filter,grain):index.pick(at.p,filter,at.m,6,grain);
    const same=hits.length===candidates.length&&hits.every((v,i)=>v===candidates[i]);
    const chosen=box?hits:hits.length?[hits[same?cursor%hits.length:0]]:[];
    setPinned(!box&&hits.length>1?hits:[]);if(!same)setCursor(0);
    if(!chosen.length)return;
    const keys=new Set(chosen.map(c=>c.identity));
    change(e.shiftKey?[...selection.filter(c=>!keys.has(c.identity)),...chosen.filter(c=>!selection.some(r=>r.identity===c.identity))]:chosen);
  }
  const feedback=<>{active&&resolution?.status==='resolved'&&((resolution.geometry.outlines as Point[][][]|undefined)??[resolution.geometry.rings as Point[][]]).map((r,i)=>outline(r,'saved'+i))}
      {filter==='region'?draft.cell?outline(draft.cell.rings,'draft'):drawn.points.length>0&&<g data-region-draft="" pointerEvents="none">
        {shape==='polygon'&&<polyline points={drawn.points.map(p=>p.join(',')).join(' ')} fill="none" stroke="#007584" strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
        {outline(drawn.points.map(p=>[p]),'vertices')}
      </g>:merged?merged.map((r,i)=>outline(r,'merged'+i)):selection.map(c=>outline(c.rings,c.identity))}
      {(current||open&&!modelScene&&doc.segments.length>=800)&&outline(current?.rings??[],'hover',true)}{frame.length>0&&outline(frame,'frame',true)}</>;
  const separate=open&&!modelScene&&doc.segments.length>=800&&svg.current;
  const floating=!!(open&&svg.current&&(author.external()||separate));
  const position=usePanelPosition(panel,floating);
  const tools=<div ref={panel} style={floating?position.style:undefined}
    className={'tutorial-target-tools'+(floating?' tutorial-dense-pick-panel':'')}
    data-tutorial-author-input={open||undefined} onKeyDown={e=>{
      if(!open)return;
      e.stopPropagation();
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'&&!(e.target as Element).closest('input,textarea')){
        e.preventDefault();undoPick();
      }else if(e.key==='Escape'){e.preventDefault();reset();}
      else if(e.key==='ArrowRight'&&e.target===group.current){e.preventDefault();setCursor(n=>n+1);}
    }}>
    {!practice&&author.diagnostics&&<><button type="button" disabled={playing||author.active&&!open} ref={entry} aria-expanded={open} onClick={()=>{if(open)reset();else{setOpen(true);setPreview('');}}}>{edit?'选取教学点线':'教学目标选取'}</button>
    <TutorialPlayback disabled={open||author.active} targets={localSaved.map(row=>row.ref)} surface={getSurface} onOpen={value=>{setPlaying(value);if(value)setPreview('');}}/></>}
    {open&&guidePoint&&<div role="group" aria-label="教学目标选取">
      {floating&&<PickGrip position={position}/>}
      <span role="status">{draft.cell?'单击或拖动可调整路径点':'在画布上单击或拖动，松手定位'}</span>
      <button disabled={!draft.cell} onClick={confirm}>确认路径点</button>
      <button onClick={reset}>取消</button>
    </div>}
    {open&&!guidePoint&&<div role="group" aria-label="教学目标选取">
      {floating&&<PickGrip position={position}/>}
      <select aria-label="目标类型" value={filter} onChange={e=>{
        setFilter(e.target.value as PickFilter);setPinned([]);setHover([]);setCursor(0);setSelection([]);
        setCoords('[]');setClosed(false);setFrame([]);history.current=[];
      }}>
        {!edit&&<>{!modelScene&&<option disabled={!!kinds&&!kinds.includes('cp-region')} value="cp-region">视觉封闭区域</option>}<option disabled={!!kinds&&!kinds.includes('material-face')} value="material-face">物理材料面</option></>}<option disabled={!!kinds} value="auto">自动</option><option disabled={!!kinds&&!kinds.includes('point')} value="point">顶点</option><option disabled={!!kinds&&!kinds.includes('edge')} value="edge">折痕或边</option><option disabled={!!kinds&&!kinds.includes('region')} value="region">自定义区域</option>
      </select>
      {!edit&&!modelScene&&(filter==='auto'||filter==='edge')&&<select aria-label="折痕粒度" value={grain} onChange={e=>setGrain(e.target.value)}><option value="atomic">分割子边</option><option value="source">原始折痕</option></select>}
      {filter==='region'&&<fieldset><legend>自定义区域</legend>
        <select aria-label="区域形状" value={shape} onChange={e=>{setShape(e.target.value);setCoords('[]');setClosed(false);}}><option value="rectangle">矩形</option><option value="circle">圆</option><option value="polygon">多边形</option>{modelScene&&<option value="viewport">整个主图画布</option>}</select>
        {shape!=='viewport'&&<details><summary>精确坐标</summary><label>模型坐标（毫米）<input aria-label="模型坐标" value={coords} onChange={e=>setCoords(e.target.value)}/></label></details>}
        {shape==='polygon'&&<label><input type="checkbox" checked={closed} onChange={e=>setClosed(e.target.checked)}/>闭合多边形</label>}
      </fieldset>}
      {selection.length>1&&<select aria-label="集合显示" value={display} onChange={e=>setDisplay(e.target.value)}><option value="pieces">分片显示</option><option value="merged">合并外轮廓</option></select>}
      <input aria-label="目标名称" placeholder="目标名称" value={name} onChange={e=>setName(e.target.value)}/>
      <span role="status">{draft.error||result.error||('已选 '+selected.length+' 项')}</span>
      {filter!=='region'&&candidates.length>1&&<span className="tutorial-candidate-actions">
        <button onClick={()=>{setPinned(candidates);setCursor(n=>n+1);}}>切换候选 {cursor%candidates.length+1}/{candidates.length}</button>
        <button onClick={e=>change(e.shiftKey?[...selection.filter(c=>c.identity!==current.identity),current]:[current])}>选取当前候选</button>
      </span>}
      <button disabled={filter==='region'?!drawn.points.length:!history.current.length} onClick={undoPick}>撤销选取</button>
      <button disabled={filter==='region'?!drawn.points.length:!selected.length} onClick={()=>{if(filter==='region'){setCoords('[]');setClosed(false);}else change([]);setPinned([]);setFrame([]);group.current?.focus({preventScroll:true});}}>清空</button>
      <button disabled={!selected.length||!!rebind&&localSaved.find(r=>r.ref.id===rebind)?.ref.kind!=='collection'&&selected.length>1} onClick={confirm}>{rebind?'确认重绑':'确认目标'}</button>
      <button onClick={reset}>取消</button>
    </div>}
    {!playing&&localSaved.length>0&&<details><summary>已绑定目标（{localSaved.length}）</summary>{localSaved.map(row=><div key={row.ref.id}>
      <button onClick={()=>{reset();setPreview(preview===row.ref.id?'':row.ref.id);}}>{row.name}</button>
      <button onClick={()=>{reset();setOpen(true);setFilter(row.ref.kind==='collection'?(edit?'auto':'cp-region'):row.ref.kind as PickFilter);setName(row.name);setRebind(row.ref.id);setPreview('');
        if(row.ref.kind==='region'){setShape(String(row.ref.locator.shape));setCoords(JSON.stringify(row.ref.locator.points??[]));setClosed(row.ref.locator.closed===true);}
      }}>重新绑定</button>
      <code>{row.ref.kind} · {scope.phase} · {scope.viewportId}</code>
    </div>)}</details>}
    {active&&<details><summary>{resolution?.status==='resolved'?'已解析':resolution?.reason}</summary><pre>{JSON.stringify(active.ref,null,2)}</pre></details>}
    {(open||active)&&svg.current&&createPortal(<g ref={group} transform={`translate(${origin[0]} ${origin[1]}) scale(${scale})`} data-tutorial-author-input={open||undefined} data-tutorial-cp={scope.phase} tabIndex={open?0:undefined}>
      {!separate&&feedback}
      {open&&<rect data-target-input="true" data-gesture="precise" x="-10000000" y="-10000000" width="20000000" height="20000000" fill="transparent"
        onPointerDown={e=>{
          if(e.button===1){startPan?.(e);return;}
          if(e.button!==0||!e.isPrimary||drag.current)return;
          const at=locate(e);if(!at)return;
          e.stopPropagation();group.current?.focus({preventScroll:true});
          drag.current={id:e.pointerId,client:[e.clientX,e.clientY],from:at.p};
          captureGesture(e,'precise',()=>{drag.current=null;setFrame([]);});
        }}
        onPointerMove={e=>{const at=locate(e);if(!at)return;
          if(filter==='region'){
            if(shape==='viewport'||drag.current?.id!==e.pointerId)return;
            const start=drag.current,moved=Math.hypot(e.clientX-start.client[0],e.clientY-start.client[1])>5;
            setFrame(previewRegion(shape,drawRegion(shape,drawn,start.from,at.p,moved,at.m)));return;
          }
          if(drag.current&&drag.current.id!==e.pointerId)return;
          if(drag.current){const [x,y]=drag.current.from,[r,b]=at.p;setFrame([[[x,y],[r,y],[r,b],[x,b]]]);return;}
          const next=index?.pick(at.p,filter,at.m,6,grain)??[];
          if(next.length!==hover.length||next.some((c,i)=>c!==hover[i])){if(!pinned.length)setCursor(0);setHover(next);}}}
        onPointerLeave={()=>{if(!drag.current&&!pinned.length)setHover([]);}} onPointerUp={finish} onPointerCancel={()=>{drag.current=null;setFrame([]);}} onClick={e=>e.stopPropagation()}/>}
    </g>,modelScene?.current??svg.current)}
    {separate&&<DenseFeedback svg={separate} group={group}>{feedback}</DenseFeedback>}
  </div>;
  return floating&&svg.current?createPortal(tools,svg.current.ownerDocument.body):tools;
}
