import type {Point} from '../../core/types';
import {REACH,add,sub,dot,mul,rect,box,clip,strips,unfold,type Region,type Line,type Band} from './geometry';
import {orthogonal} from './orthogonal';

// 两条斜撇以同样的 45° 斜切角接上横画。把原凸角拆成两个端点，
// 并沿两边平移相邻褶带，保证收口后仍有完整的两片侧壁。
const trim=2;
function bevel(lines:Line[],corners:Point[],h:number){
  const s=h/2,r=Math.SQRT2,t=r-1,delta=trim-s;
  // 局部转角在双褶的第 0、1、2 条格线上。按格线序号定位，
  // 避免小数凸高以不同加法顺序展开后，同一条线的末位不同。
  // 相邻轮廓线至少相距 12，远大于这里的半褶宽；不移动任何端点。
  const slot=(origin:number,v:number)=>Math.round((origin-v)/s);
  const inside=([x,y]:Point,[u,v]:Point)=>{
    const i=slot(x,u),j=slot(y,v);
    return i>=0&&i<=2&&j>=0&&j<=2;
  };
  const caps:Line[]=[];
  const result=lines.filter(({a,b})=>!corners.some(o=>inside(o,a)&&inside(o,b)));
  for(const [x,y] of corners){
    const left=(u:number,v:number):Point=>[x+s*u,y+s*v+delta];
    const top=(u:number,v:number):Point=>[x+s*v+delta,y+s*u];
    const p=left(0,1),q=top(0,1),l=left(-2-t,0),r0=top(-2-t,0);
    function move([u,v]:Point,other:Point):Point{
      const i=slot(x,u),j=slot(y,v);
      if(inside([x,y],[u,v])){
        if(i===0&&j===0)return slot(x,other[0])<0?q:p;
        if(i===2)return j===0?left(-2,1):l;
        if(j===2)return i===0?top(-2,1):r0;
      }
      if(j>2&&(i===0||i===1))return [u+trim,v];
      if(i>2&&(j===0||j===1))return [u,v+trim];
      return [u,v];
    }
    for(const line of result){
      const {a,b}=line;
      line.a=move(a,b);line.b=move(b,a);
    }
    const a=left(-2,1),b=top(-2,1),d=left(-r,-t),e=top(-r,-t);
    const f=left(-2,t*t),g=top(-2,t*t),i=top(-2,-t);
    function line(a:Point,b:Point,angle:number){caps.push({a,b,angle});}
    line(i,r0,180);line(i,l,180);line(f,l,180);line(a,f,-90);line(b,g,-90);line(g,r0,180);
    line(d,f,90);line(d,l,-180);line(e,g,90);line(e,r0,-180);line(d,e,-90);line(e,q,-45);
    line(p,q,-90);line(d,p,-45);line(a,p,-180);line(f,p,180);line(b,q,-180);line(g,q,180);
  }
  return result.concat(caps);
}

// 两道折回的底纸会遮住接缝的另一侧。用四道折回让两片正面沿同一条线
// 对接，余纸沿法向一退、一进、再退，全部收在背后。span 分配两侧余量。
function bridge(a:Point,delta:Point,span=.25){
  const width=Math.hypot(...delta),n=mul(delta,1/width),t:Point=[-n[1],n[0]];
  const p=dot(a,n),lines:Line[]=[],regions:Region[]=[];
  const breaks=[-REACH,p,p+span*width,p+span*width+width/2,p+width,REACH];
  let last=-REACH,sign=1;
  for(let i=1;i<breaks.length;i++){
    const lo=breaks[i-1],hi=breaks[i],q=last+sign*(hi-lo),k=sign,before=last;
    regions.push({limits:[[mul(n,Math.min(last,q)),n],[mul(n,Math.max(last,q)),mul(n,-1)]],sign,
      lift:x=>add(x,n,lo+k*(dot(n,x)-before)-dot(n,x))});
    if(i<5)lines.push({a:add(mul(n,hi),t,-REACH),b:add(mul(n,hi),t,REACH),angle:i===1||i===4?-180:180});
    sign*=-1;last=q;
  }
  return {lines,regions};
}

// 从长横下缘分开上下两组底纸，再沿两撇间的空隙分开左右两组。
// 最后一处折回沿「又」短横下缘。短横的展开左端固定在 x=214.6，
// 扣除它经过两条 45° 褶带产生的横向位移后，得到斜向分带的平移量。
export function diagonal(h:number,{offset,extra}:{offset:number;extra:number}){
  const r=Math.SQRT2,dx=83.4-h*r,dy=dx-14,step=43.5;
  const dU=(dx+dy+step)/r,dV=(dy+step-dx)/r;
  const cx=offset+7.25*12,cy=offset+7.5*12+(5*12-trim)/r+extra;
  const world=([x,y]:Point):Point=>[cx+(x-66-y+42)/r,cy+(x-66+y-42)/r];
  const local=([x,y]:Point):Point=>[(x-cx+y-cy)/r+66,(y-cy-x+cx)/r+42];

  // 右下两笔保持同一次交叉，只移动部件间的空白。按展开坐标给出
  // 各条带的真实间隔，外围的延长线在所有分带展开完成后统一裁到纸边。
  const xs=[-480,12,24,48+dU,60+dU,72+dU,96+dU,640];
  const ys=[-480,12+dV,36,36+dV,48+dV,72+dV,108,640];
  const grid=ys.slice(1,-2).map(y=>xs.slice(1,-2).map(x=>
    Number(x===12&&y>=36||x===60+dU&&y<72+dV||x>=48+dU&&y===36+dV)));
  const part=orthogonal(grid,{x:xs,y:ys},h);
  const corners:Point[]=[[12+h,36+2*h],[60+dU+4*h,12+dV+h]];
  const lines:Line[]=[];
  for(const {a,b,angle} of bevel(part.lines,corners,h))lines.push({a:world(a),b:world(b),angle});

  const main=bridge([0,160],[0,extra],.5-78/extra);
  const split=bridge([131.4,167.95+extra],[dx,dy]);
  const hook=bridge([0,160+12*r+dy+extra],[0,step]);
  const creases=hook.lines.concat(unfold(split.lines.concat(unfold(main.lines,split.regions)),hook.regions));

  // 切角只平移朝外的一侧射线。按两个切角的端点分片，穿过转角的线
  // 必须在每一片独立选择原带或平移后的带，并在反向纸层上交换山谷。
  const shift=(bands:Band[],indices:number[])=>strips(bands.map(({position,direction},i)=>({
    direction,position:position+(indices.includes(i)?trim:0),
  })),h);
  const U=[-REACH,14,62+dU,REACH],V=[-REACH,14+dV,38,REACH];
  const horizontal=V.slice(0,-1).map(v=>shift(part.x,[v<38?0:-1,v<14+dV?3:-1]));
  const vertical=U.slice(0,-1).map(u=>shift(part.y,[u<14?1:-1,u<62+dU?0:-1]));
  for(const crease of creases){
    const a=local(crease.a),b=local(crease.b);
    for(let i=0;i<3;i++)for(let j=0;j<3;j++){
      const base=clip({a,b,angle:crease.angle},{limits:box(U[i],V[j],U[i+1],V[j+1]),sign:1,lift:p=>p});
      if(!base)continue;
      for(const u of horizontal[j])for(const v of vertical[i]){
        const line=clip(base,{limits:box(u.lo,v.lo,u.hi,v.hi),sign:u.sign*v.sign,
          lift:([x,y])=>world([u.at(x),v.at(y)])});
        if(line)lines.push(line);
      }
    }
  }
  const stroke=(x:number,y:number,u:number,v:number)=>rect(x,y,u,v).map(([i,j])=>
    sub(world([(i+1)*12,(j+1)*12]),[0,extra]));
  const polys=[stroke(0,2,1,8),stroke(4,0,5,5),stroke(3,2,7,3)];
  for(const p of polys.slice(0,2)){
    p.splice(0,1,add(p[0],[-trim/r,trim/r]),add(p[0],[trim/r,trim/r]));
  }
  const barShift:Point=[dx+h*r,extra+dy+h*r];
  return {lines,polys,barShift};
}
