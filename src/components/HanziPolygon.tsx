import {useLayoutEffect,useRef,useState} from 'react';
import {addPolygon} from '../app/hanziGridPaint';
import {sameShape,sameVertex,type GridShape,type GridVertex,type VertexSnap} from '../app/hanziGridShape';
import {draftSegmentError} from '../app/hanziSquareRules';
import {mirrorRings,type MirrorMode} from '../app/hanziGridTransform';

export function usePolygonDraft(
  owner:string,shape:GridShape,enabled:boolean,commit:(next:GridShape)=>void,mirror:MirrorMode='none',
){
  const [points,setPoints]=useState<GridVertex[]>([]);
  const [error,setError]=useState('');
  const [erase,setErase]=useState(false);
  const [snap,setSnap]=useState<VertexSnap|'square'>('diagonal');
  const square=snap==='square'&&shape.rows.length===24;
  const pending=points.length>0;
  function changeSnap(value:typeof snap){setSnap(value);setError('');}
  function check(point:GridVertex){return draftSegmentError(points,point,square);}
  function cancel(){setPoints(old=>old.length?[]:old);setError('');}
  // Changing glyph, grid, active tool or committed ink must never carry a
  // partial path over to the next drawing. Display-only layers are independent.
  useLayoutEffect(()=>{cancel();setErase(false);},[enabled,owner,mirror]);
  // A library refresh on window focus may supply a copy of the same glyph.
  // Looking at another reference window must not discard an open outline.
  const previous=useRef(shape);
  useLayoutEffect(()=>{
    if(!sameShape(previous.current,shape))cancel();
    previous.current=shape;
  },[shape]);
  function back(){setPoints(points.slice(0,-1));setError('');}
  function add(p:GridVertex){
    if(!enabled)return;
    const invalid=check(p);
    if(invalid){setError(invalid);return;}
    if(!pending||!sameVertex(points[0],p)){setPoints([...points,p]);setError('');return;}
    try{
      const next=addPolygon(shape,points,mirror,erase);
      cancel();
      if(next!==shape)commit(next);
    }catch{setError('无法合并这段轮廓，请退回一点调整。');}
  }
  function close(){if(pending)add(points[0]);}
  function shortcut(e:KeyboardEvent){
    if(!enabled||!pending)return false;
    const key=e.key.toLowerCase();
    if(e.ctrlKey||e.metaKey){
      if(key!=='z'&&key!=='y')return false;
      if(key==='z'&&!e.shiftKey)back();
    }else if(key==='escape')cancel();
    else if(key==='backspace'||key==='delete')back();
    else return false;
    e.preventDefault();e.stopPropagation();
    return true;
  }
  return {points,add,back,cancel,close,shortcut,error,pending,erase,setErase,mirror,snap,changeSnap,check,square};
}

export type PolygonDraft=ReturnType<typeof usePolygonDraft>;

export function PolygonGuide({draft,hover,n,compact}:{draft:PolygonDraft;hover:GridVertex|null;n:number;compact:boolean}){
  const {points,erase,mirror}=draft;
  const first=points[0],last=points.at(-1);
  const ready=points.length>=3,closing=first&&hover&&sameVertex(first,hover);
  const invalid=hover&&last&&!sameVertex(last,hover)&&draft.check(hover);
  const color=erase?'#b54e25':'#087559';
  const links=(p:GridVertex[])=>p.map(v=>v.join(',')).join(' ');
  return <g aria-hidden="true" stroke={color} fill="white" strokeWidth=".058" strokeLinejoin="round" strokeLinecap="round">
    {mirrorRings(points,n,mirror).map((ring,i)=>
      <polyline key={i} strokeWidth=".072" points={links(ring)}
        fill={ready&&closing&&!invalid?color:'none'} fillOpacity=".16" opacity={i ? .42 : 1}/>)}
    {last&&hover&&!sameVertex(last,hover)&&mirrorRings([last,hover],n,mirror).map(([a,b],i)=>
      <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} opacity={i ? .42 : 1}
        stroke={invalid?'#c23729':color} strokeWidth=".065" strokeDasharray={closing?undefined:'.14 .1'}/>)}
    {points.map(([x,y],i)=><circle key={i} cx={x} cy={y} r={i ? .102 : .157} fill={i?'white':color}
      stroke={i?color:'white'} strokeWidth={i ? .046 : .052}/>)}
    {first&&ready&&<circle cx={first[0]} cy={first[1]} r={compact ? .18 : .214} fill="none" strokeWidth=".044"/>}
    {hover&&<circle cx={hover[0]} cy={hover[1]} r={closing&&ready ? (compact ? .217 : .263) : (compact ? .105 : .145)} strokeWidth=".056"
      stroke={invalid?'#c23729':color} fill={last?'none':color} fillOpacity=".3"/>}
  </g>;
}

export function PolygonTools({draft,locked}:{draft:PolygonDraft;locked:boolean}){
  const {pending,points,error,close,back,cancel,erase,setErase}=draft;
  const closingError=draft.square&&points.length>=3?draft.check(points[0]):'';
  return <div className="hg-poly-controls">
    <span role="status" className={error||closingError?'hg-warn':''}>{error||(closingError&&'闭合边无效，继续选点。')||
      (!pending?'点网格交点开始':points.length+' 个点 · '+(points.length<3?'继续选点':'点起点闭合'))}</span>
    <label><input type="checkbox" disabled={locked} checked={erase} onChange={e=>setErase(e.target.checked)}/>挖空</label>
    <button disabled={locked||!pending} onClick={back} title="右键或 Backspace">退一点</button>
    <button disabled={locked||!pending} onClick={cancel} title="Esc">取消</button>
    <button disabled={locked||points.length<3||!!closingError} className="hg-primary" onClick={close} title={closingError||'点回起点或按 Enter'}>
      {erase?'闭合挖空':'闭合填色'}
    </button>
  </div>;
}
