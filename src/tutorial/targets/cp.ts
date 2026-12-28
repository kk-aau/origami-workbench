import {BoundsIndex,type Bounds2} from '../../core/boundsIndex';
import {buildDiagramFold,epsilonFor,polygonArea} from '../../core/geometry';
import {distanceToLine,transform,customGeometry,displayOutlines,type Affine} from './shapes';
import {materialAreaRings} from '../../core/materialWeak';
import {diagramCPFaceLabelPoint} from '../../app/diagramCPLabels';
import {materialOrientation,materialPointInside} from '../../core/materialTraceGeometry';
import {splitMaterialHoledFace} from '../../core/materialHoleSplit';
import {hasMaterialTopology,inspectMaterialTopology} from '../../core/materialTopology';
import type {Doc,FoldGraph,Point} from '../../core/types';
import type {Fields,Resolution,TargetRef} from '../contracts';

export type CPScope=Pick<TargetRef,'documentRef'|'businessStepId'|'branchId'|'stateId'|'phase'|'viewportId'> & {revision:string;workspaceId?:'diagram'|'edit';practiceStep?:number};
export interface Candidate {
  /** Transient index in the currently resolved CP, never part of the stored locator. */
  cpFace?:number;
  kind:TargetRef['kind'];
  locator:Fields;
  rings:Point[][];
  material:string;
  identity:string;
}
export function bounds(points:Point[]):Bounds2 {
  let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
  for(const p of points){x=Math.min(x,p[0]);y=Math.min(y,p[1]);right=Math.max(right,p[0]);bottom=Math.max(bottom,p[1]);}
  return [x,y,right,bottom];
}
const compareText=(a:string,b:string)=>a<b?-1:a>b?1:0;
const unique=(rows:string[])=>[...new Set(rows)].sort();
export function ringKey(ring:Point[],epsilon:number) {
  const corners=ring.length<3?ring:ring.filter((p,i)=>{
    const prev=ring[(i+ring.length-1)%ring.length],next=ring[(i+1)%ring.length];
    return materialOrientation(prev,p,next)!==0||(p[0]-prev[0])*(next[0]-p[0])+(p[1]-prev[1])*(next[1]-p[1])<=0;
  });
  const keys=corners.map(p=>p.map(n=>Math.round(n/epsilon)).join(','));
  const first=keys.reduce((a,b)=>a<b?a:b);
  const variants:string[]=[];
  keys.forEach((key,i)=>{if(key===first)for(const dir of [-1,1])variants.push(keys.map((_,j)=>keys[(i+dir*j+keys.length)%keys.length]).join(';'));});
  return variants.sort()[0];
}
export function area(rings:Point[][]){return Math.abs(polygonArea(rings[0]))-rings.slice(1).reduce((n,r)=>n+Math.abs(polygonArea(r)),0);}
export function inside(p:Point,rings:Point[][]){return materialPointInside(p,rings[0])&&!rings.slice(1).some(r=>materialPointInside(p,r));}
export function candidate(kind:Candidate['kind'],locator:Fields,rings:Point[][],material:string):Candidate {
  return {kind,locator,rings,material,identity:JSON.stringify([kind,Object.entries(locator).sort(([a],[b])=>compareText(a,b))])};
}
export function reference(c:Candidate,s:CPScope,id=crypto.randomUUID() as string):TargetRef {
  const scope=Object.fromEntries(Object.entries(s).filter(([k,v])=>k!=='revision'&&k!=='practiceStep'&&v!==undefined)) as Omit<CPScope,'revision'>;
  return {id,...scope,workspaceId:s.workspaceId??'diagram',kind:c.kind,locator:structuredClone(c.locator),
    ...(s.workspaceId!=='edit'&&(c.kind==='point'||c.kind==='edge')?{geometryHint:{points:structuredClone(c.rings[0])}}:{})};
}
export function sameScope(t:TargetRef,s:CPScope){
  if(t.diagramStep!==undefined)return s.practiceStep===t.diagramStep&&!s.branchId&&!!s.stateId&&!!s.businessStepId&&
    !t.stateId&&!t.businessStepId&&!t.branchId&&t.documentRef===s.documentRef&&t.workspaceId==='diagram'&&s.workspaceId!=='edit'&&
    t.viewportId==='diagram-main'&&s.viewportId===t.viewportId&&t.phase==='main'&&s.phase===t.phase&&
    (t.kind==='region'||t.kind==='point'&&t.locator.drawingPoint==='model');
  return t.workspaceId===(s.workspaceId??'diagram')&&t.documentRef===s.documentRef&&t.viewportId===s.viewportId&&
    t.stateId===s.stateId&&t.businessStepId===s.businessStepId&&t.branchId===s.branchId&&t.phase===s.phase;
}
export type PickFilter='auto'|'point'|'edge'|'material-face'|'cp-region'|'region';
const unit:Affine=[1,0,0,1,0,0];
export function collectionResult(ref:TargetRef,members:readonly Resolution[],scope:CPScope):Resolution{
  if(!sameScope(ref,scope))return {status:'missing',reason:'集合与当前视口不匹配'};
  if(!members.length||members.length!==ref.members?.length)return {status:'missing',reason:'集合缺少成员'};
  const cells:Candidate[]=[],errors:string[]=[];
  members.forEach((r,i)=>{
    if(r.status!=='resolved'){errors.push(ref.members![i]+' '+r.reason);return;}
    if(r.kind==='collection'&&Array.isArray(r.geometry.parts)){
      for(const part of r.geometry.parts as {kind:Candidate['kind'];rings:Point[][];material:string}[])cells.push(candidate(part.kind,{},part.rings,part.material));
    }else cells.push(candidate(r.kind,{},r.geometry.rings as Point[][],String(r.geometry.materialId??'')));
  });
  if(errors.length){const failed=members.find(m=>m.status==='ambiguous')??members.find(m=>m.status!=='resolved');return {status:failed&&failed.status!=='resolved'?failed.status:'missing',reason:errors.join('；')};}
  const outlines=displayOutlines(cells,ref.locator.display==='merged');
  return {status:'resolved',kind:'collection',identity:JSON.stringify(members.map(m=>m.status==='resolved'&&m.identity)),revision:scope.revision,geometry:{selectionIdentities:members.flatMap(m=>m.status==='resolved'?(Array.isArray(m.geometry.selectionIdentities)?m.geometry.selectionIdentities:[m.identity]):[]),rings:outlines.flat(),outlines,parts:cells.map(c=>({kind:c.kind,material:c.material,rings:c.rings})),members:[...ref.members!]}};
}
// Classify the material side of ordinary CP boundaries, including islands and
// pockets created by creases in a concave exterior. Indexed papers already
// carry component membership and must never be flattened by this parity rule.
function ordinaryMaterial(g:FoldGraph,sources:string[][]){
  const coords=g.vertices_coords,edges=g.edges_vertices;
  const boundary=edges.flatMap((_,e)=>g.edges_assignment[e]==='B'?[e]:[]);
  const roots=coords.map((_,i)=>i);
  function root(v:number){while(v!==roots[v]){roots[v]=roots[roots[v]];v=roots[v];}return v;}
  for(const e of boundary){const [a,b]=edges[e];roots[root(a)]=root(b);}
  const ids=new Map<number,string[]>();
  for(const e of boundary){const k=root(edges[e][0]);if(!ids.has(k))ids.set(k,[]);ids.get(k)!.push(...sources[e]);}
  const labels=new Map([...ids].map(([k,value])=>[k,JSON.stringify(unique(value))]));
  const tree=new BoundsIndex(boundary.map(e=>bounds(edges[e].map(v=>coords[v]))));
  return (p:Point)=>{
    const crossed=new Set<number>();
    for(const i of tree.query([p[0],p[1],Infinity,p[1]])){
      const [u,v]=edges[boundary[i]],a=coords[u],b=coords[v];
      if((a[1]>p[1])===(b[1]>p[1]))continue;
      if(materialOrientation(a,b,p)!==Math.sign(b[1]-a[1]))continue;
      const k=root(u);if(!crossed.delete(k))crossed.add(k);
    }
    return crossed.size%2?JSON.stringify([...crossed].map(k=>labels.get(k)).sort()):undefined;
  };
}
function diagramCandidates(doc:Doc):Candidate[]{
    const rows:Candidate[]=[];
    const indexed=hasMaterialTopology(doc);
    const source=indexed?doc:{...doc,segments:[...doc.segments].sort((a,b)=>compareText(a.id,b.id))};
    const {graph:g,edgeSourceIds}=buildDiagramFold(source);
    const coords=g.vertices_coords,edges=g.edges_vertices,eps=epsilonFor(doc);
    // The target index sorts segments by stable ID. Workspace face numbers
    // come from the original CP order. Only resolve that numbering on demand.
    let liveFaces:Map<string,number|undefined>|undefined;
    const signature=(rings:Point[][])=>JSON.stringify([ringKey(rings[0],eps),rings.slice(1).map(r=>ringKey(r,eps)).sort()]);
    const workspaceFace=(rings:Point[][],f:number)=>{
      if(indexed)return f;
      if(!liveFaces){
        liveFaces=new Map();
        const graph=buildDiagramFold(doc).graph;
        graph.faces_vertices?.forEach((_,i)=>{
          const key=signature(materialAreaRings(graph,i).map(r=>r.map(v=>graph.vertices_coords[v])));
          liveFaces!.set(key,liveFaces!.has(key)?undefined:i);
        });
      }
      return liveFaces.get(signature(rings));
    };
    const materialByFace=new Map<number,string>();
    if(indexed){
      const info=inspectMaterialTopology(doc);
      if(!info.ok)throw Error(info.reason);
      for(const part of info.components){
        const boundaryIds=part.edges.filter(e=>g.edges_assignment[e]==='B').flatMap(e=>edgeSourceIds[e]);
        const key=JSON.stringify(unique(boundaryIds));
        for(const f of part.faces)materialByFace.set(f,key);
      }
    }
    const cuts=edges.flatMap(([a,b],e)=>g.edges_assignment[e]==='F'&&!(g.edges_faces?.[e]?.length)?[{a,b,e}]:[]);
    const cutIndex=new BoundsIndex(cuts.map(c=>bounds([coords[c.a],coords[c.b]])));
    const paperAt=indexed?undefined:ordinaryMaterial(g,edgeSourceIds);
    for(const [f] of (g.faces_vertices??[]).entries()){
      const rings=materialAreaRings(g,f);
      const physical=rings.map(r=>r.map(v=>coords[v]));
      let material=materialByFace.get(f);
      if(paperAt){const label=diagramCPFaceLabelPoint(g,f);if(!label)throw Error('无法确认面内采样点，可使用自定义区域');material=paperAt(label.point);}
      if(!material)continue;
      const faceEdges=[...(g.faces_edges?.[f]??[]),...(g.faces_holeEdges?.[f]??[]).flat()];
      const sources=(ids:number[],shape:Point[][])=>{
        const edgeKey=(a:Point,b:Point)=>JSON.stringify([a,b].sort((p,q)=>p[0]-q[0]||p[1]-q[1]));
        const sides=new Set(shape.flatMap(r=>r.map((p,i)=>edgeKey(p,r[(i+1)%r.length]))));
        return unique(ids.filter(e=>sides.has(edgeKey(coords[edges[e][0]],coords[edges[e][1]]))).flatMap(e=>edgeSourceIds[e]));
      };
      const materialId=material;
      const locator=(shape:Point[][],ids:number[])=>({materialId,outerSignature:ringKey(shape[0],eps),
        holeSignatures:shape.slice(1).map(r=>ringKey(r,eps)).sort(),sourceIds:sources(ids,shape)});
      const faceLocator=locator(physical,faceEdges);
      const region=(shape:Point[][],fields:typeof faceLocator)=>
        candidate('cp-region',{...fields,policy:'material-boundary-and-creases-v1'},shape,materialId);
      rows.push({...candidate('material-face',faceLocator,physical,materialId),get cpFace(){return workspaceFace(physical,f);}});
      const local=cutIndex.query(bounds(physical[0])).map(i=>cuts[i]).filter(({a,b})=>
        inside([(coords[a][0]+coords[b][0])/2,(coords[a][1]+coords[b][1])/2],physical));
      if(!local.length){rows.push(region(physical,faceLocator));continue;}
      const edgeMap=new Map(faceEdges.map(e=>[edges[e].slice().sort((a,b)=>a-b).join(','),e]));
      const boundary=rings.map((row,i)=>{
        const vertices=(polygonArea(row.map(v=>coords[v]))>0)===(i===0)?row:[...row].reverse();
        return {vertices,edges:vertices.map((v,j)=>{
          const e=edgeMap.get([v,vertices[(j+1)%vertices.length]].sort((a,b)=>a-b).join(','));
          if(e===undefined)throw Error('纸面来源边缺失，无法建立教学区域');return e;
        })};
      });
      let total=0;
      for(const part of splitMaterialHoledFace(coords,boundary,local,true)){
        const shape=materialAreaRings({...g,faces_vertices:[part.vertices],faces_holes:[(part.holes??[]).map(h=>h.vertices)]},0).map(r=>r.map(v=>coords[v]));
        total+=area(shape);
        rows.push(region(shape,locator(shape,[...part.edges,...(part.holes??[]).flatMap(h=>h.edges)])));
      }
      if(Math.abs(total-area(physical))>Math.max(eps*eps,area(physical)*1e-9))throw Error('视觉区域面积与材料不一致');
    }
    const incident=coords.map(()=>new Set<string>());
    for(const [e,[a,b]] of edges.entries()){
      const sourceIds=unique(edgeSourceIds[e]);
      for(const v of [a,b])for(const id of sourceIds)incident[v].add(id);
      const line=[coords[a],coords[b]];
      rows.push(candidate('edge',{grain:'atomic',sourceIds,assignment:g.edges_assignment[e],endpoints:ringKey(line,eps)},[line],''));
    }
    coords.forEach((p,i)=>rows.push(candidate('point',{position:ringKey([p],eps),sourceIds:unique([...incident[i]])},[[p]],'')));
    for(const s of source.segments)if(s.assignment!=='A'){
      rows.push(candidate('edge',{grain:'source',segmentId:s.id,assignment:s.assignment,endpoints:ringKey([s.a,s.b],eps)},[[s.a,s.b]],''));
    }
    return rows;
}
export class GeometryTargetIndex {
  private readonly boxes:BoundsIndex;
  private readonly identities=new Map<string,Candidate[]>();
  constructor(readonly rows:Candidate[],private readonly autoArea:'cp-region'|'material-face'='cp-region',readonly frontFaceAt?:(p:Point)=>Candidate|undefined) {
    this.boxes=new BoundsIndex(this.rows.map(row=>bounds(row.rings[0])));
    for(const c of this.rows){const matches=this.identities.get(c.identity)??[];matches.push(c);this.identities.set(c.identity,matches);}
  }
  hit(p:Point,kind:Candidate['kind']){
    return this.boxes.query([p[0],p[1],p[0],p[1]]).map(i=>this.rows[i]).filter(c=>c.kind===kind&&inside(p,c.rings)).sort((a,b)=>compareText(a.identity,b.identity));
  }
  pick(p:Point,kind:PickFilter,m:Affine=unit,pixels=6,grain='atomic'):Candidate[]{
    const [a,b,c,d]=m,det=Math.abs(a*d-b*c);
    if(!det||kind==='region')return [];
    const dx=pixels*Math.hypot(d,c)/det,dy=pixels*Math.hypot(b,a)/det,screen=transform(p,m);
    const ranked:{row:Candidate;rank:number;distance:number}[]=[],nearby:{row:Candidate;rank:number;distance:number}[]=[];
    const onPaper=new Set<string>();
    for(const i of this.boxes.query([p[0]-dx,p[1]-dy,p[0]+dx,p[1]+dy])){
      const row=this.rows[i];
      if(kind==='auto'?(row.kind==='material-face'||row.kind==='cp-region')&&row.kind!==this.autoArea:row.kind!==kind)continue;
      const line=row.rings[0],first=transform(line[0],m);
      if(row.kind==='point'||row.kind==='edge'){
        if(row.kind==='edge'&&row.locator.grain!==grain)continue;
        const dist=row.kind==='point'?Math.hypot(first[0]-screen[0],first[1]-screen[1]):distanceToLine(screen,first,transform(line[1],m));
        if(dist<=pixels)ranked.push({row,rank:row.kind==='point'?0:1,distance:dist});
      }else {
        const contained=inside(p,row.rings);
        if(contained){onPaper.add(row.material);ranked.push({row,rank:2,distance:0});continue;}
        let edgeDistance=Infinity;
        for(const ring of row.rings)for(let j=0;j<ring.length;j++)edgeDistance=Math.min(edgeDistance,distanceToLine(screen,transform(ring[j],m),transform(ring[(j+1)%ring.length],m)));
        if(edgeDistance<1e-6){onPaper.add(row.material);ranked.push({row,rank:2,distance:0});}
        else if(edgeDistance<=Math.min(1.25,pixels))nearby.push({row,rank:2,distance:edgeDistance});
      }
    }
    for(const item of nearby)if(onPaper.has(item.row.material))ranked.push(item);
    const front=ranked.length>1&&(kind==='material-face'||kind==='auto')?this.frontFaceAt?.(p):undefined;
    return ranked.sort((x,y)=>x.rank-y.rank||x.distance-y.distance||Number(y.row===front)-Number(x.row===front)||compareText(x.row.identity,y.row.identity)).map(x=>x.row);
  }
  enclosed(from:Point,to:Point,filter:PickFilter,grain:string){
    const [x,y,r,b]=bounds([from,to]);
    return this.boxes.query([x,y,r,b]).map(i=>this.rows[i]).filter(c=>
      (filter==='auto'?c.kind==='point'||c.kind==='edge'||c.kind===this.autoArea:c.kind===filter)&&(c.kind!=='edge'||c.locator.grain===grain)&&
      c.rings.every(ring=>ring.every(([a,bottom])=>a>=x&&a<=r&&bottom>=y&&bottom<=b)));
  }
  resolve(ref:TargetRef,scope:CPScope):Resolution {
    if(!sameScope(ref,scope))return {status:'missing',reason:'文档、业务步骤或 CP 视口不匹配'};
    if(ref.kind==='region'){
      try{return {status:'resolved',identity:candidate('region',ref.locator,[],'').identity,kind:'region',revision:scope.revision,geometry:{rings:customGeometry(ref.locator)}};}
      catch(error){return {status:'missing',reason:String(error)};}
    }
    const key=candidate(ref.kind,ref.locator,[],'').identity;
    const matches=this.identities.get(key);
    if(!matches?.length)return {status:'missing',reason:'原几何已改变，请重新绑定'};
    if(matches.length!==1)return {status:'ambiguous',reason:'无法唯一识别材料来源，请重新绑定'};
    const hit=matches[0];
    const cpFace=scope.viewportId==='card-after'?hit.cpFace:undefined;
    return {status:'resolved',identity:key,kind:ref.kind,revision:scope.revision,geometry:{rings:hit.rings,materialId:hit.material,...cpFace===undefined?{}:{cpFace}}};
  }
}
export class CPTargetIndex extends GeometryTargetIndex {
  constructor(doc:Doc){super(diagramCandidates(doc));}
}
const cache=new WeakMap<Doc,{revision:string;index:CPTargetIndex}>();
export function cpTargets(doc:Doc,revision:string){
  const old=cache.get(doc);
  if(old?.revision===revision)return old.index;
  const index=new CPTargetIndex(doc);cache.set(doc,{revision,index});return index;
}
