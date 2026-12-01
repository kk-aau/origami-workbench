import type {DiagramFrameArtwork} from './diagramFrameArtwork';

export interface FrameLineInk {points:number[];style?:string;color:string;width:number;dash?:string}
export interface FrameFoldInk {points:number[];clip?:number[];phase:number;offset:boolean}
// Captures round projected coordinates to .01 pixels. This tolerance concerns
// saved ink only, never CP geometry, normals, contact or layer certification.
const epsilon=.025;
const cross=(ax:number,ay:number,bx:number,by:number)=>ax*by-ay*bx;
function inside(x:number,y:number,polygon:number[]):boolean{
  let hit=false;
  for(let i=0,j=polygon.length-2;i<polygon.length;j=i,i+=2){
    const ax=polygon[i],ay=polygon[i+1],bx=polygon[j],by=polygon[j+1];
    if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)hit=!hit;
  }
  return hit;
}

/** Captured visible fragments have no material face IDs. Plan only their ink:
 * one direction/phase for duplicate dashes, one inset for an entire straight
 * run touching a silhouette. Do not reorder pieces or mutate saved artwork. */
export function frameFoldInkPlans(frame:DiagramFrameArtwork,lines:Map<number,FrameLineInk>):Map<number,FrameFoldInk>{
  type Part={index:number;lo:number;hi:number};
  type Support={x:number;y:number;ux:number;uy:number;key:string;parts:Part[]};
  const supports:Support[]=[],result=new Map<number,FrameFoldInk>();
  const boundaries=[...lines.values()].filter(line=>line.style==='boundary');
  const faces=frame.pieces.filter(p=>p.kind==='face').map(p=>p.points);
  // Longest first reduces the effect of coordinate rounding on the run axis.
  const length=(p:number[])=>Math.hypot(p[2]-p[0],p[3]-p[1]);
  const candidates=[...lines].filter(([,l])=>(l.style==='valley'||l.style==='mountain')&&l.dash)
    .sort((a,b)=>length(b[1].points)-length(a[1].points));
  for(const [index,line] of candidates){
    const [x,y,bx,by]=line.points,dx=bx-x,dy=by-y,len=Math.hypot(dx,dy);if(len<=epsilon)continue;
    const key=JSON.stringify([line.style,line.color.toLowerCase(),line.width,line.dash]);
    let s=supports.find(s=>s.key===key&&Math.abs(cross(x-s.x,y-s.y,s.ux,s.uy))<=epsilon&&Math.abs(cross(bx-s.x,by-s.y,s.ux,s.uy))<=epsilon);
    if(!s){const sign=(Math.abs(dx)>=Math.abs(dy)?dx:dy)<0?-1:1;s={x,y,ux:dx/len*sign,uy:dy/len*sign,key,parts:[]};supports.push(s);}
    const a=(x-s.x)*s.ux+(y-s.y)*s.uy,b=(bx-s.x)*s.ux+(by-s.y)*s.uy;
    s.parts.push({index,lo:Math.min(a,b),hi:Math.max(a,b)});
  }
  for(const s of supports){
    const {x,y,ux,uy,parts}=s;parts.sort((a,b)=>a.lo-b.lo);
    for(let start=0;start<parts.length;){
      let end=start+1,hi=parts[start].hi;const lo=parts[start].lo;
      while(end<parts.length&&parts[end].lo<=hi+epsilon){hi=Math.max(hi,parts[end].hi);end++;}
      const run=parts.slice(start,end);start=end;
      let boundaryWidth=0;
      for(const line of boundaries){
        const [ax,ay,bx,by]=line.points;
        if(Math.abs(cross(ax-x,ay-y,ux,uy))>epsilon||Math.abs(cross(bx-x,by-y,ux,uy))>epsilon)continue;
        const a=(ax-x)*ux+(ay-y)*uy,b=(bx-x)*ux+(by-y)*uy;
        if(Math.min(hi,Math.max(a,b))-Math.max(lo,Math.min(a,b))>epsilon)boundaryWidth=Math.max(boundaryWidth,line.width);
      }
      const width=lines.get(run[0].index)!.width,distance=boundaryWidth&&faces.length?Math.max(2.6,(width+boundaryWidth)/2+1):0;
      let sign=-1;
      if(distance){
        // Prefer the side inside visible material; internal contours can have
        // paper on both sides. Use one stable side for the WHOLE run.
        const scores=[0,0];
        for(let n=0;n<9;n++){
          const t=lo+(hi-lo)*(n+.5)/9,px=x+ux*t,py=y+uy*t;
          for(const [i,side] of [-1,1].entries())if(faces.some(p=>inside(px-uy*distance*side,py+ux*distance*side,p)))scores[i]++;
        }
        if(scores[1]>scores[0])sign=1;
      }
      for(const part of run){
        // Paint the same complete run through each fragment's strip. A raw
        // dashoffset would be wrong after SVG zoom with non-scaling-stroke.
        const at=(t:number,n=0)=>[x+ux*t-uy*(distance*sign+n),y+uy*t+ux*(distance*sign+n)];
        const reach=Math.max(frame.box.width,frame.box.height,100);
        const clip=part.lo>lo+epsilon||part.hi<hi-epsilon?
          [...at(part.lo,-reach),...at(part.hi,-reach),...at(part.hi,reach),...at(part.lo,reach)]:undefined;
        result.set(part.index,{points:[...at(lo),...at(hi)],clip,phase:part.lo-lo,offset:distance>0});
      }
    }
  }
  return result;
}
