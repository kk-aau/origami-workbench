import type {Point} from '../core/types';
import type {NumberLattice} from './numberOrigamiLattice';
import {digitMesh,type DigitMesh} from './numberOrigamiLayers';
import type {NumberNet} from './numberObliqueNet';

export interface ObliquePatch {
  net:NumberNet;
  count:number;
  peak:number;
  peakArea:number;
  /** Integral of squared depth over the 15 × 5 target, in unit squares. */
  energy:number;
  energyDelta:number;
  /** Differences from the unmodified lattice, before joining collinear edges. */
  creaseDelta:number;
  lengthDelta:number;
}

// Clockwise perimeter of a 2 × 2 block. Vertex 8 lies halfway between
// vertex 0 and the block centre. The three sides of (8,3,6) are creases.
const ring:Point[]=[[0,0],[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1]];
const faces=[[0,1,8],[0,8,7],[1,3,8],[1,2,3],[8,3,6],[8,6,7],[3,4,5,6]];
const sub=([x,y]:Point,[u,v]:Point):Point=>[x-u,y-v];
const equal=(a:Point,b:Point)=>a[0]===b[0]&&a[1]===b[1];
const cross=(a:Point,b:Point)=>a[0]*b[1]-a[1]*b[0];
const sector=(x:number,y:number,d:number)=>4*(15*y+x)+d;

interface Placement {
  x:number;y:number;
  source:Point[];
  target:Point[];
  u:Point;v:Point;
  left:boolean;down:boolean;
}

function match(lattice:NumberLattice,x:number,y:number):Placement|undefined{
  const w=lattice.side+1;
  const p=ring.map(([i,j])=>lattice.vertices[x+i+(y+j)*w]);
  // Three of the four side midpoints must coincide in the projection.
  const topBottom=equal(p[1],p[5])&&(equal(p[1],p[3])||equal(p[1],p[7]));
  const leftRight=equal(p[3],p[7])&&(equal(p[3],p[1])||equal(p[3],p[5]));
  if(!topBottom&&!leftRight)return;
  for(const step of [1,-1])for(let start=0;start<8;start+=2){
    const index=(k:number)=>(start+step*k+8)%8;
    const t=p[index(1)];
    if(!equal(t,p[index(5)])||!equal(t,p[index(7)]))continue;
    const u=sub(p[index(6)],t),v=sub(p[index(3)],p[index(4)]);
    if(Math.abs(cross(u,v))!==1||!equal(sub(t,u),p[index(4)]))continue;
    const left=equal(p[index(0)],p[index(4)]),down=equal(sub(p[index(2)],t),v);
    if(!left&&!equal(p[index(0)],sub(t,v))||!down&&!equal(p[index(2)],p[index(4)]))continue;
    const source=ring.map((_,k):Point=>[x+ring[index(k)][0],y+ring[index(k)][1]]);
    const target=ring.map((_,k)=>p[index(k)]);
    source.push([(source[0][0]+x+1)/2,(source[0][1]+y+1)/2]);
    target.push([t[0]-(u[0]+v[0])/2,t[1]-(u[1]+v[1])/2]);
    return {x,y,source,target,u,v,left,down};
  }
}

// Each old triangular sector has area 6/24. Intersecting the projected
// triangle (8,3,6) with the four radial lines gives two depths per affected
// sector. They differ by two layers. Entries are (cell x, cell y, edge,
// lower depth, area at the higher depth in 1/24 units) in the u,v frame.
// Flipping corners 0 or 2 adds or removes an entire pair on one side.
function coverage(p:Placement,mesh:DigitMesh,depth:number[]){
  const {x,y,u,v,left,down}=p;
  const [tx,ty]=p.target[1],a=left?0:2,b=down?1:2;
  const stencil=[
    [-1,-1,1,a,2],[-1,-1,2,2-a,4],
    [-1,0,0,b,5],[-1,0,1,2-b,4],[-1,0,2,2-b,2],[-1,0,3,b,3],
    [0,-1,2,0,3],[0,-1,3,0,1],[0,0,0,0,4],[0,0,3,0,2],
  ];
  const removed=new Map<number,number>();
  for(const cell of [0,1,mesh.side,mesh.side+1])for(let d=0;d<4;d++){
    const r=mesh.regions[mesh.surface[4*(x+y*mesh.side+cell)+d]],k=sector(r.x,r.y,r.d);
    removed.set(k,(removed.get(k)??0)+1);
  }
  const touched=new Set<number>(),delta=Array<number>(mesh.peak+1).fill(0);
  function change(k:number,base:number,extra:number){
    const low=depth[k]-(removed.get(k)??0)+base;
    if(low<1||low+(extra?2:0)>mesh.peak)return false;
    delta[depth[k]]-=6;
    delta[low]+=6-extra;
    if(extra)delta[low+2]+=extra;
    touched.add(k);removed.delete(k);
    return true;
  }
  const turn=u[0]===1?0:u[1]===1?1:u[0]===-1?2:3;
  for(const [i,j,d,base,extra] of stencil){
    const cx=tx+(i+.5)*u[0]+(j+.5)*v[0]-.5,cy=ty+(i+.5)*u[1]+(j+.5)*v[1]-.5;
    const direction=(turn+(cross(u,v)>0?d:2-d)+4)%4;
    if(cx<0||cx>=15||cy<0||cy>=5||!change(sector(cx,cy,direction),base,extra))return;
  }
  for(const k of removed.keys())if(!change(k,0,0))return;
  return {touched,delta};
}

// The source vertices (including all cell centres) lie on a half grid.
// Toggle edges when the material normal on one side changes. Two equal
// normals along an internal subdivision cancel, leaving only actual bends.
function creaseGraph(lattice:NumberLattice,mesh:DigitMesh){
  const n=lattice.side,w=2*n+1,span=w*w;
  const id=([x,y]:Point)=>2*(x+y*w);
  const key=(a:number,b:number)=>Math.min(a,b)*span+Math.max(a,b);
  const ends=(k:number)=>[Math.floor(k/span),k%span];
  const point=(a:number):Point=>[(a%w)/2,Math.floor(a/w)/2];
  const offset=[0,2,2*w+2,2*w];
  const projected:Point[]=[];
  const original=new Set<number>();
  const toggle=(s:Set<number>,k:number)=>{if(!s.delete(k))s.add(k);};
  function triangle(t:number,edges:Set<number>){
    const cell=t>>2,d=t&3,z=2*(cell%n+Math.floor(cell/n)*w);
    const a=z+offset[d],b=z+offset[(d+1)%4],c=z+w+1;
    if(mesh.front[t]){
      toggle(edges,key(a,b));toggle(edges,key(b,c));toggle(edges,key(c,a));
    }
  }
  for(let i=0;i<lattice.vertices.length;i++)projected[2*(i%(n+1)+Math.floor(i/(n+1))*w)]=lattice.vertices[i];
  lattice.centers.forEach(([x,y],i)=>{projected[2*(i%n+Math.floor(i/n)*w)+w+1]=[x+.5,y+.5];});
  for(let t=0;t<mesh.front.length;t++){
    triangle(t,original);
    // A back-facing triangle contributes no toggles, but the rim is always present.
    if(mesh.adjacent[3*t]<0&&!mesh.front[t]){
      const cell=t>>2,d=t&3,z=2*(cell%n+Math.floor(cell/n)*w);
      original.add(key(z+offset[d],z+offset[(d+1)%4]));
    }
  }
  function diff(p:Placement){
    const edges=new Set<number>(),ids=p.source.map(id);
    for(const cell of [0,1,n,n+1])for(let d=0;d<4;d++)triangle(4*(p.x+p.y*n+cell)+d,edges);
    for(const f of faces){
      const [a,b,c]=f;
      const orientation=(v:Point[])=>cross(sub(v[b],v[a]),sub(v[c],v[a]));
      if(orientation(p.source)*orientation(p.target)>0){
        for(let i=0;i<f.length;i++)toggle(edges,key(ids[f[i]],ids[f[(i+1)%f.length]]));
      }
    }
    let creaseDelta=0,lengthDelta=0;
    for(const k of edges){
      const [a,b]=ends(k).map(point);
      if(a[0]===b[0]&&(a[0]===0||a[0]===n)||a[1]===b[1]&&(a[1]===0||a[1]===n)){
        edges.delete(k);continue;
      }
      const sign=original.has(k)?-1:1;
      creaseDelta+=sign;
      lengthDelta+=sign*Math.hypot(...sub(a,b));
    }
    return {edges,creaseDelta,lengthDelta};
  }
  function net(changes:{p:Placement;edges:Set<number>}[]):NumberNet{
    const bends=new Set(original),uv=projected.slice();
    for(const {p,edges} of changes){
      uv[id(p.source[8])]=p.target[8];
      for(const k of edges)toggle(bends,k);
    }
    const points:NumberNet['points']=[],edges:NumberNet['edges']=[],index=new Map<number,number>();
    function vertex(a:number){
      if(!index.has(a)){index.set(a,points.length);points.push([...point(a),...uv[a]]);}
      return index.get(a)!;
    }
    for(const k of bends){
      const [a,b]=ends(k);
      edges.push([vertex(a),vertex(b)]);
    }
    return {side:n,points,edges};
  }
  return {diff,net};
}

/** Geometry proposals only. Each must pass the full colour and layer solver. */
export function obliquePatches(lattice:NumberLattice):ObliquePatch[]{
  const mesh=digitMesh(lattice);
  if(!mesh||mesh.missing||mesh.regions.length!==300)return [];
  const depth:number[]=[],hist=Array<number>(mesh.peak+1).fill(0);
  for(const r of mesh.regions){
    depth[sector(r.x,r.y,r.d)]=r.stack.length;
    hist[r.stack.length]+=6;
  }
  const graph=creaseGraph(lattice,mesh);
  const energy=(h:number[])=>h.reduce((s,a,d)=>s+a*d*d,0)/24;
  const originalEnergy=energy(hist);
  const singles=[];
  for(let y=0;y<lattice.side-1;y++)for(let x=0;x<lattice.side-1;x++){
    const p=match(lattice,x,y);
    if(!p)continue;
    const c=coverage(p,mesh,depth);
    if(!c)continue;
    const diff=graph.diff(p);
    if(c.delta[mesh.peak]>0||energy(c.delta)>0)continue;
    if(!c.delta[mesh.peak]&&!energy(c.delta)&&diff.lengthDelta>=0)continue;
    singles.push({p,...c,...diff});
  }
  type Change=(typeof singles)[number];
  function score(changes:Change[]){
    const h=hist.slice();
    let creaseDelta=0,lengthDelta=0;
    for(const c of changes){
      for(let d=1;d<h.length;d++)h[d]+=c.delta[d];
      creaseDelta+=c.creaseDelta;lengthDelta+=c.lengthDelta;
    }
    let peak=h.length-1;
    while(peak>1&&!h[peak])peak--;
    const value=energy(h);
    return {changes,peak,peakArea:h[peak]/24,energy:value,energyDelta:value-originalEnergy,creaseDelta,lengthDelta};
  }
  const compare=(a:ReturnType<typeof score>,b:ReturnType<typeof score>)=>
    a.peak-b.peak||a.peakArea-b.peakArea||a.energy-b.energy||a.lengthDelta-b.lengthDelta||a.creaseDelta-b.creaseDelta;
  const ranked=singles.map(c=>score([c])).sort(compare);
  // Disjoint support in both source and projection makes the area, depth
  // histogram and crease deltas additive. Keep single-site fallbacks when
  // an otherwise promising combination fails the joint layer constraints.
  const group:Change[]=[],combined=[];
  for(const {changes:[c]} of ranked){
    if(group.some(q=>Math.abs(c.p.x-q.p.x)<=2&&Math.abs(c.p.y-q.p.y)<=2||
      [...c.touched].some(k=>q.touched.has(k))))continue;
    group.push(c);
    if(group.length>1)combined.push(score(group.slice()));
    if(group.length===4)break;
  }
  return [...combined,...ranked.slice(0,6-combined.length)].sort(compare)
    .map(({changes,...metrics})=>({...metrics,count:changes.length,net:graph.net(changes)}));
}
