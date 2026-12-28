import {digitMesh,type DigitMesh} from './numberOrigamiLayers';
import type {NumberLattice} from './numberOrigamiLattice';
import type {ObliquePatch} from './numberObliquePatch';
import type {Point} from '../core/types';
import {radicalValue as value,type TurnCoord,type TurnNet,type TurnPoint} from './numberObliqueRadical';

type TurnEdge=[TurnPoint,TurnPoint];
export interface TurnPatch {
  net:TurnNet;x:number;y:number;wide:boolean;flip:boolean;
  peak:number;peakAreaDelta:number;energyDelta:number;creaseDelta:number;lengthDelta:number;
  removed:TurnEdge[];added:TurnEdge[];touched:number[];
}
const exact=(x:number):TurnCoord=>[2*x,0];
const sub=(a:Point,b:Point):Point=>[a[0]-b[0],a[1]-b[1]];
const equals=(a:Point,b:Point)=>a[0]===b[0]&&a[1]===b[1];
const ring:Point[]=[[0,0],[1,0],[2,0],[2,1],[2,2],[1,2],[0,2],[0,1]];
// Clockwise 2 × 2 perimeter, then the inner square (8..11) and centre
// (12). Its half-width a = √2/2 or 1−√2/2 gives the slopes a/(1−a)
// and (1−a)/a. All eight midpoint-to-inner-corner folds lie at 22.5°
// or 67.5° to the grid.
const faces:number[][]=[];
for(let i=0;i<4;i++){
  const p=8+i,q=8+(i+1)%4,r=2*i+1;
  faces.push([2*i,r,p],[r,(r+1)%8,q],[p,r,q],[p,q,12]);
}
const name=(p:TurnPoint)=>p.slice(0,2).join();
const edgeName=([a,b]:TurnEdge)=>[name(a),name(b)].sort().join('|');
const len=([a,b]:TurnEdge)=>Math.hypot(value(a[0])-value(b[0]),value(a[1])-value(b[1]));
const toggle=(edges:Map<string,TurnEdge>,edge:TurnEdge)=>{
  const key=edgeName(edge);
  if(!edges.delete(key))edges.set(key,edge);
};
function triangle(lat:NumberLattice,cell:number,d:number):TurnPoint[]{
  const n=lat.side,x=cell%n,y=Math.floor(cell/n),[u,v]=lat.centers[cell];
  const corner=(i:number):TurnPoint=>{
    const [a,b]=ring[2*(i%4)],X=x+a/2,Y=y+b/2;
    const [U,V]=lat.vertices[Y*(n+1)+X];
    return [exact(X),exact(Y),exact(U),exact(V)];
  };
  return [corner(d),corner(d+1),[exact(x+.5),exact(y+.5),exact(u+.5),exact(v+.5)]];
}
function outer([a,b]:TurnEdge,n:number){
  return [0,1].some(i=>value(a[i])===value(b[i])&&(value(a[i])===0||value(a[i])===n));
}
function grid(lat:NumberLattice,mesh:DigitMesh,base?:ObliquePatch){
  const all=new Map<string,TurnEdge>();
  if(base){
    const pts=base.net.points.map(p=>p.map(exact)as TurnPoint);
    for(const [i,j]of base.net.edges)toggle(all,[pts[i],pts[j]]);
  }else{
    for(let t=0;t<mesh.front.length;t++){
      const [a,b,c]=triangle(lat,t>>2,t%4);
      if(mesh.front[t]){toggle(all,[a,b]);toggle(all,[b,c]);toggle(all,[c,a]);}
      else if(mesh.adjacent[3*t]<0)toggle(all,[a,b]);
    }
  }
  return all;
}
// The boundary of the union of front-facing triangles consists of bends
// and pieces of rim. XOR the old and new boundaries, keeping the rim fixed.
function structure(lat:NumberLattice,mesh:DigitMesh,x:number,y:number,p:TurnPoint[]){
  const edges=new Map<string,TurnEdge>();
  const n=lat.side;
  for(const i of [0,1,n,n+1])for(let d=0;d<4;d++){
    const c=y*n+x+i;
    if(mesh.front[4*c+d]){
      const [a,b,z]=triangle(lat,c,d);
      toggle(edges,[a,b]);toggle(edges,[b,z]);toggle(edges,[z,a]);
    }
  }
  for(const [i,j,k]of faces){
    const [a,b,c]=[p[i],p[j],p[k]];
    const area=(offset:number)=>
      (value(b[offset])-value(a[offset]))*(value(c[offset+1])-value(a[offset+1]))-
      (value(b[offset+1])-value(a[offset+1]))*(value(c[offset])-value(a[offset]));
    if(area(0)*area(2)>0){toggle(edges,[a,b]);toggle(edges,[b,c]);toggle(edges,[c,a]);}
  }
  for(const [k,e]of edges)if(outer(e,n))edges.delete(k);
  return edges;
}
function apply(side:number,base:Map<string,TurnEdge>,delta:Map<string,TurnEdge>){
  const lines=new Map(base),removed:TurnEdge[]=[],added:TurnEdge[]=[];
  for(const [key,e]of delta){
    const old=lines.get(key);
    if(old){removed.push(old);lines.delete(key);}
    else{added.push(e);lines.set(key,e);}
  }
  const points:TurnPoint[]=[],edges:[number,number][]=[],index=new Map<string,number>();
  function vertex(p:TurnPoint){
    const k=name(p);
    if(!index.has(k)){index.set(k,points.length);points.push(p);}
    const id=index.get(k)!;
    if(points[id].join()!==p.join())throw Error('共享顶点映射不一致');
    return id;
  }
  for(const [a,b]of lines.values())edges.push([vertex(a),vertex(b)]);
  return {net:{side,points,edges},removed,added,creaseDelta:added.length-removed.length,
    lengthDelta:added.reduce((s,e)=>s+len(e),0)-removed.reduce((s,e)=>s+len(e),0)};
}
const sector=(x:number,y:number,d:number)=>(x+15*y)*4+d;
function oldSectors(mesh:DigitMesh,x:number,y:number){
  const old=new Map<number,number>();
  for(const i of [0,1,mesh.side,mesh.side+1])for(let d=0;d<4;d++){
    const r=mesh.regions[mesh.surface[(x+y*mesh.side+i)*4+d]];
    const k=sector(r.x,r.y,r.d);old.set(k,(old.get(k)??0)+1);
  }
  return old;
}
// Recover each existing oblique triangle from the unjoined raw patch net.
// Protect both its old footprint and the surrounding four projected cells.
function reserved(mesh:DigitMesh,base?:ObliquePatch){
  const blocks:Point[]=[],sectors=new Set<number>();
  if(base){
    const groups=new Map<number,number[]>();
    for(const [i,j]of base.net.edges){
      const [x,y]=base.net.points[i],[a,b]=base.net.points[j];
      if(x===a||y===b||Math.abs(x-a)===Math.abs(y-b))continue;
      const k=x%1?i:a%1?j:-1;
      if(k<0)continue;
      if(!groups.has(k))groups.set(k,[k]);
      groups.get(k)!.push(k===i?j:i);
    }
    if(groups.size!==base.count)throw Error('请传入未经合并的 obliquePatches 候选');
    for(const ids of groups.values()){
      if(ids.length!==3)throw Error('斜三角缺少相邻端点。');
      const q=ids.map(i=>base.net.points[i]);
      const x=Math.floor(Math.min(...q.map(p=>p[0]))),y=Math.floor(Math.min(...q.map(p=>p[1])));
      blocks.push([x,y]);
      for(const k of oldSectors(mesh,x,y).keys())sectors.add(k);
      // In the 7-face patch 2*P8 + 2*P6 + P3 = 5*T. Swapping P3 and
      // P6 shifts the mean by at most 2/5, so rounding always recovers T.
      const pole=(d:number)=>Math.round((2*q[0][d]+2*q[1][d]+q[2][d])/5);
      const a=pole(2),b=pole(3);
      for(let i=a-1;i<=a;i++)for(let j=b-1;j<=b;j++)
        if(i>=0&&i<15&&j>=0&&j<5)for(let d=0;d<4;d++)sectors.add(sector(i,j,d));
    }
  }
  return {blocks,sectors};
}
const h=Math.SQRT2;
const small=(3-2*h)/4,middle=(3*h-4)/4,large=(2-h)/4;
type Piece=[x:number,y:number,direction:number,atLarge:number,atMiddle:number,atSmall:number];
// Intersection of each projected sector with the diagonal and the two
// 22.5-degree directions. Areas small+middle+large = 1/4.
function stencil(wide:boolean,flip:boolean,k:number):Piece[]{
  if(!wide)return [0,1,2,3].map(d=>{
    const n=d<2?k:4-k;
    return [0,0,d,n,3*n,3*n+(flip===(d>=2)?4:0)];
  });
  if(!flip)return [[0,-1,1,0,0,8],[0,-1,2,0,0,8],[1,-1,3,4,12,0],[0,0,0,4,12,0],
    [0,0,1,0,0,4],[1,0,3,0,0,4],[1,-1,2,0,0,4],[1,0,0,0,0,4]];
  // Wide reversed central flap cuts 1/4 into (1/4−large, small, 1/4−large).
  // 1/4−large = middle+small; large = middle+2*small.
  return [[0,-1,3,0,0,4],[0,-1,0,0,0,4],[0,-1,1,4,4,0],[0,-1,2,4,4,0],
    [1,-1,3,4,8,0],[0,0,0,4,8,0]];
}
/** Geometry proposals. The optional base must be a raw obliquePatches
 * result, before joining collinear segments. Test all proposed layer orders
 * and visible colours on the complete overlay before accepting a change. */
export function turnPatches(lattice:NumberLattice,base?:ObliquePatch):TurnPatch[]{
  const mesh=digitMesh(lattice);
  if(!mesh||mesh.missing||mesh.regions.length!==300||mesh.peak>20||base&&base.net.side!==lattice.side)return [];
  const n=lattice.side,cap=base?.peak??mesh.peak,depth:number[]=[];
  const histogram=Array<number>(mesh.peak+1).fill(0);
  const {blocks,sectors}=reserved(mesh,base);
  for(const r of mesh.regions){
    depth[sector(r.x,r.y,r.d)]=r.stack.length;
    histogram[r.stack.length]+=.25;
  }
  let original:ReturnType<typeof grid>|undefined;
  const proposals:TurnPatch[]=[];
  for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++){
    if(blocks.some(([i,j])=>Math.abs(i-x)<=2&&Math.abs(j-y)<=2))continue;
    // The boundary walks between opposite corners A and A+U+V via
    // either intermediate corner. It traverses each side at unit speed.
    const p=ring.map(([i,j])=>lattice.vertices[(j+y)*(n+1)+i+x]);
    if(!equals(p[0],p[4])||!equals(p[2],p[6]))continue;
    const A=p[0],U=sub(p[1],A),V=sub(p[2],p[1]);
    if(U[0]*V[0]+U[1]*V[1]!==0)continue;
    const other:Point=[A[0]+V[0],A[1]+V[1]];
    if([3,5,7].some(i=>!equals(p[i],p[1])&&!equals(p[i],other)))continue;
    const k=[1,3,5,7].filter(i=>equals(p[i],p[1])).length;
    for(const wide of k===4?[false,true]:[false])for(const flip of [false,true]){
      const W:Point=wide?[-V[0],-V[1]]:V;
      const old=oldSectors(mesh,x,y),touched=new Set(old.keys());
      const angle=U[0]===1?0:U[1]===1?1:U[0]===-1?2:3;
      const mirror=U[0]*W[1]-U[1]*W[0]<0;
      const delta=Array<number>(cap+1).fill(0);
      let energyDelta=0,valid=true;
      function add(j:number,extra:number,amount:number){
        const a=depth[j],b=a-(old.get(j)??0)+extra;
        if(b<1||b>cap||a>cap||sectors.has(j)){valid=false;return;}
        delta[a]-=amount;delta[b]+=amount;
        energyDelta+=(b*b-a*a)*amount;
      }
      for(const [i,j,d,lo,mi,hi]of stencil(wide,flip,k)){
        const u=A[0]+(i+.5)*U[0]+(j+.5)*W[0]-.5,v=A[1]+(i+.5)*U[1]+(j+.5)*W[1]-.5;
        if(u<0||u>=15||v<0||v>=5){valid=false;break;}
        const id=sector(u,v,(angle+(mirror?2-d:d)+4)%4);
        touched.add(id);
        if(wide&&flip&&mi===8){
          add(id,4,small);add(id,8,small+middle);add(id,0,small+middle);
        }else{add(id,lo,large);add(id,mi,middle);add(id,hi,small);}
        old.delete(id);
      }
      for(const id of old.keys())add(id,0,.25);
      const peakAreaDelta=delta[cap];
      if(!valid||peakAreaDelta>1e-9||energyDelta>1e-9)continue;
      // A combined base stores only the area of its highest stack. If
      // that vanishes we cannot infer the next peak from the grid alone.
      if(base&&base.peakArea+peakAreaDelta<1e-9)continue;
      let peak=cap;
      if(!base)while(peak>1&&histogram[peak]+delta[peak]<1e-9)peak--;
      const pts=ring.map(([i,j],d):TurnPoint=>[exact(i+x),exact(j+y),exact(p[d][0]),exact(p[d][1])]);
      const src=(a:number,d:number):TurnCoord=>wide?[2*a,d]:[2*(a+d),-d];
      const project=(i:number,r:boolean,s:boolean):TurnCoord=>{
        const a=U[i],b=W[i];
        if(wide)return [2*(A[i]+a*(r?2:1)+b*(s?0:1)),-a-b];
        return [2*(A[i]+a*Number(r)+b*Number(s)),(r?-a:a)+(s?-b:b)];
      };
      for(let j=0;j<4;j++){
        const [u,v]=ring[2*j],odd=j%2===1;
        pts.push([src(x+1,u-1),src(y+1,v-1),project(0,odd,odd),project(1,odd,odd)]);
      }
      const r=wide?!flip:flip;
      pts.push([exact(x+1),exact(y+1),project(0,r,!r),project(1,r,!r)]);
      original??=grid(lattice,mesh,base);
      const result=apply(n,original,structure(lattice,mesh,x,y,pts));
      if(peakAreaDelta>=-1e-9&&energyDelta>=-1e-9&&result.lengthDelta>=0)continue;
      proposals.push({x,y,wide,flip,peak,peakAreaDelta,energyDelta,touched:[...touched],...result});
    }
  }
  return proposals.sort((a,b)=>a.peak-b.peak||a.peakAreaDelta-b.peakAreaDelta||
    a.energyDelta-b.energyDelta||a.lengthDelta-b.lengthDelta);
}

// The corner construction uses the same material-edge representation.
export {grid,reserved,apply,edgeName,outer};
export type {TurnEdge};
