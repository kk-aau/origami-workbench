import {distance,polygonArea} from './geometry';
import {makeFlatFaceMatrices} from './flatFaceMatrices';
import {materialLengthError} from './flatRoundoffRecovery';
import {acceptsRigidBoundaryGaps} from './flatRigidBoundaryGaps';
import type {Doc,FlatFoldResult,FoldGraph,Point} from './types';

// For an integral net, rounding is only a proposal. Prove congruence with
// exact integer arithmetic, including the diagonals and the fixed face.
function integralPlacement(doc:Doc,source:FoldGraph,shown:Point[],root:number,noise:number){
 const cp=source.vertices_coords,faces=source.faces_vertices!;
 if(!cp.every(p=>p.every(Number.isSafeInteger)))return;
 if(!matchesOriginalCP(doc,source,new Map(cp.map((p,i)=>[p.join(),i]))))return;
 const points=shown.map(([x,y]):Point=>[Math.round(x),Math.round(y)]);
 if(points.some((p,i)=>distance(p,shown[i])>noise)||faces[root].some(i=>distance(cp[i],points[i])!==0))return;
 // Three noncollinear anchors determine every planar point by its three
 // squared distances. This keeps the exact proof linear on large faces.
 const squared=([x,y]:Point,[u,v]:Point)=>(x-u)**2+(y-v)**2;
 for(const ring of faces){
  const [a,b]=ring,[x,y]=cp[a],[u,v]=cp[b];
  const c=ring.find(i=>{
   const [r,s]=cp[i],first=(r-x)*(v-y),second=(s-y)*(u-x);
   return Number.isSafeInteger(first)&&Number.isSafeInteger(second)&&first!==second;
  });
  if(c===undefined)return;
  for(const i of ring)for(const j of [a,b,c]){
   const n=squared(cp[i],cp[j]);
   if(!Number.isSafeInteger(n)||squared(points[i],points[j])!==n)return;
  }
 }
 return points;
}

const point=(p:unknown):p is Point=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite);
const edgeKey=(a:number,b:number)=>a<b?a+':'+b:b+':'+a;

// Vertex buckets may merge a hand-edited endpoint. The graph alone cannot
// prove that the original CP had these edges or these exact fold angles.
function matchesOriginalCP(doc:Doc,source:FoldGraph,ids:Map<string,number>):boolean{
 if(ids.size!==source.vertices_coords.length||doc.segments.length!==source.edges_vertices.length)return false;
 const edges=new Map<string,number>();
 source.edges_vertices.forEach(([a,b],i)=>edges.set(edgeKey(a,b),i));
 for(const s of doc.segments){
  const a=ids.get(s.a.join()),b=ids.get(s.b.join());
  if(a===undefined||b===undefined)return false;
  const key=edgeKey(a,b),index=edges.get(key);
  if(index===undefined||source.edges_assignment[index]!==s.assignment||
     source.edges_foldAngle[index]!==s.angle||s.angle!==(s.assignment==='M'?-180:s.assignment==='V'?180:null))return false;
  edges.delete(key);
 }
 return !edges.size;
}

/** Reconstruct the continuous square-paper twist before canonical_fold's
 * decimal serialization. Metadata only proposes the polygon. Its closed-back
 * rays must actually concur and regenerate every current edge and assignment. */
function closedBackPlacement(doc:Doc,source:FoldGraph,root:number,noise:number){
 const hint=doc.metadata?.tessellation as {source?:{brocard?:{vertices?:Point[];center?:Point;pleatAngle?:number}}}|undefined;
 const shape=hint?.source?.brocard,outline=shape?.vertices,target=shape?.center,angle=shape?.pleatAngle;
 const cp=source.vertices_coords,faces=source.faces_vertices!;
 if(!Array.isArray(outline)||!point(target)||typeof angle!=='number'||!(Math.abs(angle)>0&&Math.abs(angle)<90)||
    outline.length<3||!outline.every(point)||doc.paper.width!==doc.paper.height||!(doc.paper.width>0))return;
 const n=outline.length,unit=doc.paper.width/2;
 if(cp.length!==3*n+4||faces.length!==2*n+1||source.edges_vertices.length!==5*n+4||doc.segments.length!==5*n+4)return;
 const shapeCCW=polygonArea(outline)>0?outline:[...outline].reverse();
 const scale=([x,y]:Point):Point=>[(x+1)*unit,(y+1)*unit];
 const lifted:Point[]=[],ids=new Map<string,number>(),rim:number[]=[],rays:[number,number][]=[];
 function register(p:Point){
  const saved=scale(p.map(v=>Math.round(v*1e10)/1e10) as Point);
  const id=cp.findIndex(q=>distance(q,saved)<=noise);
  if(id<0||lifted[id]||ids.has(saved.join()))throw Error('折痕顶点与原构造不一致。');
  lifted[id]=scale(p);ids.set(saved.join(),id);return id;
 }
 const middle=shapeCCW.map(register),central=faces.findIndex(f=>f.length===n&&f.every(i=>middle.includes(i)));
 if(central<0)return;
 const expected=new Map<string,string>();
 for(const x of [-1,1])for(const y of [-1,1])rim.push(register([x,y]));
 for(const [i,p] of shapeCCW.entries()){
  const dir=(q:Point)=>[(q[0]-p[0])/distance(q,p),(q[1]-p[1])/distance(q,p)];
  const u=dir(shapeCCW[(i+n-1)%n]),v=dir(shapeCCW[(i+1)%n]);
  const interior=Math.acos(u[0]*v[0]+u[1]*v[1]),out=Math.atan2(-u[1]-v[1],-u[0]-v[0]);
  expected.set(edgeKey(middle[i],middle[(i+1)%n]),'M');
  for(const sign of [-1,1]){
   const theta=out+sign*(Math.PI-interior)/2+angle*Math.PI/180,dx=Math.cos(theta),dy=Math.sin(theta);
   const hit=(x:number,d:number)=>d===0?Infinity:(Math.sign(d)-x)/d;
   const t=Math.min(hit(p[0],dx),hit(p[1],dy));
   if(!(t>0&&Number.isFinite(t)))return;
   const end=register([p[0]+t*dx,p[1]+t*dy]),valley=sign*angle>0;
   rim.push(end);expected.set(edgeKey(middle[i],end),valley?'V':'M');
   if(valley)rays.push([middle[i],end]);
  }
 }
 const arg=(i:number)=>Math.atan2(lifted[i][1]-unit,lifted[i][0]-unit);
 rim.sort((a,b)=>arg(a)-arg(b));
 rim.forEach((a,i)=>expected.set(edgeKey(a,rim[(i+1)%rim.length]),'B'));
 if(expected.size!==doc.segments.length||source.edges_vertices.some(([a,b],i)=>expected.get(edgeKey(a,b))!==source.edges_assignment[i]))return;
 if(!matchesOriginalCP(doc,source,ids))return;
 const matrices=makeFlatFaceMatrices({...source,vertices_coords:lifted},root);
 const place=(f:number,[x,y]:Point):Point=>{
  const [a,b,c,d,e,g]=matrices[f];return [a*x+c*y+e,b*x+d*y+g];
 };
 const points:Point[]=[];
 for(const [f,face] of faces.entries())for(const i of face){
  const p=place(f,lifted[i]);
  if(points[i]&&!(distance(points[i],p)<=noise))return;
  points[i]=p;
 }
 // Round the common-point hinges toward their material side, using only
 // arithmetic noise. A measurable miss is not a concurrent construction.
 const apex=place(central,scale(target));
 for(const [i,j] of rays){
  const p=points[i],x=apex[0]-p[0],y=apex[1]-p[1],length=distance(p,apex),factor=distance(points[j],p)/length;
  if(!(factor>1&&Number.isFinite(factor)))return;
  const sides=new Set(faces.filter(r=>r.includes(i)&&r.includes(j)).flat().filter(k=>k!==i&&k!==j)
   .map(k=>Math.sign(x*(points[k][1]-p[1])-y*(points[k][0]-p[0]))));
  if(sides.size!==1||sides.has(0))return;
  const shift=(sides.has(1)?1:-1)*4*Number.EPSILON*doc.paper.width/length;
  const next:Point=[p[0]+factor*x-shift*y,p[1]+factor*y+shift*x];
  if(!(distance(next,points[j])<=noise))return;
  points[j]=next;
 }
 if(materialLengthError(lifted,points,faces)<=noise)return points;
}

export function flatConstructedContacts(input:FlatFoldResult,doc:Doc,source:FoldGraph,eps:number):FlatFoldResult|null{
 const g=input.geometry,cp=source.vertices_coords,faces=source.faces_vertices,root=g.startingFace??0;
 if(g.status!=='ready'||!g.graph||g.modified||!faces?.[root]||source.faces_holes||source.zhezhi_flatCreases||
    source.edges_assignment.some(a=>a!=='M'&&a!=='V'&&a!=='B')||cp.length!==g.vertices.length||
    JSON.stringify(faces)!==JSON.stringify(g.faces)||JSON.stringify(source.edges_vertices)!==JSON.stringify(g.graph.edges_vertices)||
    JSON.stringify(source.edges_assignment)!==JSON.stringify(g.graph.edges_assignment))return null;
 const noise=128*Number.EPSILON*Math.max(1,doc.paper.width,doc.paper.height);
 if(!(noise<eps))return null;
 const integral=integralPlacement(doc,source,g.vertices,root,noise);
 const vertices=integral??closedBackPlacement(doc,source,root,noise);
 if(!vertices||vertices.some((p,i)=>!p.every(Number.isFinite)||distance(p,g.vertices[i])>eps)||
    faces[root].some(i=>distance(cp[i],vertices[i])>eps)||(!integral&&!(materialLengthError(cp,vertices,faces)<=eps))||
    faces.some(f=>!(polygonArea(f.map(v=>vertices[v]))*polygonArea(f.map(v=>g.vertices[v]))>0))||
    !acceptsRigidBoundaryGaps(source,vertices,eps))return null;
 const moved=vertices.reduce((m,p,i)=>Math.max(m,distance(p,g.vertices[i])),0);
 if(!moved)return null;
 return {...input,geometry:{...g,vertices,graph:{...g.graph,vertices_coords:vertices}},
  warnings:[...input.warnings,'已按材料等距与折痕构造复核接触，最大调整 '+moved.toExponential(2)+' 毫米。']};
}
