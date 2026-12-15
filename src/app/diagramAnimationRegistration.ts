import type {PreparedOrigamiModel} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/types';
import type {Mat3} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/camera';
import {BoundsIndex,type Bounds2} from '../core/boundsIndex';
import {clipConvex} from '../core/clipConvex';
import {polygonArea} from '../core/geometry';
import type {Point} from '../core/types';
import {trianglesOverlap} from '../engine/simSurfaceLayers';
import {trianglePlaneLookup,reliablePlane,sameTrianglePlane} from '../engine/simTrianglePlane';
type Row=[number,number,number];
type Point3=[number,number,number];
interface SampleMesh {cp:number[][];indices:Uint32Array;sourceFaces:number[];positions:ArrayLike<number>}

function materialCoordinates(a:number[],b:number[],c:number[],p:number[]){
  const d=(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
  if(Math.abs(d)<1e-16)return;
  const v=((p[0]-a[0])*(c[1]-a[1])-(p[1]-a[1])*(c[0]-a[0]))/d;
  const w=((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]))/d,u=1-v-w;
  if(Math.min(u,v,w)>=-1e-7)return {u,v,w,winding:Math.sign(d)};
}
/** Sample a folded position by its original paper coordinates, including
 * vertices introduced by a later crease or a different triangulation. */
export function sampleDiagramMaterialPoint(mesh:SampleMesh,p:number[]){
  for(let t=0;t<mesh.sourceFaces.length;t++){
    const i=mesh.indices[3*t],j=mesh.indices[3*t+1],k=mesh.indices[3*t+2];
    const a=mesh.cp[i],b=mesh.cp[j],c=mesh.cp[k];
    const coords=materialCoordinates(a,b,c,p);if(!coords)continue;
    const {u,v,w,winding}=coords;
    const position=[0,1,2].map(axis=>u*mesh.positions[3*i+axis]+v*mesh.positions[3*j+axis]+w*mesh.positions[3*k+axis]) as Point3;
    return {position,face:mesh.sourceFaces[t],winding};
  }
  throw Error('前后步骤的材料范围不一致，无法连续衔接。');
}

const point=(a:ArrayLike<number>,i:number):Point3=>[a[i*3],a[i*3+1],a[i*3+2]];
const sub=(a:Point3,b:Point3):Point3=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:Point3,b:Point3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a:Point3,b:Point3):Point3=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function unit(v:Point3):Point3 {
  const length=Math.hypot(...v);
  if(!Number.isFinite(length)||length===0)throw Error('固定纸面缺少可用于定位的非共线顶点。');
  return [v[0]/length,v[1]/length,v[2]/length];
}
function basis(a:Point3,b:Point3,c:Point3){
  const x=unit(sub(b,a)),z=unit(cross(x,sub(c,a)));
  return [x,cross(z,x),z];
}
/** Proper rigid transform determined by the specified material anchors.
 * A different folding branch cannot be repaired by moving individual points. */
export function registerDiagramPositions(source:ArrayLike<number>,wanted:Point3[],anchors:number[],failure:string,onRotation?:(rotation:Mat3)=>void,tolerance=2e-5):number[]{
  if(anchors.length<3||source.length!==wanted.length*3)throw Error(failure);
  const first=anchors[0],origin=point(source,first);
  let b=first,c=first,maxDistance=0,maxArea=0;
  for(const i of anchors){
    const length=Math.hypot(...sub(point(source,i),origin));
    if(length>maxDistance){maxDistance=length;b=i;}
  }
  const ab=sub(point(source,b),origin);
  for(const i of anchors){
    const area=Math.hypot(...cross(ab,sub(point(source,i),origin)));
    if(area>maxArea){maxArea=area;c=i;}
  }
  const from=basis(origin,point(source,b),point(source,c)),to=basis(wanted[first],wanted[b],wanted[c]);
  const result=wanted.flatMap((_,i)=>{
    const delta=sub(point(source,i),origin),local=from.map(axis=>dot(axis,delta));
    return [0,1,2].map(k=>wanted[first][k]+to.reduce((sum,axis,j)=>sum+axis[k]*local[j],0));
  });
  if(result.some(n=>!Number.isFinite(n))||anchors.some(i=>Math.hypot(...sub(wanted[i],point(result,i)))>tolerance))throw Error(failure);
  if(onRotation){
    // Columns of each basis are its unit world axes; R = to * transpose(from).
    const component=(r:number,c:number)=>to.reduce((sum,axis,k)=>sum+axis[r]*from[k][c],0);
    onRotation([component(0,0),component(0,1),component(0,2),component(1,0),component(1,1),component(1,2),component(2,0),component(2,1),component(2,2)]);
  }
  return result;
}

export class DiagramMaterialOrderConflict extends Error {
  constructor(){super('前后步骤的纸层关系不一致，无法连续衔接。上一步的纸面在本步合并后出现相反的上下关系，请检查前一步的山谷方向和纸层顺序。');}
}

export function mapDiagramMaterialOrders(prepared:PreparedOrigamiModel,previous:SampleMesh,orders:Row[]):Row[]{
  if(!orders.length)return [];
  const cp=prepared.fold.vertices_coords.map(p=>[p[0],-p[2]]);
  const triangle=(points:number[][],indices:Uint32Array,t:number)=>{
    const vertices=[0,1,2].map(k=>points[indices[3*t+k]] as Point);
    const [a,b,c]=vertices,x=vertices.map(p=>p[0]),y=vertices.map(p=>p[1]);
    const bounds:Bounds2=[Math.min(...x),Math.min(...y),Math.max(...x),Math.max(...y)];
    const winding=Math.sign((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));
    return {vertices,bounds,winding};
  };
  const parents=previous.sourceFaces.map((_,t)=>triangle(previous.cp,previous.indices,t));
  const index=new BoundsIndex(parents.map(p=>p.bounds));
  const tolerance=32*Number.EPSILON*cp.reduce((scale,[x,y])=>Math.max(scale,Math.abs(x),Math.abs(y)),1);
  type Patch={parent:number;child:Point[];world?:Point3[]};
  type Portion={winding:number;patches:Patch[]};
  const children=new Map<number,Map<number,Portion>>(),parentCounts=new Map<number,number>();
  const triangleFor=new Map<number,number[]>();
  for(let t=0;t<prepared.indices.length/3;t++){
    // Removing a temporary hinge can merge several old material faces in one
    // triangle. Each positive-area part carries its own previous contacts.
    const current=triangle(cp,prepared.indices,t),child=prepared.triangleSourceFaces![t];
    const center=[0,1].map(k=>current.vertices.reduce((s,p)=>s+p[k],0)/3);
    let centerCovered=false;
    for(const i of index.query(current.bounds)){
      const parent=parents[i];
      if(!trianglesOverlap(parent.vertices,current.vertices,tolerance))continue;
      const [a,b,c]=parent.vertices;
      centerCovered ||= !!materialCoordinates(a,b,c,center);
      const face=previous.sourceFaces[i],values=children.get(face)??new Map<number,Portion>();
      if(!values.has(child)){
        values.set(child,{winding:current.winding*parent.winding,patches:[]});
        parentCounts.set(child,(parentCounts.get(child)??0)+1);
      }
      values.get(child)!.patches.push({parent:i,child:current.vertices});children.set(face,values);
    }
    if(!centerCovered)throw Error('前后步骤的材料范围不一致，无法连续衔接。');
    if(!triangleFor.has(child))triangleFor.set(child,prepared.facesVertices[t]);
  }
  const rows=new Map<string,Row>();
  // An order belongs to the material area which was actually in contact.
  // A previous sheet may split across several new faces, or several faces
  // may merge after a temporary hinge disappears. Do not copy a relation
  // through a common point/edge to a daughter on the other side of the sheet.
  const positions=previous.positions;
  const plane=trianglePlaneLookup(positions instanceof Float32Array||positions instanceof Float64Array
    ?positions:Float64Array.from(positions),previous.indices);
  const world=(part:Patch)=>{
    if(part.world)return part.world;
    const cpTriangle=parents[part.parent].vertices,vertices=plane(part.parent).vertices;
    const patch=clipConvex(cpTriangle,part.child,0);
    return part.world=patch.map(p=>{
      const weights=materialCoordinates(cpTriangle[0],cpTriangle[1],cpTriangle[2],p);
      if(!weights)throw Error('前后步骤的材料范围不一致，无法连续衔接。');
      const {u,v,w}=weights;
      return [0,1,2].map(k=>u*vertices[0][k]+v*vertices[1][k]+w*vertices[2][k]) as Point3;
    });
  };
  function touches(a:Portion,b:Portion){
    for(const first of a.patches)for(const second of b.patches){
      const pa=plane(first.parent),pb=plane(second.parent);
      if(!reliablePlane(pa)||!reliablePlane(pb)||!sameTrianglePlane(pa,pb))continue;
      const drop=pa.normal.reduce((axis,n,k)=>Math.abs(n)>Math.abs(pa.normal[axis])?k:axis,0);
      const i=(drop+1)%3,j=(drop+2)%3;
      const project=(p:Point3):Point=>[p[i],p[j]];
      const cut=clipConvex(world(first).map(project),world(second).map(project),0);
      if(cut.length<3)continue;
      // A Float32 endpoint rounded on either side of a shared edge can
      // create a sliver. Bound that uncertainty in the local plane's units.
      const uncertainty=Math.max(...pa.errors.concat(pb.errors).map(p=>p[i]+p[j]));
      const perimeter=cut.reduce((sum,p,k)=>{const q=cut[(k+1)%cut.length];return sum+Math.hypot(p[0]-q[0],p[1]-q[1]);},0);
      if(Math.abs(polygonArea(cut))>perimeter*uncertainty)return true;
    }
    return false;
  }
  const normals=new Map<number,Point3>();
  const normal=(face:number)=>{
    let n=normals.get(face);
    if(!n){const [a,b,c]=triangleFor.get(face)!.map(v=>sampleDiagramMaterialPoint(previous,cp[v]).position);n=unit(cross(sub(b,a),sub(c,a)));normals.set(face,n);}
    return n;
  };
  for(const [a,b,sign] of orders)for(const [x,first] of children.get(a)??[])for(const [y,second] of children.get(b)??[]){
    if(x===y)continue;
    const divided=children.get(a)!.size>1||children.get(b)!.size>1||parentCounts.get(x)!>1||parentCounts.get(y)!>1;
    if(divided&&!touches(first,second))continue;
    const orientation=second.winding;
    const row:Row=[x,y,sign*orientation],key=x<y?`${x}:${y}`:`${y}:${x}`,old=rows.get(key);
    if(!old){rows.set(key,row);continue;}
    // FOLD expresses a pair relative to the second material face's normal.
    // Coarsening a CP can recover the same contact in both index orders.
    const expected=old[0]===x?old[2]:-old[2]*Math.sign(dot(normal(x),normal(y)));
    if(expected!==row[2])throw new DiagramMaterialOrderConflict();
  }
  return [...rows.values()];
}
