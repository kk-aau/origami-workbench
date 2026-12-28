import type {Point} from '../core/types';
import {clipConvex} from '../core/clipConvex';
import {polygonArea} from '../core/polygonArea';
import type {NumberLattice} from './numberOrigamiLattice';
import type {ObliquePatch} from './numberObliquePatch';
import {radicalValue as val,type TurnCoord,type TurnNet,type TurnPoint} from './numberObliqueRadical';
import {apply,edgeName,grid,outer,reserved,type TurnEdge} from './numberObliqueTurn';
import {digitMesh} from './numberOrigamiLayers';

export interface CornerPatch {
  net:TurnNet;x:number;y:number;peak:number;peakAreaDelta:number;energyDelta:number;
  creaseDelta:number;lengthDelta:number;
}

const eps=1e-9;
const offsets:Point[]=[[0,0],[1,0],[1,1],[0,1],[0,0]];
type Piece={p:Point[];weight:number};
const same=(a:Point,b:Point)=>a[0]===b[0]&&a[1]===b[1];
const sector=(x:number,y:number,d:number)=>(15*y+x)*4+d;

// Intersections are for ranking only. A sector has area 1/4. The actual
// mesh keeps the exact coefficients for the independent layer verifier.
const fraction=(p:Point[],cut:Point[])=>4*Math.abs(polygonArea(clipConvex(p,cut,eps)));

// U=a+b√2, V=U(√2−1). After reflection the paper tip is at
// (U−U/√2,U/√2). Reduce the coefficients before evaluating any numbers.
function stencil([a,b]:Point){
  const U:TurnCoord=[2*a,2*b],V:TurnCoord=[4*b-2*a,2*a-2*b];
  const X:TurnCoord=[2*a-2*b,2*b-a],Y:TurnCoord=[2*b,a];
  const u=val(U),v=val(V),A:Point=[u,0],B:Point=[0,v],C:Point=[val(X),val(Y)];
  const removed:Piece[]=[],added:Piece[]=[];
  for(let x=0;x<u;x++)for(let y=0;y<C[1];y++)for(let d=0;d<4;d++){
    const p:Point[]=[offsets[d],offsets[d+1],[.5,.5]].map(([i,j]):Point=>[x+i,y+j]);
    const sub=fraction(p,[A,B,[0,0]]),inc=fraction(p,[B,A,C]);
    if(sub>eps)removed.push({p,weight:sub});
    if(inc>eps)added.push({p,weight:inc});
  }
  return {U,V,X,Y,u,v,A,B,C,removed,added,cut:removed.filter(r=>r.weight<1-eps)};
}
const masks=([[1,0],[0,1],[2,0],[1,1],[0,2],[3,0]] as Point[]).map(stencil);
type Mask=ReturnType<typeof stencil>;

function proposal(lattice:NumberLattice,base:ObliquePatch|undefined,getLines:()=>ReturnType<typeof grid>,
  {blocks,sectors}:ReturnType<typeof reserved>,
  P:Point,S:Point,T:Point,m:Mask,depth:number[],hist:number[]){
  const originalPeak=base?.peak??hist.length-1;
  const n=lattice.side;
  const xy=([x,y]:Point):Point=>[P[0]+S[0]*x+T[0]*y,P[1]+S[1]*x+T[1]*y];
  const [ax,ay]=xy(m.A),[bx,by]=xy(m.B);
  if(blocks.some(([x,y])=>Math.max(ax,bx)>=x&&Math.min(ax,bx)<=x+2&&
    Math.max(ay,by)>=y&&Math.min(ay,by)<=y+2))return;
  const at=(p:Point):Point=>{
    const [x,y]=xy(p);
    if(Number.isInteger(x))return lattice.vertices[y*(n+1)+x];
    const [u,v]=lattice.centers[Math.floor(y)*n+Math.floor(x)];
    return [u+.5,v+.5];
  };
  // An existing crease may lie entirely inside the discarded tip, but
  // every triangle crossing AB must agree on one rigid transformation.
  const {cut}=m;
  const [a,b,c]=cut[0].p,[q,r,s]=[at(a),at(b),at(c)];
  function axis(d:number):Point{
    const x=b[d]-a[d],y=2*c[d]-a[d]-b[d];
    return [0,1].map(k=>x*(r[k]-q[k])+y*(2*s[k]-q[k]-r[k])) as Point;
  }
  const H=axis(0),K=axis(1),F:Point=[q[0]-a[0]*H[0]-a[1]*K[0],q[1]-a[0]*H[1]-a[1]*K[1]];
  const uv=([i,j]:Point):Point=>[F[0]+H[0]*i+K[0]*j,F[1]+H[1]*i+K[1]*j];
  if(cut.some(r=>r.p.some(p=>!same(uv(p),at(p)))))return;
  if([m.A,m.B,m.C].map(uv).some(([x,y])=>x< -eps||x>15+eps||y< -eps||y>5+eps))return;
  // Whole old pieces are removed first. The remaining cut and added
  // fractions lie on opposite sides of the new crease, so cannot overlap.
  const edits=new Map<number,number[]>();
  function account({p,weight}:Piece,add:boolean){
    const [a,b,c]=p.map(add?uv:at);
    const x=c[0]-.5,y=c[1]-.5;
    const d=a[1]===b[1]?a[1]===y?0:2:a[0]===x?3:1;
    const id=sector(x,y,d),rec=edits.get(id)??[0,0,0];
    if(add)rec[2]+=weight;
    else if(weight>1-eps)rec[0]++;
    else rec[1]+=weight;
    edits.set(id,rec);
  }
  for(const p of m.removed)account(p,false);
  for(const p of m.added)account(p,true);
  const delta=Array<number>(originalPeak+1).fill(0);
  for(const [id,[whole,sub,inc]] of edits){
    const d=depth[id],low=d-whole;
    if(sectors.has(id)||!d||d>originalPeak||low<1||sub>eps&&low<2||inc>eps&&low>=originalPeak||sub+inc>1+eps)return;
    delta[d]-=.25;
    delta[low]+=(1-sub-inc)/4;
    if(sub>eps)delta[low-1]+=sub/4;
    if(inc>eps)delta[low+1]+=inc/4;
  }
  const energy=delta.reduce((total,a,i)=>total+a*i*i,0);
  const peakArea=delta[originalPeak],high=(d:number)=>delta.slice(d).reduce((s,v)=>s+v,0);
  let peak=originalPeak;
  while(!base&&peak>1&&hist[peak]+delta[peak]<eps)peak--;
  // The base carries the peak area, not the entire remaining histogram.
  // Avoid guessing the new maximum if both edits remove the last peak.
  if(base&&base.peakArea+peakArea<eps)return;
  if(peak===originalPeak&&(peakArea>eps||high(18)>eps||high(16)>eps||energy>=-eps))return;
  const thinner=peak<originalPeak||peakArea< -eps||high(18)< -eps||high(16)< -eps;
  if(!thinner&&cut.length===m.removed.length)return;
  const affine=(p:Point,h:Point,k:Point,u:TurnCoord,v:TurnCoord)=>
    [0,1].map(i=>[2*p[i]+h[i]*u[0]+k[i]*v[0],h[i]*u[1]+k[i]*v[1]]) as [TurnCoord,TurnCoord];
  const zero:TurnCoord=[0,0];
  const hinge=(u:TurnCoord,v:TurnCoord):TurnPoint=>[...affine(P,S,T,u,v),...affine(F,H,K,u,v)];
  const A=hinge(m.U,zero),B=hinge(zero,m.V);
  const tip:TurnPoint=[...affine(P,S,T,zero,zero),...affine(F,H,K,m.X,m.Y)];
  const sign=([x,y]:TurnPoint)=>{
    const i=val(x)-P[0],j=val(y)-P[1];
    return (i*S[0]+j*S[1])*m.v+(i*T[0]+j*T[1])*m.u-m.u*m.v;
  };
  // Rebuild the two pieces of rim independently of the crease count.
  // A rim edge can keep its exact source endpoints and still change its image.
  const lines=new Map(getLines()),changes=new Map<string,TurnEdge>();
  const put=(a:TurnPoint,b:TurnPoint)=>lines.set(edgeName([a,b]),[a,b]);
  for(const [key,line] of getLines()){
    const [a,b]=line,l=sign(a),r=sign(b);
    if(Math.min(l,r)>=-eps)continue;
    if(outer(line,n)){
      lines.delete(key);
      if(Math.max(l,r)>eps){
        const d=S[0]?0:1;
        put(l>r?a:b,val(a[d])===val(b[d])?B:A);
      }
    }else{
      if(Math.max(l,r)>eps)return;
      changes.set(key,line);
    }
  }
  put(tip,A);put(tip,B);
  changes.set(edgeName([A,B]),[A,B]);
  const {net,creaseDelta,lengthDelta}=apply(n,lines,changes);
  if(!thinner&&lengthDelta>=0&&creaseDelta>=0)return;
  return {net,x:P[0],y:P[1],peak,peakAreaDelta:peakArea,energyDelta:energy,creaseDelta,lengthDelta};
}

/** Deltas are relative to the supplied unjoined patch, or the original
 * grid if there is no patch. Both source and target must stay disjoint. */
export function cornerPatches(lattice:NumberLattice,base?:ObliquePatch):CornerPatch[]{
  const mesh=digitMesh(lattice),n=lattice.side;
  if(!mesh||mesh.missing||mesh.regions.length!==300||mesh.peak>20||base&&(base.peak>mesh.peak||base.net.side!==n))return [];
  const depth:number[]=[],hist=Array<number>(mesh.peak+1).fill(0);
  for(const {x,y,d,stack} of mesh.regions){
    depth[sector(x,y,d)]=stack.length;
    hist[stack.length]+=.25;
  }
  // Most corners fail the local tests. Build the whole crease graph at most
  // once per request and only after the score suggests an improvement.
  const occupied=reserved(mesh,base);
  let graph:ReturnType<typeof grid>|undefined;
  const getLines=()=>graph??=grid(lattice,mesh,base);
  const result:CornerPatch[]=[];
  for(const x of [0,n])for(const y of [0,n]){
    const s:Point=[x?-1:1,0],t:Point=[0,y?-1:1];
    for(const mask of masks)for(const swap of [false,true]){
      const option=proposal(lattice,base,getLines,occupied,[x,y],swap?t:s,swap?s:t,mask,depth,hist);
      if(option)result.push(option);
    }
  }
  return result.sort((a,b)=>a.peak-b.peak||a.peakAreaDelta-b.peakAreaDelta||a.creaseDelta-b.creaseDelta||
    a.energyDelta-b.energyDelta||a.lengthDelta-b.lengthDelta);
}
