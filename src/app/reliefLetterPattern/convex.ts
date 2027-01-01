import type {Point} from '../../core/types';
import {EPS,add,sub,mul,det,dot,cross,type Line,type Region,type Vec3} from './geometry';

const unit=(p:Point)=>mul(p,1/Math.hypot(...p));
const right=([a,b]:Point):Point=>[b,-a];
const deg=(c:number)=>Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI;

// 顺时针凸顶面外扩 h 成为侧壁。转角两侧各留 d/2 的反折，
// d 是外扩交点沿边方向的投影，即 h × tan(转角/2)。
export function convex(poly:Point[],h:number,size:Point){
  const lines:Line[]=[],regions:Region[]=[];
  function line(a:Point,b:Point,angle:number){lines.push({a,b,angle});}
  function ray(p:Point,n:Point,angle:number){
    const t=Math.min(...size.map((s,i)=>Math.abs(n[i])<1e-12?Infinity:((n[i]>0?s:0)-p[i])/n[i]));
    if(t<=EPS)throw Error('斜笔外折带超出纸张。');
    // 其它笔画展开后纸边位置会改变，合成完再统一裁切。
    const q=add(p,n,t);
    const d=sub([Math.max(0,Math.min(size[0],q[0])),Math.max(0,Math.min(size[1],q[1]))],p);
    line(p,add(p,d,4*Math.max(...size)/Math.hypot(...d)),angle);
  }
  const corners=poly.map((o,i)=>{
    const prev=poly[(i+poly.length-1)%poly.length],next=poly[(i+1)%poly.length];
    const a=unit(sub(o,prev)),b=unit(sub(next,o));
    if(!(det(a,b)>EPS))throw Error('斜笔顶面必须为顺时针凸多边形。');
    const d=h*det(a,b)/(1+dot(a,b)),shift=add(mul(right(a),h),a,d);
    if(!add(o,shift).every((x,j)=>x>EPS&&x<size[j]-EPS))throw Error('斜笔侧壁超出纸张。');

    function side(n:Point,t:Point){
      const foot=add(o,n,h),tip=add(foot,t,d/2),q=add(o,t,-d/2);
      line(o,foot,-180);ray(foot,n,-180);ray(tip,n,180);line(foot,tip,-90);
      const folded:Vec3=[q[0]-o[0],q[1]-o[1],-h];
      return {foot,tip,n,t,q,folded};
    }
    const left=side(right(a),a),out=side(right(b),mul(b,-1));
    // 角部三角形的空间法向决定两个侧面及底面的真实折角。
    const normal=cross(left.folded,out.folded),length=Math.hypot(...normal);
    const xy:Point=[normal[0]*(1/length),normal[1]*(1/length)];
    for(const s of [left,out])line(o,s.tip,deg(-dot(xy,s.n)));
    line(left.tip,out.tip,deg(normal[2]*(1/length)));

    const offset=mul(out.n,h);
    regions.push({limits:[[o,out.n],[o,b],[next,out.t]],sign:1,shift:offset,lift:p=>add(p,offset)});
    regions.push({
      limits:[[left.q,mul(right(left.n),-1)],[out.q,right(out.n)],[left.q,right(sub(out.q,left.q))]],
      sign:1,shift,lift:p=>add(p,shift),
    });
    for(const {n,t,q} of [left,out])regions.push({
      limits:[[o,n],[o,mul(t,-1)],[q,t]],sign:-1,lift:p=>add(add(p,n,h),t,-2*dot(sub(p,o),t)),
    });
    return {o,d,left,out};
  });
  corners.forEach(({o,d,out},i)=>{
    const next=corners[(i+1)%corners.length];
    if(Math.hypot(...sub(o,next.o))<=(d+next.d)/2+EPS)throw Error('相邻转角的折回部分占满了侧壁。');
    line(o,next.o,-90);line(out.foot,next.left.foot,90);
  });
  return {lines,regions};
}

// 在第 j 笔与其余待展开笔画之间插入一对平行斜褶。
// 折叠后反向纸层宽度是所需平移距离的一半，ratio 决定两侧空白的分配。
export function separator(work:Point[][],until:number,j:number,delta:Point,reach:number,ratio:number,underlay=false){
  const width=Math.hypot(...delta),n=unit(delta),t:Point=[-n[1],n[0]];
  const rest=work.slice(0,until+1).filter((_,i)=>i!==j).flat();
  const lo=Math.max(...rest.map(p=>dot(p,n))),hi=Math.min(...work[j].map(p=>dot(p,n)));
  // 自绘分离褶可在底面返回笔画下方。两道线在展开时仍须隔开两组顶面。
  if(hi-lo<(underlay?0:width/2)+1e-6)throw Error(`第 ${j+1} 笔与其余笔画之间无法插入斜褶。`);
  const start=lo+(hi-lo-width/2)*ratio,end=start+width/2;
  const from=mul(n,start),to=mul(n,end),back=mul(n,-1);
  const regions:Region[]=[
    {limits:[[to,back]],lift:p=>p,sign:1},
    {limits:[[from,n],[to,back]],lift:p=>add(p,n,2*(end-dot(p,n))),sign:-1},
    {limits:[[from,n]],lift:p=>add(p,delta),sign:1},
  ];
  const fold=(p:Point,angle:number)=>({a:add(p,t,-reach),b:add(p,t,reach),angle});
  work[j]=work[j].map(p=>add(p,delta));
  return {regions,lines:[fold(to,180),fold(add(from,delta),-180)]};
}

export interface SpacingFold {
  after:number;stroke:number;delta:Point;ratio:number;
}

// 逆序定位每笔在展开纸上的顶面。待放的整笔必须落在同一个平移区内。
export function placeStrokes(work:Point[][],h:number,size:Point,spacing:SpacingFold[]){
  const steps:ReturnType<typeof convex>[]=[];
  const reach=4*Math.max(...size);
  for(let i=work.length-1;i>=0;i--){
    for(const {after,stroke,delta,ratio} of spacing){
      if(after===i)steps.splice(i+1,0,separator(work,i,stroke,delta,reach,ratio));
    }
    const step=convex(work[i],h,size);
    for(let j=0;j<i;j++){
      const region=step.regions.find(({limits,shift})=>shift&&
        work[j].every(p=>limits.every(([o,n])=>dot(sub(p,o),n)>=-EPS)));
      if(!region)throw Error(`第 ${j+1} 笔跨越第 ${i+1} 笔的折回区。`);
      work[j]=work[j].map(region.lift);
    }
    steps[i]=step;
  }
  return steps;
}
