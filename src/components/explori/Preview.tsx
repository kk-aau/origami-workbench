import {memo,useLayoutEffect,useMemo,useRef,useState,type PointerEvent} from 'react';
import {captureGesture} from '../../ui/gestures';
import {layoutTree22} from '../../app/explori/document';
import type {Candidate22,Crease22,Material22,Point22} from '../../app/explori/protocol';
import {
  bounds22,creaseLines22,fit22,frame22,paths22,pick22,segment22,square22,tileLines22,
  treeShape22,zoom22,type PreviewLine22,
} from '../../app/explori/render';
import './Preview.css';

type Mode='cp'|'tiles'|'tree'|'folded';
interface PreviewProps {
  candidate:Candidate22; creases:Crease22[]; paperWidth:number; material?:Material22;
  active:boolean; disabled:boolean; onCheck:()=>void; onReuse:()=>void;
}
const views:Record<Mode,string>={cp:'折痕图',tiles:'排布',tree:'骨架',folded:'折后'};
const strokes={M:'山折',V:'谷折',U:'未定',F:'展平',B:'纸边',tile:'分区边界',branch:'树枝'};
const order=Object.keys(strokes) as PreviewLine22['stroke'][];
const layers={solved:'层序有解','no-solution':'层序无解',unknown:'层序未确认'};
const format=(n:number)=>Number(n>0&&n<.01?n.toPrecision(2):n.toFixed(2));

function drawing(mode:Mode,candidate:Candidate22,creases:Crease22[],faces?:Point22[][]){
  const tree=mode==='tree'?treeShape22(layoutTree22(candidate.tree)):undefined;
  const lines=tree?.lines??(mode==='cp'?creaseLines22(creases):mode==='tiles'?tileLines22(candidate.tiles):[]);
  const bounds=tree?.bounds??(faces?bounds22(faces.flat()):square22);
  const polygons=faces?.map(poly=>'M'+poly.join('L')+'Z');
  return {mode,lines,nodes:tree?.nodes,paths:paths22(lines),bounds,polygons};
}

type Drawing=ReturnType<typeof drawing>;
const Artwork=memo(function Artwork({image,unit}:{image:Drawing;unit:number}){
  return <g>
    {(image.mode==='cp'||image.mode==='tiles')&&<rect width="1" height="1" className="ex22-sheet"/>}
    {order.map(key=>image.paths.has(key)&&<path key={key} data-stroke={key} d={image.paths.get(key)}/>)}
    {image.nodes?.map(n=><circle key={n.id} cx={n.x} cy={n.y} r={unit*(n.degree===1?4.4:3.4)} data-leaf={n.degree===1}/>)}
    {image.polygons&&<g className="ex22-faces">
      <g opacity=".63">{image.polygons.map((d,i)=><path key={i} d={d}/>)}</g>
      <path d={image.polygons.join('')} fill="none" stroke="var(--accent)" strokeWidth="1.15"/>
    </g>}
  </g>;
});

export const Thumbnail=memo(function Thumbnail({candidate,mode}:{candidate:Candidate22;mode:Exclude<Mode,'folded'>}){
  const image=drawing(mode,candidate,candidate.cp);
  const {x,y,w,h}=image.bounds,span=Math.max(w,h)||1,pad=span*(mode==='tree' ? .09 : .04);
  return <svg aria-hidden="true" className="ex22-thumb" viewBox={[x-w/2-pad,y-h/2-pad,w+2*pad,h+2*pad].join(' ')}>
    <Artwork image={image} unit={span/86}/>
  </svg>;
});

function Selection({item,unit}:{item:PreviewLine22;unit:number}){
  const [x,y,u,v]=item.line,d=segment22(item.line);
  return <g className="ex22-hit">
    <path d={d} strokeWidth="7"/>
    <path d={d} data-stroke={item.stroke}/>
    <circle cx={x} cy={y} r={3.5*unit}/><circle cx={u} cy={v} r={3.5*unit}/>
  </g>;
}

function LineInfo({item,index,paperWidth,branch}:{item:PreviewLine22;index:number;paperWidth:number;branch?:number}){
  if(branch!==undefined)return <span className="ex22-readout">第 {index+1} 枝 · 枝长 {Number(branch.toPrecision(5))}</span>;
  const {line:[x,y,u,v],stroke}=item;
  const length=Math.hypot(u-x,v-y)*paperWidth;
  const angle=format((Math.atan2(v-y,u-x)*180/Math.PI+180)%180)%180;
  return <span className="ex22-readout" title="原纸横向向右为 0°，顺时针计角">
    第 {index+1} 段 · {strokes[stroke]} {stroke.length===1?stroke:''}
    {' · '+format(length)+' mm · '+angle+'°'}
  </span>;
}

export default function Preview({candidate,creases,paperWidth,material,active,disabled,onCheck,onReuse}:PreviewProps){
  const [mode,setMode]=useState<Mode>('cp');
  const [side,setSide]=useState<'front'|'back'|'projection'>('front');
  const [camera,setCamera]=useState(fit22),[edge,setEdge]=useState(-1);
  const canvas=useRef<SVGSVGElement>(null);
  const drag=useRef<{id:number;x:number;y:number;origin:typeof fit22;pan:boolean;finish:()=>void}|null>(null);
  const [size,setSize]=useState({width:0,height:0});
  const faces=mode==='folded'&&material?.geometry==='ready'?material.polygons:undefined;
  const visible=faces&&side!=='projection'&&material?.layers==='solved'?material.visible?.[side]:undefined;
  const image=useMemo(()=>drawing(mode,candidate,creases,faces),[mode,candidate,creases,faces]);
  const frame=frame22(image.bounds,size.width,size.height,camera);
  const selected=image.lines[edge];
  const missingTiles=mode==='tiles'&&!candidate.tiles.length;
  const empty=missingTiles||(mode==='folded'&&!faces?.length);
  const locked=!active||disabled;

  useLayoutEffect(()=>{
    setCamera(fit22);setEdge(-1);
  },[candidate,mode,faces]);
  useLayoutEffect(()=>{
    const el=canvas.current;
    if(!el||!active)return;
    const observer=new ResizeObserver(([{contentRect:{width,height}}])=>setSize({width,height}));
    observer.observe(el);
    function wheel(e:WheelEvent){
      e.preventDefault();e.stopPropagation();
      if(drag.current)return;
      const box=el!.getBoundingClientRect();
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?box.height:1);
      setCamera(c=>zoom22(c,Math.exp(-.0018*delta),e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2));
    }
    el.addEventListener('wheel',wheel,{passive:false});
    return ()=>{
      el.removeEventListener('wheel',wheel);observer.disconnect();
      const g=drag.current;
      if(!g)return;
      drag.current=null;g.finish();
      if(el.hasPointerCapture(g.id))el.releasePointerCapture(g.id);
    };
  },[active,candidate,mode,faces,empty]);

  function down(e:PointerEvent<SVGSVGElement>){
    if(!active||drag.current||!e.isPrimary||e.button>1)return;
    e.preventDefault();e.currentTarget.focus({preventScroll:true});
    const finish=captureGesture(e,'pan',()=>{drag.current=null;setCamera(camera);});
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,pan:e.button===1,origin:camera,finish};
  }
  function move(e:PointerEvent<SVGSVGElement>){
    const g=drag.current;
    if(!g||g.id!==e.pointerId)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    if(!g.pan&&Math.hypot(dx,dy)<4)return;
    g.pan=true;
    setCamera({...g.origin,x:g.origin.x+dx,y:g.origin.y+dy});
  }
  function up(e:PointerEvent<SVGSVGElement>){
    const g=drag.current;
    if(!g||g.id!==e.pointerId)return;
    move(e);
    drag.current=null;g.finish();
    if(g.pan)return;
    const box=e.currentTarget.getBoundingClientRect(),{x,y,scale}=frame;
    setEdge(pick22(image.lines,(e.clientX-box.left-x)/scale,(e.clientY-box.top-y)/scale,(e.pointerType==='touch'?10:6)/scale));
  }
  const zoom=(factor:number)=>setCamera(c=>zoom22(c,factor));
  const count=image.lines.length;
  return <div className="ex22-preview">
    <div className="ex22-toolbar">
      <div className="ex22-modes" role="group" aria-label="候选视图">
        {(Object.keys(views) as Mode[]).map(key=><button type="button" key={key}
          aria-pressed={mode===key} onClick={()=>{setMode(key);if(key==='folded'&&!locked&&!material)onCheck();}}>{views[key]}</button>)}
      </div>
      {!empty&&<div className="ex22-zoom">
        <button type="button" aria-label="缩小预览" disabled={camera.zoom<=.25} onClick={()=>zoom(.8)}>−</button>
        <button type="button" aria-label="适配预览" title="适配预览 (0)" onClick={()=>setCamera(fit22)}>{Math.round(camera.zoom*100)}%</button>
        <button type="button" aria-label="放大预览" disabled={camera.zoom>=64} onClick={()=>zoom(1.25)}>＋</button>
      </div>}
    </div>
    <div className="ex22-board">
      {missingTiles?<div className="ex22-wait">此候选没有排布数据</div>:empty?<div className="ex22-wait">
        <span>{material?.geometry==='invalid'?'当前折痕无法生成折后投影':'核验折痕后可查看材料面投影'}</span>
        <button type="button" disabled={locked} onClick={onCheck}>{material?'重新核验':'核验折痕'}</button>
      </div>:<svg ref={canvas} tabIndex={0} aria-label={'候选'+views[mode]+'预览'}
        onPointerDown={down} onPointerMove={move} onPointerUp={up}
        onKeyDown={e=>{
          if(!active||e.ctrlKey||e.metaKey||e.altKey||drag.current)return;
          if(e.key==='0'||e.key==='Home')setCamera(fit22);
          else if(e.key==='+'||e.key==='=')zoom(1.25);
          else if(e.key==='-')zoom(.8);
          else if(e.key==='Escape'&&selected)setEdge(-1);
          else if(e.key==='PageDown'&&count)setEdge((edge+1)%count);
          else if(e.key==='PageUp'&&count)setEdge(((selected?edge:0)-1+count)%count);
          else if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)){
            const dx=e.key==='ArrowLeft'?-24:e.key==='ArrowRight'?24:0;
            const dy=e.key==='ArrowUp'?-24:e.key==='ArrowDown'?24:0;
            setCamera(c=>({...c,x:c.x+dx,y:c.y+dy}));
          }else return;
          e.preventDefault();e.stopPropagation();
        }}>
        <title>拖动平移 · 滚轮缩放 · 0 适配{count?' · 单击或 PageUp / PageDown 选线':''}</title>
        <g transform={'translate('+frame.x+' '+frame.y+') scale('+frame.scale+')'}>
          {visible?<g className="ex22-visible" data-side={side}
            transform={side==='back'?'translate('+(2*image.bounds.x)+' 0) scale(-1 1)':undefined}>
            {visible.map(({d,face,front},i)=><path key={i} d={d} fillRule="nonzero" data-face={face} data-front={front}/>)}
          </g>:<Artwork image={image} unit={image.nodes?1/frame.scale:1}/>}
          {selected&&<Selection item={selected} unit={1/frame.scale}/>}
        </g>
      </svg>}
    </div>
    <div className="ex22-key" aria-live="polite" data-view={mode}>
      {selected?<LineInfo item={selected} index={edge} paperWidth={paperWidth} branch={mode==='tree'?candidate.tree[edge][2]:undefined}/>:<>
        {(mode==='cp'||mode==='tiles')&&<>
          {order.map(key=>image.paths.has(key)&&<span key={key}>
            <svg width="17" height="8" aria-hidden="true"><path d="M1 4H16" data-stroke={key}/></svg>
            {strokes[key]}
          </span>)}
          <span className="ex22-side">边长 {format(paperWidth)} mm</span>
        </>}
        {mode==='tree'&&<span>{image.nodes?.filter(n=>n.degree===1).length} 个末端 · {count} 条树枝</span>}
        {mode==='folded'&&material?.visible&&<div className="ex22-modes" role="group" aria-label="观察面">
          {(['front','back','projection'] as const).map(s=>
            <button type="button" key={s} onClick={()=>setSide(s)} aria-pressed={side===s}>
              {s==='front'?'正面':s==='back'?'背面':'透视'}</button>)}
        </div>}
        {mode==='folded'&&!visible&&<span>{faces?.length?faces.length+' 面投影':'几何投影'} · 未显示遮挡关系</span>}
        {!!faces?.length&&material&&<span className="ex22-side" data-warning={material.layers!=='solved'}>{layers[material.layers]}</span>}
      </>}
      {mode==='tree'&&<button type="button" disabled={locked} onClick={onReuse}>用此树继续</button>}
    </div>
  </div>;
}
