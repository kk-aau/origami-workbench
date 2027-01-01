import {useEffect,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent} from 'react';
import {type CoNode,type CoSelection,type CoTree,edgeKey} from '../../app/corigami/protocol';
import {
  addNode,deleteLeaf,direction,drawnLength,editNode,editSize,moveNode,
  initialPlane,oblique,place,project,rootedBranches,setDirection,setRoot,shiftPoint,splitBranch,
  type DrawingOptions,type Plane,
} from '../../app/corigami/tree';
import {readableDesignLabels} from '../../app/designCanvasRendering';
import {captureGesture} from '../../ui/gestures';
import {Icon} from '../Fields';
import './Skeleton.css';

interface Props{
  tree:CoTree;
  selection:CoSelection;
  linked?:string[];
  onSelect:(s:CoSelection)=>void;
  onChange:(tree:CoTree,selection?:CoSelection)=>void;
  onPreview?:(tree:CoTree|null)=>void;
  previewTree?:CoTree|null;
  disabled:boolean;
  drawing?:DrawingOptions;
  onDrawingChange?:(options:DrawingOptions)=>void;
}
type XY={x:number;y:number};
type Camera=XY&{scale:number};
type Size={width:number;height:number};
const nameOf=(node:CoNode)=>node.name.trim()||'#'+node.id;
function fit(tree:CoTree,plane:Plane,{width,height}:Size):Camera{
  if(!tree.nodes.length)return {x:0,y:0,scale:Math.min(width,height)/14};
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const n of tree.nodes){
    const {x,y}=project(n,plane);
    left=Math.min(left,x); right=Math.max(right,x);
    top=Math.min(top,y); bottom=Math.max(bottom,y);
  }
  const scale=Math.min(Math.max(1,width-84)/(right-left),Math.max(1,height-76)/(bottom-top));
  return {x:left/2+right/2,y:top/2+bottom/2,scale:Number.isFinite(scale)?scale:Math.min(width,height)/14};
}
function screen(p:XY,c:Camera,size:Size){
  return {x:(p.x-c.x)*c.scale+size.width/2,y:(p.y-c.y)*c.scale+size.height/2};
}
function unproject(p:XY,c:Camera,size:Size){
  return {x:(p.x-size.width/2)/c.scale+c.x,y:(p.y-size.height/2)/c.scale+c.y};
}

/** Lay out labels in screen pixels, after projection. Give node markers and
 * numeric branch labels priority, then try both sides of each endpoint. */
function annotations(points:CoNode[],nodes:ReadonlyMap<number,CoNode>,tree:CoTree,size:Size,selection:CoSelection){
  const {width,height}=size;
  const candidates=readableDesignLabels(points,{minX:0,minY:0,maxX:width,maxY:height},12,12,selection.node);
  const cells=new Set<number>(),stride=Math.ceil(width/4)+4;
  function box(x:number,y:number,w:number,h:number,reserve=false){
    if(!Number.isFinite(x)||!Number.isFinite(y)||x+w<0||y+h<0||x>width||y>height)return false;
    if(!reserve&&(x<1||y<1||x+w>=width||y+h>=height))return false;
    for(let j=Math.floor(y/4);j<=Math.floor((y+h)/4);j++){
      for(let i=Math.floor(x/4);i<=Math.floor((x+w)/4);i++){
        const cell=j*stride+i;
        if(reserve)cells.add(cell);
        else if(cells.has(cell))return false;
      }
    }
    return true;
  }
  for(const p of candidates)box(p.x-7,p.y-7,14,14,true);
  for(const edge of tree.edges){
    const a=nodes.get(edge.n1)!,b=nodes.get(edge.n2)!;
    if(Math.hypot(b.x-a.x,b.y-a.y)>50||edgeKey(edge)===selection.stick){
      const w=String(edge.length).length*7;
      box((a.x+b.x-w)/2,(a.y+b.y)/2-15,w,12,true);
    }
  }
  const result=[];
  for(const n of candidates.reverse()){
    const full=Array.from(nameOf(n)),label=full.length>8?full.slice(0,7).join('')+'…':full.join('');
    const w=Array.from(label).reduce((sum,c)=>sum+(c.charCodeAt(0)>127?12:8),0);
    const offsets=[[11,-16],[-11-w,-16],[11,4],[-11-w,4],[-w/2,-26],[-w/2,13],[13,-6],[-13-w,-6]];
    if(n.y>height*.6)offsets.unshift([-w/2,13]);
    const offset=offsets.find(([dx,dy])=>box(n.x+dx,n.y+dy,w,13));
    if(!offset&&selection.node!==n.id)continue;
    const x=Math.max(1,Math.min(width-w-1,n.x+(offset?.[0]??11)));
    const y=Math.max(1,Math.min(height-14,n.y+(offset?.[1]??-16)));
    box(x,y,w,13,true);
    result.push({id:n.id,x,y:y+11,label});
  }
  return result;
}

function useActions({tree,selection,onChange,onPreview,disabled}:Props){
  const active=tree.nodes.find(n=>n.id===selection.node);
  const key=active?'#'+active.id:selection.stick;
  const [issue,setIssue]=useState('');
  const previewing=useRef(false);
  useEffect(()=>setIssue(''),[key,tree]);
  function clearPreview(){
    if(!previewing.current)return;
    previewing.current=false;
    onPreview?.(null);
  }
  function commit(update:()=>CoTree,select?:CoSelection){
    if(disabled)return;
    try{
      const result=update();
      if(result!==tree)onChange(result,select);
      setIssue('');
    }catch(error){setIssue(error instanceof Error?error.message:String(error));}
  }
  // Rebuild from the committed tree for every event. The parent takes over a
  // valid preview on release, so there is no transient reset or second solve.
  function gesture(update:()=>CoTree,finish:boolean,select?:CoSelection){
    try{
      const next=disabled?tree:update();
      setIssue('');
      if(next===tree)clearPreview();
      else if(finish){onChange(next,select);previewing.current=false;}
      else {previewing.current=true;onPreview?.(next);return next;}
    }catch(error){
      setIssue(error instanceof Error?error.message:String(error));
      clearPreview();
    }
  }
  function remove(){
    if(!active)return;
    const edge=tree.edges.find(e=>e.n1===active.id||e.n2===active.id);
    commit(()=>deleteLeaf(tree,active.id),edge?{node:edge.n1===active.id?edge.n2:edge.n1}:{});
  }
  function split(){
    if(selection.stick)commit(()=>splitBranch(tree,selection.stick!),{node:tree.nextId});
  }
  return {active,commit,gesture,clearPreview,remove,split,issue,setIssue};
}

type Press={
  pointer:number;start:XY;camera:Camera;node?:CoNode;parent?:CoNode;pan:boolean;
  moved:boolean;release:()=>void;
};
function local(e:PointerEvent<SVGSVGElement>){
  const rect=e.currentTarget.getBoundingClientRect();
  return {x:e.clientX-rect.left,y:e.clientY-rect.top};
}

export default function Skeleton(props:Props){
  const {tree,selection,onSelect,disabled,drawing={length:3,byDistance:false}}=props;
  const {active,commit,gesture,clearPreview,remove,split,issue,setIssue}=useActions(props);
  const svg=useRef<SVGSVGElement>(null),press=useRef<Press|null>(null);
  const [plane,setPlane]=useState<Plane>(()=>initialPlane(tree));
  const angled=typeof plane!=='string';
  const [size,setSize]=useState({width:320,height:360});
  const [camera,setCamera]=useState(()=>fit(tree,plane,size));
  const [preview,setPreview]=useState<CoTree>();
  const [hover,setHover]=useState<XY>();
  const [labels,setLabels]=useState(true);
  const shown=preview??props.previewTree??tree;
  const branches=useMemo(()=>rootedBranches(shown),[shown]);
  const points=shown.nodes.map(n=>({...n,...screen(project(n,plane),camera,size)}));
  const byId=new Map(points.map(n=>[n.id,n]));
  const anchor=active&&byId.get(active.id);
  const measuring=drawing.byDistance&&preview&&tree.edges.find((edge,i)=>edge.length!==preview.edges[i]?.length);
  const ghostLength=active&&hover?drawnLength(drawing,active,place(unproject(hover,camera,size),plane,active)):undefined;

  useLayoutEffect(()=>{
    const canvas=svg.current!;
    function resize(rect:Size){
      // A wrapping status line can change a grid track by a fraction of a
      // CSS pixel. Do not reframe or cancel capture for that rounding alone.
      const width=Math.round(rect.width),height=Math.round(rect.height);
      if(width&&height)setSize(old=>old.width===width&&old.height===height?old:{width,height});
    }
    resize(canvas.getBoundingClientRect());
    const observer=new ResizeObserver(([entry])=>{
      resize(entry.contentRect);
    });
    observer.observe(canvas);
    return ()=>observer.disconnect();
  },[]);
  useLayoutEffect(()=>{setCamera(fit(tree,plane,size));setHover(undefined);},[plane,size]);
  useLayoutEffect(()=>{
    // Keep the drawing under the cursor during construction. Refit only if an
    // inspector edit or newly opened model would be outside the visible area.
    if(!press.current&&(!tree.nodes.length||points.some(p=>p.x<11||p.x>size.width-11||p.y<11||p.y>size.height-11)))setCamera(fit(tree,plane,size));
  },[tree.nodes]);
  useEffect(()=>{
    const canvas=svg.current!;
    const wheel=(e:WheelEvent)=>{
      if(press.current||e.ctrlKey)return;
      e.preventDefault();
      const rect=canvas.getBoundingClientRect(),p={x:e.clientX-rect.left,y:e.clientY-rect.top};
      setCamera(c=>{
        const fixed=unproject(p,c,size),scale=c.scale*Math.exp(Math.max(-1,Math.min(1,-e.deltaY*.002)));
        if(!Number.isFinite(scale)||scale<=0)return c;
        return {x:fixed.x-(p.x-size.width/2)/scale,y:fixed.y-(p.y-size.height/2)/scale,scale};
      });
    };
    canvas.addEventListener('wheel',wheel,{passive:false});
    return ()=>canvas.removeEventListener('wheel',wheel);
  },[size]);
  function cancelPress(){
    const drag=press.current;
    if(!drag)return;
    press.current=null;
    drag.release();
    setPreview(undefined);
    if(!drag.node)setCamera(drag.camera);
    else clearPreview();
  }
  useLayoutEffect(()=>cancelPress,[disabled,plane,tree.nodes,tree.edges]);

  function add(p:XY,parent?:CoNode,repeat=false){
    const end=place(p,plane,parent);
    commit(()=>addNode(tree,parent?.id??null,end,drawnLength(drawing,parent,end)),{node:repeat&&parent?parent.id:tree.nextId});
  }
  function down(e:PointerEvent<SVGSVGElement>){
    if(!e.isPrimary||press.current||e.button>1)return;
    e.currentTarget.focus({preventScroll:true});
    setIssue('');setHover(undefined);
    const target=(e.target as Element).closest<SVGGElement>('[data-node],[data-stick]')?.dataset;
    const pan=e.button===1||e.altKey;
    const node=!pan?tree.nodes.find(n=>n.id===Number(target?.node)):undefined;
    if(node)onSelect({node:node.id});
    else if(!pan&&target?.stick){onSelect({stick:target.stick});return;}
    if(disabled&&node)return;
    const release=captureGesture(e,pan?'pan':node?'move':'precise',cancelPress);
    press.current={pointer:e.pointerId,start:local(e),node,parent:active,camera,pan,moved:false,release};
  }
  function move(e:PointerEvent<SVGSVGElement>,finish=false){
    const drag=press.current,p=local(e);
    if(!drag){
      if(!finish)setHover(!disabled&&active&&!(e.target as Element).closest('[data-node],[data-stick]')?p:undefined);
      return;
    }
    if(drag.pointer!==e.pointerId)return;
    const {start,camera:c,node,parent,pan}=drag,dx=p.x-start.x,dy=p.y-start.y;
    if(Math.hypot(dx,dy)>=3)drag.moved=true;
    if(finish){press.current=null;drag.release();setPreview(undefined);}
    if(!drag.moved){
      if(finish&&!pan&&!node&&!disabled)add(unproject(start,c,size),parent,e.shiftKey);
      return;
    }
    if(node){
      const patch=shiftPoint(node,plane,dx/c.scale,dy/c.scale);
      setPreview(gesture(()=>moveNode(tree,node.id,patch,drawing.byDistance),finish,{node:node.id}));
    }else setCamera({...c,x:c.x-dx/c.scale,y:c.y-dy/c.scale});
  }

  function keyDown(e:KeyboardEvent<SVGSVGElement>){
    if(e.ctrlKey||e.metaKey||e.altKey||press.current)return;
    const step=(e.shiftKey?10:1)/camera.scale;
    const moves:Record<string,XY>={ArrowLeft:{x:-step,y:0},ArrowRight:{x:step,y:0},ArrowDown:{x:0,y:step},ArrowUp:{x:0,y:-step}};
    const delta=moves[e.key];
    if(e.key==='Escape')onSelect({});
    else if(e.key==='Home')setCamera(fit(tree,plane,size));
    else if(e.key==='Delete'||e.key==='Backspace'){if(!e.repeat)remove();}
    else if(e.key==='Insert'||e.key==='Enter'){
      if(!e.repeat){
        if(!active&&selection.stick)split();
        else if(!active&&tree.root!==null)onSelect({node:tree.root});
        else add(active?unproject({x:anchor!.x+56,y:anchor!.y+32},camera,size):camera,active);
      }
    }else if(delta&&active){
      commit(()=>moveNode(tree,active.id,shiftPoint(active,plane,delta.x,delta.y),drawing.byDistance));
    }else return;
    e.preventDefault();e.stopPropagation();
  }
  const hint=disabled?'可查看骨架':active?'点空白接枝 · Shift 连续分叉':selection.stick?'回车分割骨枝':'选中节点后点空白接枝';
  return <div className="co-skeleton">
    <div className="co-sk-tools">
      <select aria-label="骨架投影" value={angled?'XYZ':plane} onChange={e=>{
        const value=e.target.value;
        setPlane(value==='XYZ'?oblique(0):value as Plane);
      }}>
        <option value="XY">正面 XY</option><option value="XZ">俯视 XZ</option><option value="ZY">侧面 ZY</option>
        <option value="XYZ">斜视 XYZ</option>
      </select>
      <span>{tree.nodes.length} 点 · {tree.edges.length} 枝</span>
      <button type="button" aria-pressed={labels} onClick={()=>setLabels(!labels)}>标注</button>
      <button type="button" title="适配骨架 (Home)" onClick={()=>setCamera(fit(tree,plane,size))}><Icon name="operationframe"/>适配</button>
    </div>
    <div className="co-sk-surface">
      <svg ref={svg} role="application" aria-label="绘制骨架" tabIndex={0}
        aria-description="点击空白建根或从选中节点接枝，拖动节点移动，拖动空白平移，滚轮缩放。回车添加节点或分割选中骨枝，方向键移动，Delete 删除叶节点。"
        onPointerDown={down} onPointerMove={e=>move(e)} onPointerUp={e=>move(e,true)} onPointerLeave={()=>setHover(undefined)}
        onKeyDown={keyDown}>
        {anchor&&hover&&!preview&&<g className="co-sk-ghost">
          <line x1={anchor.x} y1={anchor.y} x2={hover.x} y2={hover.y}/>
          <text x={(anchor.x+hover.x)/2} y={Math.max(13,(anchor.y+hover.y)/2-6)} textAnchor="middle">{ghostLength} 格</text>
        </g>}
        {[...branches].map(([key,{from,to,edge}])=>{
          const a=byId.get(from.id)!,b=byId.get(to.id)!,selected=key===selection.stick||!!props.linked?.includes(key);
          const measured=measuring&&edgeKey(measuring)===key;
          const length=edge.length;
          const coords={x1:a.x,y1:a.y,x2:b.x,y2:b.y};
          return <g key={key} data-stick={key} data-selected={selected} aria-label={`骨枝 ${key}，${length} 格`}>
            <line {...coords} strokeWidth={selected?4:Math.min(5,1.25+edge.width)}/>
            <line {...coords} className="co-sk-hit"/>
            {(measured||labels&&(selected||Math.hypot(b.x-a.x,b.y-a.y)>50))&&<text x={(a.x+b.x)/2} y={(a.y+b.y)/2-5} textAnchor="middle">{length}</text>}
          </g>;
        })}
        {points.map(n=><g key={n.id} transform={`translate(${n.x} ${n.y})`} data-node={n.id} data-selected={n.id===selection.node} aria-label={`节点 ${nameOf(n)}`}>
          {n.id===tree.root&&<circle r="9" className="co-sk-root"/>}
          <circle r="5"/><circle r="11" className="co-sk-hit"/>
        </g>)}
        {labels&&annotations(points,byId,shown,size,selection).map(n=>
          <text key={n.id} data-selected={n.id===selection.node} x={n.x} y={n.y}>{n.label}</text>)}
      </svg>
      {!tree.nodes.length&&<div className="co-sk-empty">点击画布放置根节点</div>}
    </div>
    <div className="co-sk-hint">
      {issue?<span role="alert">{issue}</span>:<span>{angled?'拖点固定 Z':tree.nodes.length?hint:'回车在中心建根'}</span>}
      {angled?<label className="co-sk-rotation" title="旋转斜视中的 Z 轴，双击恢复预览角度">
        斜视角<input type="range" min={-180} max={180} value={plane.angle} aria-label="斜视角"
          onDoubleClick={()=>setPlane(oblique(0))} onChange={e=>setPlane(oblique(Number(e.target.value)))}/>
        <output>{plane.angle}°</output>
      </label>:<span title="X 向右，Y 向下，Z 朝屏幕前方">{plane[0]} → {plane[1]} ↓</span>}
    </div>
  </div>;
}

/** The input owns a draft only while focused. Enter and blur share a single
 * commit path. Escape and unchanged rounded coordinates never write back. */
function Field({label,value,apply,disabled,invalid}:{
  label:string;value:string|number;apply:(v:string)=>void;disabled:boolean;invalid:(s:string)=>void;
}){
  const numeric=typeof value==='number';
  const display=numeric?String(Number.isInteger(value)?value:Number(value.toPrecision(6))):value;
  const [draft,setDraft]=useState<string>();
  const cancelled=useRef(false);
  useEffect(()=>{if(disabled)setDraft(undefined);},[disabled]);
  return <label>{label}
    <input aria-label={label} type={numeric?'number':'text'} step={numeric?'any':undefined} title={String(value)}
      disabled={disabled} value={draft??display} onChange={e=>setDraft(e.target.value)}
      onFocus={()=>{cancelled.current=false;}}
      onKeyDown={e=>{
        if(e.nativeEvent.isComposing)return;
        if(e.key==='Enter'||e.key==='Escape'){
          cancelled.current=e.key==='Escape';e.preventDefault();e.stopPropagation();e.currentTarget.blur();
        }
      }}
      onBlur={()=>{
        setDraft(undefined);
        if(disabled||cancelled.current||draft===undefined||draft===display)return;
        if(numeric&&(!draft.trim()||!Number.isFinite(Number(draft))))invalid(label+'需要有效数字，已恢复原值。');
        else apply(draft);
      }}/>
  </label>;
}

type RangeSpec={min:number;max:number};
function Slider({label,value,min,max,disabled,tree,apply,cancel}:RangeSpec&{
  label:string;value:number;disabled:boolean;tree:CoTree;apply:(value:number,finish:boolean)=>void;cancel:()=>void;
}){
  const drag=useRef<{id:number;release:()=>void;last?:number}|undefined>(undefined);
  function abort(){
    if(!drag.current)return;
    drag.current.release();drag.current=undefined;
    cancel();
  }
  useLayoutEffect(()=>abort,[disabled,tree.nodes,tree.edges]);
  function slide(event:PointerEvent<HTMLInputElement>,finish:boolean){
    const gesture=drag.current;
    if(!gesture||gesture.id!==event.pointerId)return;
    const bounds=event.currentTarget.getBoundingClientRect();
    const t=Math.max(0,Math.min(1,(event.clientX-bounds.left-6)/Math.max(1,bounds.width-12)));
    const next=Math.round(min+t*(max-min));
    if(!finish&&next===gesture.last)return;
    gesture.last=next;
    if(finish){drag.current=undefined;gesture.release();}
    apply(next,finish);
  }
  return <input className="co-sk-slider" type="range" aria-label={label+'滑块'} min={min} max={max}
    disabled={disabled} value={value}
    onPointerDown={e=>{
      if(e.button!==0||!e.isPrimary||disabled)return;
      e.preventDefault();
      e.currentTarget.focus({preventScroll:true});
      drag.current={id:e.pointerId,release:captureGesture(e,'resize-x',abort)};
      slide(e,false);
    }}
    onPointerMove={e=>slide(e,false)} onPointerUp={e=>slide(e,true)}
    onChange={e=>{if(!drag.current)apply(e.currentTarget.valueAsNumber,true);}}/>;
}

export function SkeletonFields(props:Props){
  const {tree,selection,onSelect,disabled,drawing={length:3,byDistance:false},onDrawingChange}=props;
  const {active,commit,gesture,clearPreview,remove,split,issue,setIssue}=useActions(props);
  const branches=useMemo(()=>rootedBranches(tree),[tree]);
  const branch=active?[...branches.values()].find(b=>b.to.id===active.id):branches.get(selection.stick??'');
  const key=branch&&edgeKey(branch.edge);
  const angles=branch&&direction(branch);
  const preview=props.previewTree;
  const coordinates=preview?.nodes.find(n=>n.id===active?.id)??active;
  const shown=preview&&key?rootedBranches(preview).get(key)??branch:branch;
  const shownAngles=shown&&direction(shown);
  const input={disabled,invalid:setIssue};
  const number=(label:string,value:number,apply:(n:number)=>CoTree,range?:RangeSpec)=>
    <div key={label} className="co-sk-number">
      <Field {...input} label={label} value={value} apply={v=>commit(()=>apply(Number(v)))}/>
      {range&&props.onPreview&&<Slider {...range} tree={tree} label={label} value={value} disabled={disabled}
        apply={(n,finish)=>gesture(()=>apply(n),finish)} cancel={clearPreview}/>}
    </div>;
  function insert(){
    if(!active&&tree.root!==null)return;
    // Choose a free direction around the parent, even after repeated edits.
    const parent=active??{x:0,y:0,z:0};
    let x=parent.x,y=parent.y;
    if(active){
      const neighbors=[...branches.values()].filter(b=>b.from===active||b.to===active).map(b=>b.from===active?b.to:b.from);
      const radius=neighbors.map(n=>Math.hypot(n.x-active.x,n.y-active.y)).find(r=>r>0)??3;
      const turns=neighbors.map(n=>Math.atan2(n.y-active.y,n.x-active.x)).sort((a,b)=>a-b);
      let angle=0,gap=0;
      for(let i=0;i<turns.length;i++){
        const arc=(turns[i+1]??turns[0]+2*Math.PI)-turns[i];
        if(arc>gap){gap=arc;angle=turns[i]+arc/2;}
      }
      x+=radius*Math.cos(angle);y+=radius*Math.sin(angle);
    }
    const end={x,y,z:parent.z};
    commit(()=>addNode(tree,active?.id??null,end,drawnLength(drawing,active,end)),{node:tree.nextId});
  }
  return <div className="co-sk-fields">
    {onDrawingChange&&<div className="co-sk-mode">
      <Field label="新增枝长（格）" disabled={disabled||drawing.byDistance} invalid={setIssue} value={drawing.length} apply={v=>{
        const length=Number(v);
        if(!Number.isSafeInteger(length)||length<1){setIssue('新增枝长须为正整数格，已恢复原值。');return;}
        setIssue('');onDrawingChange({...drawing,length});
      }}/>
      <label><input type="checkbox" disabled={disabled} checked={drawing.byDistance} onChange={e=>{
        setIssue('');onDrawingChange({...drawing,byDistance:e.target.checked});
      }}/>按图长</label>
      <small>{drawing.byDistance?'接枝和拖动末端按空间距离取整，最短 1 格。':'拖点改变形态和方向，格长决定折痕布局。'}</small>
    </div>}
    {!tree.nodes.length?<button type="button" disabled={disabled} onClick={insert}>添加根节点</button>:
    <select aria-label="骨架对象" value={active?'#'+active.id:key??''}
      onChange={({target:{value}})=>onSelect(!value?{}:value.startsWith('#')?{node:Number(value.slice(1))}:{stick:value})}>
      <option value="">选择节点或骨枝</option>
      <optgroup label="节点">{tree.nodes.map(n=><option key={n.id} value={'#'+n.id}>
        {n.id===tree.root?'根节点':'节点'} #{n.id} {n.name}
      </option>)}</optgroup>
      <optgroup label="骨枝">{[...branches].map(([id,b])=><option key={id} value={id}>
        {nameOf(b.from)} → {nameOf(b.to)} · {id}
      </option>)}</optgroup>
    </select>}
    {active&&coordinates&&<div key={'#'+active.id} className="co-sk-property">
      <Field {...input} label="节点名称" value={active.name} apply={name=>commit(()=>editNode(tree,active.id,{name}))}/>
      <div className="co-sk-row">
        {number('X',coordinates.x,x=>editNode(tree,active.id,{x}))}
        {number('Y',coordinates.y,y=>editNode(tree,active.id,{y}))}
        {number('Z',coordinates.z,z=>editNode(tree,active.id,{z}))}
      </div>
      <small>构图 X 向右，Y 向下，Z 朝屏前。</small>
      <div className="co-sk-row">
        <button type="button" disabled={disabled} onClick={insert}>加节点</button>
        <button type="button" disabled={disabled||active.id===tree.root} onClick={()=>commit(()=>setRoot(tree,active.id))}>设为根</button>
        <button type="button" disabled={disabled} onClick={remove}>删叶</button>
      </div>
    </div>}
    {branch&&key&&angles&&shown&&shownAngles&&<div className="co-sk-property" key={key}>
      <div className="co-sk-row">
        <button type="button" onClick={()=>onSelect({node:branch.from.id})}>{nameOf(branch.from)}</button>→
        <button type="button" onClick={()=>onSelect({node:branch.to.id})}>{nameOf(branch.to)}</button>
        <button type="button" disabled={disabled} onClick={()=>active?
          commit(()=>splitBranch(tree,key),{node:tree.nextId}):split()}>分割边</button>
      </div>
      <div className="co-sk-row">
        {number('骨长（格）',shown.edge.length,n=>editSize(tree,key,'length',n),{min:1,max:Math.max(12,Math.ceil(branch.edge.length*1.5))})}
        {number('枝宽（格）',shown.edge.width,n=>editSize(tree,key,'width',n))}
      </div>
      <div className="co-sk-row">
        {number('方位角（°）',shownAngles.azimuth,n=>setDirection(tree,key,n,angles.elevation),{min:-180,max:180})}
        {number('仰角（°）',shownAngles.elevation,n=>setDirection(tree,key,angles.azimuth,n),{min:-90,max:90})}
      </div>
      <small>方位 0° 朝前，90° 朝右。仰角向上为正。改方向会平移后续分支。</small>
    </div>}
    {issue&&<span role="alert">{issue}</span>}
  </div>;
}
