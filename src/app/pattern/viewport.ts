import {idFor,type Mesh,type PatternDocument,type Tool,type Vertex,type XY} from './model';
import {addFace} from './topology';

export interface Viewport {origin:XY;scale:number}
export interface Site {xy:XY;id?:string}
export const plus=([x,y]:XY,[u,v]:XY):XY=>[x+u,y+v];
export const minus=([x,y]:XY,[u,v]:XY):XY=>[x-u,y-v];
export const distance=(a:XY,b:XY)=>Math.hypot(...minus(a,b));
export const screen=({origin,scale}:Viewport,[x,y]:XY):XY=>plus(origin,[x*scale,y*scale]);
export const world=({origin,scale}:Viewport,[x,y]:XY):XY=>[(x-origin[0])/scale,(y-origin[1])/scale];
export const fixed=(p:Vertex)=>p.locked||typeof p.x==='string'||typeof p.y==='string';

export function fitPattern([width,height]:XY,doc:PatternDocument,coords:Record<string,XY>,mesh?:Mesh,tips:XY[]=[]):Viewport {
 const all:XY[]=[...mesh?.vertices??[],...tips];
 if(doc.source==='sketch'){
  for(const p of doc.points)if(coords[p.id])all.push(coords[p.id]);
  for(const c of doc.circles){
   const a=coords[c.center],b=coords[c.through];
   if(!a||!b)continue;
   const r=distance(a,b);
   all.push(minus(a,[r,r]),plus(a,[r,r]));
  }
 }
 // Leave room beyond the unit square for drawing a sheared tile on narrow screens.
 if(!all.length)all.push([-.15,0],[1.25,1]);
 let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
 for(const [x,y] of all){
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
 }
 const w=right-left,h=bottom-top,point=!w&&!h;
 const scale=.76*Math.min(width/(point?1.4:w),height/(point?1:h));
 const origin:XY=[width/2-scale*(left/2+right/2),height/2-scale*(top/2+bottom/2)];
 if(!(scale>0&&Number.isFinite(scale)&&origin.every(Number.isFinite)))return {origin:[width/2,height/2],scale:1};
 return {scale,origin};
}

export function zoomAt(view:Viewport,anchor:XY,factor:number):Viewport {
 const scale=view.scale*factor;
 if(!(scale>1e-9&&scale<1e12))return view;
 const [x,y]=world(view,anchor);
 return {scale,origin:minus(anchor,[x*scale,y*scale])};
}

// Steps in design units. Keep the usual 0.05 pitch over the normal editing range.
export function gridPitch(scale:number){
 const px=.05*scale;
 if(px>=4&&px<=65)return .05;
 return .05*10**(px<4?Math.ceil(Math.log10(4/px)):Math.floor(Math.log10(65/px)));
}

export function snapSite(xy:XY,scale:number,sites:Site[],grid:boolean):Site {
 // A vertex must not absorb a click on the next visible grid intersection.
 let limit=grid?Math.min(9/scale,.7*gridPitch(scale)):9/scale,hit:Site|undefined;
 for(const p of sites){
  const d=distance(p.xy,xy);
  if(d<limit){limit=d;hit=p;}
 }
 if(hit)return hit;
 if(!grid)return {xy};
 const pitch=gridPitch(scale);
 const round=(value:number)=>Number((Math.round(value/pitch)*pitch).toPrecision(14));
 const point:XY=[round(xy[0]),round(xy[1])];
 return sites.find(p=>distance(p.xy,point)<1e-7/scale)??{xy:point};
}

export function inBox(a:XY,b:XY,p:XY){
 return p[0]>=Math.min(a[0],b[0])&&p[0]<=Math.max(a[0],b[0])&&
        p[1]>=Math.min(a[1],b[1])&&p[1]<=Math.max(a[1],b[1]);
}

export function selectedIds(previous:string[],hits:string[],extend:boolean){
 if(!extend)return hits;
 const result=new Set(previous);
 for(const id of hits)result.has(id)?result.delete(id):result.add(id);
 return [...result];
}

// Always derive from the original point positions, never the prior preview.
export function movePoints(doc:PatternDocument,ids:string[],delta:XY,coords?:Coords):PatternDocument {
 const moving=new Set(ids);
 const points=doc.points.map(p=>{
  if(!moving.has(p.id))return p;
  if(p.locked)throw Error('选中点已锁定，请先解锁。');
  if(typeof p.x==='string'||typeof p.y==='string')throw Error('选中点由公式驱动，请先解除坐标关联。');
  const [x,y]=coords?.[p.id]??[p.x,p.y];
  return {...p,x:x+delta[0],y:y+delta[1]};
 });
 return {...doc,points};
}

export function setVector(doc:PatternDocument,axis:'U'|'V',a:XY,b:XY):PatternDocument {
 const keys=axis==='U'?['ux','uy'] as const:['vx','vy'] as const;
 if(keys.some(k=>typeof doc.array[k]==='string'))throw Error('向量由公式驱动，请先解除关联。');
 if(!distance(a,b))throw Error('向量起点和终点不能相同。');
 const [x,y]=minus(b,a);
 return {...doc,array:{...doc.array,kind:'grid',[keys[0]]:x,[keys[1]]:y}};
}

export type DrawTool=Exclude<Tool,'select'|'pan'|'vectorU'|'vectorV'>;
export type Coords=Record<string,XY>;

/** Draft sites have no persistent identity until the whole primitive is accepted. */
export function drawPrimitive(doc:PatternDocument,coords:Coords,tool:DrawTool,sites:Site[]){
 if(doc.source!=='sketch')throw Error('请切换到自绘来源后再绘制。');
 if(tool==='face'?sites.length<3:sites.length!==(tool==='point'?1:2))throw Error('请先选择足够的点。');
 const next={...doc,points:[...doc.points],edges:[...doc.edges],circles:[...doc.circles]};
 const positions={...coords};
 const ids=sites.map(({id,xy:[x,y]})=>{
  if(id){
   if(!coords[id])throw Error('草图点已改变，请重新选择。');
   return id;
  }
  const fresh=idFor('p');
  next.points.push({id:fresh,x,y});
  positions[fresh]=[x,y];
  return fresh;
 });
 const [a,b]=ids;
 if(tool==='point')return {doc:sites[0].id?doc:next,id:a};
 if(new Set(ids).size!==ids.length||!distance(positions[a],positions[b]))throw Error('请选取不同的点。');
 if(tool==='circle'){
  const id=idFor('circle');
  next.circles.push({id,center:a,through:b});
  return {doc:next,id};
 }
 function edge(start:string,end:string,kind:'segment'|'line'){
  if(next.edges.some(e=>e.kind===kind&&((e.a===start&&e.b===end)||(e.a===end&&e.b===start)))){
   if(tool!=='face')throw Error('这条线已经存在。');
   return;
  }
  next.edges.push({id:idFor('e'),kind,a:start,b:end});
 }
 if(tool!=='face'){
  edge(a,b,tool);
  return {doc:next,id:next.edges.at(-1)!.id};
 }
 const result=addFace(next,ids,positions);
 // A face may introduce T junctions into an existing side. Keep the original
 // sketch edge intact and avoid a second overlapping line over part of it.
 const ring=result.faces.at(-1)!;
 for(const {id,x,y} of result.points)if(!positions[id])positions[id]=[Number(x),Number(y)];
 ring.points.forEach((start,i)=>{
  const end=ring.points[(i+1)%ring.points.length];
  if(!next.edges.some(e=>e.kind==='segment'&&positions[e.a]&&positions[e.b]&&
   [start,end].every(p=>onSegment(positions[e.a],positions[e.b],positions[p]))))edge(start,end,'segment');
 });
 return {doc:{...result,edges:next.edges},id:ring.id};
}

function onSegment(a:XY,b:XY,p:XY){
 const [dx,dy]=minus(b,a),[x,y]=minus(p,a);
 const length2=dx*dx+dy*dy,t=x*dx+y*dy;
 return length2>0&&Math.abs(dx*y-dy*x)<=length2*1e-12&&t>=0&&t<=length2;
}

/** Translate a whole selection, moving shared vertices once. Copies have no editable points. */
export function relatedPoints(doc:PatternDocument,selection:string[]){
 const ids=new Set(selection);
 for(const e of doc.edges)if(ids.has(e.id)){ids.add(e.a);ids.add(e.b);}
 for(const c of doc.circles)if(ids.has(c.id)){ids.add(c.center);ids.add(c.through);}
 for(const f of doc.faces)if(ids.has(f.id))for(const p of f.points)ids.add(p);
 return doc.points.filter(p=>ids.has(p.id)).map(p=>p.id);
}

/** A construction line is shown all the way across the viewport at every zoom. */
export function extendLine(a:XY,b:XY,size:XY):[XY,XY]{
 const length=distance(a,b);
 if(!length)return [a,b];
 const k=(Math.hypot(...size)+Math.hypot(...a))/length;
 const v:XY=[(b[0]-a[0])*k,(b[1]-a[1])*k];
 return [minus(a,v),plus(a,v)];
}
