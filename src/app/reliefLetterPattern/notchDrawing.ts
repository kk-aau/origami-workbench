import type {Doc, Point} from '../../core/types';
import type {GridRegions} from '../hanziGridShape';
import {closeLetterBase} from '../reliefLetterBase';
import {convex} from './convex';
import {
  add,sub,mul,det,dot,clip,unfold,box,cross,sub3,dot3,rect,
  type Line,type Region,type Limit,type Vec3,
} from './geometry';

const EPS=1e-8;
const right=([x,y]:Point):Point=>[y,-x];
const length=(p:Point)=>Math.hypot(...p);
const unit=(p:Point)=>mul(p,1/length(p));
const same=(p:Point,q:Point)=>length(sub(p,q))<EPS;
const region=(limits:Limit[]):Region=>({limits,lift:p=>p,sign:1});
const deg=(c:number)=>Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI;

// 两个相邻负转角给出凹口底边。统一起点与绕向，不依赖字稿在纸上的方向。
function identify(regions:GridRegions,size:number,external=false){
  if(regions.length!==1||regions[0].length!==1)return;
  const ring=regions[0][0];
  if(!ring.every(p=>p.every(x=>Number.isFinite(x)&&(external||x>=0&&x<=size))))return;
  const points=ring.filter((p,i)=>{
    const a=sub(p,ring[(i+ring.length-1)%ring.length]),b=sub(ring[(i+1)%ring.length],p);
    return Math.abs(det(a,b))>EPS||dot(a,b)<=0;
  });
  if(points.length!==8)return;
  for(const dir of [1,-1])for(let j=0;j<8;j++){
    const path=points.map((_,i)=>points[(j+dir*i+8)%8]);
    if(!path.every((p,i)=>det(sub(p,path[(i+7)%8]),sub(path[(i+1)%8],p))*(i===2||i===3?-1:1)>EPS))continue;
    const poly=path.map(([x,y]):Point=>[(x+1)*12,(y+1)*12]);
    const u=unit(sub(poly[1],poly[0])),v:Point=[-u[1],u[0]],side=(size+2)*12;
    // 局部虚拟平移只给凸角通边射线留下长度，最终按真实矩形纸边裁断。
    const z=3*side;
    const local=poly.map((p):Point=>[z+dot(p,u),z+dot(p,v)]);
    const [U,V,O,P,W,Z,B,A]=local,m=(V[0]+W[0])/2;
    const reflect=([x,y]:Point):Point=>[2*m-x,y];
    if(!same(reflect(U),Z)||!same(reflect(V),W)||!same(reflect(O),P)||!same(reflect(A),B))continue;
    if(!(V[0]<O[0]&&O[0]<m&&U[0]<A[0]&&A[0]<m&&V[1]<O[1]&&O[1]<A[1]))continue;
    // 过浅的凹口会使两臂的通边反褶在收边时相互覆盖。
    if(O[0]-V[0]>O[1]-V[1]+EPS)continue;
    const b=unit(sub(V,O)),e=unit(sub(A,U)),t=-b[1]/(1-b[0]),outer=(1+e[0])/e[1];
    // t 是槽底转角半角的正切。两翼不可先碰到外壁，反向褶带也须在底角前转出。
    const room=Math.min(
      V[0]-U[0],length(sub(P,O)),A[1]-O[1],length(sub(B,A)),
      det(sub(O,U),e),-dot(sub(A,O),b),length(sub(V,O)),
    );
    if(!(room>EPS&&t>EPS))continue;
    const maxWall=Math.min(8,.8*room/Math.max(outer,1/t));
    if(!(maxWall>.01))continue;
    const reserve=Math.max(3.5,Math.hypot(1,outer)+Math.hypot(1,t));
    const world=([x,y]:Point)=>add(mul(u,x-z),v,y-z);
    return {poly,local,world,side,m,reflect,b,t,maxWall,reserve};
  }
}

type Slot=NonNullable<ReturnType<typeof identify>>;
interface Vertex {p:Point;v:Vec3}

// 槽底折回翼。高处的三角形交换两条切线方向，使它藏在凸面下方。
// 由两腰保距得到翼深 d=τ tan(θ/2)。直角时 d=τ=h/2。
export function lowerCorner(O:Point,b:Point,t:number,h:number,line:(a:Point,b:Point,angle:number)=>void,reach:number,a:Point=[-1,0]){
  const tau=h*t/2,d=tau*t,X=add(add(O,right(a),h),a,2*tau);
  const hit=(p:Point,w:Point,z=h):Vertex=>({p,v:[...w,z]});
  const lo=hit(O,O,0),high=hit(X,O),entries=new Map<string,Vec3>();
  function face(i:Vertex,j:Vertex,k:Vertex,flatSign=-180){
    const f=[i,j,k];
    if(det(sub(j.p,i.p),sub(k.p,i.p))<0)f.reverse();
    const normal=cross(sub3(f[1].v,f[0].v),sub3(f[2].v,f[0].v));
    for(let index=0;index<3;index++){
      const {p:u,v:u3}=f[index],{p:v,v:v3}=f[(index+1)%3],dv=sub3(v3,u3);
      const len=length(sub(u,v));
      if(Math.abs(Math.hypot(...dv)-len)>EPS)throw Error('凹角折回翼边长不一致。');
      const key=[u.join(),v.join()].sort().join(':'),next=entries.get(key);
      if(!next){entries.set(key,normal);continue;}
      const sine=-dot3(cross(normal,next),dv)/len,cosine=dot3(normal,next);
      const angle=Math.atan2(sine,cosine)*180/Math.PI;
      if(Math.abs(angle)>EPS)line(u,v,Math.abs(Math.abs(angle)-180)<EPS?flatSign:angle);
    }
  }
  function wing(s:Point,n:Point,r:Point){
    const f=add(O,n,h),j=add(f,s,tau),u=add(j,n,d),l=add(f,n,d),o=add(X,n,d);
    const P=hit(f,O),J=hit(j,add(O,r,tau)),D=hit(u,add(add(O,s,-tau),n,d));
    const M=hit(l,add(O,n,d)),Q=hit(o,add(O,n,d));
    face(lo,P,J);face(P,D,J);face(J,D,high,180);face(P,M,D,180);face(high,Q,D);
    face(lo,P,hit(add(f,s,-tau),add(O,s,-tau)));
    line(f,add(f,n,reach),-180);
    line(u,add(u,n,reach),180);
    return J;
  }
  const P=wing(a,right(a),mul(b,-1)),J=wing(mul(b,-1),right(b),a);
  face(lo,P,J);face(P,high,J);
}

// 外轮廓先按凹口折回后的平面分区，再通过各区的逆变换展开。
// 完整高面留下三片平移区和两条反向带，开口中间不产生封墙。
export function outside(O:Point,P:Point,b:Point,t:number,h:number){
  const tau=h*t/2,a:Point=[-1,0],left=add(O,a,-tau),out=add(O,b,tau);
  const shift=(limits:Limit[],delta:Point):Region=>({limits,lift:p=>add(p,delta),sign:1});
  const flip=(n:Point,s:Point,q:Point):Region=>({
    limits:[[O,n],[O,mul(s,-1)],[q,s]],sign:-1,
    lift:p=>add(add(p,n,h),s,-2*dot(sub(p,O),s)),
  });
  return [
    shift([[O,b]],mul(right(b),h)),
    shift([[left,a],[out,mul(b,-1)],[left,right(sub(out,left))]],[-2*tau,h]),
    flip(right(a),a,left),flip(right(b),mul(b,-1),out),
    shift([[O,[0,1]],[O,[1,0]],[P,[-1,0]]],[0,h]),
  ];
}

function pattern(slot:Slot,h:number,margin=slot.reserve*h+.5){
  const {poly,local,side,m,reflect,b,t,world}=slot;
  const [U,V,O,P,,Z,B,A]=local;
  const lines:Line[]=[],reach=10*side;
  const both=(a:Point,b:Point,angle:number)=>{
    lines.push({a,b,angle},{a:reflect(a),b:reflect(b),angle});
  };
  const real=convex([U,Z,B,A],h,[8*side,8*side]);
  const mid=region([[[m,0],[-1,0]]]),top=region([[V,[-1,0]]]);
  const regions=outside(O,P,b,t,h);
  for(const l of real.lines){
    const segment=clip(l,(Math.abs(l.a[1]-l.b[1])<EPS&&l.a[1]<U[1]+EPS)?top:mid);
    if(segment)for(const s of unfold([segment],regions)){
      // 内、外底角共线时，正反两片同时映到槽底已有的收纸线。
      if(Math.abs(s.a[0]-O[0])<EPS&&Math.abs(s.b[0]-O[0])<EPS&&Math.min(s.a[1],s.b[1])>O[1])continue;
      both(s.a,s.b,s.angle);
    }
  }
  const n=right(b),F=add(O,n,h),C=add(V,n,h);
  both(O,V,90);both(F,C,-90);
  both(O,[m,O[1]],90);both([O[0],O[1]+h],[m,O[1]+h],-90);
  lowerCorner(O,b,t,h,both,reach);

  // 臂端为普通凸角。两束斜褶在中轴相交，取左侧越过中轴的部分翻回。
  // T 到上方纸边的距离由折后 x=m 决定。它只在左半片出现一次。
  const q=h*t/2,up:Point=[0,-1],foot=add(C,up,h),tip=add(foot,[q,0]),other=add(V,b,q);
  const at=(i:number,x:number):Point=>[x,V[1]+(i-(x-V[0])*b[0])/b[1]];
  const S=at(0,m),T=at(q,m+2*q*b[0]),end=at(q,m);
  const normal=cross([-q,0,-h],[-b[0]*q,-b[1]*q,-h]);
  const len=Math.hypot(...normal),xy:Point=[normal[0]/len,normal[1]/len];
  both(C,foot,-180);both(foot,add(foot,up,reach),-180);
  both(tip,add(tip,up,reach),180);both(foot,tip,-90);
  both(C,V,-180);both(V,S,-180);both(other,T,180);both(V,other,-90);
  both(C,tip,deg(-dot(xy,up)));both(C,other,deg(dot(xy,n)));both(tip,other,deg(normal[2]/len));
  lines.push(
    {a:T,b:end,angle:-180},{a:reflect(T),b:end,angle:180},
    {a:S,b:T,angle:180},{a:T,b:add(T,up,reach),angle:180},{a:S,b:add(S,up,reach),angle:-180},
  );

  const width=side+2*margin;
  const pad=(p:Point)=>add(world(p),[margin,margin]),space=region(box(0,0,width,width));
  const boundary=rect(0,0,width,width);
  const all=boundary.map((a,i):Line=>({a,b:boundary[(i+1)%4],angle:0}));
  for(const l of lines){
    const k=clip({a:pad(l.a),b:pad(l.b),angle:l.angle},space);
    if(k&&!same(k.a,k.b))all.push(k);
  }
  const doc:Doc={schemaVersion:2,name:'凹口浮雕',paper:{width,height:width},
    segments:all.map((e,j)=>({...e,id:'slot-'+j,assignment:e.angle>0?'V':e.angle<0?'M':'B'}))};
  return {doc,polys:[poly.slice(0,3)],work:[[pad(add(U,n,h)),pad(C),pad(F)]],h};
}

export function notchDrawing(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  const slot=identify(regions,size);
  if(!slot)return;
  const {poly,side,maxWall,reserve}=slot,high=Math.min(4,maxWall);
  const ratio=(h:number)=>h/(side+1+2*reserve*h);
  const ratioRange:[number,number]=[ratio(high/8),ratio(maxWall)];
  if(heightRatio!==undefined&&!(heightRatio>=ratioRange[0]&&heightRatio<=ratioRange[1]))
    throw Object.assign(Error('当前凹口无法使用该凸高，请降低高度或加宽笔画。'),{ratioRange});
  const wall=heightRatio===undefined?(rise==='high'?high:high/2):(side+1)*heightRatio/(1-2*reserve*heightRatio);
  const base=closeLetterBase(pattern(slot,wall),{left:0,right:side,top:0,bottom:side});
  return {...base,outline:[poly],wall,method:'对称凹口折回',ratioRange};
}


// 字组拼接入口。传入已定位的毫米坐标，四周延长到共同拼接框，暂不收外沿。
export function notch(poly:Point[],h:number,size:number,margin:number,raw:true){
  const path=poly.map(([x,y]):Point=>[x/12-1,y/12-1]);
  const slot=identify([[path]],size/12-2,raw);
  if(!slot)throw Error('该字组没有可直接收褶的对称凹口。');
  return pattern(slot,h,margin);
}
