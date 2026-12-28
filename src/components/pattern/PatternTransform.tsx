import {useId,useMemo,useRef,useState} from 'react';
import type {EditorProps,XY} from '../../app/pattern/model';
import {transformSketch,type TransformSpec} from '../../app/pattern/operations';
import {needsBackgroundCalculation} from '../../app/pattern/tasks';
import {usePatternJob} from './usePatternJob';
import {distance,extendLine,fitPattern,relatedPoints,screen} from '../../app/pattern/viewport';
import AppDialog from '../AppDialog';
import {explain,fmt} from './PatternFields';
import './PatternTransform.css';

type Picture=Pick<EditorProps,'doc'|'coords'>;
type Handle='center'|'a'|'b';
const handles={center:'旋转与缩放中心',a:'镜像轴起点',b:'镜像轴终点'};
const size:XY=[320,260];

function Preview({original,result,center,axis,pick}:{
 original:Picture;result?:Picture;center:XY;axis?:[XY,XY];pick:(p:XY)=>void;
}){
 const all=Object.values(original.coords);
 const picture=result??original;
 const view=fitPattern(size,picture.doc,picture.coords,{vertices:all,faces:[],faceIds:[],sourceIds:[]});
 function stroke(a:XY,b:XY,extend=false){
  const [p,q]=extend?extendLine(a,b,size):[a,b];
  return <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]}/>;
 }
 function drawing({doc,coords}:Picture){
  const at=(id:string)=>screen(view,coords[id]);
  return <>
   {doc.faces.map(f=>f.points.every(p=>coords[p])&&<polygon key={f.id} points={f.points.map(p=>at(p).join(',')).join(' ')}/>)}
   {doc.edges.map(e=>coords[e.a]&&coords[e.b]&&<g key={e.id}>{stroke(at(e.a),at(e.b),e.kind==='line')}</g>)}
   {doc.circles.map(c=>{
    if(!coords[c.center]||!coords[c.through])return null;
    const p=at(c.center);
    return <circle key={c.id} cx={p[0]} cy={p[1]} r={distance(p,at(c.through))}/>;
   })}
   {doc.points.map(({id})=>coords[id]&&<circle key={id} cx={at(id)[0]} cy={at(id)[1]} r={2.5} fill="currentColor"/>)}
  </>;
 }
 const [x,y]=screen(view,center);
 return <svg viewBox="0 0 320 260" aria-label="变换预览，可选择原图顶点">
  <g className="pt-original">{drawing(original)}</g>
  {result&&<g className="pt-result">{drawing(result)}</g>}
  <g className="pt-guide">
   {axis&&axis.flat().every(Number.isFinite)&&stroke(screen(view,axis[0]),screen(view,axis[1]),true)}
   {Number.isFinite(x+y)&&<path d={'M'+x+' '+y+'m-7 0h14m-7 -7v14'}/>}
  </g>
  {original.doc.points.map(({id},i)=>{
   const point=original.coords[id];
   if(!point)return null;
   const [x,y]=screen(view,point);
   return <circle key={id} className="pt-pick" role="button" aria-label={'取点 P'+(i+1)} tabIndex={0}
    cx={x} cy={y} r={8} onClick={()=>pick(point)}
    onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(point);}}}>
    <title>P{i+1}（{fmt(point[0])}，{fmt(point[1])}）</title>
   </circle>;
  })}
 </svg>;
}

export default function PatternTransform({doc,selection,coords,commit,select,close,notice}:EditorProps&{close:()=>void}){
 const form=useId(),first=useRef<HTMLInputElement>(null);
 const [whole,setWhole]=useState(!selection.length),[copy,setCopy]=useState(false);
 const [mirror,setMirror]=useState(false),[handle,setHandle]=useState<Handle>('center');
 const [failure,setFailure]=useState('');
 const [draft,setDraft]=useState(()=>{
  const points=selection.length?relatedPoints(doc,selection).map(id=>coords[id]).filter(Boolean):Object.values(coords);
  const mid=(axis:0|1)=>{
   const xs=points.map(p=>p[axis]);
   return xs.length?String((Math.min(...xs)+Math.max(...xs))/2):'0';
  };
  return {dx:'0',dy:'0',scale:'1',turn:'0',cx:mid(0),cy:mid(1),ax:'0',ay:'0',bx:'0',by:'1'};
 });
 const plan=useMemo(()=>{
  const number=(v:string)=>v.trim()?Number(v):NaN;
  const xy=(a:string,b:string):XY=>[number(a),number(b)];
  const {dx,dy,turn,scale,cx,cy,ax,ay,bx,by}=draft;
  const spec:TransformSpec={offset:xy(dx,dy),center:xy(cx,cy),turn:number(turn),scale:number(scale),copy,
   axis:mirror?[xy(ax,ay),xy(bx,by)]:undefined};
  if(!mirror&&spec.turn===0&&spec.scale===1&&spec.offset.every(n=>n===0))return {spec};
  if(needsBackgroundCalculation(doc))return {spec,job:{doc,coords,selection:whole?[]:selection,spec}};
  try{
   const result=transformSketch({doc,coords,selection:whole?[]:selection},spec);
   return {result,spec};
  }catch(err){return {error:explain(err),spec};}
 },[doc,selection,coords,draft,mirror,copy,whole]);
 const task=usePatternJob('transform',plan.job);
 const state=plan.job?{spec:plan.spec,result:task.value,error:task.error}:plan;
 function pick([x,y]:XY){
  setFailure('');
  const key=handle==='center'?'c':handle;
  setDraft({...draft,[key+'x']:String(x),[key+'y']:String(y)});
  if(handle==='a')setHandle('b');
 }
 function field(key:keyof typeof draft,label:string){
  return <label>{label}<input ref={key==='dx'?first:undefined} type="number" step="any" required
    value={draft[key]} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></label>;
 }
 function apply(){
  if(!state.result)return;
  try{
   const accepted:unknown=commit(state.result.doc);
   if(accepted===false){setFailure('变换未提交，请检查草图规模和工作区提示。');return;}
   select(state.result.selection);
   close();
  }catch(err){setFailure(explain(err));notice(explain(err));}
 }
 return <AppDialog title="变换草图" className="pattern-transform" onClose={close} initialFocusRef={first}
  footer={<><button type="button" onClick={close}>取消</button>
   <button className="is-primary" type="submit" form={form} disabled={!state.result}>{copy?'创建副本':'应用变换'}</button></>}>
  <form className="pt-form" id={form} onChange={()=>setFailure('')} onSubmit={e=>{e.preventDefault();apply();}}>
   <div className="pt-settings">
    <strong>{whole?'整个源单元':'选中 '+selection.length+' 个对象'}</strong>
    {!!selection.length&&<label><input type="checkbox" checked={whole} onChange={e=>setWhole(e.target.checked)}/>作用于整个源单元</label>}
    <div className="pt-pair">{field('dx','水平平移')}{field('dy','垂直平移')}</div>
    <div className="pt-pair">{field('turn','顺时针旋转 (°)')}{field('scale','缩放倍率')}</div>
    <div className="pt-pair">{field('cx','中心 X')}{field('cy','中心 Y')}</div>
    <label><input type="checkbox" checked={mirror} onChange={e=>{
     setMirror(e.target.checked);setHandle(e.target.checked?'a':'center');
    }}/>沿两点连线镜像</label>
    {mirror&&<>
     <div className="pt-pair">{field('ax','轴起点 X')}{field('ay','轴起点 Y')}</div>
     <div className="pt-pair">{field('bx','轴终点 X')}{field('by','轴终点 Y')}</div>
    </>}
    <label><input type="checkbox" checked={copy} onChange={e=>setCopy(e.target.checked)}/>保留原图，创建副本</label>
    <small>{copy?'新点取当前数值，不复制锁定与约束。面接缝共用顶点与边。':
     whole?'同步变换当前阵列的格矢或中心。':'共享顶点移动时，相邻图形也会变化。'}</small>
   </div>
   <div className="pt-figure">
    <label>点选设置<select value={handle} onChange={e=>setHandle(e.target.value as Handle)}>
     <option value="center">{handles.center}</option>
     {mirror&&<><option value="a">{handles.a}</option><option value="b">{handles.b}</option></>}
    </select></label>
    <Preview original={{doc,coords}} result={state.result} center={state.spec.center} axis={state.spec.axis} pick={pick}/>
    <small>点选灰色原图顶点设置{handles[handle]}。先镜像，再缩放与旋转，最后平移。</small>
    <div role="status" className={failure||state.error?'pt-error':''}>
     {failure||state.error||(task.pending?'正在后台复核变换…':state.result?'实线显示变换后的源草图。':'调整参数可预览变换结果。')}
    </div>
   </div>
  </form>
 </AppDialog>;
}
