import {segmentError,type GridVertex} from './hanziGridShape';

// Only constrain new vertices. Imported rings and boolean cuts may contain
// arbitrary fractions and must never pass through these drawing rules.
export function squarePointAllowed(p:readonly number[]){
  const [x,y]=p;
  return p.length===2&&x>=0&&x<=12&&y>=0&&y<=12&&
    Number.isInteger(4*x)&&Number.isInteger(4*y)&&(4*x)%2===(4*y)%2;
}

export function squareEdgeError(a:readonly number[],b:readonly number[]){
  if(!squarePointAllowed(a)||!squarePointAllowed(b))return '请选择半格交点或斜交点。';
  const dx=2*Math.abs(b[0]-a[0]),dy=2*Math.abs(b[1]-a[1]);
  if(!dx&&!dy)return '请点另一个交点。';
  if(!Number.isInteger(dx)||!Number.isInteger(dy))return '请沿起笔的同类交点走半格或整格。';
  return !dx||!dy||dx===dy||dx===2*dy||dy===2*dx?'':'请走横、竖、45° 或 1∶2、2∶1 斜线。';
}

export function draftSegmentError(points:GridVertex[],point:GridVertex,square:boolean){
  if(square){
    // Switching modes keeps the draft. Check earlier freehand edges too.
    for(let i=1;i<points.length;i++){
      if(squareEdgeError(points[i-1],points[i]))return '第 '+i+' 条边不合方正规则，请退点或切回自由取点。';
    }
    const last=points.at(-1);
    if(!last)return squarePointAllowed(point)?'':'请选择半格交点或斜交点。';
    const error=squareEdgeError(last,point);
    if(error)return error;
  }
  return segmentError(points,point);
}
