import type {Point,Segment} from '../core/types';
import {generateObliqueNumberFromRanks} from './numberOblique';
import {numberStep,prepareNumberNet,type NumberNet} from './numberObliqueNet';
import {numberOverlay} from './numberObliqueOverlay';
import {assembleNumberOrigami,compactNumberGrid,orderNumberGridEdges,readNumberDesign,type NumberOrigamiModel} from './numberOrigamiPaper';
import {withNumberMarking} from './numberOrigamiMarking';
import {digitTarget,type NumberLayout} from './numberOrigamiSearch';

interface Region {x:number;y:number;stack:number[];area:number}
interface Contact {
  cell:number;
  /** Flat list of material face pairs. edges[i] is the original CP segment
   * of flaps[2*i], flaps[2*i+1], even for collinear subdivisions. */
  flaps:number[];
  edges:number[];
  through:number[];
  ends:number[];
  length:number;
}
type Fold=[a:number,b:number,segment:number];
interface Run {edges:number[];gap:number;width:number}
interface Projection {
  front:number[];
  regions:Region[];
  orders:number[][];
  folds:Fold[];
  contacts:Contact[];
}
type GridOptions={compact?:true;edgeOrder?:number[]};
type Source=({version:2;layout:NumberLayout}&GridOptions)|{version:3;net:NumberNet};
type RecordData={text:string}&(({version:2;side:number}&GridOptions)|({version:3;ranks:string}&NumberNet));

/** All lengths and areas use the 15 × 5 target grid. Face indices are
 * material faces throughout, including in orders (top to bottom). */
export type NumberLoad=Projection&Source&{
  text:string;
  n:number;
  markingDivisions?:number;
  rows:string[];
  runs:Run[];
  adjacent:[number,number][];
  degrees:Record<number,number>;
  assignments:string[];
};

function check(ok:unknown):asserts ok{
  if(!ok)throw Error('数字折纸的纸面、折口、层序或显色与材料不符。');
}

function decode(regions:Region[],ranks:string){
  let offset=0;
  const orders=regions.map(({stack})=>{
    const pile:number[]=[];
    for(const f of stack){
      const rank=ranks.charCodeAt(offset++)-65;
      check(rank>=0&&rank<stack.length&&pile[rank]===undefined);
      pile[rank]=f;
    }
    return pile;
  });
  check(offset===ranks.length);
  return orders;
}

// Compaction only joins the two halves of a straight grid diagonal. Keep
// their separate folded contacts but trace both to the actual CP segment.
function compactIndices(raw:Segment[],segments:Segment[]){
  const indices=new Map<string,number>();
  const key=(a:Point,b:Point)=>[a.join(),b.join()].sort().join('|');
  for(const [id,{a,b}] of segments.entries()){
    if(Math.abs(a[0]-b[0])===numberStep&&Math.abs(a[1]-b[1])===numberStep){
      const c:Point=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      indices.set(key(a,c),id);indices.set(key(c,b),id);
    }else indices.set(key(a,b),id);
  }
  return raw.map(({a,b})=>{
    const id=indices.get(key(a,b));
    check(id!==undefined);
    return id;
  });
}

function projectGrid(layout:NumberLayout,compact?:number[]):Projection{
  const {mesh}=layout,{face,adjacent,surface}=mesh;
  const front:number[]=Array(mesh.faces),folds=new Map<number,Fold>(),contacts:Contact[]=[];
  // The validated v2 CP emits one segment per boundary or bent side, in
  // triangle/slot order. Flat triangulation edges have no CP segment.
  const ids=new Int32Array(adjacent.length).fill(-1);
  let next=0;
  for(let t=0;t<face.length;t++){
    front[face[t]]=mesh.front[t];
    for(let k=3*t;k<3*t+3;k++){
      const u=adjacent[k];
      if(u<0||u>t&&surface[t]===surface[u]){
        ids[k]=compact?compact[next]:next;
        next++;
      }
    }
  }
  const owner=(t:number)=>face[t];
  const regions=mesh.regions.map(({x,y,stack},cell)=>{
    for(let slot=0;slot<3;slot++){
      const flaps:number[]=[],through:number[]=[],ends:number[]=[],edges:number[]=[];
      for(const t of stack){
        const k=3*t+slot,u=adjacent[k];
        if(u<0)ends.push(face[t]);
        else if(surface[u]!==cell)through.push(face[t]);
        else if(u>t){
          const edge=ids[k],a=face[t],b=face[u];
          const pair:Fold=folds.get(edge)??[a,b,edge];
          check(pair[0]===a&&pair[1]===b||pair[0]===b&&pair[1]===a);
          folds.set(edge,pair);
          flaps.push(pair[0],pair[1]);edges.push(edge);
        }
      }
      if(edges.length)contacts.push({cell,flaps,edges,through,ends,length:slot?Math.SQRT1_2:1});
    }
    return {x,y,stack:stack.map(owner),area:.25};
  });
  return {front,regions,contacts,folds:Array.from(folds.values()),orders:layout.orders.map(pile=>pile.map(owner))};
}

function projectOblique(model:NumberOrigamiModel,net:NumberNet,ranks:string):Projection{
  const prepared=prepareNumberNet(net,model.text);
  const segments=prepared.doc.segments,actual=model.doc.segments;
  check(segments.length===actual.length&&segments.every(({a,b,assignment},i)=>{
    const s=actual[i];
    return (assignment==='B')===(s.assignment==='B')&&a[0]===s.a[0]&&a[1]===s.a[1]&&b[0]===s.b[0]&&b[1]===s.b[1];
  }));
  const overlay=numberOverlay(prepared,true),{map}=overlay;
  const ids=new Map(segments.map((s,i)=>[s,i]));
  const folds:Fold[]=prepared.folds.map(({left,right,segment})=>[left,right,ids.get(segment)!]);
  const regions=overlay.regions.map(({x,y,stack},i)=>({x,y,stack,area:map.cells[i].area/numberStep**2}));
  const contacts=overlay.contacts.map(({cell,indices,vertices,flaps,through})=>{
    check(indices&&vertices);
    const a=map.vertices[vertices[0]],b=map.vertices[vertices[1]];
    const length=Math.hypot(a[0]-b[0],a[1]-b[1])/numberStep;
    const edges=indices.map(i=>folds[i][2]);
    const ends=regions[cell].stack.filter(f=>!through.includes(f)&&!flaps.includes(f));
    return {cell,flaps,edges,through,ends,length};
  });
  return {front:Array.from(prepared.front),regions,contacts,folds,orders:decode(regions,ranks)};
}

interface Crease {edge:number;a:Point;b:Point;direction:number}
const unscale=([x,y]:Point):Point=>[x/numberStep,y/numberStep];

// Slice the unfolded sheet perpendicular to each crease direction. All
// intersections have already been split, so the order of crossings cannot
// change between two consecutive endpoint projections. Keep other directions
// in the sweep: each interrupts the run, irrespective of its mountain/valley.
function scan(creases:Crease[],directions:Point[]){
  const runs=new Map<string,Run>();
  for(const [direction,[u,v]] of directions.entries()){
    const cuts=new Set<number>();
    const spans=[];
    for(const {edge,a,b,direction:d} of creases){
      const x=u*a[0]+v*a[1],z=u*b[0]+v*b[1];
      if(Math.abs(x-z)<1e-10)continue;
      cuts.add(x);cuts.add(z);
      const y=u*a[1]-v*a[0],t=u*b[1]-v*b[0];
      spans.push({edge,parallel:d===direction,x,z,y,slope:(t-y)/(z-x),position:0});
    }
    const sorted=Array.from(cuts).sort((a,b)=>a-b);
    for(let k=1;k<sorted.length;k++){
      const width=sorted[k]-sorted[k-1];
      if(width<1e-10)continue;
      const mid=(sorted[k]+sorted[k-1])/2;
      const active=spans.filter(({x,z})=>x<mid&&mid<z||z<mid&&mid<x);
      for(const s of active)s.position=s.y+s.slope*(mid-s.x);
      active.sort((a,b)=>a.position-b.position);
      for(let i=0;i<active.length;i++){
        if(!active[i].parallel)continue;
        let gap=0,key=String(active[i].edge);
        for(let j=i+1;j<active.length&&active[j].parallel;j++){
          gap=Math.max(gap,active[j].position-active[j-1].position);
          key+=','+active[j].edge;
          const earlier=runs.get(key);
          if(earlier)earlier.width+=width;
          else runs.set(key,{edges:active.slice(i,j+1).map(s=>s.edge),width,gap});
        }
      }
    }
  }
  return Array.from(runs.values());
}

function paperGeometry(segments:Segment[],n:number,projection:Projection){
  const directions:Point[]=[],creases:Crease[]=[],adjacent:[number,number][]=[];
  const incident=new Map<string,Crease[]>(),degrees:Record<number,number>={};
  const lengths=new Float64Array(segments.length);
  for(const {cell,flaps,through,ends,edges,length} of projection.contacts){
    const stack=projection.regions[cell].stack,all=[...flaps,...through,...ends];
    check(length>0&&flaps.length===edges.length*2&&stack.length===all.length&&
      new Set(all).size===all.length&&all.every(f=>stack.includes(f)));
    for(const id of edges)lengths[id]+=length;
  }
  for(const [edge,s] of segments.entries()){
    if(s.assignment==='B'){check(!lengths[edge]&&s.angle===0);continue;}
    check(s.assignment==='M'&&s.angle===-180||s.assignment==='V'&&s.angle===180);
    const a=unscale(s.a),b=unscale(s.b);
    const x=b[0]-a[0],y=b[1]-a[1],d=Math.hypot(x,y);
    check(d>0&&Math.abs(lengths[edge]-d)<1e-7);
    // Use unrounded unit vectors for all distances. The parallelism test
    // only groups copies of the same grid / radical direction on the CP.
    const scale=(x<0||x===0&&y<0?-1:1)/d,u=x*scale,v=y*scale;
    let direction=directions.findIndex(([r,t])=>Math.abs(u*t-v*r)<1e-10);
    if(direction<0)direction=directions.push([u,v])-1;
    const crease={edge,a,b,direction};
    creases.push(crease);
    for(const p of [a,b]){
      if(p[0]===0||p[0]===n||p[1]===0||p[1]===n)continue;
      const key=p.join(),list=incident.get(key)??[];
      for(const other of list)if(direction===other.direction)adjacent.push([other.edge,edge]);
      list.push(crease);incident.set(key,list);
    }
  }
  for(const list of incident.values())degrees[list.length]=(degrees[list.length]??0)+1;
  check(creases.length===projection.folds.length);
  return {runs:scan(creases,directions),adjacent,degrees,assignments:segments.map(s=>s.assignment)};
}

/** Build the geometry once. Re-scoring a different layer order does not
 * rebuild the exact planar arrangement or re-scan the unfolded sheet. */
export function prepareNumberLoad(model:NumberOrigamiModel):NumberLoad{
  const {doc,divisions:n,text}=model,{rows}=digitTarget(text);
  const data=doc.metadata?.numberOrigami as RecordData|undefined;
  check(data&&data.text===text&&data.side===n&&model.rows.join()===rows.join()&&
    doc.paper.width===n*numberStep&&doc.paper.height===n*numberStep);
  let source:Source,projection:Projection;
  if(data.version===3){
    check(typeof data.ranks==='string');
    const {points,edges,side,turns}=data;
    source={version:3,net:{points,edges,side,turns}};
    projection=projectOblique(model,data,data.ranks);
  }else{
    const layout=readNumberDesign(doc)?.layout;
    check(layout);
    source={version:2,layout,compact:data.compact,edgeOrder:data.edgeOrder};
    const indices=data.compact?compactIndices(assembleNumberOrigami(text,layout).doc.segments,doc.segments):undefined;
    projection=projectGrid(layout,indices);
  }
  const load={text,n,rows,markingDivisions:model.markingDivisions,
    ...projection,...source,...paperGeometry(doc.segments,n,projection)};
  check(measureNumberLoad(load).repaint===0);
  return load;
}

/** Static fold enclosure, sheet thickness and CP continuity. This does not
 * certify a continuous folding path or compensate for physical paper gauge. */
export function measureNumberLoad(load:NumberLoad,orders:number[][]|string=load.orders){
  const {n,regions,front,rows,folds,contacts,adjacent,degrees,assignments}=load;
  if(typeof orders==='string')orders=decode(regions,orders);
  check(orders.length===regions.length);
  const faces=front.length,above=new Uint8Array(faces*faces),exposed=new Set<number>();
  const area:Record<number,number>={},insideLength:Record<number,number>={};
  let peak=0,over10=0,over11=0,concentration=0,sheet=0,surface=0;
  for(let i=0;i<regions.length;i++){
    const {x,y,stack,area:size}=regions[i],pile=orders[i],depth=stack.length;
    check(pile&&pile.length===depth&&!!front[pile[0]]===(rows[y][x]==='#'));
    exposed.add(pile[0]);
    for(let j=0;j<depth;j++){
      const a=pile[j];
      check(stack.includes(a));
      for(let k=0;k<j;k++){
        const b=pile[k];
        check(a!==b&&!above[a*faces+b]);
        above[b*faces+a]=1;
      }
    }
    peak=Math.max(peak,depth);sheet+=size*depth;surface+=size;
    area[depth]=(area[depth]??0)+size;
    if(depth>=10)over10+=size;
    if(depth>=11)over11+=size;
    concentration+=size*depth*depth;
  }
  check(Math.abs(sheet-n*n)<1e-7&&Math.abs(surface-75)<1e-7);
  let M=0,repaint=0;
  const marks=new Uint8Array(assignments.length);
  for(const [a,b,id] of folds){
    check(above[a*faces+b]||above[b*faces+a]);
    const mountain=front[above[a*faces+b]?a:b];
    marks[id]=mountain;M+=mountain;
    if(assignments[id]!==(mountain?'M':'V'))repaint++;
  }
  let sections=0,maxInside=0,nest=0,length=0,weighted=0,weighted2=0,wrapLength=0;
  const closing:number[]=[];
  for(const {cell,flaps,through,length:d} of contacts){
    const pile=orders[cell];
    for(let i=0;i<pile.length;i++){
      const f=pile[i],j=flaps.indexOf(f);
      if(j<0){
        check(!closing.length||!through.includes(f));
        continue;
      }
      const mate=flaps[j^1],next=pile.indexOf(mate);
      if(next<i){check(closing.pop()===f);continue;}
      const k=next-i-1;
      closing.push(mate);
      maxInside=Math.max(maxInside,k);nest=Math.max(nest,closing.length);
      insideLength[k]=(insideLength[k]??0)+d;
      sections++;length+=d;weighted+=d*k;weighted2+=d*k*k;
      if(k)wrapLength+=d;
    }
    check(!closing.length);
  }
  let same=1,near=1,samePairs=0,closePairs=0,closeLength=0;
  for(const {edges,gap,width} of load.runs){
    if(!edges.every(e=>marks[e]===marks[edges[0]]))continue;
    same=Math.max(same,edges.length);
    if(edges.length===2)samePairs++;
    if(gap>1+1e-7)continue;
    near=Math.max(near,edges.length);
    if(edges.length===2){closePairs++;closeLength+=width;}
  }
  let lines=folds.length,junctions=0,high=0;
  for(const [a,b] of adjacent)if(marks[a]===marks[b])lines--;
  for(const d of Object.keys(degrees).map(Number)){
    junctions+=degrees[d];
    if(d>=6)high+=degrees[d];
  }
  return {n,peak,peakArea:area[peak],over10,over11,concentration,area,faces,visible:exposed.size,
    creases:folds.length,lines,length,junctions,high,degrees,same,near,samePairs,closePairs,closeLength,
    maxInside,nest,wrapLength,weighted,weighted2,insideLength,contacts:contacts.length,sections,
    repaint,M,V:folds.length-M};
}
export type NumberLoadMetrics=ReturnType<typeof measureNumberLoad>;

/** Re-encode material face orders in the original format. Both assemblers
 * independently check all stacks, contacts and target colours before use. */
export function assembleNumberLoad(load:NumberLoad,orders:number[][]):NumberOrigamiModel{
  check(orders.length===load.regions.length);
  const restore=(m:NumberOrigamiModel)=>load.markingDivisions===undefined?m:withNumberMarking(m,load.markingDivisions);
  if(load.version===2){
    const {layout}=load;
    const triangles=orders.map((pile,i)=>pile.map(f=>{
      const index=load.regions[i].stack.indexOf(f);
      check(index>=0);
      return layout.mesh.regions[i].stack[index];
    }));
    const model=assembleNumberOrigami(load.text,{...layout,lattice:structuredClone(layout.lattice),orders:triangles});
    const grid=load.compact?compactNumberGrid(model):model;
    return restore(load.edgeOrder?orderNumberGridEdges(grid,load.edgeOrder):grid);
  }
  let ranks='';
  for(const [i,{stack}] of load.regions.entries()){
    check(orders[i].length===stack.length);
    for(const f of stack){
      const rank=orders[i].indexOf(f);
      check(rank>=0);
      ranks+=String.fromCharCode(65+rank);
    }
  }
  const model=generateObliqueNumberFromRanks(load.text,structuredClone(load.net),ranks);
  check(model);
  return restore(model);
}
