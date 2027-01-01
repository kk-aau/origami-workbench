import {useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {sameIndexedMesh,type CoMesh,type CoSelection,type CoTree,type CoVec3} from '../../app/corigami/protocol';
import {faceSelection,markedRegions} from '../../app/corigami/paper';
import {shapingTools} from '../../app/corigami/recipe';
import {
  formRotation,formTriangles,initialFormCamera,pickForm,projectForm,shadeForm,zoomForm,
  adjustFormBend,formBendTarget,formBounds,fitFormPreview,formPreviewRegions,type FormBend,type FormBounds,type FormCamera,
} from '../../app/corigami/formRender';
import {captureGesture,hasGesture} from '../../ui/gestures';
import {Icon} from '../Fields';
import './Form.css';

type BendPreview=FormBend&{target:string};
interface Props {
  mesh:CoMesh; selection:CoSelection; tree:CoTree; disabled:boolean;
  previewMesh?:CoMesh;
  onSelect:(selection:CoSelection)=>void;
  onBend?:(target:string,angle:number,at:number)=>void;
  onBendPreview?:(value:BendPreview|null)=>void;
}
interface Drag {
  id:number; x:number; y:number; camera:FormCamera;
  pan:boolean; moved:boolean; pickable:boolean; finish:()=>void;
  bend?:{target:string;start:FormBend};
}
interface Framing {
  result:CoMesh;
  bounds:FormBounds;
  view:string;
}

function BendGauge({draft}:{draft:FormBend}){
  const {angle,at}=draft;
  return <div className="co-form-gauge" role="status">
    <span>↔ 转角 <b>{angle>0?'+':''}{angle}°</b>
      <i><em style={{left:(angle+179)/358*100+'%'}}/></i></span>
    <span>↕ 折点 <b>{Math.round(at*100)}%</b>
      <i><em style={{left:at*100+'%'}}/></i></span>
    <span>横拖转角，竖拖折点 · 松开或 Enter 计算 · Esc 取消</span>
  </div>;
}

function Compass({camera}:{camera:FormCamera}){
  const rotate=formRotation(camera);
  const axes:CoVec3[]=[[1,0,0],[0,1,0],[0,0,1]];
  return <svg className="co-form-compass" aria-hidden="true" viewBox="-30 -30 60 60">
    {axes.map((v,i)=>({p:rotate(v),label:'XYZ'[i]})).sort((a,b)=>a.p[2]-b.p[2]).map(({p:[x,y,z],label})=>
      <g key={label} data-axis={label} opacity={z<0?.65:1}>
        <line x2={x*16} y2={y*16} stroke="currentColor" strokeWidth="1.5"/>
        <text x={x*21} y={y*21} textAnchor="middle" dy=".35em" fill="currentColor">{label}</text>
      </g>)}
  </svg>;
}

const keys='方向键旋转，Shift 加方向键平移，加减键缩放，Home 复位，PageUp 和 PageDown 选面，Esc 清除选择';
const previewKeys='试算预览，方向键旋转，Shift 加方向键平移，加减键缩放，Home 复位';
const bendKeys='左右键调整转角，上下键调整折点，Enter 计算，Esc 取消';
const names={flap:'纸瓣',river:'河道',reserved:'预留区'};

export default function Form({mesh,previewMesh,selection,onSelect,tree,disabled,onBend,onBendPreview}:Props){
  const canvas=useRef<HTMLCanvasElement>(null),drag=useRef<Drag|null>(null);
  const requested=useRef<{value:BendPreview;send:NonNullable<Props['onBendPreview']>}|null>(null);
  const [size,setSize]=useState({w:0,h:0}),[camera,setCamera]=useState(initialFormCamera);
  const [moving,setMoving]=useState(false),[hover,setHover]=useState<number>();
  const [isolated,isolate]=useState(false);
  const [framing,setFraming]=useState<Framing>();
  const [trial,setTrial]=useState<(Framing&{source:CoMesh})>();
  const [draft,setDraft]=useState<FormBend|null>(null);
  const selectedTarget=useMemo(()=>formBendTarget(mesh,tree,selection),[mesh,tree,selection]);
  const target=onBend?selectedTarget:undefined;
  const triangles=useMemo(()=>formTriangles(mesh),[mesh]);
  const regions=useMemo(()=>markedRegions(mesh,tree,selection),[mesh,tree,selection]);
  const focused=useMemo(()=>selection.face!=null
    ?triangles.filter(t=>t.face===selection.face)
    :regions.size?triangles.filter(t=>regions.has(mesh.faceRegions[t.face]??-1)):[],
    [triangles,selection.face,regions,mesh]);
  const visible=isolated&&focused.length?focused:triangles;
  const previewing=!!previewMesh;
  const previewRegions=useMemo(()=>previewMesh&&formPreviewRegions(mesh,previewMesh,tree,selection),
    [mesh,previewMesh,tree,selection]);
  const previewTriangles=useMemo(()=>previewMesh&&formTriangles(previewMesh),[previewMesh]);
  const displayed=useMemo(()=>{
    if(!previewTriangles||!previewMesh||!previewRegions)return visible;
    if(!isolated||!previewRegions.size)return previewTriangles;
    const subset=previewTriangles.filter(t=>previewRegions.has(previewMesh.faceRegions[t.face]??-1));
    return subset.length?subset:previewTriangles;
  },[visible,previewTriangles,previewMesh,previewRegions,isolated]);
  // Keep the current fit through slider reversals and accepted snapshots.
  // A different orientation or isolated material needs its own bounds.
  const view=JSON.stringify([camera.yaw,camera.pitch,isolated?
    [selection.node,selection.stick,selection.region,selection.face]:null]);
  const anchor=framing?.result===mesh&&framing.view===view?framing.bounds:undefined;
  const previous=previewing&&trial?.source===mesh&&trial.view===view?trial.bounds:anchor;
  const bounds=useMemo(()=>{
    if(!previewing&&!anchor)return;
    const rotate=formRotation(camera);
    const reference=previous??formBounds(mesh.xyz.map(rotate),visible);
    const content=formBounds((previewMesh??mesh).xyz.map(rotate),displayed);
    return fitFormPreview(reference,content,camera,size.w,size.h);
  },[previewing,previewMesh,mesh,visible,displayed,camera,anchor,previous,size]);
  useLayoutEffect(()=>{
    if(previewMesh&&bounds){
      if(trial?.result!==previewMesh||trial.bounds!==bounds||trial.view!==view||trial.source!==mesh)
        setTrial({source:mesh,result:previewMesh,bounds,view});
      return;
    }
    if(trial){
      if(trial.view===view&&sameIndexedMesh(trial.result,mesh))setFraming({result:mesh,bounds:trial.bounds,view});
      setTrial(undefined);
    }else if(!anchor)setFraming(undefined);
    else if(bounds&&bounds!==anchor)setFraming({result:mesh,bounds,view});
  },[previewMesh,mesh,view,bounds,anchor,trial]);
  useLayoutEffect(()=>{if(!focused.length)isolate(false);},[focused]);
  useLayoutEffect(()=>{
    setHover(undefined);
    if(previewing&&drag.current)drag.current.pickable=false;
  },[previewing]);
  useLayoutEffect(()=>{
    const el=canvas.current!;
    const observer=new ResizeObserver(([{contentRect:r}])=>{
      setSize({w:r.width,h:r.height});
      if(!r.width||!r.height)exitBend();
    });
    observer.observe(el);
    function zoom(event:WheelEvent){
      event.preventDefault();
      if(drag.current&&!drag.current.bend)return;
      const r=el.getBoundingClientRect(),delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?r.height:1);
      setHover(undefined);
      setCamera(c=>zoomForm(c,Math.exp(-.0017*delta),event.clientX-r.left-r.width/2,event.clientY-r.top-r.height/2));
    }
    el.addEventListener('wheel',zoom,{passive:false});
    const win=el.ownerDocument.defaultView;
    // Active pointer gestures already roll back through captureGesture.
    const blur=()=>{if(!drag.current)exitBend();};
    win?.addEventListener('blur',blur);
    return ()=>{
      observer.disconnect();el.removeEventListener('wheel',zoom);win?.removeEventListener('blur',blur);
      drag.current?.finish();drag.current=null;cancelPreview();
    };
  },[]);
  useLayoutEffect(()=>{
    setHover(undefined);exitBend();
  },[mesh,disabled,target,selection.node,selection.stick,selection.region,selection.face,selection.edge]);

  // Only clear a preview started here. The side panel can own a separate
  // preview even when the 3D pane is hidden, blurred or unmounted.
  function cancelPreview(){
    const active=requested.current;
    requested.current=null;
    active?.send(null);
  }
  function changeDraft(key:string,value:FormBend){
    setDraft(value);
    if(!onBendPreview){cancelPreview();return;}
    const last=requested.current?.value;
    if(last?.target===key&&last.angle===value.angle&&last.at===value.at)return;
    const next={target:key,...value};
    requested.current={value:next,send:onBendPreview};
    onBendPreview(next);
  }
  function commitBend(key:string,{angle,at}:FormBend){
    if(!onBend||disabled||!angle||key!==target){exitBend();return;}
    // Keep the solved result in the parent until it validates this operation.
    requested.current=null;
    setDraft(null);onBend(key,angle,at);
  }
  function exitBend(){
    const d=drag.current,el=canvas.current;
    drag.current=null;
    d?.finish();
    if(d&&el?.hasPointerCapture(d.id))el.releasePointerCapture(d.id);
    setMoving(false);setDraft(null);cancelPreview();
  }
  function fit(reset:boolean){
    setFraming(undefined);setTrial(undefined);
    setCamera(c=>reset?initialFormCamera:{...c,x:0,y:0,zoom:1});
  }

  // Supersample still frames. Dragging reduces only the display resolution.
  const frame=useMemo(()=>{
    if(!size.w||!size.h)return null;
    const ratio=Math.min(moving?1:2,Math.sqrt((moving?1_000_000:3_000_000)/(size.w*size.h)));
    return projectForm(previewMesh??mesh,displayed,camera,Math.max(1,Math.round(size.w*ratio)),Math.max(1,Math.round(size.h*ratio)),ratio,bounds);
  },[size,moving,mesh,previewMesh,displayed,camera,bounds]);
  useLayoutEffect(()=>{
    const el=canvas.current!,ctx=el.getContext('2d');
    if(!frame||!ctx)return;
    if(el.width!==frame.width)el.width=frame.width;
    if(el.height!==frame.height)el.height=frame.height;
    const image=ctx.createImageData(frame.width,frame.height);
    if(previewMesh&&previewRegions)shadeForm(frame,image.data,previewMesh,{},previewRegions);
    else shadeForm(frame,image.data,mesh,selection,regions,hover);
    ctx.putImageData(image,0,0);
  },[frame,mesh,selection,regions,hover,previewMesh,previewRegions]);

  function pick(e:PointerEvent<HTMLCanvasElement>){
    if(!frame||previewing)return;
    const rect=e.currentTarget.getBoundingClientRect();
    return pickForm(frame,(e.clientX-rect.left)*frame.width/rect.width,(e.clientY-rect.top)*frame.height/rect.height);
  }
  function press(e:PointerEvent<HTMLCanvasElement>){
    if(drag.current||e.button>1||previewing&&hasGesture(e.currentTarget.ownerDocument))return;
    e.preventDefault();
    e.currentTarget.focus({preventScroll:true});
    const pan=e.button===1||e.shiftKey;
    const bend=!pan&&!e.altKey&&draft&&target&&!disabled?{target,start:draft}:undefined;
    const finish=captureGesture(e,pan?'pan':bend?'move':'rotate',()=>{
      drag.current=null;setCamera(camera);setMoving(false);setHover(undefined);setDraft(null);cancelPreview();
    });
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,camera,pan,moved:false,pickable:!previewing&&!draft,finish,bend};
  }
  function move(e:PointerEvent<HTMLCanvasElement>){
    const d=drag.current;
    if(!d){if(!draft)setHover(pick(e));return;}
    if(d.id!==e.pointerId)return;
    const x=e.clientX-d.x,y=e.clientY-d.y,c=d.camera;
    if(!d.moved&&Math.hypot(x,y)<3)return;
    d.moved=true;
    if(d.bend){changeDraft(d.bend.target,adjustFormBend(d.bend.start,x,y));return;}
    setMoving(true);setHover(undefined);
    setCamera(d.pan?{...c,x:c.x+x,y:c.y+y}:{...c,yaw:(c.yaw-x*.5)%360,pitch:(c.pitch+y*.5)%360});
  }
  function release(e:PointerEvent<HTMLCanvasElement>){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    d.finish();drag.current=null;setMoving(false);
    if(d.bend){
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(Math.hypot(dx,dy)<3)exitBend();
      else commitBend(d.bend.target,adjustFormBend(d.bend.start,dx,dy));
      return;
    }
    if(d.pickable&&!previewing&&!d.moved&&!d.pan&&!disabled&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<3){
      const face=pick(e);
      onSelect(face==null?{}:faceSelection(mesh,tree,face));
    }
  }
  function keyDown(e:KeyboardEvent<HTMLCanvasElement>){
    if(e.ctrlKey||e.metaKey||e.altKey||drag.current)return;
    const dx=Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft');
    const dy=Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp');
    if(draft&&target&&!disabled&&(dx||dy)){
      const step=e.shiftKey?5:1;
      changeDraft(target,adjustFormBend(draft,dx*step,dy*step*2));
    }
    else if(draft&&target&&!disabled&&e.key==='Enter'){
      if(draft.angle&&!e.repeat)commitBend(target,draft);
    }
    else if(dx||dy)setCamera(c=>e.shiftKey?{...c,x:c.x+dx*18,y:c.y+dy*18}:{...c,yaw:c.yaw-dx*10,pitch:c.pitch+dy*10});
    else if(e.key==='Home'||e.key==='0')fit(true);
    else if(['+','=','-'].includes(e.key))setCamera(c=>zoomForm(c,e.key==='-'?.8:1.25));
    else if(e.key==='Escape'&&!disabled&&!previewing)onSelect({});
    else if(!disabled&&!previewing&&mesh.faces.length&&(e.key==='PageUp'||e.key==='PageDown')){
      const step=e.key==='PageDown'?1:-1,n=mesh.faces.length;
      onSelect(faceSelection(mesh,tree,((selection.face??(step>0?-1:0))+step+n)%n));
    }else return;
    setHover(undefined);e.preventDefault();e.stopPropagation();
  }

  const face=hover??selection.face;
  const region=face==null?selection.region:mesh.faceRegions[face];
  const part=region==null?undefined:mesh.regions[region];
  const caption=previewing?'试算预览':[face==null?'':'面 '+(face+1),part&&region!=null?names[part.kind]+' '+(region+1):''].filter(Boolean).join(' · ');
  const bend=shapingTools.bend;
  const bendLabel='在骨枝 '+bend.at*100+'% 处弯折';
  const focusRegion=previewing||selection.face==null;
  const focusLabel=focusRegion?'仅显示选中区域':'仅显示选中面';
  return <div className="co-form" onBlur={e=>{
    if(draft&&!e.currentTarget.contains(e.relatedTarget))exitBend();
  }} onKeyDownCapture={e=>{
    if(draft&&e.key==='Escape'){e.stopPropagation();e.preventDefault();exitBend();}
  }}>
    <div className="co-form-view">
      <canvas ref={canvas} tabIndex={0} aria-label={'三维纸面。'+(draft?bendKeys:previewing?previewKeys:keys)} role="application"
        data-bend={!!draft} data-preview={previewing}
        data-hover={hover!=null} onPointerDown={press} onPointerMove={move} onPointerUp={release}
        onPointerLeave={()=>setHover(undefined)} onKeyDown={keyDown}/>
      <Compass camera={camera}/>
      {caption&&<span className="co-form-label" aria-live="polite">{caption}</span>}
      {draft&&<BendGauge draft={draft}/>}
    </div>
    <div className="co-form-controls">
      {target&&onBend?<div role="group" aria-label="弯折">
        <button type="button" disabled={disabled||previewing&&!draft} aria-pressed={!!draft} aria-label="拖动弯折"
          title={'横拖调转角，竖拖调折点，按 Alt 拖动旋转视角。'+bendKeys}
          onClick={()=>{
            if(draft){exitBend();return;}
            setHover(undefined);setDraft({angle:0,at:bend.at});
            canvas.current?.focus({preventScroll:true});
          }}>{draft?'退出弯折':'拖动弯折'}</button>
        {[-bend.angle,bend.angle].map(angle=><button key={angle} type="button" disabled={disabled||previewing}
          title={bendLabel+' '+angle+'°'} onClick={()=>commitBend(target,{angle,at:bend.at})}>{angle>0?'+':'−'}{Math.abs(angle)}°</button>)}
      </div>:<span className="co-form-help" title={'拖动旋转，中键或 Shift 拖动平移，滚轮缩放。'+keys}>拖动旋转 · 中键平移</span>}
      <div role="group" aria-label="三维视角">
        {focused.length>0&&<button type="button" aria-pressed={isolated} aria-label={focusLabel}
          title={isolated?'显示完整纸面':focusLabel}
          disabled={previewing&&!previewRegions?.size&&!isolated} onClick={()=>{isolate(!isolated);fit(false);}}>
          {isolated?'看全部':focusRegion?'看选区':'看选面'}
        </button>}
        <button type="button" aria-label="缩小三维纸面" title="缩小" onClick={()=>setCamera(c=>zoomForm(c,.8))}>−</button>
        <button type="button" className="co-form-fit" aria-label="适配三维纸面" title="适配画布" onClick={()=>fit(false)}>{Math.round(camera.zoom*100)}%</button>
        <button type="button" aria-label="放大三维纸面" title="放大" onClick={()=>setCamera(c=>zoomForm(c,1.25))}>+</button>
        <button type="button" aria-label="复位三维视角" title="复位视角" onClick={()=>fit(true)}><Icon name="cycletype"/></button>
      </div>
    </div>
  </div>;
}
