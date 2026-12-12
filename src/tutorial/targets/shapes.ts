import type {Point} from '../../core/types';
import {BoundsIndex} from '../../core/boundsIndex';
import {polygonArea,pointOnSegment} from '../../core/geometry';
import {materialOrientation} from '../../core/materialTraceGeometry';
import {walkMaterialFaceDarts} from '../../core/materialHoleSplit';
import type {Candidate} from './cp';
import type {Fields} from '../contracts';

export type Affine=readonly [number,number,number,number,number,number];
export function transform(p:Point,[a,b,c,d,e,f]:Affine):Point{return [a*p[0]+c*p[1]+e,b*p[0]+d*p[1]+f];}
export function distanceToLine(p:Point,a:Point,b:Point){
  const dx=b[0]-a[0],dy=b[1]-a[1],sq=dx*dx+dy*dy;
  const t=sq?Math.max(0,Math.min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/sq)):0;
  return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy);
}
function intersects(a:Point,b:Point,c:Point,d:Point){
  const ab=materialOrientation(a,b,c),ad=materialOrientation(a,b,d),cd=materialOrientation(c,d,a),cb=materialOrientation(c,d,b);
  return (ab*ad<0&&cd*cb<0)||(!ab&&pointOnSegment(c,{a,b},0))||(!ad&&pointOnSegment(d,{a,b},0))||
    (!cd&&pointOnSegment(a,{a:c,b:d},0))||(!cb&&pointOnSegment(b,{a:c,b:d},0));
}
export function customGeometry(loc:Fields):Point[][] {
  const raw=loc.points;
  if(!Array.isArray(raw)||raw.length>1024||raw.some(p=>!Array.isArray(p)||p.length!==2||!p.every(n=>typeof n==='number'&&Number.isFinite(n))))throw Error('请输入有限的模型坐标');
  const points=raw as Point[];
  if(loc.shape==='guide-point'){
    if(points.length!==1)throw Error('鼠标路径点需要一个模型位置');
    return [points];
  }
  if(loc.shape==='polygon'){
    if(loc.closed!==true||points.length<3)throw Error('多边形至少需要三个顶点并明确闭合');
    const n=points.length;
    if(new Set(points.map(p=>p.join(','))).size!==n)throw Error('顶点重复');
    for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
      if(j===i+1||i===0&&j===n-1)continue;
      if(intersects(points[i],points[(i+1)%n],points[j],points[(j+1)%n]))throw Error('多边形自交');
    }
    if(!Number.isFinite(polygonArea(points))||!polygonArea(points))throw Error('多边形面积无效');
    return [points];
  }
  if(points.length!==2)throw Error('需要两个定位点');
  const [[x,y],[a,b]]=points;
  if(loc.shape==='rectangle'){
    if(x===a||y===b||!Number.isFinite((x-a)*(y-b)))throw Error('矩形宽高无效');
    return [[[x,y],[a,y],[a,b],[x,b]]];
  }
  if(loc.shape!=='circle')throw Error('不支持的自定义区域');
  const r=Math.hypot(a-x,b-y);if(!r||!Number.isFinite(r*r))throw Error('圆的半径无效');
  // The locator retains the exact circle; this polyline is for outline preview.
  return [Array.from({length:128},(_,i):Point=>[x+r*Math.cos(i*Math.PI/64),y+r*Math.sin(i*Math.PI/64)])];
}

// Split coincident boundaries at every shared vertex before cancelling twins.
// Material components use separate tables even if projected coordinates coincide.
export function displayOutlines(cells:Candidate[],merged:boolean):Point[][][]{
  if(!merged)return cells.map(c=>c.rings);
  const groups=new Map<string,Candidate[]>();
  for(const cell of cells){
    const key=JSON.stringify([cell.material,cell.kind]);
    const group=groups.get(key)??[];group.push(cell);groups.set(key,group);
  }
  const result:Point[][][]=[];
  for(const group of groups.values()){
    const rows=[...new Map(group.map(c=>[JSON.stringify(c.rings),c])).values()];
    if(rows.length===1||!['material-face','cp-region'].includes(rows[0].kind)){result.push(...rows.map(r=>r.rings));continue;}
    const coords:Point[]=[],ids=new Map<string,number>();
    function vertex(p:Point){const k=p.join(',');let i=ids.get(k);if(i===undefined){i=coords.length;ids.set(k,i);coords.push(p);}return i;}
    const sides:{a:number;b:number}[]=[];
    for(const cell of rows)cell.rings.forEach((ring,k)=>{
      const vs=((polygonArea(ring)>0)===(k===0)?ring:[...ring].reverse()).map(vertex);
      vs.forEach((a,i)=>sides.push({a,b:vs[(i+1)%vs.length]}));
    });
    const vertices=new BoundsIndex(coords.map(([x,y])=>[x,y,x,y]));
    const boundary=new Map<string,{a:number;b:number;e:number}>();
    for(const side of sides){
      const a=coords[side.a],b=coords[side.b];
      const cuts=vertices.query([Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])])
        .filter(i=>!materialOrientation(a,b,coords[i]))
        .sort((i,j)=>(coords[i][0]-coords[j][0])*(b[0]-a[0])+(coords[i][1]-coords[j][1])*(b[1]-a[1]));
      for(let i=1;i<cuts.length;i++){
        const u=cuts[i-1],v=cuts[i];if(boundary.delete(v+','+u))continue;
        boundary.set(u+','+v,{a:u,b:v,e:0});
      }
    }
    const parts=walkMaterialFaceDarts(coords,[...boundary.values()].map((side,e)=>({...side,e})),true);
    for(const part of parts)result.push([part,...part.holes??[]].map(ring=>ring.vertices.map(v=>coords[v])));
  }
  return result;
}
export function mergeOutlines(cells:Candidate[]):Point[][]{return displayOutlines(cells,true).flat();}
