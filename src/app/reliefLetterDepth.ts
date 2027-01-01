import {scanPanels} from './reliefLetterSweep';

type V=[number,number,number];
type P=[number,number];
interface Facet {points:V[];normal:V;area:number}
interface Plane {normal:V;offset:number;faces:Facet[]}
interface Layers {peak:number;roofPeak:number;area21Plus:number;hotSpot?:V}

function check(ok:boolean,message:string){
  if(!ok)throw new Error('字形纸层统计失败：'+message);
}
function dot(a:V,b:V){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
function sub(a:V,b:V):V{return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
function cross([a,b,c]:V,[x,y,z]:V):V{return [b*z-c*y,c*x-a*z,a*y-b*x];}
function unit(v:V):V{
  const length=Math.hypot(...v);
  check(length>0&&Number.isFinite(length),'存在退化面片');
  return v.map(x=>x/length) as V;
}

function facet(points:V[],eps:number):Facet{
  // Signed triangle areas also handle concavities and initial collinear edges.
  const sum:V=[0,0,0],a=points[0];
  for(let i=2;i<points.length;i++){
    const n=cross(sub(points[i-1],a),sub(points[i],a));
    for(let j=0;j<3;j++)sum[j]+=n[j];
  }
  const normal=unit(sum);
  check(points.every(p=>Math.abs(dot(normal,sub(p,a)))<=eps),'面片不共面');
  return {points,normal,area:Math.hypot(...sum)/2};
}

function groupPlanes(faces:Facet[],eps:number,angle:number){
  // Keep each reference plane fixed. A chain of near matches cannot shift it.
  const planes:Plane[]=[];
  for(const face of faces.sort((a,b)=>b.area-a.area)){
    const {points,normal}=face;
    const plane=planes.find(p=>Math.abs(dot(normal,p.normal))>.99
      &&points.every(q=>Math.abs(dot(p.normal,q)-p.offset)<=eps)
      &&Math.hypot(...cross(normal,p.normal))<=angle);
    if(plane)plane.faces.push(face);
    else planes.push({normal,offset:dot(normal,points[0]),faces:[face]});
  }
  return planes;
}

function sweep(plane:Plane,topZ:number,eps:number,angle:number){
  const {normal,offset,faces}=plane;
  // Orthonormal projection keeps true area even for vertical and tilted walls.
  const v=unit(cross(normal,Math.abs(normal[0])<.8?[1,0,0]:[0,1,0]));
  const u=cross(v,normal);
  const roof=Math.hypot(normal[0],normal[1])<=angle
    &&faces.every(f=>f.points.every(p=>Math.abs(p[2]-topZ)<=eps));
  const projected=faces.map(f=>f.points.map((p):P=>[dot(u,p),dot(v,p)]));
  const material=faces.reduce((sum,f)=>sum+f.area,0);
  let peak=0,area21Plus=0,weighted=0,best=0,hotSpot:V|undefined;
  const perimeter=scanPanels(projected,[],eps,(area,depth,_,x,y)=>{
    weighted+=depth*area;
    if(depth>=21)area21Plus+=area;
    if(depth>peak||depth===peak&&area>best){
      peak=depth;
      best=area;
      hotSpot=normal.map((n,k)=>offset*n+x*u[k]+y*v[k]) as V;
    }
  });
  check(peak>0&&Math.abs(weighted-material)<=eps*perimeter*4,'分区面积与面片面积不符');
  return {peak,roofPeak:roof?peak:0,area21Plus,hotSpot};
}

/** Positive-area coincident layers in a terminal pose, in mm and mm².
 * The input faces are simple polygons. This does not verify stacking order.
 * Only pass the closure residual from reconstruct() for the same unscaled
 * pose. A bare mesh has no extra allowance for hinge transport error. */
export function letterLayers(vertices:V[],faces:number[][],reconstruction?:{maxError:number}):Layers{
  check(vertices.length>0&&faces.length>0,'缺少顶点或面片');
  let topZ=-Infinity,scale=1;
  for(const p of vertices){
    check(p.length===3&&p.every(Number.isFinite),'顶点坐标无效');
    topZ=Math.max(topZ,p[2]);
    scale=Math.max(scale,...p.map(Math.abs));
  }
  // Roundoff envelope for chains of rigid transforms, not a coordinate grid.
  const residual=reconstruction===undefined?0:reconstruction.maxError;
  check(Number.isFinite(residual)&&residual>=0&&residual<=1e-7,'重建误差超出可核验范围');
  const roundoff=scale*Number.EPSILON*16384;
  const eps=Math.max(roundoff,residual);
  const angle=residual>roundoff?1e-7:1e-8;
  const facets=faces.map(f=>{
    check(f.length>=3&&f.every(i=>Number.isInteger(i)&&i>=0&&i<vertices.length),'面片索引无效');
    return facet(f.map(i=>vertices[i]),eps);
  });
  const result:Layers={peak:0,roofPeak:0,area21Plus:0};
  for(const plane of groupPlanes(facets,eps,angle)){
    const stats=sweep(plane,topZ,eps,angle);
    if(stats.peak>result.peak){
      result.peak=stats.peak;
      result.hotSpot=stats.hotSpot;
    }
    result.roofPeak=Math.max(result.roofPeak,stats.roofPeak);
    result.area21Plus+=stats.area21Plus;
  }
  return result;
}

/** Enumerate positive-area contacts of convex subfaces. The comparison
 * variables for these pieces use the reference normal of the whole plane. */
export function letterStacks(vertices:V[],faces:number[][],visit:(ids:number[],normal:V)=>void){
  const eps=1e-7;
  const indices=new Map<Facet,number>();
  const facets=faces.map((f,i)=>{
    const sheet=facet(f.map(k=>vertices[k]),eps);
    indices.set(sheet,i);
    return sheet;
  });
  for(const plane of groupPlanes(facets,eps,eps)){
    if(plane.faces.length<3)continue;
    const {normal}=plane;
    const v=unit(cross(normal,Math.abs(normal[0])<.8?[1,0,0]:[0,1,0]));
    const u=cross(v,normal);
    const groups=new Set<string>();
    const polygons=plane.faces.map(f=>f.points.map((p):P=>[dot(u,p),dot(v,p)]));
    scanPanels(polygons,[],eps,()=>{},owners=>{
      const ids=Array.from(owners,i=>indices.get(plane.faces[i])!).sort((a,b)=>a-b);
      const key=ids.join(',');
      if(groups.has(key))return;
      groups.add(key);
      visit(ids,normal);
    });
  }
}

