import type {Point} from '../../core/types';
import type {GridRegions} from '../hanziGridShape';
import {closeLetterBase} from '../reliefLetterBase';
import {rectilinear} from './rectilinear';
import {det,dot,sub} from './geometry';

function fail(message:string,point:Point):never{
  throw Object.assign(new Error(message),{point});
}

/** 以凸顶上的三个不共线点为基准。它们可来自不同纸面，不能假定
 * 凹轮廓分解出来的第一个矩形，其四角都出现在原始 CP 中。 */
function reference(part:ReturnType<typeof rectilinear>){
  const roof=part.vertices.map(([x,y,z],i)=>({p:[x,y] as Point,z,i}))
    .filter(({z})=>Math.abs(z-part.wall)<1e-7);
  if(roof.length<3)throw Error('斜笔顶面缺少定位点。');
  const a=roof[0];
  const extreme=(measure:(p:Point)=>number)=>roof.reduce((best,next)=>
    measure(next.p)>measure(best.p)?next:best);
  const b=extreme(p=>Math.hypot(...sub(p,a.p)));
  const area=(p:Point)=>det(sub(b.p,a.p),sub(p,a.p));
  const c=extreme(p=>Math.abs(area(p)));
  if(Math.abs(area(c.p))<1e-8)throw Error('斜笔顶面定位点共线。');
  return area(c.p)>0?[a,b,c]:[a,c,b];
}

/** 将整张字稿转入笔画自身的正交坐标。扩大的正方形覆盖原画板四角，
 * 再沿原画板四边逐层反折余纸，保留原纸矩形与原字稿朝向。 */
export function rotatedDrawing(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  const ring=regions[0]?.[0];
  if(!ring||ring.length<3)fail('请先画出闭合的斜笔轮廓。',[0,0]);
  const [dx,dy]=sub(ring[1],ring[0]),length=Math.hypot(dx,dy);
  if(!(length>0))fail('斜笔起点和下一点重合。',ring[0]);
  const u:Point=[dx/length,dy/length],v:Point=[-u[1],u[0]];
  const pitch=12,mid=size/2,side=(size+2)*pitch;
  // 两侧各留四分之一格，避免相邻的两道收边线恰好在纸边相交。
  const localSize=(size+2)*(Math.abs(u[0])+Math.abs(u[1]))-2+.5;
  const center=localSize/2;
  const world=(x:number,y:number):Point=>[x*u[0]+y*v[0],x*u[1]+y*v[1]];
  const restore=([x,y]:Point):Point=>{
    const [a,b]=world(x-center,y-center);
    const p:Point=[mid+a,mid+b];
    return regions.flat(2).find(q=>Math.hypot(...sub(p,q))<1e-10)??p;
  };
  // 消除同一条轴线经浮点旋转后产生的末位误差，保留非等距的轴线。
  const levels:[number[],number[]]=[[],[]];
  function project(p:Point,axis:0|1){
    const t=center+dot(sub(p,[mid,mid]),axis?v:u),values=levels[axis];
    const existing=values.find(x=>Math.abs(x-t)<1e-10);
    if(existing!==undefined)return existing;
    values.push(t);
    return t;
  }
  const local=regions.map(polygon=>polygon.map(points=>{
    const path=points.map((p):Point=>[project(p,0),project(p,1)]);
    path.forEach(([x,y],i)=>{
      const [a,b]=path[(i+1)%path.length];
      if(x!==a&&y!==b)fail('这条边与首边既不平行也不垂直，无法共用同一组斜向纸带。',points[i]);
    });
    return path;
  }));
  try{
    // 收边只添加折痕，原纸宽度和凸高都与旋转后的正交构造一致。
    const part=rectilinear(local,localSize,rise,heightRatio);
    const offset=(center+1)*pitch;
    const orient=([x,y]:Point):Point=>{
      const [a,b]=world(x-offset,y-offset);
      return [side/2+a,side/2+b];
    };
    const basis=reference(part);
    const base=closeLetterBase({
      doc:part.doc,h:part.wall,work:[basis.map(({i})=>part.g.cp[i])],
      polys:[basis.map(({p})=>orient(p))],
    },{left:0,top:0,right:side,bottom:side});
    return {...base,outline:part.outline.map(p=>p.map(orient)),wall:part.wall,ratioRange:part.ratioRange,method:'斜向正交纸带'};
  }catch(error){
    if(error instanceof Error&&'ratioRange' in error)throw error;
    const point=(error as {point?:Point})?.point;
    fail(error instanceof Error?error.message:'斜笔的折角无法闭合。',point?restore(point):ring[0]);
  }
}
