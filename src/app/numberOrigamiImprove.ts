import type {Point} from '../core/types';
import {digitMesh,orderDigitMesh} from './numberOrigamiLayers';
import {digitRandom,type NumberLayout} from './numberOrigamiSearch';

interface Refinement {weight:number;areaBias:number;threshold:number}

// A displacement of Manhattan length two preserves grid parity. Adjacent
// vertices of opposite parity in a unit square must be one unit apart.
const moves:Point[]=[[0,2],[0,-2],[2,0],[-2,0],[1,1],[-1,-1],[1,-1],[-1,1]];
const fits=(p:Point,q:Point)=>Math.abs(p[0]-q[0])<=1&&Math.abs(p[1]-q[1])<=1;
const inside=([x,y]:Point)=>x>=0&&x<=15&&y>=0&&y<=5;
const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(v,hi));

/** Improve an already solved number design. A trial only changes interior
 * material coordinates. Only a new, independently solved mesh may replace
 * the incumbent. The trial budget has no effect on manual CP calculations. */
export function improveNumberLayout(rows:readonly string[],layout:NumberLayout,random:()=>number,budget:number,balance=false,refine?:Refinement):NumberLayout {
  let remaining=Number.isFinite(budget)?Math.floor(budget):0;
  const {side:n}=layout.lattice,m=n+1;
  // When inserting pleats, spread near-limit stacks before the next insertion.
  // The ordinary repair keeps its original scoring and random sequence.
  const threshold=refine?.threshold??(balance?16:20);
  const target=refine?14:20;
  const energy=balance?Array.from({length:4*n*n+1},(_,i)=>(i/20)**10):null;
  if(remaining<=0||(!layout.mesh.missing&&layout.mesh.peak<=target))return layout;
  const incident:number[][]=Array.from({length:m*m},()=>[]);
  const corners=Array.from({length:n*n},(_,cell)=>{
    const p=cell+Math.floor(cell/n),ids=[p,p+1,p+m+1,p+m];
    for(const id of ids)incident[id].push(cell);
    return ids;
  });
  const neighbors=incident.map((cells,id)=>[...new Set(cells.flatMap(c=>corners[c]))].filter(v=>v!==id));
  const moved=new Uint8Array(m*m),changed=new Uint8Array(n*n);
  const targets:number[]=[],cells:number[]=[];
  const rejected=new Set<string>();
  let best=layout,winner=layout;
  let rank=refine?gridQuality(layout):undefined;
  const signs=new Uint8Array(refine?4*n*n:0);
  // Try a few geometric displacements together during growth. Only a
  // successful independent layer solve commits the entire batch.
  let trial:Pick<NumberLayout,'lattice'|'mesh'>=best;
  let pending=0;
  while(remaining>0&&(best.mesh.missing||best.mesh.peak>target)){
    const {vertices,centers}=trial.lattice;
    const points=vertices.slice(),nextCenters=centers.slice();
    // Count the four triangles of each target pixel separately. A local
    // change can cover one direction while uncovering another in that cell.
    const depth=new Int32Array(300),priority=new Int32Array(m*m);
    for(const {x,y,d,stack} of trial.mesh.regions){
      if(x<0||x>=15||y<0||y>=5)continue;
      depth[4*(15*y+x)+d]=stack.length;
      if(stack.length>threshold)for(const triangle of stack)for(const v of corners[triangle>>2])priority[v]=Math.max(priority[v],stack.length-threshold);
    }
    if(trial.mesh.missing)for(let k=0;k<300;k++)if(!depth[k]){
      const x=(k>>2)%15+.5,y=Math.floor(k/60)+.5;
      vertices.forEach(([u,v],i)=>{
        if(Math.abs(u-x)<=1.5&&Math.abs(v-y)<=1.5)priority[i]+=6;
      });
    }
    const seeds:number[]=[];
    for(let v=0;v<priority.length;v++)if(priority[v]&&incident[v].length===4){
      for(let a=0;a<moves.length;a++)seeds.push(v*8+a);
    }
    if(!seeds.length)break;
    for(let i=seeds.length-1;i>0;i--){
      const j=Math.floor(random()*(i+1));
      [seeds[i],seeds[j]]=[seeds[j],seeds[i]];
    }
    if(!balance||random()<.6)seeds.sort((a,b)=>priority[b>>3]-priority[a>>3]);

    function reset(){
      for(const v of targets){points[v]=vertices[v];moved[v]=0;}
      for(const c of cells){nextCenters[c]=centers[c];changed[c]=0;}
      targets.length=cells.length=0;
    }
    function place(v:number,p:Point){
      points[v]=p;moved[v]=1;targets.push(v);
      for(const c of incident[v])if(!changed[c]){changed[c]=1;cells.push(c);}
    }
    function propagate(seed:number){
      const id=seed>>3,[dx,dy]=moves[seed&7];
      const start:Point=[vertices[id][0]+dx,vertices[id][1]+dy];
      if(!inside(start))return false;
      place(id,start);
      for(let i=0;i<targets.length;i++){
        const p=points[targets[i]];
        for(const v of neighbors[targets[i]]){
          if(fits(points[v],p))continue;
          if(moved[v]||incident[v].length!==4)return false;
          const [x,y]=vertices[v];
          let chosen:Point|undefined,lowest=Infinity;
          // Prefer the smallest wave of further changes. A fixed perimeter
          // point can never be displaced, even at a corner of the paper.
          choice:for(const [a,b] of moves){
            const q:Point=[x+a,y+b];
            if(!inside(q)||!fits(p,q))continue;
            let cost=random();
            for(const u of neighbors[v])if(!fits(points[u],q)){
              if(moved[u]||incident[u].length!==4)continue choice;
              cost++;
            }
            if(cost<lowest){lowest=cost;chosen=q;}
          }
          if(!chosen)return false;
          place(v,chosen);
        }
      }
      for(const c of cells){
        const [a,b]=centers[c];
        let left=0,top=0,right=14,bottom=4;
        for(const v of corners[c]){
          const [x,y]=points[v];
          left=Math.max(left,x-1);top=Math.max(top,y-1);
          right=Math.min(right,x);bottom=Math.min(bottom,y);
        }
        if(left>right||top>bottom||a<0||a>=15||b<0||b>=5)return false;
        nextCenters[c]=[clamp(a,left,right),clamp(b,top,bottom)];
      }
      return true;
    }
    function adjust(pts:Point[],cs:Point[],delta:number){
      for(const c of cells){
        const [x,y]=cs[c],vs=corners[c];
        for(let j=0;j<4;j++){
          const [a,b]=pts[vs[j]],[u,v]=pts[vs[(j+1)%4]];
          const dir=b===v?2*(b-y):3-2*(a-x);
          depth[4*(15*y+x)+dir]+=delta;
        }
      }
    }
    // Only moved cells can change a crease. Count a shared edge once.
    function costLength(){
      for(const c of cells){
        const [x,y]=nextCenters[c],vs=corners[c];
        for(let i=0;i<4;i++){
          const [a,b]=points[vs[i]],[u,v]=points[vs[(i+1)%4]];
          signs[c*4+i]=Number((a-x-.5)*(v-y-.5)>(b-y-.5)*(u-x-.5));
        }
      }
      const {front,adjacent}=trial.mesh;
      let delta=0;
      for(const c of cells)for(let i=0;i<4;i++){
        const f=c*4+i;
        for(let j=0;j<3;j++){
          const g=adjacent[3*f+j];
          if(g<0||(changed[g>>2]&&f>g))continue;
          const after=signs[f]!== (changed[g>>2]?signs[g]:front[g]);
          delta+=(Number(after)-Number(front[f]!==front[g]))*(j?Math.SQRT1_2:1);
        }
      }
      return delta;
    }
    function quality(){
      let holes=0,peak=0,excess=0,spread=0,area=0;
      for(const count of depth){
        if(energy)spread+=energy[count];
        if(!count)holes++;
        if(count>peak){peak=count;area=0;}
        if(count===peak)area++;
        if(count>target)excess+=(count-target)**2;
      }
      return holes*1e8+Math.max(0,peak-target)*1e5+area*(refine?.areaBias??0)+excess+spread*.00001;
    }
    // Run SAT only for the most promising geometry in each batch.
    let low=quality(),candidate:typeof best.lattice|undefined,signature='';
    const trials=Math.min(remaining,140,seeds.length);
    remaining-=trials;
    for(let i=0;i<trials;i++){
      if(propagate(seeds[i])){
        adjust(vertices,centers,-1);adjust(points,nextCenters,1);
        const value=quality()+(refine?costLength()*refine.weight:0);
        if(value<low){
          // Centers are determined by the moved vertices and the incumbent.
          // Identical repairs reached from different seeds need only one SAT query.
          const key=targets.slice().sort((a,b)=>a-b).map(v=>[v,...points[v]].join(',')).join(';');
          if(!rejected.has(key)){
            signature=key;low=value;
            candidate={side:n,vertices:points.slice(),centers:nextCenters.slice(),peak:0};
          }
        }
        adjust(points,nextCenters,-1);adjust(vertices,centers,1);
      }
      reset();
      if(low===0)break;
    }
    if(!candidate)continue;
    const mesh=digitMesh(candidate);
    if(!mesh||refine&&(mesh.missing||mesh.regions.length!==300||mesh.peak>20)){rejected.add(signature);continue;}
    // A supplied layout may also have unmodified stacks outside the glyphs.
    candidate.peak=mesh.peak;
    if(balance&&mesh.peak>target&&remaining>0&&++pending<(refine?3:6)){
      trial={lattice:candidate,mesh};
      continue;
    }
    pending=0;
    trial=best;
    const orders=orderDigitMesh(mesh,rows,1200);
    if(typeof orders==='string'){rejected.add(signature);continue;}
    best={lattice:candidate,mesh,orders};
    if(rank){
      const next=gridQuality(best);
      if(compareQuality(next,rank)<0){winner=best;rank=next;}
    }
    trial=best;
    rejected.clear();
  }
  return refine?winner:best;
}

export function gridQuality({mesh}:Pick<NumberLayout,'mesh'>){
  let length=0,segments=0,energy=0,peakArea=0;
  for(const r of mesh.regions){
    energy+=r.stack.length**2/4;
    if(r.stack.length===mesh.peak)peakArea+=.25;
  }
  for(let i=0;i<mesh.adjacent.length;i++){
    const a=Math.floor(i/3),b=mesh.adjacent[i];
    if(b>a&&mesh.front[a]!==mesh.front[b]){segments++;length+=i%3?Math.SQRT1_2:1;}
  }
  return {peak:mesh.peak,peakArea,length,segments,energy};
}
type Quality=ReturnType<typeof gridQuality>;
function compareQuality(a:Quality,b:Quality){
  return a.peak-b.peak||a.peakArea-b.peakArea||
    (a.energy-b.energy)+6*(a.length-b.length)+.5*(a.segments-b.segments);
}

// Unlike repairing an invalid grid, thinning a complete design must never
// sacrifice its solved geometry. Vary the objective in a second pass so a
// narrow high pile is not hidden by a low mean. Reproducible per input.
export function thinNumberLayout(text:string,rows:string[],origin:NumberLayout){
  const first=improveNumberLayout(rows,origin,digitRandom(Number(text)),2800,true,
    {weight:2,areaBias:0,threshold:14});
  return improveNumberLayout(rows,first,digitRandom(7919+Number(text)),2240,true,
    {weight:1,areaBias:50,threshold:Math.min(16,first.mesh.peak-1)});
}
