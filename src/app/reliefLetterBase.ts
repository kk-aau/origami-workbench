import {reconstruct} from './reliefVerification';
import {polygonArea} from '../core/polygonArea';
import type {Doc,Point} from '../core/types';

type Vec=[number,number,number];
type Sheet=ReturnType<typeof reconstruct>;
type Pattern={doc:Doc;polys:Point[][];work:Point[][];h:number};
const sub=(a:Vec,b:Vec):Vec=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const dot=(a:Vec,b:Vec)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=([x,y,z]:Vec,[a,b,c]:Vec):Vec=>[y*c-z*b,z*a-x*c,x*b-y*a];
const unit=(v:Vec):Vec=>{
  const length=Math.hypot(...v);
  if(!(length>0))throw Error('浮雕字的定位笔画退化。');
  return [v[0]/length,v[1]/length,v[2]/length];
};
const eps=1e-7;
const mix=(a:Point,b:Point,t:number):Point=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];

/** Register the rigid pose with the first dot. Only three crease vertices fix
 * a coordinate frame. The targets never supply the remaining 3D vertices. */
export function orientLetter(g:Sheet,pattern:Omit<Pattern,'doc'>):Vec[]{
  const [a,b,c]=pattern.work[0].slice(0,3).map(p=>{
    const i=g.cp.findIndex(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<eps);
    if(i===-1)throw Error('浮雕字定位点不在折痕图上。');
    return g.coords[i];
  });
  const u=unit(sub(b,a)),n=unit(cross(u,sub(c,a))),v=cross(n,u);
  const [[x,y],[X,Y]]=pattern.polys[0];
  const [dx,dy]=unit([X-x,Y-y,0]);
  return g.coords.map(p=>{
    const q=sub(p,a),s=dot(q,u),t=dot(q,v);
    return [x+dx*s-dy*t,y+dy*s+dx*t,pattern.h+dot(q,n)];
  });
}

interface Cut {paper:Point;along:number}
function within(polygon:Point[],[x,y]:Point){
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const [a,b]=polygon[i],[c,d]=polygon[j];
    if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))inside=!inside;
  }
  return inside;
}

/** Turn excess skirt material under the back, retaining the entire original
 * rectangle. A single straight line may cut a concave panel several times. */
export function closeLetterBase(pattern:Pattern,bounds?:{left:number;right:number;top:number;bottom:number}){
  const {doc,polys}=pattern;
  const flat=reconstruct(doc),xyz=orientLetter(flat,pattern);
  const ink=polys.flat(),xs=ink.map(p=>p[0]),ys=ink.map(p=>p[1]);
  const edge=9.625;
  const {left,right,top,bottom}=bounds??{
    left:Math.min(...xs)-edge,right:Math.max(...xs)+edge,
    top:Math.min(...ys)-edge,bottom:Math.max(...ys)+edge,
  };
  if(!(right>left&&bottom>top))throw Error('底板边界无效。');
  const segments=doc.segments.slice();
  const xsToFold:number[]=[],ysToFold:number[]=[];
  // For a wider tilted skirt, fold successive strips back alternately.
  // Only strips entirely outside the artwork can be turned back.
  for(const k of [0,1] as const){
    const lo=k===0?left:top,hi=k===0?right:bottom;
    const a=xyz.reduce((m,p)=>Math.min(m,p[k]),lo),b=xyz.reduce((m,p)=>Math.max(m,p[k]),hi);
    const folds=k===0?xsToFold:ysToFold;
    for(let i=Math.ceil((a-lo)/(hi-lo));i<=Math.floor((b-lo)/(hi-lo));i++)folds.push(lo+i*(hi-lo));
  }
  function hinge(a:Point,b:Point,sign:number){
    segments.push({a,b,id:'letter-edge-'+segments.length,angle:sign*180,assignment:sign===1?'V':'M'});
  }
  for(const face of flat.faces){
    const paper=face.map(i=>flat.cp[i]);
    const positions=face.map(i=>xyz[i]);
    for(const axis of [0,1] as const)for(const bound of (axis?ysToFold:xsToFold)){
      const d=positions.map(p=>p[axis]-bound);
      if(Math.max(...d)<eps||Math.min(...d)>-eps)continue;
      if(positions.some(p=>Math.abs(p[2])>eps))throw Error('外沿折线与字形凸面相交。');
      const band=Math.round(axis?(bound-top)/(bottom-top):(bound-left)/(right-left));
      const sign=(Math.max(-band,band-1)%2?1:-1)*Math.sign(polygonArea(positions.map(([x,y])=>[x,y])));
      if(!sign)throw Error('无法确定底纸的折向。');
      const cuts:Cut[]=[];
      const a=1-axis;
      for(let j=0;j<face.length;j++){
        const k=(j+1)%face.length;
        if(Math.abs(d[j])<eps)cuts.push({paper:paper[j],along:positions[j][a]});
        else if(Math.abs(d[k])>=eps&&d[j]*d[k]<0){
          const t=d[j]/(d[j]-d[k]);
          cuts.push({paper:mix(paper[j],paper[k],t),along:positions[j][a]+(positions[k][a]-positions[j][a])*t});
        }
      }
      cuts.sort((p,q)=>p.along-q.along);
      for(let j=1;j<cuts.length;j++){
        const lo=cuts[j-1],hi=cuts[j];
        if(cuts.length>2&&!within(paper,mix(lo.paper,hi.paper,.5)))continue;
        // The second pair of folds crosses a reversed sheet outside the
        // first pair. Split there and reverse the assignment on that side.
        const ticks=[lo.along,...(axis?xsToFold.filter(x=>x>lo.along+eps&&x<hi.along-eps):[]),hi.along];
        const at=(x:number)=>mix(lo.paper,hi.paper,(x-lo.along)/(hi.along-lo.along));
        for(let k=1;k<ticks.length;k++){
          const x=ticks[k-1],y=ticks[k],m=(x+y)/2;
          if(y-x<=eps)continue;
          hinge(at(x),at(y),axis&&Math.abs(Math.floor((m-left)/(right-left)))%2?-sign:sign);
        }
      }
    }
  }
  const closed={...doc,segments};
  const g=reconstruct(closed);
  if(!(g.maxError<eps))throw Error('斜笔折角在纸面交接处没有闭合。');
  const vertices=orientLetter(g,pattern).map(([x,y,z]):Vec=>[x-left,y-top,z]);
  const footprint={width:right-left,height:bottom-top};
  if(vertices.some(([x,y,z])=>x < -eps||x>footprint.width+eps||y < -eps||y>footprint.height+eps||z < -eps||z>pattern.h+eps))
    throw Error('斜笔或底纸超出预期范围。');
  return {doc:closed,g,vertices,footprint,outline:polys.map(p=>p.map(([x,y]):Point=>[x-left,y-top]))};
}
