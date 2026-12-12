import ear from 'rabbit-ear';
import {distance,polygonArea} from './geometry';
import {makeFlatFaceMatrices} from './flatFaceMatrices';
import {flatCreaseFacesAtPoint} from './flatCreaseSupport';
import {acceptsRigidBoundaryGaps} from './flatRigidBoundaryGaps';
import type {FoldGraph,Point} from './types';

const copy=(points:Point[])=>points.map(([x,y]):Point=>[x,y]);
const center=(points:Point[],face:number[]):Point=>face.reduce(([x,y],i):Point=>[x+points[i][0]/face.length,y+points[i][1]/face.length],[0,0] as Point);

/** Alternate whole-face rigid fits with material contact equalities. A useful
 * equality needs overlapping predictions from independent hinge traversals.
 * Proximity by itself cannot close an intentional gap between paper edges. */
export function fitFlatContacts(source:FoldGraph,shown:Point[],root:number,fixed:number[],eps:number):{vertices:Point[];skippedTraversal:boolean}|null {
  const cp=source.vertices_coords,faces=source.faces_vertices!;
  const apply=ear.math.multiplyMatrix2Vector2,compose=ear.math.multiplyMatrices2;
  // The basis follows a paper edge even if the diagram was rotated after folding.
  let longest=0,axis:Point=[1,0];
  for(const [e,[a,b]] of source.edges_vertices.entries())if(source.edges_assignment[e]==='B'){
    const length=distance(cp[a],cp[b]);if(length<=longest)continue;
    const dx=(cp[b][0]-cp[a][0])/length,dy=(cp[b][1]-cp[a][1])/length;
    axis=[fixed[0]*dx+fixed[2]*dy,fixed[1]*dx+fixed[3]*dy];longest=length;
  }
  if(!longest)return null;
  const project=([x,y]:Point):Point=>[axis[0]*x+axis[1]*y,axis[0]*y-axis[1]*x];
  const unproject=([x,y]:Point):Point=>[axis[0]*x-axis[1]*y,axis[1]*x+axis[0]*y];
  const raw=shown.map(project),used=new Set(faces.flat());
  const low=raw.map(():Point=>[Infinity,Infinity]),high=raw.map(():Point=>[-Infinity,-Infinity]);
  const noise=128*Number.EPSILON*shown.reduce((n,[x,y])=>Math.max(n,Math.abs(x),Math.abs(y)),1);
  if(noise>=eps/10)return null;
  const sampleCount=Math.min(15,faces.length);
  if(sampleCount<2)return null;
  const starts=new Set([root,...Array.from({length:sampleCount},(_,i)=>Math.round(i*(faces.length-1)/(sampleCount-1)))]);
  const folded={...source,edges_foldAngle:source.edges_assignment.map(a=>a==='M'?-180:a==='V'||a==='U'?180:0)};
  const first:(Point|undefined)[]=Array(cp.length);
  let closure=0,completeTraversals=0;
  for(const start of starts){
    const transforms=makeFlatFaceMatrices(folded,start),inverse=ear.math.invertMatrix2(transforms[root]);
    if(!inverse)return null;
    const placement=compose(fixed,inverse);
    // Keep each material traversal as a unit. One long, poorly closed route
    // cannot supply witnesses for any corner, including its in-range prefix.
    const predictions=faces.map((ring,f)=>{
      const matrix=compose(placement,transforms[f]);
      return ring.map(v=>project(apply(matrix,cp[v])));
    });
    if(predictions.some((row,f)=>row.some((p,k)=>!p.every(Number.isFinite)||distance(p,raw[faces[f][k]])>eps*20)))continue;
    completeTraversals++;
    for(const [f,ring] of faces.entries()){
      for(const [k,v] of ring.entries()){
        const p=predictions[f][k];
        if(first[v])closure=Math.max(closure,distance(first[v]!,p));else first[v]=p;
        for(const d of [0,1]){low[v][d]=Math.min(low[v][d],p[d]);high[v][d]=Math.max(high[v][d],p[d]);}
      }
    }
  }
  if(completeTraversals<2||closure<=eps/100)return null;
  const overlaps=(a:number,b:number,d:number)=>Math.max(low[a][d],low[b][d])<=Math.min(high[a][d],high[b][d])+noise;
  const groups=[0,1].map(()=>cp.map((_,i)=>i));
  function leader(parents:number[],i:number){while(parents[i]!==i){parents[i]=parents[parents[i]];i=parents[i];}return i;}
  function join(d:number,a:number,b:number){const parents=groups[d];parents[leader(parents,a)]=leader(parents,b);}
  const order=[...used].sort((a,b)=>raw[a][0]-raw[b][0]);
  const span=Math.min(20*eps,order.reduce((maximum,i)=>Math.max(maximum,distance(low[i],high[i])),0));
  for(let j=0;j<order.length;j++)for(let k=j+1;k<order.length;k++){
    const a=order[j],b=order[k];
    if(raw[b][0]-raw[a][0]>span)break;
    if(distance(raw[a],raw[b])<=span&&overlaps(a,b,0)&&overlaps(a,b,1)){join(0,a,b);join(1,a,b);}
  }
  for(const [a,b] of source.edges_vertices)if(used.has(a)&&used.has(b)){
    for(const d of [0,1])if(Math.abs(raw[a][d]-raw[b][d])<=span&&overlaps(a,b,d))join(d,a,b);
  }
  for(const row of groups)row.forEach((_,i)=>row[i]=leader(row,i));
  const origin=faces.map(ring=>center(cp,ring)),local=copy(raw);
  const parity=faces.map(ring=>Math.sign(polygonArea(ring.map(i=>cp[i]))*polygonArea(ring.map(i=>raw[i]))));
  if(parity.some(sign=>!sign))return null;
  function fit(f:number){
    const ring=faces[f],p=origin[f],q=center(local,ring),sign=parity[f];let dot=0,cross=0;
    for(const v of ring){
      const x=cp[v][0]-p[0],y=sign*(cp[v][1]-p[1]),a=local[v][0]-q[0],b=local[v][1]-q[1];
      dot+=a*x+b*y;cross+=b*x-a*y;
    }
    const length=Math.hypot(dot,cross),c=dot/length,s=cross/length;
    return (point:Point):Point=>{
      if(f===root)return project(apply(fixed,point));
      const x=point[0]-p[0],y=sign*(point[1]-p[1]);return [q[0]+c*x-s*y,q[1]+s*x+c*y];
    };
  }
  const multiplicity=groups.map(parents=>{
    const counts=new Uint32Array(cp.length);
    for(const face of faces)for(const v of face)counts[parents[v]]++;
    return counts;
  });
  const sums=groups.map(()=>new Float64Array(cp.length));
  for(let round=0;round<400;round++){
    sums.forEach(row=>row.fill(0));
    for(const [f,ring] of faces.entries()){
      const transform=fit(f);
      for(const v of ring){const p=transform(cp[v]);for(const d of [0,1])sums[d][groups[d][v]]+=p[d];}
    }
    let delta=0;
    for(const v of used)for(const d of [0,1]){
      const key=groups[d][v],value=sums[d][key]/multiplicity[d][key];
      delta=Math.max(delta,Math.abs(local[v][d]-value));local[v][d]=value;
    }
    if(delta<=noise)break;
  }
  // An interior endpoint of a flat mark follows its own material face.
  for(let v=0;v<cp.length;v++)if(!used.has(v)){
    const owners=flatCreaseFacesAtPoint(source,cp[v],eps);
    if(!owners.length)return null;
    const mapped=owners.map(f=>fit(f)(cp[v]));
    if(mapped.some(p=>distance(p,mapped[0])>eps))return null;
    local[v]=mapped[0];
  }
  for(const v of used){
    if(distance(local[v],raw[v])>eps+distance(low[v],high[v]))return null;
  }
  const vertices=local.map(unproject);
  if(!acceptsRigidBoundaryGaps(source,vertices,eps))return null;
  return {vertices,skippedTraversal:completeTraversals<starts.size};
}
