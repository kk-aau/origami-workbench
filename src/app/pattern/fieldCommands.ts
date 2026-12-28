import type {Mesh,PatternDocument,Resolve,Scalar} from './model';
import type {DesignRules,DesignTarget,FieldWire} from './fieldTypes';
import {designEdgeKey,isRadialSource} from './methods';
import {dependencies} from './expressions';

type FaceRule=DesignRules['faces'][string];
type Edge={a:number;b:number};
type StoredEdge=DesignRules['edges'][number];
type Patch={angle?:Scalar|null;scale?:Scalar|null};
const edgeKey=(a:number,b:number)=>a<b?a+'/'+b:b+'/'+a;
const defaults=():DesignRules=>({faces:{},edges:[],bands:[],over:'vertical',handed:1});

export function designRules(doc:PatternDocument):DesignRules{
  return doc.fold.design??defaults();
}

export function designKind(doc:PatternDocument):FieldWire['kind']{
  return doc.fold.method==='weave'?(isRadialSource(doc)?'radial':'grid'):'local';
}

function requireMethod(doc:PatternDocument){
  if(doc.fold.method!=='local'&&doc.fold.method!=='weave')throw Error('请先选择局部扭转或母网编织。');
  return designKind(doc);
}

function edited(doc:PatternDocument,patch:Partial<DesignRules>):PatternDocument{
  return {...doc,fold:{...doc.fold,design:{...designRules(doc),...patch}}};
}

function vertexId(mesh:Mesh,index:number){
  const id=mesh.vertexIds?.[index];
  if(!id||!Number.isInteger(index))throw Error('母点标识缺失，请刷新母网后重新选择。');
  return id;
}

// Tile IDs are part of the old file format. Namespace generated spiral faces
// here so a sketch called "spiral-center" can never inherit a spiral rule.
export function faceId(mesh:Mesh,index:number){
  const id=mesh.faceIds[index];
  if(!id||!Number.isInteger(index))throw Error('母面已失效，请重新选择。');
  const first=mesh.vertexIds?.[0];
  if(!first?.startsWith('@s:'))return id;
  const [source,m,n]=first.split(':');
  const cap=id.startsWith('spiral-cap-')||id==='spiral-center';
  const layers=mesh.vertices.length/Number(m)-Number(n)-2;
  return [source,m,n,id+(cap?'-'+layers:'')].join(':');
}

function indexById(ids:string[],count:number){
  const map=new Map(ids.map((id,i)=>[id,i]));
  if(ids.length!==count||map.size!==count||ids.some(id=>!id))throw Error('母网标识重复或缺失，请重新生成母网。');
  return map;
}

export function identities(mesh:Mesh){
  return {
    vertices:indexById(mesh.vertexIds??[],mesh.vertices.length),
    faces:indexById(mesh.faceIds.map((_,i)=>faceId(mesh,i)),mesh.faces.length)
  };
}

/** A detach keeps the ordered incidence map. Only transfer a rule if its full
 * old identity resolves. Unmatched rules remain visible as stale references. */
export function detachDesign(rules:DesignRules,mesh:Mesh,next:PatternDocument):DesignRules{
  const ids=identities(mesh);
  const vertex=(id:string)=>next.points[ids.vertices.get(id)??-1]?.id??id;
  const move=(from:string,to:string)=>{
    if(from===to||!next.layout[from])return;
    next.layout[to]=next.layout[from];delete next.layout[from];
  };
  const edge=(prefix:string)=>(rule:StoredEdge)=>{
    const a=vertex(rule.a),b=vertex(rule.b);
    move(prefix+designEdgeKey(rule.a,rule.b),prefix+designEdgeKey(a,b));
    return {...rule,a,b};
  };
  const faces=Object.fromEntries(Object.entries(rules.faces).map(([id,v])=>{
    const to=next.faces[ids.faces.get(id)??-1]?.id??id;
    move('face:'+id,'face:'+to);
    return [to,v];
  }));
  return {...rules,faces,edges:rules.edges.map(edge('edge:')),bands:rules.bands.map(edge('band:')),
    ...(rules.anchor!==undefined?{anchor:vertex(rules.anchor)}:{})};
}

export function topology(mesh:Mesh){
  const edges=new Map<string,Edge&{faces:number[]}>();
  const neighbors=mesh.vertices.map(()=>new Set<number>());
  for(const [f,ring] of mesh.faces.entries())ring.forEach((a,i)=>{
    const b=ring[(i+1)%ring.length],key=edgeKey(a,b);
    const edge=edges.get(key)??{a,b,faces:[]};
    edge.faces.push(f);edges.set(key,edge);
    neighbors[a].add(b);neighbors[b].add(a);
  });
  const interior=(v:number)=>neighbors[v]?.size===4&&[...neighbors[v]].every(w=>edges.get(edgeKey(v,w))?.faces.length===2);
  return {edges,neighbors,interior};
}

type Topology=ReturnType<typeof topology>;
function band(mesh:Mesh,{neighbors,edges}:Topology,a:number,b:number){
  if(!edges.has(edgeKey(a,b)))throw Error('请选择织带上的母边。');
  // Two consecutive segments each meet the transverse grid line within
  // 1e-8 of a right angle. Compare directions locally, independent of pitch.
  const reached=new Set([a,b]),parts=[{a,b}],queue=[[a,b],[b,a]];
  for(const [from,i] of queue){
    const [x,y]=mesh.vertices[i],[u,v]=mesh.vertices[from];
    for(const j of neighbors[i]){
      if(reached.has(j))continue;
      const [s,t]=mesh.vertices[j];
      if((s-x)*(u-x)+(t-y)*(v-y)>=0)continue;
      if(Math.abs((s-x)*(v-y)-(t-y)*(u-x))>2e-8*Math.hypot(u-x,v-y)*Math.hypot(s-x,t-y))continue;
      reached.add(j);queue.push([i,j]);
      parts.push({a:i,b:j});
    }
  }
  return parts;
}

export function bandEdges(mesh:Mesh,a:number,b:number):Edge[]{
  return band(mesh,topology(mesh),a,b);
}

function colors(mesh:Mesh,indices:number[]){
  const selected=new Set(indices),adjacent=mesh.faces.map(()=>[] as number[]);
  for(const {faces} of topology(mesh).edges.values())if(faces.length===2){
    const [a,b]=faces;
    adjacent[a].push(b);adjacent[b].push(a);
  }
  const result=new Map<number,number>();
  for(const start of selected){
    if(result.has(start))continue;
    result.set(start,1);
    const queue=[start];
    for(const f of queue)for(const g of adjacent[f])if(selected.has(g)){
      const sign=-result.get(f)!;
      if(!result.has(g)){result.set(g,sign);queue.push(g);}
      else if(result.get(g)!==sign)throw Error(`母面 ${g+1} 所在选区含奇数环，无法按共边交替，请缩小选区。`);
    }
  }
  return result;
}

export function readFaceRule(doc:PatternDocument,mesh:Mesh,index:number):FaceRule{
  return designRules(doc).faces[faceId(mesh,index)]??{};
}

export function setFaceRules(doc:PatternDocument,mesh:Mesh,indices:number[],patch:Patch,mode:'same'|'alternate'='same'):PatternDocument{
  if(requireMethod(doc)!=='local'||!indices.length)throw Error('请在局部扭转中选择母面。');
  if(mode==='alternate'&&patch.angle==null)throw Error('相邻母面交替需要指定角度。');
  const ids=indices.map(i=>faceId(mesh,i));
  const signs=mode==='alternate'?colors(mesh,indices):undefined;
  const faces={...designRules(doc).faces};
  for(const [k,id] of ids.entries()){
    const rule={...faces[id]};
    for(const key of ['angle','scale'] as const){
      let value=patch[key];
      if(value===undefined)continue;
      if(value===null){delete rule[key];continue;}
      if(key==='angle'&&signs?.get(indices[k])===-1)value=typeof value==='number'?-value:'-('+value+')';
      dependencies(value);
      rule[key]=value;
    }
    if(rule.angle!==undefined||rule.scale!==undefined)faces[id]=rule;
    else delete faces[id];
  }
  return edited(doc,{faces});
}

function keys(mesh:Mesh,edges:Edge[]){
  return new Set(edges.map(({a,b})=>designEdgeKey(vertexId(mesh,a),vertexId(mesh,b))));
}

export function readEdgeWidth(doc:PatternDocument,mesh:Mesh,a:number,b:number):Scalar|undefined{
  const kind=designKind(doc),rules=designRules(doc);
  const list=kind==='local'?rules.edges:rules.bands;
  if(kind==='radial'||!list.length)return;
  const match=keys(mesh,kind==='grid'?bandEdges(mesh,a,b):[{a,b}]);
  // Separate bands can become collinear after a geometry change. Preserve a
  // formula binding even when an equal numeric value occurs first in history.
  let numeric:number|undefined;
  for(const entry of list){
    if(!match.has(designEdgeKey(entry.a,entry.b)))continue;
    if(typeof entry.width==='string')return entry.width;
    numeric??=entry.width;
  }
  return numeric;
}

export function setEdgeWidth(doc:PatternDocument,mesh:Mesh,a:number,b:number,width:Scalar|null):PatternDocument{
  const kind=requireMethod(doc),graph=topology(mesh);
  if(kind==='radial')throw Error('螺旋编织请调整风筝格缩放。');
  if(kind==='local'&&graph.edges.get(edgeKey(a,b))?.faces.length!==2)throw Error('请选择两个母面之间的共边。');
  const key=kind==='grid'?'bands':'edges';
  const match=keys(mesh,kind==='grid'?band(mesh,graph,a,b):[{a,b}]);
  const list=designRules(doc)[key].filter(e=>!match.has(designEdgeKey(e.a,e.b)));
  const next=edited(doc,{[key]:list});
  if(width!==null){
    dependencies(width);
    const entry={a:vertexId(mesh,a),b:vertexId(mesh,b),width};
    list.push(entry);
    if(kind==='grid'){
      const target='band:'+designEdgeKey(entry.a,entry.b);
      const previous=designRules(doc).bands.find(e=>match.has(designEdgeKey(e.a,e.b)));
      const prior=previous&&'band:'+designEdgeKey(previous.a,previous.b);
      if(prior&&target!==prior&&doc.layout[prior]){
        next.layout={...doc.layout,[target]:doc.layout[prior]};
        delete next.layout[prior];
      }
    }
  }
  return next;
}

export function setCrossing(doc:PatternDocument,mesh:Mesh,vertex:number,over:DesignRules['over']):PatternDocument{
  if(requireMethod(doc)!=='grid'||!topology(mesh).interior(vertex))throw Error('请选择方格内部的四价交点。');
  return edited(doc,{anchor:vertexId(mesh,vertex),over});
}

export function setOver(doc:PatternDocument,over:DesignRules['over']):PatternDocument{
  if(requireMethod(doc)!=='grid')throw Error('请先选择方格编织。');
  const next=edited(doc,{over});
  delete next.fold.design!.anchor;
  return next;
}

export function setHanded(doc:PatternDocument,handed:DesignRules['handed']):PatternDocument{
  if(requireMethod(doc)!=='radial')throw Error('请先选择螺旋编织。');
  return edited(doc,{handed});
}

export function resetDesign(doc:PatternDocument,mesh?:Mesh,targets?:DesignTarget[]):PatternDocument{
  const kind=requireMethod(doc);
  if(kind==='radial')return setHanded(doc,1);
  if(!targets)return kind==='local'?edited(doc,{faces:{},edges:[]}):setOver(edited(doc,{bands:[]}),'vertical');
  if(!mesh)throw Error('请先选择母网对象。');
  let next=doc;
  if(kind==='local'){
    const indices=targets.flatMap(t=>t.type==='face'?[t.index]:[]);
    if(indices.length)next=setFaceRules(next,mesh,indices,{angle:null,scale:null});
  }
  for(const target of targets){
    if(target.type==='edge')next=setEdgeWidth(next,mesh,target.a,target.b,null);
    if(kind==='grid'&&target.type==='vertex')next=setOver(next,'vertical');
  }
  return next;
}

function bounded(value:number,label:string,lo:number,hi:number,open=false){
  if(!Number.isFinite(value)||(open?value<=lo:value<lo)||value>hi)
    throw Error(`${label}须${open?'大于':'不小于'} ${lo} 且不超过 ${hi}。`);
  return value;
}

function stale(label:string):never{
  throw Error(`${label}的局部规则已失效，请撤销母网变更或清除当前折法的局部设置。`);
}

/** Only the active rule family is resolved. The custom envelope always
 * carries numeric angle, scale and width, including inactive placeholders. */
export function compileDesign(doc:PatternDocument,mesh:Mesh,resolve:Resolve){
  const kind=requireMethod(doc),rules=designRules(doc),{fold}=doc;
  const design:FieldWire={kind,width:.4,faces:[],edges:[],over:'vertical',handed:1};
  const radial=kind==='radial';
  const angle=kind==='grid'?69.95:bounded(resolve(fold.angle),'扭转角',radial?60:-80,radial?78:80);
  const scale=kind==='grid'?.5421316843774445:bounded(resolve(fold.scale),'缩放',radial?.4:.1,radial?.65:.85);
  const ids=identities(mesh);
  if(radial){
    design.handed=rules.handed;
    return {angle,scale,design};
  }
  const graph=topology(mesh);
  if(kind==='grid'){
    design.width=bounded(resolve(fold.width),'织带宽度',.05,.90,true);
    design.over=rules.over;
    if(rules.anchor!==undefined){
      const vertex=ids.vertices.get(rules.anchor);
      if(vertex===undefined||!graph.interior(vertex))stale('穿压交点');
      design.anchor=vertex;
    }
  }else{
    for(const [id,rule] of Object.entries(rules.faces)){
      const face=ids.faces.get(id);
      if(face===undefined)stale('母面 '+id);
      const lock:FieldWire['faces'][number]={face};
      if(rule.angle!==undefined)lock.angle=bounded(resolve(rule.angle),`母面 ${face+1} 的角度`,-80,80);
      if(rule.scale!==undefined)lock.scale=bounded(resolve(rule.scale),`母面 ${face+1} 的缩放`,.1,.85);
      if(rule.angle===undefined&&rule.scale===undefined)throw Error(`母面 ${face+1} 的规则缺少角度或缩放。`);
      design.faces.push(lock);
    }
    design.faces.sort((a,b)=>a.face-b.face);
  }

  const seen=new Set<string>(),widths=new Map<string,number>();
  for(const [i,rule] of (kind==='grid'?rules.bands:rules.edges).entries()){
    const a=ids.vertices.get(rule.a),b=ids.vertices.get(rule.b);
    const name=kind==='grid'?'织带':'共边';
    if(a===undefined||b===undefined)stale(`第 ${i+1} 条${name}`);
    const key=edgeKey(a,b),edge=graph.edges.get(key);
    const label=`母边 ${a+1}–${b+1}`;
    if(!edge||kind==='local'&&edge.faces.length!==2)stale(label);
    if(seen.has(key))throw Error(label+' 的宽度重复指定，请清除重复规则。');
    seen.add(key);
    const width=bounded(resolve(rule.width),label+' 的宽度',kind==='grid'?.05:0,kind==='grid'?.90:10,true);
    if(kind==='grid'){
      if(widths.has(key)){
        if(widths.get(key)!==width)throw Error(label+' 所在织带有不同的宽度，请重新设置整条织带。');
        continue;
      }
      for(const part of band(mesh,graph,a,b))widths.set(edgeKey(part.a,part.b),width);
    }
    design.edges.push({a:Math.min(a,b),b:Math.max(a,b),width});
  }
  design.edges.sort((u,v)=>u.a-v.a||u.b-v.b);
  return {angle,scale,design};
}
