import type {PixelVertex} from './cpDetectPixelInference';

type XY = {x:number;y:number};
const near = (a:XY,b:XY,r:number) => (a.x-b.x)**2+(a.y-b.y)**2<=r*r;

/** Rotation of rectified pixel coordinates about the paper centre. The
 * detector uses paper bounds [32, size-32], including the far edge. */
export function quarterTurn(p:XY, turns:number, size:number):XY{
  switch(turns%4){
    case 1:return {x:size-p.y,y:p.x};
    case 2:return {x:size-p.x,y:size-p.y};
    case 3:return {x:p.y,y:size-p.x};
    default:return p;
  }
}

/** A weak boundary peak can trigger another inference, never a crease by
 * itself. Only spend time on rays supported by both the source pixels and
 * the full resolution crease channel. Exclude the sheet edge itself. */
export function supportedContact(
  point:PixelVertex, accepted:PixelVertex[], image:Pick<ImageData,'width'|'data'>,
  crease:Float32Array, auxiliary:Float32Array, dark:boolean
){
  if(point.kind!=='boundary_contact'||accepted.some(v=>near(v,point,4)))return false;
  const {width:size,data}=image;
  const visible=(x:number,y:number)=>{
    for(let j=y-1;j<=y+1;j++)for(let i=x-1;i<=x+1;i++){
      const at=j*size+i;
      if(crease[at]<.65||auxiliary[at]>=crease[at])continue;
      const [r,g,b]=[data[4*at],data[4*at+1],data[4*at+2]];
      if(dark?Math.max(r,g,b)>80:Math.min(r,g,b)<175)return true;
    }
    return false;
  };
  const supports=(end:XY)=>{
    const dx=end.x-point.x,dy=end.y-point.y;
    const normal=point.boundary_side==='top'||point.boundary_side==='bottom'?Math.abs(dy):Math.abs(dx);
    const distance=Math.hypot(dx,dy);
    if(normal<8||distance<12)return false;
    const samples=Math.max(8,Math.min(64,Math.floor(distance/2)));
    let missed=0;
    for(let i=0;i<samples;i++){
      const t=.08+.84*(i+.5)/samples;
      if(!visible(Math.round(point.x+t*dx),Math.round(point.y+t*dy))&&++missed>samples*.15)return false;
    }
    return true;
  };
  if(accepted.some(supports))return true;
  for(const x of [32,size-32])for(const y of [32,size-32])if(supports({x,y}))return true;
  return false;
}

/** One vote per distinct angle. Every vote must clear the unmodified model
 * threshold. Keep a real observed point and score, not an averaged location. */
export function confirmContact(
  original:PixelVertex, views:readonly PixelVertex[][], threshold:number
):PixelVertex|undefined{
  const votes:PixelVertex[]=[];
  for(const view of views){
    const match=view.find(v=>v.kind==='boundary_contact'&&v.score>=threshold&&
      v.boundary_side===original.boundary_side&&near(v,original,1));
    if(match)votes.push(match);
  }
  return votes.filter(v=>votes.some(other=>other!==v&&near(other,v,1))).sort((a,b)=>b.score-a.score)[0];
}

