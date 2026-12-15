import {distance,polygonArea} from './geometry';
import type {Point} from './types';

export function clipConvex(subject:Point[],clip:Point[],eps:number):Point[]{
  let output=subject;
  const orientation=Math.sign(polygonArea(clip));
  if(!orientation)return [];
  for(let i=0;i<clip.length&&output.length;i++){
    const a=clip[i],b=clip[(i+1)%clip.length],side=(p:Point)=>orientation*((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]));
    const input=output;output=[];
    for(let j=0;j<input.length;j++){
      const p=input[j],q=input[(j+1)%input.length],d=side(p),e=side(q),inside=d>=-eps,outside=e>=-eps;
      if(inside)output.push(p);
      if(inside!==outside){
        const t=d/(d-e);
        output.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);
      }
    }
    output=output.filter((p,j)=>!j||distance(p,output[j-1])>eps);
    if(output.length>1&&distance(output[0],output[output.length-1])<=eps)output.pop();
  }
  return output.length>=3?output:[];
}
