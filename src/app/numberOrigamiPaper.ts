import type {NumberLayout} from './numberOrigamiSearch';
import {digitTarget} from './numberOrigamiSearch';
import {digitMesh,type DigitMesh} from './numberOrigamiLayers';
import type {NumberLattice} from './numberOrigamiLattice';
import {validateDoc,type Point,type Segment,type Doc} from '../core/types';
import {numberPaperMetadata} from './numberOrigamiPaperGuide';
import {readObliqueDesign} from './numberOblique';
import {numberBackSurface,type NumberBack} from './numberOrigamiBack';
import {gridShortcutGuide,type NumberShortcutEdge} from './numberOrigamiShortcutGuide';

export interface NumberOrigamiModel {
  text:string;
  rows:string[];
  divisions:number;
  /** Positioning precision only. Double the material divisions indicates
   * local bisections, never a larger sheet or a second global grid. */
  markingDivisions?:number;
  /** Computed for the current folded state, not serialized in the design. */
  foldLoad?:{maxInside:number;nest:number;near:number;closePairs:number};
  maxDepth:number;
  over20:number;
  visibleFaces:number;
  /** Derived from layer orders, never read from a saved preview. */
  back?:NumberBack;
  doc:Doc;
  shortcutGuide?:NumberShortcutEdge[];
  surface:{
    width:number;height:number;
    triangles:{x:number;y:number;d:number;depth:number;dark:boolean}[];
    seams:[number,number,number,number][];
  };
  oblique?:{count:number;regions:{polygon:Point[];holes:Point[][];depth:number;dark:boolean;area:number}[]};
  reuse?:{source:string;kept:number;total:number;same:number;unchangedIds:string[];removed:Segment[]};
}

interface RecordData {
  version:2;
  compact?:true;
  edgeOrder?:number[];
  text:string;
  side:number;
  vertices:Point[];
  centers:Point[];
  ranks:number[];
}
const X=[0,1,1,0],Y=[0,0,1,1];
function check(value:unknown):asserts value{
  if(!value)throw Error('数字折纸未通过纸面覆盖、折痕或显色检查。');
}
export function verifyDigitOrders(mesh:DigitMesh,orders:number[][],rows:readonly string[]){
  const {regions,adjacent,front,face,surface,faces}=mesh;
  check(orders.length===regions.length);
  const ranks=new Int32Array(face.length).fill(-1),above=new Set<number>();
  const ink=Array.from({length:5},()=>new Uint8Array(15));
  for(const [i,region] of regions.entries()){
    const stack=orders[i],{x,y,d}=region;
    check(stack.length>0&&stack.length===region.stack.length);
    for(const [j,t] of stack.entries()){
      check(surface[t]===i&&ranks[t]===-1);
      ranks[t]=j;
      for(let k=0;k<j;k++){
        const a=face[stack[k]],b=face[t];
        check(a!==b&&!above.has(b*faces+a));above.add(a*faces+b);
      }
    }
    if(front[stack[0]]){
      check(rows[y]?.[x]==='#');
      ink[y][x]|=1<<d;
    }
  }
  // At any folded edge the incident layers read like balanced parentheses.
  // A straight sheet must pass outside every bend. A positive-area pair
  // keeps its order even where the visible patches are disconnected.
  for(const stack of orders)for(let slot=0;slot<3;slot++){
    const nest:number[]=[];
    for(const t of stack){
      const u=adjacent[3*t+slot];
      if(u<0)continue;
      if(surface[t]!==surface[u]){check(!nest.length&&face[t]===face[u]);continue;}
      check(front[t]!==front[u]);
      if(ranks[t]<ranks[u])nest.push(u);
      else check(nest.pop()===t);
    }
    check(!nest.length);
  }
  const visible=ink.map(row=>Array.from(row,bits=>{check(bits===0||bits===15);return bits?'#':'.';}).join(''));
  check(visible.join('')===rows.join(''));
  return {visible,ranks};
}

export function readNumberDesign(doc:Doc){
  const record=doc.metadata?.numberOrigami as {version?:unknown}|undefined;
  const result=record?.version===3?readObliqueDesign(doc):readGridDesign(doc);
  if(!result)return;
  const original=result.model.doc;
  if(original.paper.width!==doc.paper.width||original.paper.height!==doc.paper.height||
    original.segments.length!==doc.segments.length||original.segments.some((s,i)=>{
      const t=doc.segments[i];
      return t.assignment!==s.assignment||t.angle!==s.angle||t.a[0]!==s.a[0]||t.a[1]!==s.a[1]||t.b[0]!==s.b[0]||t.b[1]!==s.b[1];
    }))return;
  return result;
}

function readGridDesign(doc:Doc){
  const data=doc.metadata?.numberOrigami as RecordData|undefined;
  return rebuildNumberGrid(data);
}

export function rebuildNumberGrid(data:RecordData|undefined){
  if(data?.version!==2||typeof data.text!=='string'||!/^[0-9]{4}$/.test(data.text))return;
  const {side,vertices,centers,ranks}=data;
  if(!Number.isInteger(side)||side<15||side>40||!Array.isArray(vertices)||!Array.isArray(centers)||
    vertices.length!==(side+1)**2||centers.length!==side*side||!Array.isArray(ranks)||ranks.length!==side*side*4)return;
  const valid=(p:Point)=>Array.isArray(p)&&p.length===2&&p.every(Number.isInteger);
  if(!vertices.every(valid)||!centers.every(valid)||!ranks.every(i=>Number.isInteger(i)&&i>=0&&i<=side*side*4))return;
  const lattice:NumberLattice={side,vertices,centers,peak:0},mesh=digitMesh(lattice);
  if(!mesh||mesh.missing||mesh.regions.length!==300||mesh.peak>20)return;
  lattice.peak=mesh.peak;
  const orders=mesh.regions.map(r=>r.stack.slice().sort((a,b)=>ranks[a]-ranks[b]));
  if(orders.some(stack=>stack.some((t,i)=>ranks[t]!==i)))return;
  const layout={lattice,mesh,orders};
  // Re-derive the entire CP. Never trust old metadata after a material edit.
  if(data.compact!==undefined&&data.compact!==true)return;
  const raw=assembleNumberOrigami(data.text,layout);
  let model=data.compact?compactNumberGrid(raw):raw;
  if(data.edgeOrder!==undefined){
    if(!data.compact||!Array.isArray(data.edgeOrder))return;
    try{model=orderNumberGridEdges(model,data.edgeOrder);}catch{return;}
  }
  return {model,layout,oblique:undefined};
}

/** A CP omits the starting face and layer order. Keep the tested edge
 * sequence when exporting the design. Signed, one-based indices may only
 * reorder the reconstructed segments or swap their endpoints. */
export function orderNumberGridEdges(model:NumberOrigamiModel,edgeOrder:readonly number[]){
  const {doc}=model;
  const material=doc.metadata?.numberOrigami as RecordData;
  check(material?.version===2&&material.compact===true&&!material.edgeOrder&&edgeOrder.length===doc.segments.length);
  const used=new Set<number>();
  const segments=edgeOrder.map((code,i)=>{
    const index=Math.abs(code)-1;
    check(Number.isSafeInteger(code)&&index>=0&&index<doc.segments.length&&!used.has(index));
    used.add(index);
    const s=doc.segments[index];
    return {...s,id:'number-'+i,a:code>0?s.a:s.b,b:code>0?s.b:s.a};
  });
  const numberOrigami={...material,edgeOrder:[...edgeOrder]};
  return {...model,doc:{...doc,segments,metadata:{...doc.metadata,numberOrigami}}};
}

/** The two artificial halves of a straight diagonal need no centre mark.
 * Keep true crossings, changes in assignment and all integer vertices. */
export function compactNumberGrid(model:NumberOrigamiModel):NumberOrigamiModel{
  const {doc}=model;
  const record=doc.metadata?.numberOrigami as RecordData|undefined;
  if(record?.version!==2||record.compact)return model;
  const unit=doc.paper.width/model.divisions;
  type End={segment:Segment;corner:Point};
  const ends=new Map<string,End[]>();
  for(const segment of doc.segments){
    for(const [p,q] of [[segment.a,segment.b],[segment.b,segment.a]]){
      if(p[0]%unit===0&&p[1]%unit===0)continue;
      const k=p.join();
      if(!ends.has(k))ends.set(k,[]);
      ends.get(k)!.push({segment,corner:q});
    }
  }
  const replaced=new Map<Segment,Segment>(),skip=new Set<Segment>(),flat=new Set<string>();
  for(const [k,items] of ends){
    if(items.length!==2)continue;
    const [{segment:s,corner:a},{segment:t,corner:b}]=items;
    if(s.assignment!==t.assignment||s.angle!==t.angle)continue;
    if([(a[0]+b[0])/2,(a[1]+b[1])/2].join()!==k)continue;
    replaced.set(s,{...s,a,b});skip.add(t);flat.add(k);
  }
  const segments=doc.segments.filter(s=>!skip.has(s)).map(s=>replaced.get(s)??s);
  const startingFace=doc.flatFold!.startingFace!.filter(p=>!flat.has(p.join()));
  const result:Doc={...doc,segments,flatFold:{...doc.flatFold,startingFace},
    metadata:{...doc.metadata,numberOrigami:{...record,compact:true}}};
  validateDoc(result);
  return {...model,doc:result};
}

function paperEdge(t:number,slot:number,mesh:DigitMesh,unit:number):[Point,Point]{
  const i=t>>2,x=i%mesh.side,y=Math.floor(i/mesh.side),d=t&3;
  const corner=(j:number):Point=>[(x+X[j%4])*unit,(y+Y[j%4])*unit];
  if(slot===0)return [corner(d),corner(d+1)];
  const c:Point=[(x+.5)*unit,(y+.5)*unit];
  return (slot===1)===!!mesh.front[t]?[c,corner(d)]:[corner(d+1),c];
}

// Keep the reference face aligned with the intended reading direction.
// Its cycle uses the exact same physical edges and vertices as the CP.
function rootCycle(mesh:DigitMesh,unit:number){
  const {surface,regions,front,face,adjacent}=mesh;
  const anchor=surface.findIndex((s,t)=>front[t]===1&&regions[s].d===(t&3));
  check(anchor>=0);
  const boundary=new Map<string,Point>();
  for(let t=0;t<face.length;t++)if(face[t]===face[anchor]){
    for(let k=0;k<3;k++){
      const u=adjacent[3*t+k];
      if(u>=0&&face[u]===face[t])continue;
      const [a,b]=paperEdge(t,k,mesh,unit);
      boundary.set(a.join(),b);
    }
  }
  const start=boundary.values().next().value!;
  let current=start;
  const cycle:Point[]=[];
  do{
    cycle.push(current);
    current=boundary.get(current.join())!;
    check(current&&cycle.length<=boundary.size);
  }while(current!==start);
  check(cycle.length===boundary.size);
  return cycle;
}

export function assembleNumberOrigami(raw:string,layout:NumberLayout):NumberOrigamiModel{
  const {text,rows}=digitTarget(raw),{mesh,lattice,orders}=layout;
  const {side:n,regions,adjacent,front,face,surface}=mesh;
  const {visible,ranks}=verifyDigitOrders(mesh,orders,rows);
  const unit=10,segments:Segment[]=[];
  for(let t=0;t<face.length;t++)for(let k=0;k<3;k++){
    const u=adjacent[3*t+k];
    if(u>=0&&(u<t||surface[t]!==surface[u]))continue;
    const [a,b]=paperEdge(t,k,mesh,unit);
    const assignment=u<0?'B':front[ranks[t]<ranks[u]?t:u]?'M':'V';
    segments.push({id:'number-'+segments.length,a,b,assignment,angle:assignment==='M'?-180:assignment==='V'?180:0});
  }
  const record:RecordData={version:2,text,side:n,vertices:lattice.vertices,centers:lattice.centers,ranks:Array.from(ranks)};
  const doc:Doc={schemaVersion:2,name:'数字折纸 '+text,paper:{width:n*unit,height:n*unit},segments,objects:[],
    flatFold:{startingFace:rootCycle(mesh,unit)},metadata:numberPaperMetadata(record)};
  validateDoc(doc);
  const left=Math.min(...regions.map(r=>r.x)),top=Math.min(...regions.map(r=>r.y));
  const width=Math.max(...regions.map(r=>r.x))+1-left,height=Math.max(...regions.map(r=>r.y))+1-top;
  const triangles=regions.map(({x,y,d},i)=>({x:x-left,y:y-top,d,depth:orders[i].length,dark:!!front[orders[i][0]]}));
  const seams:NumberOrigamiModel['surface']['seams']=[];
  const edges=new Map<string,number>();
  const exposed=new Set<number>();
  for(const [i,{x,y,d}] of triangles.entries()){
    const f=face[orders[i][0]];exposed.add(f);
    const poly:Point[]=[[x+X[d],y+Y[d]],[x+X[(d+1)%4],y+Y[(d+1)%4]],[x+.5,y+.5]];
    for(let k=0;k<3;k++){
      const a=poly[k],b=poly[(k+1)%3];
      const key=[a.join(),b.join()].sort().join('|');
      if(edges.has(key)&&edges.get(key)!==f)seams.push([...a,...b]);
      edges.set(key,f);
    }
  }
  return {text,rows:visible,divisions:n,doc,maxDepth:mesh.peak,over20:mesh.over20,visibleFaces:exposed.size,shortcutGuide:gridShortcutGuide(layout),
    back:numberBackSurface(orders,front,face),
    surface:{width,height,triangles,seams}};
}
