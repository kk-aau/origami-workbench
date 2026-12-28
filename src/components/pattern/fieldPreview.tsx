import {useMemo,useRef} from 'react';
import type {Point} from '../../core/types';
import type {TessGraph,TessResult} from '../../app/tessellation';
import type {DesignControlsProps,DesignTarget,FieldInfo,FieldOrigin} from '../../app/pattern/fieldTypes';
import {fieldResultCurrent} from '../../app/pattern/fieldWire';
import type {patternOutput} from '../../app/pattern/output';
import type {SurfaceReadout} from '../TessFlatPane';

export type PreviewSelection={
  design?:DesignControlsProps;
  openOrigin?:(targets:DesignTarget[])=>void;
};

function originTarget(origin:FieldOrigin):DesignTarget|undefined{
  switch(origin[0]){
    case 'face':case 'vertex':return {type:origin[0],index:origin[1]};
    case 'edge':return {type:'edge',a:origin[1],b:origin[2]};
    case 'cap':return;
  }
}
function identity(t:DesignTarget){
  return t.type==='edge'?'edge:'+Math.min(t.a,t.b)+':'+Math.max(t.a,t.b):t.type+':'+t.index;
}
function label(t?:DesignTarget){
  if(!t)return '收口过渡面 · 无独立母网对象';
  if(t.type==='edge')return '母边 '+(t.a+1)+'–'+(t.b+1);
  return (t.type==='face'?'母面 ':'母点 ')+(t.index+1);
}

// The imported CP uses millimetres, not the generator's units. Bind its
// actual endpoints by FOLD edge ID. Never infer a source by nearest position.
function cpFaces(result:TessResult,info:FieldInfo){
  const {edges_vertices,faces_vertices}=result.fold as TessGraph;
  if(faces_vertices.length!==info.origins.length||result.doc.segments.length!==edges_vertices.length)return;
  const coords:Point[]=[];
  for(const [i,[a,b]] of edges_vertices.entries()){
    const s=result.doc.segments[i];
    if(s.id!=='fold-'+i)return;
    coords[a]=s.a;
    coords[b]=s.b;
  }
  return faces_vertices.map((ring,i)=>{
    const target=originTarget(info.origins[i]);
    return {ring,points:ring.map(v=>coords[v].join(',')).join(' '),target,id:target?identity(target):'cap'};
  });
}

// tessFlatInput may reverse a ring to give it positive area. If a future
// pipeline reindexes faces or vertices, do not project an unproven identity.
function sameRing(a:number[],b:number[]){
  if(a.length!==b.length)return false;
  const start=b.indexOf(a[0]);
  if(start<0)return false;
  const step=b[(start+1)%b.length]===a[1]?1:-1;
  return a.every((v,i)=>v===b[(start+step*i+b.length)%b.length]);
}

export function useFieldPreview(output:ReturnType<typeof patternOutput>,key:string,{design,openOrigin}:PreviewSelection){
  const {result,flat,ready}=output;
  const info=result?.source.design;
  const expected=ready&&result?.source.output==='field';
  const faces=useMemo(()=>expected&&info&&result&&fieldResultCurrent(result,key)?cpFaces(result,info):undefined,
    [expected,info,result,key]);
  const flatBound=useMemo(()=>!!flat&&!!faces&&faces.length===flat.geometry.faces.length&&
    faces.every(({ring},i)=>sameRing(ring,flat.geometry.faces[i])),[flat,faces]);
  const targets=design?.info===info?design?.targets:undefined;
  const selected=useMemo(()=>{
    const selected=new Set<number>();
    if(targets?.length&&faces){
      const keys=new Set(targets.map(identity));
      faces.forEach((face,i)=>{if(keys.has(face.id))selected.add(i);});
    }
    return selected;
  },[targets,faces]);
  const canPick=!!faces&&!!(openOrigin||design?.pick);
  function select(i:number){
    const face=faces?.[i];
    if(!face)return;
    if(face.target)(openOrigin??design?.pick)?.([face.target]);
    else design?.notice(label());
  }
  // CreaseCanvas already excludes a drag, a cancelled gesture and space-pan
  // from onInspectSegment. Remember its initial face, then use that verdict.
  const down=useRef<{source:typeof faces;face:number}|undefined>(undefined);
  const overlay=useMemo(()=>faces?.map(({id,points,target},i)=>
    <polygon key={i} className="pattern-origin" data-cp-face={i} data-origin={id} data-highlighted={selected.has(i)}
      points={points} pointerEvents={canPick?'fill':'none'} vectorEffect="non-scaling-stroke"
      onPointerDown={e=>{if(e.button===0&&!e.shiftKey)down.current={source:faces,face:i};}}>
      <title>{label(target)+(target&&canPick?' · 点击定位':'')}</title>
    </polygon>),[faces,canPick,selected]);
  function inspect(segment:string|null,pick?:(id:string|null)=>void){
    const hit=down.current;
    down.current=undefined;
    if(hit&&hit.source===faces&&canPick)select(hit.face);
    else pick?.(segment);
  }
  function readout({opaque,visible,cancel,issue}:SurfaceReadout){
    const count=visible?Array.from(selected).filter(i=>visible.has(i)).length:undefined;
    const visibility=cancel?'pending':count===undefined?'unknown':!count?'hidden':count<selected.size?'partial':'visible';
    const summary=issue?(opaque?'所选面可见性未确认':'纸面未确认'):(cancel?(opaque?'核对可见面…':'验证纸面…'):
      !opaque?'':expected&&!flatBound?'折后来源未确认':
      visibility==='hidden'?'所选面在此侧不可见':count!==undefined?'此侧可见 '+count+' / '+selected.size:'纸面已确认');
    return summary?<div className="pattern-surface-note" role="status" data-origin-visibility={visibility} data-error={!!issue}
      title={issue||summary}><span>{summary}{issue?' · '+issue:''}</span>
      {cancel&&<button type="button" onClick={cancel} aria-label="停止纸面验证">停止</button>}</div>:null;
  }
  const note=expected&&!faces?'来源未确认':faces&&targets?.length&&!selected.size?'无对应折痕面':undefined;
  return {overlay:overlay?()=>overlay:undefined,inspect,clear:()=>{down.current=undefined;},note,readout,
    inspection:flatBound?{faces:selected,onSelect:canPick?select:undefined,fill:'#ffba43'}:undefined};
}
