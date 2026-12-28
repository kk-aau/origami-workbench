import type {TessGraph,TessResult} from '../tessellation';
import type {XY} from './model';

type Step={parent?:Step;c:number;s:number;tx:number;ty:number;face:number;a:number;b:number;side:number;winding:number};
const paths=new WeakMap<TessResult,Step[]>();

function area(face:number[],points:XY[]){
  const [x,y]=points[face[0]];
  let sum=0;
  for(let i=2;i<face.length;i++){
    const a=points[face[i-1]],b=points[face[i]];
    sum+=(a[0]-x)*(b[1]-y)-(a[1]-y)*(b[0]-x);
  }
  return sum;
}

// The generator keeps face and vertex IDs fixed for the duration of one gesture.
function compile(graph:TessGraph,root:number){
  const {vertices_coords:p,faces_vertices:faces,edges_vertices:edges,edges_assignment:kinds}=graph;
  if(!faces?.[root]||graph.faces_holes?.some(h=>h.length))return;
  const key=(a:number,b:number)=>Math.min(a,b)*p.length+Math.max(a,b);
  const index=new Map(edges.map(([a,b],i)=>[key(a,b),i]));
  if(index.size!==edges.length)return;
  const owners=edges.map(()=>[] as number[]);
  const hinges=faces.map(()=>[] as number[]);
  for(const [f,face] of faces.entries()){
    if(face.length<3||face.some(v=>!p[v]))return;
    for(let j=0;j<face.length;j++){
      const e=index.get(key(face[j],face[(j+1)%face.length]));
      if(e===undefined)return;
      owners[e].push(f);
      hinges[f].push(e);
    }
  }
  const sides=new Int8Array(faces.length);
  sides[root]=1;
  const steps:Step[]=[{c:1,s:0,tx:0,ty:0,face:root,a:-1,b:-1,side:1,winding:Math.sign(area(faces[root],p))}];
  for(const parent of steps){
    const {face,side}=parent;
    for(const e of hinges[face]){
      const pair=owners[e],kind=kinds[e];
      if(kind==='B'){
        if(pair.length!==1)return;
        continue;
      }
      if(pair.length!==2||!['F','M','V','U'].includes(kind))return;
      const next=pair[0]===face?pair[1]:pair[0],sign=kind==='F'?side:-side;
      if(sides[next]){
        if(sides[next]!==sign)return;
        continue;
      }
      const [a,b]=edges[e];
      sides[next]=sign;
      steps.push({parent,c:1,s:0,tx:0,ty:0,face:next,a,b,side:sign,winding:Math.sign(area(faces[next],p))});
    }
  }
  return steps.length===faces.length?steps:undefined;
}

/** Transient geometry only. Preserve the source root and raw CP units.
 * No layer certificate, visibility or continuous folding path is implied. */
export function foldMotion(base:TessResult,coords:XY[]):XY[]|undefined{
  const graph=base.fold as TessGraph,root=base.source.design?.root;
  if(root===undefined||coords.length!==graph?.vertices_coords?.length)return;
  let steps=paths.get(base);
  if(!steps){
    steps=compile(graph,root);
    if(!steps)return;
    paths.set(base,steps);
  }
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const p of coords){
    if(!p||!Number.isFinite(p[0])||!Number.isFinite(p[1]))return;
    left=Math.min(left,p[0]);right=Math.max(right,p[0]);
    top=Math.min(top,p[1]);bottom=Math.max(bottom,p[1]);
  }
  // Same closure allowance as computeTessFlatGeometry after normalization to 200.
  const span=Math.max(right-left,bottom-top),eps=span*2e-7;
  if(!(span>0&&Number.isFinite(span)))return;
  for(const [a,b] of graph.edges_vertices){
    if(coords[a][0]===coords[b][0]&&coords[a][1]===coords[b][1])return;
  }
  const out:XY[]=Array(coords.length);
  let count=0;
  for(const step of steps){
    const {face,a,b,side,winding,parent}=step;
    const ring=graph.faces_vertices[face];
    if(!(area(ring,coords)*winding>span*span*1e-16))return;
    // Compose the parent isometry with the raw CP hinge reflection.
    // Reconstructing its direction from two projected corners amplifies
    // closure roundoff on very short edges shared by different paths.
    if(parent){
      const {c,s,tx,ty,side:sign}=parent;
      if(side===sign){
        step.c=c;step.s=s;step.tx=tx;step.ty=ty;
      }else{
        const [x,y]=coords[a],dx=coords[b][0]-x,dy=coords[b][1]-y;
        const norm=dx*dx+dy*dy;
        if(!(norm>0&&Number.isFinite(norm)))return;
        const cos=(dx*dx-dy*dy)/norm,sin=2*dx*dy/norm;
        step.c=c*cos-sign*s*sin;
        step.s=s*cos+sign*c*sin;
        step.tx=tx+(c-step.c)*x+(side*step.s-sign*s)*y;
        step.ty=ty+(s-step.s)*x+(sign*c-side*step.c)*y;
      }
    }
    const {c,s,tx,ty}=step;
    for(const id of ring){
      const [x,y]=coords[id];
      const u=tx+c*x-side*s*y,v=ty+s*x+side*c*y;
      const prior=out[id];
      if(prior){
        const du=prior[0]-u,dv=prior[1]-v;
        if(!(du*du+dv*dv<=eps*eps))return;
      }else{
        out[id]=[u,v];
        count++;
      }
    }
  }
  return count===coords.length?out:undefined;
}

