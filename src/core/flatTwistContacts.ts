import {binaryCoordinate,fractionNumber,nextNumber} from './modelExactArithmetic';
import {distance,polygonArea} from './geometry';
import {flatCreaseIncidence} from './flatCreaseSupport';
import {acceptsRigidBoundaryGaps} from './flatRigidBoundaryGaps';
import {materialLengthError} from './flatRoundoffRecovery';
import type {FlatFoldResult,FoldGraph,Point} from './types';

// This evidence exists only between generating a checked CP and reflecting it.
// It is never attached to a FOLD graph, saved pose or document.
export type TwistContacts={key:string;root:number;sides:number;binding:string};
const generated=new WeakMap<FoldGraph,TwistContacts>();
export function bindTwistContacts(graph:FoldGraph,key:string,root:number,sides:number){
 const contacts={key,root,sides,binding:JSON.stringify([key,root,sides,graph])};
 generated.set(graph,contacts);
 return contacts;
}

/** Keep the endpoint's major coordinate and round its other coordinate to
 * the first representable support line on the material side of the chord.
 * Integer determinants distinguish even a single-bit actual crossing. */
function supportPoint(a:Point,b:Point,c:Point,side:number):Point{
 const parts=[...a,...b,...c].map(binaryCoordinate),e=Math.min(...parts.map(([,k])=>k));
 const [ax,ay,bx,by,cx,cy]=parts.map(([m,k])=>m<<BigInt(k-e));
 const dx=cx-ax,dy=cy-ay,cross=(bx-ax)*dy-(by-ay)*dx;
 if(cross*BigInt(side)<=0n)return b;
 const adjustY=Math.abs(c[0]-a[0])>=Math.abs(c[1]-a[1]);
 const divisor=adjustY?dx:-dy,up=divisor*BigInt(side)>0n;
 let value=fractionNumber((adjustY?by:bx)*divisor+cross,divisor,e);
 const [m,k]=binaryCoordinate(value),base=adjustY?by:bx;
 const offset=k>=e?(m<<BigInt(k-e))-base:m-(base<<BigInt(e-k));
 const residual=(cross<<BigInt(Math.max(0,e-k)))-offset*divisor;
 if(residual*BigInt(side)>0n)value=nextNumber(value,up);
 return adjustY?[b[0],value]:[value,b[1]];
}

/** For a regular polygon the two successive reverse edges differ by 2π/n.
 * Reflecting the second +π/n ray about its own central edge gives their
 * bisector, the chord i → i−2. Only the outer endpoint can be rounded.
 * No face order, overlap size or layer solution participates here. */
export function applyTwistContacts(input:FlatFoldResult,source:FoldGraph,eps:number,
 proof:TwistContacts|null|undefined=generated.get(source)):FlatFoldResult{
 if(!proof)return input;
 const {key,root,sides:n,binding}=proof,g=input.geometry,raw=g.vertices;
 const cp=source.vertices_coords,faces=source.faces_vertices;
 if(g.status!=='ready'||g.modified||!g.graph||root!==g.startingFace||!faces?.[root]||
    !Number.isInteger(n)||n<4||n>64||faces.length!==2*n+1||faces[0].length!==n||
    source.faces_holes||source.zhezhi_flatCreases||cp.length!==raw.length||
    binding!==JSON.stringify([key,root,n,source])||faces[root].some(i=>distance(raw[i],cp[i])!==0))return input;
 const before=materialLengthError(cp,raw,faces);
 const noise=128*Number.EPSILON*raw.reduce((m,[x,y])=>Math.max(m,Math.abs(x),Math.abs(y)),1);
 if(!(before>0&&before<=noise&&noise<eps))return input;
 const owners=flatCreaseIncidence(source).edges_faces!,vertices=raw.slice();
 let moved=0;
 for(let j=0;j<n;j++){
  const i=(j+1)%n,t=(j+n-1)%n,edge=n+2*j+1;
  const end=source.edges_vertices[edge]?.[1];
  if(source.edges_vertices[edge]?.[0]!==i||end!==n+2*j+1||!raw[end]||
     owners[edge]?.length!==2||!owners[edge].includes(j+1)||!owners[edge].includes(n+1+i))return input;
  const a=raw[i],b=raw[end],c=raw[t],x=c[0]-a[0],y=c[1]-a[1],len=distance(a,c);
  const along=x*(b[0]-a[0])+y*(b[1]-a[1]);
  if(!(len>eps&&along>len*len&&Math.abs(x*(b[1]-a[1])-y*(b[0]-a[0]))<=noise*len))return input;
  const sides=new Set(owners[edge].flatMap(f=>faces[f]).filter(v=>v!==i&&v!==end)
   .map(v=>Math.sign(x*(raw[v][1]-a[1])-y*(raw[v][0]-a[0]))));
  if(sides.size!==1||sides.has(0))return input;
  vertices[end]=supportPoint(a,b,c,sides.has(1)?1:-1);
  if(vertices[end]!==b&&faces[root].includes(end))return input;
  moved=Math.max(moved,distance(vertices[end],b));
 }
 if(!(moved>0&&moved<=before&&materialLengthError(cp,vertices,faces)<before)||
    faces.some(f=>!(polygonArea(f.map(i=>vertices[i]))*polygonArea(f.map(i=>raw[i]))>0))||
    !acceptsRigidBoundaryGaps(source,vertices,eps))return input;
 return {...input,geometry:{...g,vertices,graph:{...g.graph,vertices_coords:vertices}},
  warnings:[...input.warnings,'已按正多边形对角线复核折线接触，最大调整 '+moved.toExponential(2)+' 毫米。']};
}
