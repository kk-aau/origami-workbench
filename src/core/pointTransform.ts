import type {Point} from './types';
import {distance} from './geometry';

export type SelectionTransform =
  | {kind:'translate';from:Point;to:Point}
  | {kind:'similarity';a:Point;b:Point;c:Point;d:Point};

export function checkTransformPoint(p:Point){
  if(!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isFinite(n)||Math.abs(n)>1e6))throw new Error('变换坐标超出范围（±1000000 mm）。');
}

/** Orientation-preserving similarity: A maps to C and B maps to D. */
export function transformPoint(point:Point,transform:SelectionTransform,eps=1e-6):Point{
  checkTransformPoint(point);
  let result:Point;
  if(transform.kind==='translate'){
    const {from,to}=transform;[from,to].forEach(checkTransformPoint);
    result=[point[0]+to[0]-from[0],point[1]+to[1]-from[1]];
  }else{
    const {a,b,c,d}=transform;[a,b,c,d].forEach(checkTransformPoint);
    if(distance(a,b)<=eps||distance(c,d)<=eps)throw new Error('四点定位的起始两点及目标两点分别不能重合或过近。');
    const ux=b[0]-a[0],uy=b[1]-a[1],vx=d[0]-c[0],vy=d[1]-c[1],den=ux*ux+uy*uy;
    const real=(ux*vx+uy*vy)/den,imag=(ux*vy-uy*vx)/den,x=point[0]-a[0],y=point[1]-a[1];
    result=[c[0]+real*x-imag*y,c[1]+imag*x+real*y];
  }
  checkTransformPoint(result);return result;
}

function checkMirrorPoint(p:Point){if(!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isFinite(n)||Math.abs(n)>1e6))throw new Error('镜像坐标超出范围（±1000000 mm）。');}
/** Reflection in the infinite axis through a and b; no assignment/angle reversal. */
export function reflectPoint(p:Point,a:Point,b:Point,eps=1e-6):Point {
  [p,a,b].forEach(checkMirrorPoint);const length=distance(a,b);
  if(length<=eps)throw new Error('对称轴两点不能重合或过近，请重新选择第二点。');
  const nx=-(b[1]-a[1])/length,ny=(b[0]-a[0])/length,h=(p[0]-a[0])*nx+(p[1]-a[1])*ny;
  const result:Point=[p[0]-2*h*nx,p[1]-2*h*ny];checkMirrorPoint(result);return result;
}
