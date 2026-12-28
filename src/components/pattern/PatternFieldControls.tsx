import {useLayoutEffect,useRef} from 'react';
import {evaluateScalar} from '../../app/pattern/expressions';
import {
  designKind,designRules,readEdgeWidth,readFaceRule,resetDesign,
  setCrossing,setEdgeWidth,setFaceRules,setHanded,setOver,topology,
} from '../../app/pattern/fieldCommands';
import type {DesignControlsProps,DesignRules,DesignTarget,FieldInfo} from '../../app/pattern/fieldTypes';
import type {EditorProps,PatternDocument,Scalar,Values} from '../../app/pattern/model';
import {explain,Field,fmt,scalarInput,Section,TextField} from './PatternFields';
import PatternFieldGroups from './PatternFieldGroups';
import './PatternFieldControls.css';

type DefaultsProps=EditorProps&{design?:DesignControlsProps;onPreview?:(next?:PatternDocument)=>void};
type Direction=DesignRules['over'];
const referenceScale=.5421316843774445;
const limits={
  angle:{min:-80,max:80,step:.1,hint:'−80° 至 80°，正值为顺时针'},
  scale:{min:.1,max:.85,step:.005,hint:'0.10 至 0.85'},
  edge:{min:.001,max:10,step:.001,hint:'大于 0 且不超过 10'},
  band:{min:.051,max:.9,step:.001,hint:'大于 0.05 且不超过 0.90'},
  kiteAngle:{min:60,max:78,step:.05,hint:'60° 至 78°，相邻圈反向'},
  kiteScale:{min:.4,max:.65,step:.001,hint:'0.40 至 0.65'},
};

function checked(owner:Pick<EditorProps,'notice'>,action:()=>void){
  try{action();}catch(error){owner.notice(explain(error));}
}

function Crossing({label,over,change}:{label:string;over?:Direction;change:(over:Direction)=>void}){
  return <div className="wb-segment pi-actions" role="group" aria-label={label}>
    <button type="button" aria-pressed={over==='vertical'} onClick={()=>change('vertical')}>竖带在上</button>
    <button type="button" aria-pressed={over==='horizontal'} onClick={()=>change('horizontal')}>横带在上</button>
  </div>;
}

export function FieldDefaults(props:DefaultsProps){
  const {doc,commit,design,mesh}=props;
  const fold=doc.fold,rules=designRules(doc),kind=designKind(doc);
  const count=kind==='local'?Object.keys(rules.faces).length+rules.edges.length:
    kind==='grid'?rules.bands.length+Number(!!rules.anchor||rules.over!=='vertical'):0;
  function parameter(label:string,key:'angle'|'scale'|'width',limit:keyof typeof limits){
    const update=(value:Scalar)=>({...doc,fold:{...fold,[key]:value}});
    const {hint,...range}=limits[limit];
    const preview=props.onPreview??design?.preview;
    return <Field label={label} hint={hint+' · 当前值 '+fold[key]} value={fold[key]} onValue={v=>commit(update(v))}
      slider={{...range,preview:v=>preview?.(v===undefined?undefined:update(v))}}/>;
  }
  const anchor=rules.anchor?mesh?.vertexIds?.indexOf(rules.anchor):undefined;
  const selected=design?.targets[0]?.type;
  return <fieldset className="pi-design" disabled={design?.disabled} aria-label="全局折法参数">
    {kind==='local'?<>
      {parameter('全局角度 (°)','angle','angle')}
      {parameter('全局缩放','scale','scale')}
      <small>{!design?'进入折法编辑，点母面或共边。':!design.targets.length?'点母面调角度和缩放，按 Shift 多选。点共边调带宽。':''}未锁定的面会随接缝联动。</small>
    </>:kind==='grid'?<>
      {parameter('全局带宽比','width','band')}
      {selected!=='edge'&&<small>带宽以最小格距为 1。选一段母边可调整同一直线上的整条带。</small>}
      {rules.anchor?<>
        <div className="pi-row">
          {anchor===undefined?<small>等待定位穿压起点</small>:anchor>=0?<span>起点 · 母点 {anchor+1}</span>:<small role="alert">穿压起点已失效</small>}
          <button type="button" className="pi-link" onClick={()=>commit(setOver(doc,'vertical'))}>恢复首交点</button>
        </div>
        {selected!=='vertex'&&mesh&&anchor!==undefined&&anchor>=0&&<Crossing label="指定起点穿压" over={rules.over}
          change={over=>checked(props,()=>commit(setCrossing(doc,mesh,anchor,over)))}/>}
      </>:selected!=='vertex'&&<>
        <span>首个内部交点</span>
        <Crossing label="首交点穿压" over={rules.over} change={over=>commit(setOver(doc,over))}/>
      </>}
      {selected!=='vertex'&&<small>选内部交点可重设穿压起点，相邻交点自动交替。</small>}
    </>:<>
      {parameter('格子转角 (°)','angle','kiteAngle')}
      <div className="pi-kite-scale">{parameter('风筝格缩放','scale','kiteScale')}</div>
      <div className="wb-segment pi-actions" role="group" aria-label="风筝格缩放预设">
        {([.4,referenceScale,.65]).map((scale,i)=><button type="button" key={scale} disabled={typeof fold.scale==='string'}
          title={typeof fold.scale==='string'?'请先解除缩放公式关联':'风筝格缩放 '+scale}
          aria-pressed={fold.scale===scale} onClick={()=>commit({...doc,fold:{...fold,scale}})}>
          {['40%','参考值','65%'][i]}
        </button>)}
      </div>
      <span>编织首圈旋向</span>
      <div className="wb-segment pi-actions" role="group" aria-label="编织首圈旋向">
        <button type="button" aria-pressed={rules.handed===-1} onClick={()=>commit(setHanded(doc,-1))}>顺时针</button>
        <button type="button" aria-pressed={rules.handed===1} onClick={()=>commit(setHanded(doc,1))}>逆时针</button>
      </div>
      <small>相邻圈反向扭转，母网步进角保持不变。最外层过渡到纸边，最内层与补心面联动收口。</small>
    </>}
    {count>0&&<div className="pi-row pi-rules"><span>局部规则 · {count}</span>
      <button type="button" className="pi-link" onClick={()=>commit(resetDesign(doc))}>清空当前规则</button>
    </div>}
  </fieldset>;
}

function numeric(value:Scalar,values:Values){
  try{return evaluateScalar(value,values);}catch{return undefined;}
}

type SelectionProps=DesignControlsProps&{initial?:FieldInfo};
function preview(props:SelectionProps,limit:keyof typeof limits,update:(v:number)=>PatternDocument){
  const {hint,...range}=limits[limit];
  return {hint,slider:{...range,preview:(v?:number)=>checked(props,()=>props.preview(v===undefined?undefined:update(v)))}};
}

function actual(numbers:Array<number|undefined>,unit=''){
  if(!numbers.every((n):n is number=>n!==undefined))return '待求解';
  const min=fmt(Math.min(...numbers)),max=fmt(Math.max(...numbers));
  return '实际 '+(min===max?min:min+' 至 '+max)+unit;
}

function faceControls(props:SelectionProps,indices:number[]){
  const {base,mesh,commit,info,initial,values}=props;
  const rules=indices.map(i=>readFaceRule(base,mesh,i));
  const multiple=indices.length>1;
  const update=(key:'angle'|'scale',v:Scalar|null,alternate=false)=>
    setFaceRules(base,mesh,indices,{[key]:v},alternate?'alternate':'same');
  const source=(i:number,key:'angle'|'scale')=>rules[i][key]??initial?.actualFaces?.[indices[i]]?.[key]
    ??numeric(base.fold[key],values)??base.fold[key];
  const first=source(0,'angle'),number=numeric(first,values);
  const apply=(value:Scalar,alternate=false)=>checked(props,()=>commit(update('angle',value,alternate)));
  const sign=(direction:number)=>{if(number!==undefined)apply(direction*Math.abs(number));};
  const sameSign=indices.every((_,i)=>Math.sign(numeric(source(i,'angle'),values)??0)===Math.sign(number??0));
  const bound={angle:rules.some(r=>typeof r.angle==='string'),scale:rules.some(r=>typeof r.scale==='string')};
  const mixedFormula=(key:'angle'|'scale')=>bound[key]&&rules.some(r=>r[key]!==rules[0][key]);
  function control(key:'angle'|'scale'){
    const angle=key==='angle',name=angle?'角度':'缩放';
    const value=source(0,key),mixed=rules.some((_,i)=>value!==source(i,key));
    const locked=rules.filter(r=>r[key]!==undefined).length;
    const change=(v:Scalar|null)=>checked(props,()=>commit(update(key,v)));
    return <div className="pi-lock">
      <Field label={angle?'局部角度 (°)':'局部缩放'} {...{value,mixed}} disabled={mixedFormula(key)}
        {...(bound[key]?{}:preview(props,key,v=>update(key,v)))} onValue={change}/>
      <div className="pi-reading">
        <span>{!locked?'联动':multiple?locked+'/'+indices.length+' 锁定':bound[key]?'公式锁定':'已锁定'}</span>
        <output>{actual(indices.map(i=>info?.actualFaces?.[i]?.[key]),angle?'°':'')}</output>
        {locked?<button type="button" className="pi-link" aria-label={'解除'+name+'锁定'} onClick={()=>change(null)}>解除</button>:
          !mixed&&<button type="button" className="pi-link" aria-label={'锁定'+name} onClick={()=>change(value)}>锁定</button>}
      </div>
    </div>;
  }
  const allowDirection=!bound.angle&&!!number;
  return <>
    {!bound.angle&&<div className="wb-segment pi-actions" role="group" aria-label="局部旋向">
      {([1,-1] as const).map(d=><button key={d} type="button" disabled={!allowDirection}
        aria-pressed={sameSign&&Math.sign(number??0)===d} onClick={()=>sign(d)}>
        {multiple?'统一':''}{d===1?'顺时针':'逆时针'}
      </button>)}
    </div>}
    {control('angle')}
    {multiple&&!bound.angle&&<>
      <div className="pi-pair">
        <button type="button" onClick={()=>apply(first)}>统一角度</button>
        <button type="button" disabled={!allowDirection} onClick={()=>apply(first,true)}>交替旋向</button>
      </div>
      <small>以母面 {indices[0]+1} 的角度为准。交替时，相邻选中面沿共边反向。</small>
    </>}
    {control('scale')}
    {!bound.angle&&!bound.scale&&<small>只锁定修改的参数。正角为顺时针。</small>}
    <PatternFieldGroups design={props} indices={indices} bound={bound} start={{angle:number,scale:numeric(source(0,'scale'),values)}}/>
    {(bound.angle||bound.scale)&&<small>恢复联动会清除所选面的公式和锁定，保留变量。</small>}
    {rules.some(r=>r.angle!==undefined||r.scale!==undefined)&&
      <button type="button" title="清除所选面的角度、缩放和公式锁定，保留变量"
        onClick={()=>checked(props,()=>commit(resetDesign(base,mesh,props.targets)))}>恢复所选面联动</button>}
  </>;
}

type Edge=Extract<DesignTarget,{type:'edge'}>;
function edgeControls(props:SelectionProps,edges:Edge[]){
  const {base,mesh,commit,info,initial,values}=props;
  const grid=designKind(base)==='grid';
  const graph=topology(mesh);
  if(!grid&&edges.some(({a,b})=>graph.edges.get(Math.min(a,b)+'/'+Math.max(a,b))?.faces.length!==2))
    return <small>纸边没有相邻母面。请选择两个母面之间的共边。</small>;
  const lookup=(data:FieldInfo|undefined,{a,b}:Edge)=>data?.actualEdges?.find(e=>e.a===a&&e.b===b||e.a===b&&e.b===a)?.width;
  const rules=edges.map(({a,b})=>readEdgeWidth(base,mesh,a,b));
  const locked=rules.filter(r=>r!==undefined).length;
  const global=grid?numeric(base.fold.width,values)??base.fold.width:undefined;
  const widths=edges.map((edge,i)=>rules[i]??lookup(initial,edge)??global);
  const width=widths[0],mixed=widths.some(v=>v!==width);
  const formula=mixed&&rules.some(v=>typeof v==='string');
  const update=(v:Scalar|null)=>edges.reduce((doc,{a,b})=>setEdgeWidth(doc,mesh,a,b,v),base);
  const change=(v:Scalar|null)=>checked(props,()=>commit(update(v)));
  const label=grid?'整带宽度比':'共边宽度比';
  return <>
    <div className="pi-lock">
      {width===undefined&&!mixed?<div className="pi-field">
        <span>{label}</span><TextField label={label} value="" hint={limits.edge.hint} placeholder="数值或公式" onValue={raw=>change(scalarInput(raw))}/>
      </div>:<Field label={label} value={width??limits.edge.min} mixed={mixed} disabled={formula}
        {...preview(props,grid?'band':'edge',update)} onValue={change}/>}
      <div className="pi-reading">
        <span>{locked?locked===edges.length?'已锁定':locked+'/'+edges.length+' 锁定':grid?'跟随全局':'联动'}</span>
        <output>{actual(edges.map(edge=>lookup(info,edge)))}</output>
        {locked?<button type="button" className="pi-link" aria-label="解除带宽锁定" onClick={()=>change(null)}>解除</button>:
          !mixed&&width!==undefined&&<button type="button" className="pi-link" aria-label="锁定带宽" onClick={()=>change(width)}>锁定</button>}
      </div>
      {formula&&<small>含不同公式，请先解除带宽锁定或单选修改。</small>}
    </div>
    <small>{grid?'以最小格距为 1，同轴整条织带一起改变。':'取共边中点处的连接长度，除以这条母边的长度。'}</small>
  </>;
}

function selectionContent(props:SelectionProps){
  const {base,mesh,targets,commit,info}=props;
  const target=targets[0],kind=designKind(base);
  if(kind==='radial'){
    const result=target.type==='face'?info?.actualFaces?.[target.index]:undefined;
    return result?<div className="pi-row">格子实际值<output>{fmt(result.angle)}° · {fmt(result.scale)}</output></div>:
      <small>{result===null?'纸边过渡与中心收口随编织参数联动。':'风筝格按圈联动，请调整下方编织参数。'}</small>;
  }
  const faces=targets.flatMap(t=>t.type==='face'?[t.index]:[]);
  if(kind==='local'&&faces.length===targets.length)return faceControls(props,faces);
  const edges=targets.filter((t):t is Edge=>t.type==='edge');
  if(edges.length===targets.length)return edgeControls(props,edges);
  if(targets.length>1)return <small>请选择一组母边、一个交点或一组母面。</small>;
  if(kind==='grid'&&target.type==='vertex'){
    if(!topology(mesh).interior(target.index))return <small>请在方格内部选择四条边相交的母点。</small>;
    const rules=designRules(base);
    const anchored=!!rules.anchor&&rules.anchor===mesh.vertexIds?.[target.index];
    const result=info?.crossings?.find(c=>c.vertex===target.index);
    return <>
      <Crossing label="交点穿压" over={anchored?rules.over:result?.over}
        change={over=>checked(props,()=>commit(setCrossing(base,mesh,target.index,over)))}/>
      <div className="pi-reading">
        <span>{anchored?'指定起点':'随起点交替'}</span>
        <output>{result?'实际 '+(result.over==='vertical'?'竖压横':'横压竖'):'待求解'}</output>
      </div>
      <small>选择在上的带，即以此处为起点，重排所有相邻交点。</small>
    </>;
  }
  return <small>{kind==='grid'?'点母边调带宽，点内部交点定穿压。':'请选择母面或两面之间的共边。'}</small>;
}

export function FieldSelection(props:DesignControlsProps){
  const {targets,base,doc,info}=props;
  // Keep the slider origin steady when live previews invalidate the solved result.
  // Only the current result may supply the separate “实际” readout.
  const saved=useRef<{base:PatternDocument;info?:FieldInfo}|undefined>(undefined);
  useLayoutEffect(()=>{if(doc===base)saved.current={base,info};},[doc,base,info]);
  if(!targets.length)return null;
  const first=targets[0],label=targets.length>1?'已选 '+targets.length+' 项':
    first.type==='edge'?'母边 '+(first.a+1)+'–'+(first.b+1):(first.type==='face'?'母面 ':'母点 ')+(first.index+1);
  const initial=doc===base?info:saved.current?.base===base?saved.current.info:undefined;
  let content;
  try{content=selectionContent({...props,initial});}catch(err){content=<small role="alert">{explain(err)}</small>;}
  return <Section icon="selection" label={label}>
    <fieldset className="pi-design" disabled={props.disabled} aria-label="局部折法参数">{content}</fieldset>
  </Section>;
}
