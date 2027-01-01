import {containsMaterialPoint} from '../diagramAnimationAnchor';
import {collinearOverlap,distance,interpolateMaterialPoint,parameter} from '../../core/geometry';
import type {Point} from '../../core/types';
import {edgeKey,type CoLine,type CoMesh,type CoMove,type CoSeam,type CoSelection,type CoTree} from './protocol';

/** Distances are relative to the press, not the center of the handle. */
export function seamMove(seam:CoSeam,offset:number):CoMove|null {
  const {first,second,axis,position,min,max}=seam;
  if(!Number.isFinite(offset)||min>position||max<position)return null;
  const steps=Math.sign(offset)*Math.round(Math.abs(offset));
  const delta=Math.min(max,Math.max(min,position+steps))-position;
  return delta?{first,second,axis,position,delta}:null;
}

export function seamLine({axis,position,start,end}:CoSeam,grid:number,delta=0){
  const at=(along:number):Point=>axis==='x'?[(position+delta)/grid,along/grid]:[along/grid,(position+delta)/grid];
  return {a:at(start),b:at(end),center:at((start+end)/2)};
}

export type PaperAssignment=CoMesh['assignments'][number];
export function lineAssignment(line:CoLine):PaperAssignment {
  return line.border?'B':line.angle<0?'M':line.angle>0?'V':'F';
}

const same=(a:Point,b:Point)=>a[0]===b[0]&&a[1]===b[1];
const pair=(a:number,b:number)=>a<b?a+'_'+b:b+'_'+a;

/** A failed manual reconstruction can leave just a drawing and an older
 * reference mesh. Only keep indices when the actual segments still match. */
export function paperIndex(mesh:CoMesh,lines:CoLine[]){
  const linked=mesh.edges.length===lines.length&&mesh.edges.every(([i,j],k)=>{
    const {a,b}=lines[k],u=mesh.xy[i],v=mesh.xy[j];
    return same(a,u)&&same(b,v)||same(a,v)&&same(b,u);
  });
  const polygons=linked?mesh.faces.map(face=>face.map(v=>mesh.xy[v])):[];
  const byPair=new Map<string,number[]>();
  if(linked)mesh.faces.forEach((face,f)=>face.forEach((v,i)=>{
    const key=pair(v,face[(i+1)%face.length]);
    if(!byPair.has(key))byPair.set(key,[]);
    byPair.get(key)!.push(f);
  }));
  const incident=linked?mesh.edges.map(([a,b])=>byPair.get(pair(a,b))??[]):[];
  const assignments=lines.map((line,i)=>linked&&line.angle===mesh.angles[i]&&!line.border
    ?mesh.assignments[i]:lineAssignment(line));
  const packed=linked&&mesh.regions.some(r=>r.rects.length>0);
  return {linked,polygons,incident,assignments,packed};
}
export type PaperIndex=ReturnType<typeof paperIndex>;

export function regionSelection(mesh:CoMesh,tree:CoTree,region:number):CoSelection {
  const sticks=mesh.regions[region]?.sticks;
  if(!sticks)return {};
  const stick=mesh.regions[region].kind!=='reserved'&&sticks.length===1&&tree.edges.some(e=>edgeKey(e)===sticks[0])?sticks[0]:undefined;
  return stick?{region,stick}:{region};
}
export function faceSelection(mesh:CoMesh,tree:CoTree,face:number):CoSelection {
  const region=mesh.faceRegions[face];
  return region==null?{face}:{face,...regionSelection(mesh,tree,region)};
}
export function markedRegions(mesh:CoMesh,tree:CoTree,selection:CoSelection) {
  const {node,stick,face,region}=selection;
  const id=face==null?region:mesh.faceRegions[face];
  if(id!=null)return new Set([id]);
  const keys=new Set(stick?[stick]:tree.edges.filter(e=>e.n1===node||e.n2===node).map(edgeKey));
  return new Set(mesh.regions.flatMap((r,i)=>r.sticks.some(s=>keys.has(s))?[i]:[]));
}

/** A preview may reorder or split all regions. Carry only branch identities
 * across the two frames, never the committed face, region or edge number. */
export function previewRegions(source:CoMesh,frame:CoMesh,tree:CoTree,selection:CoSelection,seam?:CoSeam){
  const sticks=new Set<string>();
  if(seam){sticks.add(seam.first);sticks.add(seam.second);}
  else if(selection.stick)sticks.add(selection.stick);
  else for(const id of markedRegions(source,tree,selection)){
    for(const key of source.regions[id]?.sticks??[])sticks.add(key);
  }
  return new Set(frame.regions.flatMap((r,i)=>r.sticks.some(key=>sticks.has(key))?[i]:[]));
}

function nearestPoint(p:Point,{a,b}:CoLine){
  return interpolateMaterialPoint(a,b,Math.max(0,Math.min(1,parameter(p,{a,b}))));
}
export function pickPaper(mesh:CoMesh,tree:CoTree,lines:CoLine[],index:PaperIndex,p:Point,radius:number,layout:boolean):CoSelection {
  // Upstream assigns the whole face by its vertex mean. A single face can
  // cross several packing rectangles, so a layout hit is a region, not a face.
  if(layout&&index.packed){
    const x=p[0]*mesh.grid,y=p[1]*mesh.grid;
    const region=mesh.regions.findIndex(r=>r.rects.some(([u,v,w,h])=>x>=u&&x<=u+w&&y>=v&&y<=v+h));
    return region<0?{}:regionSelection(mesh,tree,region);
  }
  let edge=-1,best=radius;
  if(!layout)lines.forEach((line,i)=>{
    const d=distance(p,nearestPoint(p,line));
    if(d<best){best=d;edge=i;}
  });
  if(edge>=0){
    const adjacent=index.incident[edge]??[];
    // A click exactly on a shared crease does not choose a side.
    const face=adjacent.length===1?adjacent[0]:adjacent.find(f=>containsMaterialPoint(p,index.polygons[f],1e-12,true));
    if(face!=null)return {edge,...faceSelection(mesh,tree,face)};
    const r=mesh.faceRegions[adjacent[0]];
    if(r!=null&&adjacent.every(f=>mesh.faceRegions[f]===r))return {edge,...regionSelection(mesh,tree,r)};
    return {edge};
  }
  const face=index.polygons.findIndex(poly=>containsMaterialPoint(p,poly,1e-12));
  if(face>=0)return faceSelection(mesh,tree,face);
  return {};
}

/** Snapping is a screen-space convenience only. Copy source vertices exactly,
 * never quantize geometry on import, selection, or angle edits. */
export function snapPaperPoint(p:Point,lines:CoLine[],grid:number,radius:number):Point|null {
  const clamp=(x:number)=>Math.min(1,Math.max(0,x));
  const fallback:Point=[clamp(p[0]),clamp(p[1])];
  if(distance(p,fallback)>radius)return null;
  if(radius===0)return fallback;
  let best=radius,hit:Point|null=null;
  function consider(q:Point){
    const d=distance(p,q);
    if(d<best){best=d;hit=q;}
  }
  for(const line of lines){consider(line.a);consider(line.b);}
  if(hit)return hit;
  if(grid>0)consider([Math.round(fallback[0]*grid)/grid,Math.round(fallback[1]*grid)/grid]);
  if(hit)return hit;
  for(const line of lines)consider(nearestPoint(p,line));
  return hit??fallback;
}

export function addPaperLine(lines:CoLine[],a:Point,b:Point):CoLine[]|string {
  if(![...a,...b].every(n=>Number.isFinite(n)&&n>=0&&n<=1))return '请在纸面内取点';
  if(same(a,b))return '请选择不同的终点';
  if(a.some((x,i)=>(x===0||x===1)&&x===b[i]))return '纸边已锁定';
  const draft={a,b,id:'',assignment:'V' as const,angle:180};
  if(lines.some(line=>collinearOverlap(draft,{...line,id:'',assignment:lineAssignment(line)},1e-12)))return '与已有线段重叠';
  return [...lines,{a,b,border:false,angle:180}];
}

export function changePaperLine(lines:CoLine[],edge:number,angle:number|null){
  const line=lines[edge];
  if(!line||line.border||angle===line.angle)return lines;
  if(angle==null)return lines.filter((_,i)=>i!==edge);
  if(!Number.isFinite(angle)||Math.abs(angle)>180)return lines;
  return lines.map((l,i)=>i===edge?{...l,angle}:l);
}
