import type {Point,Doc} from '../../core/types';
import type {GridRegions} from '../hanziGridShape';
import {rectilinear} from './rectilinear';
import {reconstruct} from '../reliefVerification';
import {sub,det,cross,dot3,sub3,type Vec3,type Line} from './geometry';
import {polygonArea} from '../../core/polygonArea';
const eps=1e-7;
const mm=([x,y]:Point):Point=>[(x+1)*12,(y+1)*12];
type Bevel={o:Point;sx:number;sy:number;cut:number};
function problem(message:string,point:Point):never{throw Object.assign(Error(message),{point});}
function prepare(regions:GridRegions){
  const corners:Bevel[]=[];
  const shape=regions.map(polygon=>polygon.map(ring=>{
    const n=ring.length;
    const result:Point[]=[];
    for(let i=0;i<n;i++){
      const p=ring[i],q=ring[(i+1)%n],a=ring[(i+n-1)%n],b=ring[(i+2)%n];
      const [dx,dy]=sub(q,p);
      if(dx&&dy){
        const prev=sub(p,a),next=sub(b,q);
        if(Math.abs(Math.abs(dx)-Math.abs(dy))>1e-10||prev[0]*prev[1]||next[0]*next[1]||det(prev,next)<=0||det(prev,[dx,dy])<=0||det([dx,dy],next)<=0)problem('需要两侧直棱围成的凸 45° 切角。',p);
        const o:Point=prev[0]?[q[0],p[1]]:[p[0],q[1]];
        const sx=Math.sign(p[0]+q[0]-2*o[0]),sy=Math.sign(p[1]+q[1]-2*o[1]);
        corners.push({o,sx,sy,cut:12*Math.abs(dx)});
        result.push(o);
      }else if(a[0]===p[0]||a[1]===p[1])result.push(p);
    }
    return result;
  }));
  if(!corners.length)throw Error('轮廓没有切角。');
  return {shape,corners};
}

// 每个水平条带按偶奇交点成对组成梯形，正面积、不重叠，并保留内孔。
function trapezoids(regions:GridRegions):Point[][]{
  const out:Point[][]=[];
  for(const polygon of regions){
    const levels=[...new Set(polygon.flat().map(p=>p[1]))].sort((a,b)=>a-b);
    const edges=polygon.flatMap(ring=>ring.map((a,i)=>[a,ring[(i+1)%ring.length]]));
    for(let k=1;k<levels.length;k++){
      const y=levels[k-1],z=levels[k];
      const cuts=edges.filter(([[,v],[,w]])=>Math.min(v,w)<=y&&z<=Math.max(v,w))
        .map(([[a,b],[u,v]])=>{
          const at=(t:number)=>a+(u-a)*(t-b)/(v-b);
          return [at(y),at(z)];
        }).sort(([a,b],[c,d])=>a+b-c-d);
      for(let i=1;i<cuts.length;i+=2){
        const [[l,L],[r,R]]=cuts.slice(i-1,i+1);
        const q:Point[]=[[l,y],[r,y],[R,z],[L,z]];
        out.push(q.filter((p,j)=>Math.hypot(...sub(p,q[(j+1)%4]))>1e-10).map(mm));
      }
    }
  }
  return out;
}

// 识别只使用布尔合并后的轮廓。两侧必须由互相垂直的直边构成。
export function canBevel(regions:GridRegions){
  try{prepare(regions);return true;}catch{return false;}
}

// 局部以凸顶角为原点，内侧为正向。将两条折平的半宽褶带平移至
// 切角两端，以 22.5° 三角翼接回原侧壁，两条 45° 折线支起斜面。
export {replace as bevelCorner};
function replace(lines:Line[],h:number,origin:Point,{sx,sy,cut}:Bevel,stopX=Infinity,stopY=Infinity){
  const s=h/2,r=Math.SQRT2,t=r-1,delta=cut-s,[x,y]=origin;
  const slot=([u,v]:Point):Point=>[Math.round(sx*(x-u)/s),Math.round(sy*(y-v)/s)];
  const inside=(p:Point)=>slot(p).every(i=>i>=0&&i<=2);
  const left=(a:number,b:number):Point=>[x+sx*s*a,y+sy*(s*b+delta)];
  const top=(a:number,b:number):Point=>[x+sx*(s*b+delta),y+sy*s*a];
  const p=left(0,1),q=top(0,1),l=left(-2-t,0),r0=top(-2-t,0);
  function move(pt:Point,other:Point):Point{
    const [u,v]=pt,[i,j]=slot(pt);
    if(inside(pt)){
      if(i===0&&j===0)return slot(other)[0]<0?q:p;
      if(i===2)return j===0?left(-2,1):l;
      if(j===2)return i===0?top(-2,1):r0;
    }
    if(j>2&&j<stopY&&(i===0||i===1))return [u+cut*sx,v];
    if(i>2&&i<stopX&&(j===0||j===1))return [u,v+cut*sy];
    return pt;
  }
  const out=lines.filter(s=>!inside(s.a)||!inside(s.b)).map(({a,b,angle})=>({a:move(a,b),b:move(b,a),angle}));
  const a=left(-2,1),b=top(-2,1),d=left(-r,-t),e=top(-r,-t);
  const f=left(-2,t*t),g=top(-2,t*t),i=top(-2,-t);
  function line(a:Point,b:Point,angle:number){out.push({a,b,angle});}
  line(i,r0,180);line(i,l,180);line(f,l,180);line(a,f,-90);line(b,g,-90);line(g,r0,180);
  line(d,f,90);line(d,l,-180);line(e,g,90);line(e,r0,-180);line(d,e,-90);line(e,q,-45);
  line(p,q,-90);line(d,p,-45);line(a,p,-180);line(f,p,180);line(b,q,-180);line(g,q,180);
  return out;
}
export function bevelDrawing(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  const {shape,corners}=prepare(regions);
  // 外切角平移半褶带后，与下一道褶的间距至少还要容纳 h/2。
  // 极低的凸高会使短三角翼法向的数值误差被整纸边长放大。
  const points=shape.flat(2);
  let room=Infinity;
  for(const {o,sx,sy,cut} of corners)for(const p of points){
    for(const d of [sx*(p[0]-o[0]),sy*(p[1]-o[1])]){
      if(d<=0)continue;
      const gap=d*12-cut;
      if(gap<=eps)problem('切角碰到相邻收纸带，请减小切角。',o);
      room=Math.min(room,gap);
    }
  }
  const initial=rectilinear(shape,size,rise);
  const side=initial.footprint.width;
  const count=Math.round((initial.doc.paper.width-side)/initial.wall);
  const ratio=(h:number)=>h/(side+count*h);
  const upper=Math.min(initial.ratioRange[1],ratio(1.8*room));
  const lower=Math.max(initial.ratioRange[0],Math.min(ratio(.25),upper/4));
  const ratioRange:[number,number]=[lower,upper];
  if(!(upper>lower)||heightRatio!==undefined&&!(heightRatio>=lower&&heightRatio<=upper))
    throw Object.assign(Error('该轮廓下凸高超出范围，请调低或切换快捷档。'),{ratioRange});
  const preset=ratio(initial.wall);
  const request=heightRatio??(preset<=upper?preset:upper*(rise==='low'?.4:.8));
  const part=request===ratio(initial.wall)?initial:rectilinear(shape,size,rise,request);
  const {wall,footprint}=part;
  let lines:Line[]=part.doc.segments.map(({a,b,angle})=>({a,b,angle:angle!}));
  const located=corners.map(c=>{
    const [x,y]=mm(c.o);
    const index=part.vertices.findIndex(([u,v,z])=>Math.hypot(x-u,y-v,z-wall)<eps);
    if(index<0)problem('未找到切角顶点。',c.o);
    return {...c,origin:part.g.cp[index]};
  });
  // 同一褶带上的两个相向等宽切角在空档内共用折线。
  // 两端只替换各自的转角，过了对端就不能再平移同列的纸面。
  for(const c of located){
    let stopX=Infinity,stopY=Infinity;
    for(const q of located){
      if(q.cut!==c.cut)continue;
      const dx=c.sx*(c.origin[0]-q.origin[0]),dy=c.sy*(c.origin[1]-q.origin[1]);
      if(dx>0&&Math.abs(dy)<eps&&c.sx===-q.sx&&c.sy===q.sy)stopX=Math.min(stopX,2*dx/wall-2);
      if(dy>0&&Math.abs(dx)<eps&&c.sy===-q.sy&&c.sx===q.sx)stopY=Math.min(stopY,2*dy/wall-2);
    }
    lines=replace(lines,wall,c.origin,c,Math.round(stopX),Math.round(stopY));
  }
  const doc:Doc={schemaVersion:2,name:'外切角',paper:part.doc.paper,segments:lines.map((s,i)=>({
    ...s,id:'bevel-'+i,assignment:s.angle===0?'B':s.angle<0?'M':'V',
  }))};
  const g=reconstruct(doc),origin=g.corner(0,0),{width,height}=doc.paper;
  const unit=(v:Vec3):Vec3=>{
    const l=Math.hypot(...v);
    if(!(Math.abs(l-footprint.width)<eps))throw Error('切角后底板边长不符。');
    return [v[0]/l,v[1]/l,v[2]/l];
  };
  const u=unit(sub3(g.corner(width,0),origin)),v=unit(sub3(g.corner(0,height),origin)),n=cross(u,v);
  if(!(g.maxError<eps&&Math.abs(dot3(u,v))*footprint.width<eps))throw Error('切角后底板不闭合。');
  const vertices=g.coords.map((p):Vec3=>{
    const d=sub3(p,origin);
    return [dot3(d,u),dot3(d,v),dot3(d,n)];
  });
  const outline=trapezoids(regions);
  const area=regions.flat().reduce((s,p)=>s+polygonArea(p),0)*144;
  if(Math.abs(outline.reduce((s,p)=>s+polygonArea(p),0)-area)>eps)throw Error('切角轮廓分区不完整。');
  return {doc,g,vertices,outline,footprint,ratioRange,wall,method:'外切角收褶'};
}
