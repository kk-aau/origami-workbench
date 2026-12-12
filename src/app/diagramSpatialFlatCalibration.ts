import {applyRigidFoldTransform,type RigidFoldPoint3 as Vec} from '../core/rigidFoldGeometry';
import {polygonArea} from '../core/geometry';
import {materialFaceContainsMark,materialFaceRings} from '../core/materialRings';
import type {FoldGraph} from '../core/types';
import {flatHingeGroups} from './diagramSpatialLayerSolver';
import type {DiagramSpatialPose} from './diagramSpatialPose';

const closureMm=1e-10;
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const sub=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const addScaled=(p:Vec,d:Vec,t:number):Vec=>[p[0]+t*d[0],p[1]+t*d[1],p[2]+t*d[2]];
const cross=(a:Vec,b:Vec):Vec=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=(v:Vec):Vec=>{const n=Math.hypot(...v);return [v[0]/n,v[1]/n,v[2]/n];};
type Plane={origin:Vec;normal:Vec};
const column=(r:number[],i:number):Vec=>[r[i],r[i+3],r[i+6]];

// Fit only an achieved flat-hinge component. Corners of the stationary
// face fix the intercept and any slopes they determine on adjacent planes.
function fitPlane(points:Vec[],rotation:number[],fixed:Vec[],noise:number,orthogonal?:Vec):Plane|undefined{
  const x=column(rotation,0),y=column(rotation,1),z=column(rotation,2);
  const centers=fixed.length?fixed:points;
  const center=centers.reduce((sum,p)=>addScaled(sum,sub(p,centers[0]),1/centers.length),[0,0,0] as Vec);
  const origin=addScaled(centers[0],center,1);
  const local=(p:Vec):Vec=>{const d=sub(p,origin);return [dot(x,d),dot(y,d),dot(z,d)];};
  const coords=points.map(local),pins=fixed.map(local);
  const second=pins.reduce((best,p)=>Math.hypot(p[0],p[1])>Math.hypot(best[0],best[1])?p:best,[0,0,0] as Vec);
  const length=Math.hypot(second[0],second[1]);
  let sx:number,sy:number;
  if(length>noise){
    const dx=second[0]/length,dy=second[1]/length;
    const axis=(p:Vec)=>dx*p[0]+dy*p[1];
    const along=pins.reduce((sum,p)=>sum+axis(p)*p[2],0)/pins.reduce((sum,p)=>sum+axis(p)**2,0);
    const across=(p:Vec)=>dx*p[1]-dy*p[0],height=(p:Vec)=>p[2]-along*(dx*p[0]+dy*p[1]);
    const third=pins.reduce((best,p)=>Math.abs(across(p))>Math.abs(across(best))?p:best,second);
    let slope:number;
    if(Math.abs(across(third))>closureMm)slope=height(third)/across(third);
    else{
      let qq=0,qz=0,scale=0;
      for(const p of coords){const q=across(p);qq+=q*q;qz+=q*height(p);scale+=p[0]*p[0]+p[1]*p[1];}
      if(qq<=64*Number.EPSILON*scale)return;
      slope=qz/qq;
    }
    sx=along*dx-slope*dy;sy=along*dy+slope*dx;
  }else{
    let xx=0,xy=0,yy=0,xz=0,yz=0;
    for(const [u,v,h] of coords){xx+=u*u;xy+=u*v;yy+=v*v;xz+=u*h;yz+=v*h;}
    const det=xx*yy-xy*xy;
    if(det<=64*Number.EPSILON*(xx+yy)**2)return;
    sx=(yy*xz-xy*yz)/det;sy=(xx*yz-xy*xz)/det;
  }
  if(orthogonal){
    const u=dot(x,orthogonal),v=dot(y,orthogonal),denom=u*u+v*v;
    if(denom<0.5)return;
    // Enforce (z − sx*x − sy*y) · nFixed = 0. The plane origin stays
    // independent, including for parallel stacks on opposite paper edges.
    const residual=(dot(z,orthogonal)-sx*u-sy*v)/denom;
    sx+=residual*u;sy+=residual*v;
  }
  const normal=unit(addScaled(addScaled(z,x,-sx),y,-sy));
  if(!normal.every(Number.isFinite)||fixed.some(p=>Math.abs(dot(normal,sub(p,origin)))>closureMm))return;
  return {origin,normal};
}

// Orthogonalize the independent incident plane equations to find one
// minimum-displacement world vertex for every bank touching this corner.
function onPlanes(point:Vec,planes:Plane[],noise:number):Vec|undefined{
  let result=point;
  const basis:Vec[]=[];
  for(const {origin,normal} of planes){
    let remainder=normal;
    for(const axis of basis)remainder=addScaled(remainder,axis,-dot(axis,remainder));
    const length=Math.hypot(...remainder),distance=dot(normal,sub(origin,result));
    if(length<=64*Number.EPSILON){if(Math.abs(distance)>noise)return;continue;}
    if(length<Math.sqrt(Number.EPSILON))return;
    const axis=unit(remainder);
    result=addScaled(result,axis,distance/length);basis.push(axis);
  }
  return result;
}

/** Retry a previously ambiguous pose using the material planes implied by its
 * verified 0/180-degree hinges. Independent components keep independent
 * planes, and the fixed face retains its original rigid transform. */
export function calibrateSpatialFlatHinges(source:FoldGraph,spatial:DiagramSpatialPose,fixedFace:number,version:1|2=2){
  const faces=source.faces_vertices!,world=spatial.vertices,transforms=spatial.faceTransforms;
  if(!faces[fixedFace]||!source.edges_faces)return;
  const rings=faces.map((_,f)=>materialFaceRings(source,f)),corners=rings.map(rs=>[...new Set(rs.flat())]);
  const members=corners.map(ids=>[...ids]),indexed=new Set(corners.flat());
  for(const [v,p] of source.vertices_coords.entries())if(!indexed.has(v)){
    for(let f=0;f<faces.length;f++)if(materialFaceContainsMark(source.vertices_coords,rings[f],p))members[f].push(v);
  }
  const owners=flatHingeGroups(source,spatial),groups=new Map<number,number[]>();
  for(let f=0;f<faces.length;f++){const group=groups.get(owners[f]);if(group)group.push(f);else groups.set(owners[f],[f]);}
  if(groups.size===faces.length)return;
  let magnitude=1;
  for(const point of world)for(const n of point)magnitude=Math.max(magnitude,Math.abs(n));
  const noise=16*Number.EPSILON*magnitude;
  if(noise>=closureMm)return;
  const pins=new Map(members[fixedFace].map(v=>[v,applyRigidFoldTransform(transforms[fixedFace],source.vertices_coords[v])]));
  const perpendicular=new Set<number>(),fixedGroup=owners[fixedFace];
  if(version===2)for(const [e,banks] of source.edges_faces.entries()){
    const target=source.edges_foldAngle[e],measured=spatial.measuredAngles[e];
    if(banks.length!==2||source.edges_assignment[e]==='B'||target==null||measured==null||Math.abs(target)!==90||Math.abs(target-measured)>1e-7)continue;
    for(const i of [0,1])if(owners[banks[i]]===fixedGroup)perpendicular.add(owners[banks[1-i]]);
  }
  const incident:Plane[][]=world.map(()=>[]),fitVertices=new Set(pins.keys()),planeOf:Plane[]=[];
  for(const [root,group] of groups){
    const ids=[...new Set(group.flatMap(f=>corners[f]))],reference=group.includes(fixedFace)?fixedFace:root;
    const rotation=transforms[reference].rotation,anchors=ids.flatMap(v=>pins.has(v)?[pins.get(v)!]:[]);
    const plane=reference===fixedFace||group.length===1
      ?{origin:applyRigidFoldTransform(transforms[reference],source.vertices_coords[faces[reference][0]]),normal:unit(column(rotation,2))}
      :fitPlane(ids.map(v=>world[v]),rotation,anchors,noise,perpendicular.has(root)?column(transforms[fixedFace].rotation,2):undefined);
    if(!plane)return;
    for(const f of group)planeOf[f]=plane;
    for(const v of new Set(group.flatMap(f=>members[f]))){
      incident[v].push(plane);
      if(group.length>1)fitVertices.add(v);
      if(Math.abs(dot(plane.normal,sub(world[v],plane.origin)))>closureMm)return;
    }
  }
  const vertices=world.slice();
  let correctedVertices=0,maximumCorrectionMm=0;
  for(const v of fitVertices){
    const next=pins.get(v)??onPlanes(world[v],incident[v],noise);
    if(!next||incident[v].some(p=>Math.abs(dot(p.normal,sub(next,p.origin)))>(pins.has(v)?closureMm:noise)))return;
    const correction=Math.hypot(...sub(next,world[v]));
    if(!Number.isFinite(correction)||correction>closureMm)return;
    if(correction>noise){correctedVertices++;maximumCorrectionMm=Math.max(maximumCorrectionMm,correction);}
    vertices[v]=next;
  }
  if(!correctedVertices)return;
  const faceTransforms=transforms.slice();
  const actualNormals:Vec[]=[];
  for(let f=0;f<faces.length;f++){
    const t=transforms[f],ids=members[f],ring=faces[f];
    if(f!==fixedFace&&groups.get(owners[f])!.length>1){
      const plane=planeOf[f],sign=dot(column(t.rotation,2),plane.normal)<0?-1:1;
      const n=addScaled([0,0,0],plane.normal,sign),originalX=column(t.rotation,0);
      const x=unit(addScaled(originalX,n,-dot(originalX,n))),y=cross(n,x);
      const rotation=[x[0],y[0],n[0],x[1],y[1],n[1],x[2],y[2],n[2]];
      // Preserve the in-plane position of a real material corner.
      const cp=source.vertices_coords[ring[0]],point=applyRigidFoldTransform(t,cp);
      const anchor=addScaled(point,n,-dot(n,sub(point,plane.origin)));
      const translation=addScaled(addScaled(anchor,x,-cp[0]),y,-cp[1]);
      faceTransforms[f]={rotation,translation};
    }
    for(let i=0;i<ids.length;i++){
      const v=ids[i],ideal=applyRigidFoldTransform(t,source.vertices_coords[v]);
      if(Math.hypot(...sub(vertices[v],ideal))>closureMm)return;
      if(Math.hypot(...sub(vertices[v],applyRigidFoldTransform(faceTransforms[f],source.vertices_coords[v])))>closureMm)return;
      for(const w of ids.slice(0,i)){
        const a=source.vertices_coords[v],b=source.vertices_coords[w];
        if(Math.abs(Math.hypot(...sub(vertices[v],vertices[w]))-Math.hypot(a[0]-b[0],a[1]-b[1]))>closureMm)return;
      }
    }
    let area:Vec=[0,0,0];
    for(let i=1;i+1<ring.length;i++)area=addScaled(area,cross(sub(vertices[ring[i]],vertices[ring[0]]),sub(vertices[ring[i+1]],vertices[ring[0]])),1);
    const n=unit(area),rest=column(t.rotation,2);
    if(!n.every(Number.isFinite)||Math.hypot(...cross(n,rest))>1e-7*Math.PI/180)return;
    actualNormals.push(dot(n,rest)<0?[-n[0],-n[1],-n[2]]:n);
  }
  for(const [e,banks] of source.edges_faces.entries()){
    if(banks.length!==2||source.edges_assignment[e]==='B')continue;
    const target=source.edges_foldAngle[e]??spatial.measuredAngles[e];
    if(target==null)return;
    const [a,b]=banks,[v,w]=source.edges_vertices[e],axis=unit(sub(vertices[w],vertices[v]));
    const ring=[faces[a],...(source.faces_holes?.[a]??[])].find(r=>r.some((p,i)=>p===v&&r[(i+1)%r.length]===w||p===w&&r[(i+1)%r.length]===v));
    if(!ring)return;
    const forward=ring[(ring.indexOf(v)+1)%ring.length]===w;
    const positiveWinding=polygonArea(faces[a].map(v=>source.vertices_coords[v]))>0;
    const [left,right]=forward===positiveWinding?[actualNormals[a],actualNormals[b]]:[actualNormals[b],actualNormals[a]];
    const angle=Math.atan2(dot(right,cross(left,axis)),dot(left,right))*180/Math.PI;
    // The requested M/V branch is immaterial only at an exact half-turn.
    const magnitude=Math.abs(target),bound=Math.min(1e-7,magnitude===0||magnitude===180?Infinity:Math.min(magnitude,180-magnitude)/4);
    const error=magnitude===180?Math.abs(Math.abs(angle)-180):Math.abs(angle-target);
    if(!Number.isFinite(error)||error>bound)return;
  }
  return {vertices,faceTransforms,correctedVertices,maximumCorrectionMm};
}

