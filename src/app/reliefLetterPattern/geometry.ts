import type {Point} from '../../core/types';

export interface Line {a:Point;b:Point;angle:number}
export type Vec3=[number,number,number];
export type Limit=[origin:Point,inward:Point];
export interface Region {
  limits:Limit[];
  lift:(p:Point)=>Point;
  sign:number;
  shift?:Point;
}

export const EPS=1e-8;
export const REACH=3000; // 展开前先将通边折线延长至所有映射区以外。
export const add=([x,y]:Point,p:Point,k=1):Point=>[x+k*p[0],y+k*p[1]];
export const sub=(p:Point,q:Point)=>add(p,q,-1);
export const mul=([x,y]:Point,k:number):Point=>[x*k,y*k];
export const dot=(p:Point,q:Point)=>p[0]*q[0]+p[1]*q[1];
export const det=([x,y]:Point,[a,b]:Point)=>x*b-y*a;
export const sub3=([x,y,z]:Vec3,p:Vec3):Vec3=>[x-p[0],y-p[1],z-p[2]];
export const dot3=(a:Vec3,b:Vec3)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const cross=([a,b,c]:Vec3,[x,y,z]:Vec3):Vec3=>[b*z-c*y,c*x-a*z,a*y-b*x];
export const rect=(x:number,y:number,u:number,v:number):Point[]=>[[x,y],[u,y],[u,v],[x,v]];
export const box=(x:number,y:number,u:number,v:number):Limit[]=>[
  [[x,y],[1,0]],[[x,y],[0,1]],[[u,v],[-1,0]],[[u,v],[0,-1]],
];

// 在折后平面按半平面裁切，再逐片展开到原纸。每经过一层反射都交换山谷。
export function clip({a,b,angle}:Line,{limits,lift,sign}:Region):Line|undefined{
  let lo=0,hi=1;
  for(const [origin,n] of limits){
    const x=dot(sub(a,origin),n),y=dot(sub(b,origin),n);
    if(x< -EPS&&y< -EPS)return;
    if(x< -EPS)lo=Math.max(lo,x/(x-y));
    if(y< -EPS)hi=Math.min(hi,x/(x-y));
  }
  if(hi-lo<1e-11)return;
  const d=sub(b,a);
  return {a:lift(add(a,d,lo)),b:lift(add(a,d,hi)),angle:angle*sign};
}

export function unfold(lines:Line[],regions:Region[]):Line[]{
  const result:Line[]=[];
  for(const line of lines)for(const region of regions){
    const segment=clip(line,region);
    if(segment)result.push(segment);
  }
  return result;
}

// 每道收纸带展开为两层半宽褶，前后的底纸各平移整数倍的凸高。
export interface Band {position:number;direction:number}
export function strips(bands:Band[],h:number){
  const limits=[-REACH,...bands.map(b=>b.position),REACH];
  const pieces=Array.from({length:bands.length+1},(_,i)=>({
    lo:limits[i],hi:limits[i+1],at:(x:number)=>x+i*h,sign:1,
  }));
  bands.forEach(({position:o,direction:d},i)=>{
    const end=o+d*h/2;
    for(const sign of [1,-1])pieces.push({
      lo:Math.min(o,end),hi:Math.max(o,end),sign,
      at:x=>o+h*i+(sign===d?0:h)+sign*(x-o),
    });
  });
  return pieces;
}
