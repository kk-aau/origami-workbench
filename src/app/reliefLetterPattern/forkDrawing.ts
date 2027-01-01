import type {Doc,Point} from '../../core/types';
import type {GridRegions} from '../hanziGridShape';
import {closeLetterBase} from '../reliefLetterBase';
import {convex} from './convex';
import {lowerCorner,outside} from './notchDrawing';
import {add,sub,mul,det,dot,clip,unfold,box,cross,rect,EPS,type Line,type Region} from './geometry';

const right=([x,y]:Point):Point=>[y,-x];
const length=(p:Point)=>Math.hypot(...p);
const unit=(p:Point)=>mul(p,1/length(p));
const same=(a:Point,b:Point)=>length(sub(a,b))<EPS;
const deg=(c:number)=>Math.acos(Math.max(-1,Math.min(1,c)))*180/Math.PI;

// 以左臂端为横轴，开口朝上。分叉下接直杆（Y），或接两端伸出的横杆（旋转后的 K）。
// 褶带只按实测的边和对称轴确定，不依赖字母名、起始点或轮廓方向。
function identify(regions:GridRegions,size:number){
  if(regions.length!==1||regions[0].length!==1)return;
  const ring=regions[0][0];
  if(!ring.every(p=>p.every(x=>Number.isFinite(x)&&x>=0&&x<=size)))return;
  const points=ring.filter((p,i)=>{
    const a=sub(p,ring[(i+ring.length-1)%ring.length]),b=sub(ring[(i+1)%ring.length],p);
    return Math.abs(det(a,b))>EPS||dot(a,b)<=0;
  });
  const count=points.length;
  if(count!==10&&count!==12)return;
  const side=(size+2)*12,z=3*side;
  for(const dir of [1,-1])for(let j=0;j<count;j++){
    const poly=points.map((_,i):Point=>{
      const [x,y]=points[(j+i*dir+count)%count];
      return [(x+1)*12,(y+1)*12];
    });
    const u=unit(sub(poly[1],poly[0])),v:Point=[-u[1],u[0]];
    const local=poly.map((p):Point=>[z+dot(p,u),z+dot(p,v)]);
    const [U,V,O,P]=local,G=local[count-1],A=local[count===10?8:9],I=count===12?local[10]:undefined;
    const m=(O[0]+P[0])/2,reflect=([x,y]:Point):Point=>[2*m-x,y];
    if(!local.every((p,i)=>same(reflect(p),local[(count+5-i)%count])))continue;

    if(I){
      if(!(I[0]<U[0]-EPS&&Math.abs(I[1]-G[1])<EPS&&Math.abs(A[0]-I[0])<EPS))continue;
    }else if(Math.abs(A[0]-G[0])>=EPS)continue;
    if(!(U[0]<V[0]&&V[0]<O[0]&&U[0]<G[0]&&G[0]<O[0]&&O[0]<m&&
        V[1]<O[1]&&O[1]<G[1]&&G[1]<A[1]))continue;
    const e=unit(sub(G,U)),b=unit(sub(V,O)),k=I?(1+e[0])/e[1]:e[0]/(1+e[1]);
    // 斜褶必须在槽底下方汇合，横杆两端的通边反折须从臂外绕过。
    const room=Math.min(
      V[0]-U[0],m-O[0],O[0]-G[0],A[1]-G[1],I?U[0]-I[0]:Infinity,
      G[1]-O[1]-(m-G[0])*e[0]/e[1],det(sub(O,U),e),
    );
    if(!(room>EPS&&e[0]<=e[1]+EPS&&-b[0]<=-b[1]+EPS))continue;
    const world=([x,y]:Point)=>add(mul(u,x-z),v,y-z);
    const reserve=(I?Math.max(4.75,2.75+k):3.5)*(Math.abs(u[0])+Math.abs(u[1]));
    const maxWall=Math.min(6,.9*room);
    if(maxWall<.5)continue;
    return {poly,side,U,V,O,G,A,I,m,reflect,world,e,k,b,reserve,maxWall};
  }
}
type Fork=NonNullable<ReturnType<typeof identify>>;

// convex 对每个顶点依次给出两侧各四段和角内三段，最后才生成整条侧壁。
function corner(part:ReturnType<typeof convex>,i:number){
  const count=11;
  return part.lines.slice(i*count,(i+1)*count);
}

function pattern(slot:Fork,h:number){
  const {poly,side,U:U0,V:V0,O:O0,G,A,I,m,reflect,world,e,k,b,reserve}=slot;
  const reach=10*side,spaceSize:Point=[8*side,8*side];
  const lines:Line[]=[],outer:Line[]=[];
  function both(a:Point,b:Point,angle:number){
    lines.push({a,b,angle},{a:reflect(a),b:reflect(b),angle});
  }
  function draw(a:Point,b:Point,angle:number){outer.push({a,b,angle});}

  // 肩部凹角把外臂与下杆连成一张顶面。沿杆的平移先抵消，再沿斜臂法向展开 h。
  // 两支各向外展开 dx，中轴所多出的 2dx 在顶面、槽壁和底面上连续折回。
  const f=right(e),dx=h*((I?k:1)-e[1]),dy=h*((I?1:0)+e[0]);
  const center=add(G,I?[-h*k,-h]:[-h,0]),tr=(p:Point)=>add(p,[-dx,-dy]);
  const U=tr(U0),V=tr(V0),O=tr(O0),P=reflect(O),joint=tr(G);
  const shifted=(p:Point)=>add(add(center,e,-p[0]),f,p[1]);
  lowerCorner([0,0],I?[e[0],-e[1]]:[-e[1],-e[0]],k,h,(p,q,angle)=>{
    const a=shifted(p),b=shifted(q);
    if(length(sub(a,b))<side)draw(a,b,angle);
    else if(b[1]>=a[1]-EPS)draw(a,I?b:[m,a[1]],angle);
  },reach);
  const tau=h*k/2,start=add(add(joint,e,tau),f,tau*k);
  const at=(p:Point,x:number)=>add(p,f,(x-p[0])/f[0]);
  const s=at(start,m),j=at(joint,m-dx),end=at(joint,m);
  draw(start,s,180);draw(joint,j,-180);

  const top=convex([U,reflect(U),reflect(joint),joint],h,spaceSize);
  outer.push(...corner(top,0));
  draw(joint,U,-90);draw(center,add(U,f,-h),90);
  draw(U,V,-90);draw(add(U,[0,-h]),add(V,[0,-h]),90);
  if(I){
    const H=add(I,[-h*k,0]),L=add(A,[-h*k,0]);
    const base=convex([H,reflect(H),reflect(L),L],h,spaceSize);
    outer.push(...corner(base,3));
    // 横杆端部上行的两道反折会碰到斜臂向外的折返带，须逐区翻回。
    for(const l of corner(base,0)){
      if(l.b[1]<-side)outer.push(...unfold([{a:add(l.a,f,h),b:add(l.b,f,h),angle:l.angle}],top.regions));
      else outer.push(l);
    }
    draw(add(G,[-h*k,0]),H,-90);draw(center,add(H,[0,-h]),90);
    draw(H,L,-90);draw(add(H,[-h,0]),add(L,[-h,0]),90);
    for(const [y,angle] of [[L[1],-90],[L[1]+h,90]]){
      const x=G[0]-h*k;
      draw([L[0],y],[x,y],angle);draw([x,y],[x+tau,y],-angle);draw([x+tau,y],[m,y],angle);
    }
  }else{
    const base=convex([G,reflect(G),reflect(A),A],h,spaceSize);
    outer.push(...corner(base,3));
    draw(G,A,-90);draw(center,add(A,[-h,0]),90);
    draw(A,[m,A[1]],-90);draw(add(A,[0,h]),[m,A[1]+h],90);
  }

  // 将整段外轮廓映回凹口展开后的各片，并只在中轴绘一次交换方向的三角。
  const t=-b[1]/(1-b[0]),zones=outside(O,P,b,t,h);
  for(const l of unfold(outer,zones))both(l.a,l.b,l.angle);
  lines.push(...unfold([{a:j,b:end,angle:180},{a:reflect(j),b:end,angle:-180},{a:s,b:j,angle:-180}],zones));
  const n=right(b),F=add(O,n,h),C=add(V,n,h);
  both(O,V,90);both(F,C,-90);
  lowerCorner(O,b,t,h,both,reach);

  const q=h*t/2,up:Point=[0,-1],foot=add(C,up,h),tip=add(foot,[q,0]),other=add(V,b,q);
  const ray=(i:number,x:number):Point=>[x,V[1]+(i-(x-V0[0])*b[0])/b[1]];
  const S=ray(0,m),T=ray(q,m+2*q*b[0]),E=ray(q,m);
  const normal=cross([-q,0,-h],[-b[0]*q,-b[1]*q,-h]);
  const len=Math.hypot(...normal),xy:Point=[normal[0]/len,normal[1]/len];
  const left=(p:Point)=>add(p,[-dx,0]),plus=(p:Point)=>add(p,[dx,0]),upward=(p:Point)=>add(p,up,reach);
  both(C,foot,-180);both(foot,upward(foot),-180);
  both(tip,upward(tip),180);both(foot,tip,-90);
  both(C,V,-180);both(V,left(S),-180);both(other,left(T),180);both(V,other,-90);
  both(C,tip,deg(-dot(xy,up)));both(C,other,deg(dot(xy,n)));both(tip,other,deg(normal[2]/len));

  // 臂端折线穿过肩部送来的纵向双褶，反向纸层内的每一段都要反转山谷。
  const centerZones:Region[]=[
    {limits:[[[m-dx,0],[1,0]]],lift:plus,sign:1},
    {limits:[[[m,0],[-1,0]],[[m-dx,0],[1,0]]],lift:p=>left(reflect(p)),sign:-1},
  ];
  lines.push({a:left(T),b:left(E),angle:-180},{a:left(S),b:left(T),angle:180},
    {a:left(T),b:upward(left(T)),angle:180},
    ...unfold([{a:plus(other),b:T,angle:180},{a:plus(V),b:S,angle:-180},{a:T,b:E,angle:-180},
      {a:reflect(T),b:E,angle:180},{a:S,b:T,angle:180},{a:T,b:upward(T),angle:180}],centerZones),
    {a:add(j,[0,h]),b:upward(left(S)),angle:-180},{a:plus(S),b:upward(plus(S)),angle:-180},
    {a:add(s,[0,h]),b:upward(s),angle:180});
  for(const [y,angle] of [[O[1],90],[O[1]+h,-90]]){
    lines.push({a:[O[0],y],b:[m-dx,y],angle},{a:[m-dx,y],b:[m,y],angle:-angle},{a:[m,y],b:[P[0],y],angle});
  }

  const margin=reserve*h+1,width=side+2*margin,pad=(p:Point)=>add(world(p),[margin,margin]);
  const space:Region={limits:box(0,0,width,width),lift:p=>p,sign:1};
  const boundary=rect(0,0,width,width);
  const all=boundary.map((a,i):Line=>({a,b:boundary[(i+1)%4],angle:0}));
  for(const l of lines){
    const segment=clip({a:pad(l.a),b:pad(l.b),angle:l.angle},space);
    if(segment&&!same(segment.a,segment.b))all.push(segment);
  }
  const doc:Doc={schemaVersion:2,name:'分叉浮雕',paper:{width,height:width},
    segments:all.map((e,j)=>({...e,id:'fork-'+j,assignment:e.angle>0?'V':e.angle<0?'M':'B'}))};
  return {doc,polys:[poly.slice(0,3)],work:[[pad(add(U,n,h)),pad(C),pad(F)]],h};
}

export function forkDrawing(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  const slot=identify(regions,size);
  if(!slot)return;
  const {side,maxWall,reserve,poly}=slot,high=Math.min(4,maxWall);
  const ratio=(h:number)=>h/(side+2+2*reserve*h);
  const ratioRange:[number,number]=[ratio(high/8),ratio(maxWall)];
  if(heightRatio!==undefined&&!(heightRatio>=ratioRange[0]&&heightRatio<=ratioRange[1]))
    throw Object.assign(Error('当前分叉无法使用该凸高，请降低高度或加宽笔画。'),{ratioRange});
  const wall=heightRatio===undefined?(rise==='high'?high:high/2):(side+2)*heightRatio/(1-2*reserve*heightRatio);
  const base=closeLetterBase(pattern(slot,wall),{left:0,right:side,top:0,bottom:side});
  return {...base,outline:[poly],wall,method:'对称分叉折回',ratioRange};
}
