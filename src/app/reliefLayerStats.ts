import type {ReliefGrid} from './reliefGrid';

type V=[number,number,number];
type P=[number,number];
interface Geometry {
  vertices:V[];faces:number[][];unit:number;
  graph?:{vertices_coords:P[]};maxError?:number;
}
interface Edge {x:number;end:number;m:number;h:number;r:number;delta:number}
interface Plane {roof:boolean;edges:Map<string,Edge>}
interface Stats {peak:number;roofPeak:number;roofFaces:number;roofArea:number}

// The lattice represents quarter units and finer rational subdivisions of
// the return pleats. It is not a tolerance for merging near-coincident faces.
const Q=400;
const unsupported=Symbol();
function check(ok:boolean){
  if(!ok)throw unsupported;
}
function int(n:number){check(Number.isSafeInteger(n));return n;}
function det(a:number,b:number,c:number,d:number){return int(int(a*b)-int(c*d));}
function gcd(a:number,b:number){
  while(b)[a,b]=[b,a%b];
  return Math.abs(a);
}
function diff(a:V,b:V):V{return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function dot(a:V,b:V){return int(int(int(a[0]*b[0])+int(a[1]*b[1]))+int(a[2]*b[2]));}
function cross([x,y,z]:V,[a,b,c]:V):V{return [det(y,c,z,b),det(z,a,x,c),det(x,b,y,a)];}

// Signed boundary integral of one roof edge over a whole open interval.
// Keep the area rational until the final conversion to finished units.
class Area {
  n=0n;
  d=1n;
  add(e:Edge,left:P,right:P,sign:number){
    const [a,b]=left.map(BigInt),[c,d]=right.map(BigInt);
    const k=b*d;
    const n=BigInt(sign)*(c*b-a*d)*(BigInt(e.m)*(a*d+c*b)+2n*BigInt(e.h)*k);
    const den=2n*BigInt(e.r)*k*k;
    const sum=this.n*den+n*this.d,total=this.d*den;
    let g=total,t=sum;
    while(t)[g,t]=[t,g%t];
    if(g<0n)g=-g;
    this.n=sum/g;this.d=total/g;
    check(this.d<(1n<<256n));
  }
}

// Sweep a single physical plane. Primitive edge equations have
// y=(m*x+h)/r. A shared boundary contributes the sum of its signed
// crossings, so a seam alone never counts as another layer.
function sweep(plane:Plane,area:Area,work:{left:number}){
  const edges=[...plane.edges.values()].filter(e=>e.delta).sort((a,b)=>a.x-b.x);
  const cuts=new Map<string,P>();
  function cut(a:number,b=1){
    const f=gcd(a,b);
    cuts.set(a/f+','+b/f,[a/f,b/f]);
    // Refuse a dense arrangement before allocating its remaining events.
    check(cuts.size*edges.length<=work.left);
  }
  for(let i=0;i<edges.length;i++){
    const e=edges[i];
    cut(e.x);cut(e.end);
    for(let j=i+1;j<edges.length&&edges[j].x<e.end;j++){
      check(--work.left>=0);
      const f=edges[j];
      let d=det(e.m,f.r,f.m,e.r),n=det(f.h,e.r,e.h,f.r);
      if(!d)continue;
      if(d<0){d=-d;n=-n;}
      if(int(f.x*d)<n&&n<int(Math.min(e.end,f.end)*d))cut(n,d);
    }
  }
  check((work.left-=cuts.size*edges.length)>=0);
  const xs=[...cuts.values()].sort(([a,b],[c,d])=>det(a,d,b,c));
  let peak=0;
  for(let i=1;i<xs.length;i++){
    const left=xs[i-1],right=xs[i];
    // The mediant orders the lines exactly throughout this open strip.
    // No two different lines can cross between consecutive event cuts.
    const n=int(left[0]+right[0]),d=int(left[1]+right[1]);
    const lines=edges.filter(e=>int(e.x*d)<n&&n<int(e.end*d))
      .map(e=>({e,y:det(e.m,n,-e.h,d)}));
    const compare=(a:typeof lines[number],b:typeof lines[number])=>det(a.y,b.e.r,b.y,a.e.r);
    lines.sort(compare);
    let depth=0;
    for(let j=0;j<lines.length;){
      const at=lines[j],before=depth;
      do{depth+=lines[j++].e.delta;}while(j<lines.length&&!compare(at,lines[j]));
      check(depth>=0);
      if(plane.roof&&(depth===0)!==(before===0))area.add(at.e,left,right,depth? -1:1);
      peak=Math.max(peak,depth);
    }
    check(depth===0);
  }
  check(peak>0);
  return peak;
}

function measure({vertices,faces,unit,graph,maxError}:Geometry,grid:ReliefGrid):Stats{
  check(unit>0&&Number.isFinite(unit)&&faces.length>0&&faces.length<=4000&&vertices.length<=12000);
  const heights=grid.cells.flat(),top=Math.max(...heights);
  check(top>0);
  // Only the verified CP path can supply a roundoff envelope. A bare
  // mesh must already be on the lattice. Recheck the recovered embedding
  // against the unfolded CP below, independently of the original floats.
  const verified=!!graph&&maxError!==undefined;
  if(maxError!==undefined)check(maxError>=0&&maxError/unit<1e-10);
  function lattice(x:number){
    const t=x/unit,k=Math.round(t*Q);
    check(Math.abs(k)<=100000&&(t===k/Q||verified&&Math.abs(t-k/Q)<1e-11));
    return k;
  }
  const xyz=vertices.map(p=>p.map(lattice) as V);
  if(graph)check(graph.vertices_coords.length===vertices.length);
  const cp=graph?.vertices_coords.map(p=>p.map(lattice) as P);
  const planes=new Map<string,Plane>();
  let roofFaces=0,segments=0;
  for(const face of faces){
    check(face.length>=3&&(segments+=face.length)<=24000);
    const p=face.map(i=>xyz[i]);
    check(p.every(Boolean));
    const base=diff(p[1],p[0]);
    let normal:V=[0,0,0],anchor=2;
    for(;anchor<p.length;anchor++){
      normal=cross(base,diff(p[anchor],p[0]));
      if(normal.some(Boolean))break;
    }
    const factor=normal.reduce(gcd,0)*Math.sign(normal.find(Boolean)??0);
    check(!!factor);
    normal=normal.map(t=>t/factor) as V;
    const d=dot(normal,p[0]),key=[...normal,d].join(',');
    const abs=normal.map(Math.abs),axis=abs.indexOf(Math.max(...abs)),u=(axis+1)%3,v=(axis+2)%3;
    const roof=normal[2]===1&&!normal[0]&&!normal[1]&&d===Q*top;
    if(roof)roofFaces++;
    let plane=planes.get(key);
    if(!plane)planes.set(key,plane={roof,edges:new Map()});
    let twice=0;
    for(let i=0;i<p.length;i++){
      const a=p[i],j=(i+1)%p.length,b=p[j];
      check(dot(normal,a)===d);
      twice=int(twice+det(a[u],b[v],a[v],b[u]));
      if(cp){
        // Three non-collinear anchors determine the entire rigid face.
        const s=cp[face[i]];
        for(const k of [0,1,anchor]){
          const t=cp[face[k]],w=diff(a,p[k]);
          check(dot(w,w)===(s[0]-t[0])**2+(s[1]-t[1])**2);
        }
      }
    }
    check(twice!==0);
    for(let i=0;i<p.length;i++){
      let a=p[i],b=p[(i+1)%p.length];
      if(a[u]===b[u])continue;
      const delta=Math.sign(twice)*Math.sign(b[u]-a[u]);
      if(a[u]>b[u])[a,b]=[b,a];
      const x=a[u],end=b[u],dy=b[v]-a[v],g=gcd(end-x,dy);
      const r=(end-x)/g,m=dy/g,h=det(a[v],r,x,m);
      const id=[x,a[v],end,b[v]].join(','),old=plane.edges.get(id);
      if(old)old.delta+=delta;
      else plane.edges.set(id,{x,end,r,m,h,delta});
    }
  }
  let peak=0,roofPeak=0;
  const area=new Area(),work={left:500000};
  for(const plane of planes.values()){
    const layers=sweep(plane,area,work);
    if(plane.roof)roofPeak=layers;
    peak=Math.max(peak,layers);
  }
  const roofArea=Number(area.n)/Number(area.d)/(Q*Q);
  check(roofPeak>0&&roofArea>0&&Number.isFinite(roofArea));
  if(verified)check(area.n===area.d*BigInt(heights.filter(z=>z===top).length*Q*Q));
  return {peak,roofPeak,roofFaces,roofArea};
}

/** Optional statistics of a verified terminal pose. Cost and precision
 * guards apply only here, never to the construction or its verification. */
export function reliefLayerStats(result:Geometry,grid:ReliefGrid):Stats|undefined{
  try{return measure(result,grid);}
  catch(error){if(error!==unsupported)throw error;return undefined;}
}
