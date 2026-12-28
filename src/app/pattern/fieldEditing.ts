import {evaluateScalar} from './expressions';
import {designKind,designRules,identities,setOver,topology} from './fieldCommands';
import type {DesignTarget} from './fieldTypes';
import type {Mesh,PatternDocument,Scalar,SpiralSpec,Values,XY} from './model';
import {designEdgeKey} from './methods';

const pair=(a:string,b:string)=>JSON.stringify(a<b?[a,b]:[b,a]);

/** The sketch retains the original unbroken construction segments after
 * recognition. A line through several cells therefore needs an entire path
 * of collinear sides, not just a direct match against one edge. */
export function pendingSegments(doc:PatternDocument,coords:Record<string,XY>){
  if(doc.source!=='sketch'||!doc.edges.length)return 0;
  const sides=new Set<string>(),adjacent=new Map<string,Set<string>>();
  const connect=(a:string,b:string)=>{
    let neighbors=adjacent.get(a);
    if(!neighbors){neighbors=new Set();adjacent.set(a,neighbors);}
    neighbors.add(b);
  };
  for(const {points} of doc.faces){
    points.forEach((a,i)=>{
      const b=points[(i+1)%points.length];
      sides.add(pair(a,b));connect(a,b);connect(b,a);
    });
  }
  function included(a:string,b:string){
    if(sides.has(pair(a,b)))return true;
    if(!coords[a]||!coords[b]||!adjacent.has(a)||!adjacent.has(b))return false;
    const [x,y]=coords[a],dx=coords[b][0]-x,dy=coords[b][1]-y;
    const length2=dx*dx+dy*dy;
    if(!length2)return false;
    const seen=new Set([a]);
    for(const current of seen)for(const id of adjacent.get(current)??[]){
      if(id===b)return true;
      if(seen.has(id)||!coords[id])continue;
      const u=coords[id][0]-x,v=coords[id][1]-y;
      if(Math.abs(dx*v-dy*u)<=length2*1e-8&&u*dx+v*dy>=0&&u*dx+v*dy<=length2)seen.add(id);
    }
    return false;
  }
  return doc.edges.reduce((total,e)=>total+Number(e.kind==='segment'&&!included(e.a,e.b)),0);
}

export function halfPitch(s:SpiralSpec,values:Values){
  try{
    const arms=evaluateScalar(s.arms,values);
    return !s.align&&!s.subdivide&&evaluateScalar(s.shift,values)===0&&
      Number.isInteger(arms)&&arms>=5&&Math.abs(evaluateScalar(s.turn,values)*arms-180)<1e-9;
  }catch{return false;}
}

/** A numeric change to the arm count must not leave a formerly half-pitch
 * weave broken. Preserve any explicit step expression or custom geometry. */
export function editSpiral(doc:PatternDocument,values:Values,patch:Partial<SpiralSpec>){
  const s=doc.spiral;
  const next={...s,...patch};
  if(doc.fold.method==='weave'&&doc.source==='spiral'&&typeof s.turn==='number'&&
     typeof patch.arms==='number'&&patch.arms>0&&!('turn' in patch)&&halfPitch(s,values)){
    next.turn=180/patch.arms;
  }
  return {...doc,spiral:next};
}

export interface StoredRule{
  kind:'faces'|'edges'|'bands'|'anchor';
  key:string;
  label:string;
  values:Scalar[];
  target?:DesignTarget;
}
export function listDesignRules(doc:PatternDocument,mesh:Mesh):StoredRule[]{
  const kind=designKind(doc),rules=designRules(doc);
  if(kind==='radial'||!doc.fold.design)return [];
  const {vertices,faces}=identities(mesh),graph=topology(mesh);
  const entries:StoredRule[]=[];
  if(kind==='local')for(const [key,value] of Object.entries(rules.faces)){
    const index=faces.get(key);
    entries.push({kind:'faces',key,label:index===undefined?'已失效的母面':'母面 '+(index+1),
      target:index===undefined?undefined:{type:'face',index},
      values:[value.angle===undefined?'':value.angle+'°',value.scale===undefined?'':'×'+value.scale].filter(Boolean)});
  }
  const field=kind==='grid'?'bands':'edges';
  for(const rule of rules[field]){
    const a=vertices.get(rule.a),b=vertices.get(rule.b);
    const edge=a!==undefined&&b!==undefined?graph.edges.get(Math.min(a,b)+'/'+Math.max(a,b)):undefined;
    const valid=edge&&(kind==='grid'||edge.faces.length===2);
    const label=kind==='grid'?'织带':'共边';
    entries.push({kind:field,key:designEdgeKey(rule.a,rule.b),values:[rule.width],
      target:valid?{type:'edge',a:edge.a,b:edge.b}:undefined,
      label:valid?label+' '+(Math.min(edge.a,edge.b)+1)+'–'+(Math.max(edge.a,edge.b)+1):'已失效的'+label});
  }
  if(kind==='grid'&&rules.anchor!==undefined){
    const index=vertices.get(rules.anchor),valid=index!==undefined&&graph.interior(index);
    entries.unshift({kind:'anchor',key:rules.anchor,label:valid?'交点 '+(index+1):'已失效的交点',
      values:[rules.over==='vertical'?'竖压横':'横压竖'],target:valid?{type:'vertex',index}:undefined});
  }
  return entries;
}

/** Remove only the named lock, even if its old source is no longer present. */
export function removeDesignRule(doc:PatternDocument,entry:StoredRule){
  const rules=designRules(doc);
  if(entry.kind==='anchor')return rules.anchor===entry.key?setOver(doc,'vertical'):doc;
  const design={...rules};
  if(entry.kind==='faces'){
    design.faces={...rules.faces};
    delete design.faces[entry.key];
  }else{
    design[entry.kind]=rules[entry.kind].filter(e=>designEdgeKey(e.a,e.b)!==entry.key);
  }
  const layout={...doc.layout};
  const prefix=entry.kind==='faces'?'face':entry.kind==='edges'?'edge':'band';
  delete layout[prefix+':'+entry.key];
  return {...doc,layout,fold:{...doc.fold,design}};
}
