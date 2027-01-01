import type {Point} from '../../core/types';
import {clip,box,sub,add,type Line} from './geometry';

const eps=1e-7;
const offset=(p:Point)=>(q:Point)=>add(p,q);

// 补入一道空褶。把落在其半宽范围的原折线逐段映回三层纸，翻面层反号。
// 若原折线恰好沿空褶起点延伸，只保留与原纸同向且位于外侧的那一份。
export function insertFlatBand(lines:Line[],width:number,height:number,p:number,d:number,h:number){
  const next:Line[]=[];
  for(const [y,angle] of [[p+h/2,180],[p+(d>0?h:0),-180]])next.push({a:[0,y],b:[width,y],angle});
  const lo=Math.min(p,p+d*h/2),hi=Math.max(p,p+d*h/2);
  const slabs=[[0,p,1,0],[p,height,1,h],[lo,hi,-1,2*p+(d>0?h:0)],[lo,hi,1,d>0?0:h]];
  for(const s of lines){
    if(Math.abs(s.a[1]-p)<eps&&Math.abs(s.b[1]-p)<eps){
      const move=offset([0,d>0?0:h]);
      next.push({a:move(s.a),b:move(s.b),angle:s.angle});
      continue;
    }
    if(Math.abs(s.a[1]-p-d*h/2)<eps&&Math.abs(s.b[1]-p-d*h/2)<eps){
      const move=offset([0,d>0?h:0]);
      next.push({a:move(s.a),b:move(s.b),angle:s.angle});
      continue;
    }
    for(const [y,z,sign,delta] of slabs){
      const q=clip(s,{limits:box(0,y,width,z),lift:([x,v])=>[x,sign*v+delta],sign});
      if(q&&Math.hypot(...sub(q.b,q.a))>eps)next.push(q);
    }
  }
  return next;
}
