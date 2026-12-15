import {binaryCoordinate,fractionNumber} from '../core/modelExactArithmetic';
import {bindTwistContacts} from '../core/flatTwistContacts';
import type {Doc,FoldGraph,Point} from '../core/types';
import {unitRegularPolygonVertices} from './circularTwistOriginal';
import {sourceNear} from './generatedSourceBinding';
import {pointBounds} from './tessellationDrawing';
import {readTessParams,tessConstructionKey,type CircularTwistParams,type TessParams} from './tessellationParameters';
import type {TessResult} from './tessellation';

// Reproduce the generator's 2D matrix product. The BLAS rotation rounds
// the second product and then fuses the first multiply with the addition.
// A different backend rounding must fall back to ordinary reflection.
function fused(a:number,b:number,add:number){
 const [x,i]=binaryCoordinate(a),[y,j]=binaryCoordinate(b),[z,k]=binaryCoordinate(add);
 const e=Math.min(i+j,k);
 return fractionNumber(((x*y)<<BigInt(i+j-e))+(z<<BigInt(k-e)),1n,e);
}

function matchesRays(p:CircularTwistParams,fold:FoldGraph){
 const {polygon:poly,radius,angle,centralTypes:types}=p,n=poly.length;
 const coords=fold.vertices_coords,edges=fold.edges_vertices;
 if(n<4||angle!==180/n||types.includes('U')||!sourceNear(poly,unitRegularPolygonVertices(n),0)||
    !sourceNear(coords.slice(0,n),poly,0)||edges.length!==coords.length+2*n||
    fold.faces_vertices?.length!==2*n+1||!sourceNear(fold.faces_vertices[0],poly.map((_,i)=>n-1-i),0))return false;
 const center=poly.reduce(([x,y],[a,b]):Point=>[x+a,y+b],[0,0] as Point).map(v=>v/n);
 const theta=angle*(Math.PI/180),cos=Math.cos(theta),sin=Math.sin(theta);
 const edgeMatches=(e:number,a:number,b:number,t:string)=>edges[e][0]===a&&edges[e][1]===b&&
   fold.edges_assignment[e]===t&&fold.edges_foldAngle[e]===(t==='M'?-180:180);
 for(let i=0;i<n;i++){
  const j=(i+1)%n,dx=poly[i][0]-poly[j][0],dy=poly[i][1]-poly[j][1],length=Math.sqrt(dx*dx+dy*dy);
  const rx=fused(cos,dx/length,-sin*(dy/length)),ry=fused(sin,dx/length,cos*(dy/length));
  if(!edgeMatches(i,i,j,types[i]))return false;
  for(const [k,id] of [i,j].entries()){
   const [x,y]=poly[id],a=x-center[0],b=y-center[1],projection=a*rx+b*ry;
   const d=-projection+Math.sqrt(projection*projection+radius*radius-(a*a+b*b));
   const end=n+2*i+k,t=k===0?types[i]:types[i]==='M'?'V':'M';
   if(!(d>0)||!edgeMatches(end,id,end,t)||coords[end][0]!==x+d*rx||coords[end][1]!==y+d*ry)return false;
  }
 }
 return fold.edges_assignment.slice(3*n).every((t,i)=>t==='B'&&fold.edges_foldAngle[3*n+i]===null);
}

const fresh=new WeakMap<TessResult,string>();
const snapshot=(result:TessResult,doc:Doc)=>JSON.stringify([result.fold,result.stats,result.source,doc.paper,doc.segments,doc.metadata?.tessellation]);

/** Record the whole fresh response, including all boundary chords and both
 * copies of each shared endpoint, before any editing or file round trip. */
export function rememberRegularTwistSource(result:TessResult,params:TessParams){
 if(params.family!=='circular-twist')return;
 try{
  const p=readTessParams(params);
  if(p?.family!=='circular-twist'||!sourceNear(params,p,0)||!sourceNear((result.stats as {parameters?:unknown}).parameters,p,0)||
     result.stats.checks.geometry.status!=='passed'||result.stats.checks.local.status!=='passed'||
     result.source.circleRadius!==p.radius||result.source.circleDivisions!==p.circleDivisions||
     result.source.foldedFormStationaryFace!==(p.stationaryFace==='auto'?2*p.polygon.length+1:p.stationaryFace)||
     !matchesRays(p,result.fold as FoldGraph))return;
  fresh.set(result,snapshot(result,result.doc));
 }catch{ /* Optional evidence may be absent on older generator responses. */ }
}

export function regularTwistContacts(result:TessResult,doc:Doc,key:string,graph:FoldGraph,root:number){
 try{
  const initial=fresh.get(result),p=(doc.metadata?.tessellation as {parameters?:TessParams})?.parameters;
  if(!initial||p?.family!=='circular-twist'||key!==tessConstructionKey(p)||root!==Number(result.source.foldedFormStationaryFace)-1||
     initial!==snapshot(result,doc)||doc!==result.doc&&initial!==snapshot(result,result.doc))return;
  const original=result.fold as FoldGraph,cp=original.vertices_coords;
  const {minX,minY,width,height}=pointBounds(cp),scale=200/Math.max(width,height);
  if(cp.length!==graph.vertices_coords.length||cp.some(([x,y],i)=>
     (x-minX)*scale!==graph.vertices_coords[i][0]||(y-minY)*scale!==graph.vertices_coords[i][1]))return;
  // tessFlatInput indexes repeated vertices by the last incident edge.
  // Check every original endpoint explicitly, including the overwritten ones.
  for(const [i,[a,b]] of graph.edges_vertices.entries()){
   const s=doc.segments[i];
   if(!sourceNear(s.a,graph.vertices_coords[a],0)||!sourceNear(s.b,graph.vertices_coords[b],0)||
      s.assignment!==original.edges_assignment[i]||s.angle!==original.edges_foldAngle[i]||
      s.assignment!==graph.edges_assignment[i]||s.angle!==graph.edges_foldAngle[i])return;
  }
  return bindTwistContacts(graph,key,root,p.polygon.length);
 }catch{return;}
}
