import {validateDoc, type Doc, type Point} from '../core/types';
import type {ReliefGrid} from './reliefGrid';

type V = [number,number,number];
const sub = (a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const cross = ([x,y,z]:V,[a,b,c]:V):V=>[y*c-z*b,z*a-x*c,x*b-y*a];
const dot = (a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

// Biswas, Demaine & Ku, Orthogonal Terrains (Origami 7), §3, ε = 1/2.
// Sweep in integer half-units. The extra half-unit of wall lets a column
// stall at height zero without ever consuming a negative length of paper.
function layout({width,height,cells}:ReliefGrid){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||
    cells.length!==height||cells.some(row=>row.length!==width||row.some(h=>!Number.isSafeInteger(h)||h<0)))
   throw new Error('地形需要完整的非负整数高度矩阵');
 const maxima=Array.from({length:width},(_,i)=>cells.reduce((h,row)=>Math.max(h,row[i]),0)*2+1);
 const cols=maxima.reduce((s,h)=>s+2*h+4,-2);
 const left:number[]=[],top:number[]=[];
 let cursor=0,rows=0;
 for(const h of maxima){
  left.push(cursor+h);
  cursor+=2*h+4;
 }
 for(let y=0;y<=height;y++){
  let delta=0;
  for(let x=0;x<width;x++)delta=Math.max(delta,Math.abs((cells[y]?.[x]??0)-(cells[y-1]?.[x]??0)));
  rows+=2*delta;
  if(y<height){top.push(rows);rows+=2;}
 }
 return {maxima,cols,rows,left,top};
}

export function terrainSize(grid:ReliefGrid){
 const {cols,rows}=layout(grid);
 return {cols,rows};
}

export function terrainTopFaces(grid:ReliefGrid,paperWidth=300){
 const {cols,left,top}=layout(grid),scale=paperWidth/cols;
 return top.flatMap((v,y)=>left.map((u,x)=>{
  const points:Point[]=[[u*scale,v*scale],[(u+2)*scale,v*scale],[(u+2)*scale,(v+2)*scale],[u*scale,(v+2)*scale]];
  return {x,y,points};
 }));
}

export function terrainGeometry(grid:ReliefGrid){
 const {width,height,cells}=grid,{maxima,cols,rows}=layout(grid);
 if((cols+1)*(rows+1)>0xffffffff)throw new Error('地形顶点数量超过数组索引范围');
 const vertices:V[]=[],faces:number[][]=[];
 const zero=Array<number>(width).fill(0);
 let y=0;
 function section(level:number[],mid=false){
  const inset=mid?1:0;
  const emit=(x:number,z:number)=>vertices.push([x/2,y/2,z/2]);
  emit(inset,-1);
  for(let i=0;i<width;i++){
   const h=level[i],x=2*i;
   // Left wall, accordion, roof, mirrored accordion and right wall.
   for(let k=0;k<maxima[i];k++)emit(x+(k<=h?inset:k%2),Math.min(k,h));
   emit(x+1,h);emit(x+2,h);
   for(let k=maxima[i]-1;k>=0;k--)emit(x+2-(k<=h?inset:(k+1)%2),Math.min(k-1,h));
   // Connector unfolds horizontally between two contracting walls.
   if(i+1<width){emit(x+2,-2+inset);emit(x+2+inset,-1);}
  }
 }
 section(zero);
 let previous=zero;
 for(let j=0;j<=height;j++){
  const next=j===height?zero:cells[j].map(h=>2*h);
  const h=previous.slice();
  while(h.some((v,i)=>v!==next[i])){
   section(h.map((v,i)=>v+(v<next[i]?1:-1)),true);
   h.forEach((v,i)=>h[i]+=2*Math.sign(next[i]-v));
   section(h);
  }
  if(j<height){y++;section(next);y++;section(next);}
  previous=next;
 }
 const stride=cols+1;
 const diagonal=(a:number,b:number)=>{
  const d=sub(vertices[a],vertices[b]);
  return dot(d,d)===.5;
 };
 for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
  const a=y*stride+x,b=a+1,d=a+stride,c=d+1;
  const ac=diagonal(a,c),bd=diagonal(b,d);
  if(ac&&bd)faces.push([a,b,c,d]);
  else if(ac)faces.push([a,b,c],[a,c,d]);
  else if(bd)faces.push([a,b,d],[b,c,d]);
  else throw new Error('地形截面无法等距展开');
 }
 return {cols,rows,vertices,faces};
}


export function orthogonalTerrain(grid:ReliefGrid,paperWidth=300):Doc{
 const {cols,rows,vertices,faces}=terrainGeometry(grid);
 const {maxima}=layout(grid);
 const stride=cols+1,scale=paperWidth/cols;
 const coord=(i:number):Point=>[(i%stride)*scale,Math.floor(i/stride)*scale];
 // Four possible directions at the smaller index: right, down-left,
 // down, down-right. Only unmatched edges retain their face normal.
 const edgeKey=(a:number,b:number)=>Math.min(a,b)*4+(Math.abs(a-b)===1?0:Math.abs(a-b)-stride+2);
 const edges=new Map<number,V>();
 const degree=new Uint8Array(vertices.length);
 const next=new Map<number,{end:number,angle?:number}>();
 function crease(a:number,b:number,angle?:number){
  degree[a]++;degree[b]++;
  next.set(edgeKey(a,b),{end:Math.max(a,b),angle});
 }
 const centers:number[]=[];
 let start=0;
 for(let i=0;i<grid.width;i++){
  const half=maxima[i]+1;
  for(let j=0;j<=2*half;j++)centers.push(start+half);
  centers.push(start+2*half+1);
  start+=2*half+2;
 }
 for(const face of faces){
  const [p,q,r]=face.map(i=>vertices[i]),n=cross(sub(q,p),sub(r,p));
  for(let i=0;i<face.length;i++){
   const a=face[i],b=face[(i+1)%face.length],key=edgeKey(a,b);
   const old=edges.get(key);
   if(!old){edges.set(key,n);continue;}
   edges.delete(key);
   const turn=dot(sub(vertices[b],vertices[a]),cross(n,old));
   if(turn!==0)crease(a,b,turn>0?-90:90);
   else if(dot(n,old)<0){
    // A half turn has no geometric sign. Stack the roof above its
    // accordions, the connector from left to right, and successive
    // transition strips in sweep order. Within a transition, stack
    // the pleats toward the roof on descent, away on ascent.
    const x=Math.min(a%stride,b%stride),side=Math.sign(centers[x]-x);
    const dx=Math.sign(b%stride-a%stride),dy=Math.sign(b-a)||0;
    const across=a%stride===b%stride?dy:0;
    let sign=n[2]?n[2]*across*side:n[0]?n[0]*across:-n[1]*dx;
    if(across&&n[1]){
     const t=Math.floor(Math.min(a,b)/stride)*stride+centers[x];
     sign=n[1]*across*side*Math.sign(vertices[t][2]-vertices[t+stride][2]);
    }
    if(!sign)throw new Error('地形压平折痕缺少层序方向');
    crease(a,b,sign>0?180:-180);
   }
  }
 }
 const doc:Doc={schemaVersion:2,name:'多高度正交地形',paper:{width:paperWidth,height:rows*scale},segments:[]};
 // Suppress sampling vertices only on continuous, equal-angle lines.
 // Retain every junction so editing and CP export see matching endpoints.
 for(const key of edges.keys()){
  const a=Math.floor(key/4);
  crease(a,a+(key%4===0?1:stride+key%4-2));
 }
 for(const [key,{end,angle}] of next){
  const a=Math.floor(key/4),step=end-a;
  let b=end;
  while(degree[b]===2){
   const k=b*4+key%4,edge=next.get(k);
   if(!edge||edge.end!==b+step||edge.angle!==angle)break;
   b=edge.end;
   next.delete(k);
  }
  doc.segments.push({id:'terrain-'+doc.segments.length,a:coord(a),b:coord(b),
    assignment:angle===undefined?'B':angle>0?'V':'M',angle:angle??0});
 }
 validateDoc(doc);
 return doc;
}
