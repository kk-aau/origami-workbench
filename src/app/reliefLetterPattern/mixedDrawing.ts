import type {Doc,Point} from '../../core/types';
import type {GridRegions} from '../hanziGridShape';
import {closeLetterBase} from '../reliefLetterBase';
import {lowerCorner} from './notchDrawing';
import {EPS,add,sub,mul,dot,det,cross,box,clip,rect,unfold,type Line,type Region} from './geometry';

const right=([x,y]:Point):Point=>[y,-x];
const length=(p:Point)=>Math.hypot(...p);
const unit=(p:Point)=>mul(p,1/length(p));
const neg=(p:Point)=>mul(p,-1);
const halfTurn=(a:Point,b:Point)=>Math.abs(det(a,b))/(1+dot(a,b));
const deg=(x:number)=>Math.acos(Math.max(-1,Math.min(1,x)))*180/Math.PI;

// 两个单尖凹口各占三点，其间至少一条外边。凹口两臂和尖点都在
// 对方的顶面平移区内。较缓的口先展开，较深的折翼随后收进顶面。
function identify(regions:GridRegions,size:number){
  if(regions.length!==1||regions[0].length!==1)return;
  const ring=regions[0][0];
  if(!ring.every(p=>p.every(x=>Number.isFinite(x)&&x>=0&&x<=size)))return;
  const poly=ring.filter((p,i)=>{
    const a=sub(p,ring[(i+ring.length-1)%ring.length]),b=sub(ring[(i+1)%ring.length],p);
    return Math.abs(det(a,b))>EPS||dot(a,b)<=0;
  }).map(([x,y]):Point=>[12*(x+1),12*(y+1)]);
  const n=poly.length;
  if(n<6)return;
  if(poly.reduce((s,p,i)=>s+det(p,poly[(i+1)%n]),0)<0)poly.reverse();
  const at=(i:number)=>poly[(i+n)%n];
  const turns=poly.map((p,i)=>{
    const a=unit(sub(p,at(i-1))),b=unit(sub(at(i+1),p));
    return {i,a,b,t:halfTurn(a,b),angle:det(a,b)};
  });
  if(!turns.every(c=>Math.abs(c.angle)>EPS&&Number.isFinite(c.t)))return;
  const slots=turns.filter(c=>c.angle<0).sort((a,b)=>a.t-b.t);
  if(slots.length!==2)return;
  const [top,bottom]=slots;
  const gap=Math.abs(top.i-bottom.i);
  if(Math.min(gap,n-gap)<3)return;
  const hull=poly.filter((_,i)=>turns[i].angle>0);
  if(!hull.every((p,i)=>det(sub(p,hull[(i+hull.length-1)%hull.length]),sub(hull[(i+1)%hull.length],p))>EPS))return;
  for(const s of slots){
    const other=s===top?bottom:top;
    for(const k of [-1,0,1]){
      const q=sub(at(other.i+k),at(s.i));
      if(dot(q,s.a)<EPS||dot(q,s.b)>-EPS)return;
    }
    const mouth=sub(at(s.i+1),at(s.i-1));
    if(dot(mouth,s.a)<-EPS||dot(mouth,s.b)<-EPS)return;
  }
  const reach=Math.max(...turns.map(c=>Math.hypot(1,c.t)));
  const reserve=reach+Math.hypot(1,bottom.t);
  let maxWall=Math.min(4,12/reserve);
  for(const {i,t} of turns){
    maxWall=Math.min(maxWall,1.6*length(sub(at(i+1),at(i)))/(t+turns[(i+1)%n].t));
  }
  // 后展开的折翼深度为 h*t²/2。它的两端投影不得越过第一组的内折线。
  for(const s of [bottom.a,neg(bottom.b)]){
    const normal=s===bottom.a?neg(right(s)):right(s);
    const tip=mul(add(mul(normal,bottom.t),s,-1),bottom.t/2);
    for(const u of [neg(top.a),top.b]){
      const speed=dot(tip,u)-top.t/2;
      if(speed>EPS)maxWall=Math.min(maxWall,.85*dot(sub(at(top.i),at(bottom.i)),u)/speed);
    }
  }
  if(!(maxWall>.01))return;
  return {poly,at,top,bottom,maxWall,reserve,side:12*(size+2)};
}
type Drawing=NonNullable<ReturnType<typeof identify>>;

// 普通凸角。分别保留两侧的出边射线，以便一侧的折回带穿过另一侧。
function cap(o:Point,a:Point,b:Point,h:number,reach:number){
  const q=h*halfTurn(a,b)/2,lines:Line[]=[];
  function side(n:Point,t:Point){
    const foot=add(o,n,h),tip=add(foot,t,q);
    lines.push({a:o,b:foot,angle:-180},{a:foot,b:tip,angle:-90});
    const rays=[{a:foot,b:add(foot,n,reach),angle:-180},{a:tip,b:add(tip,n,reach),angle:180}];
    return {foot,tip,n,t,rays};
  }
  const left=side(right(a),a),out=side(right(b),neg(b));
  const normal=cross([...mul(left.t,-q),-h],[...mul(out.t,-q),-h]);
  const len=Math.hypot(...normal),xy:Point=[normal[0]/len,normal[1]/len];
  for(const s of [left,out])lines.push({a:o,b:s.tip,angle:deg(-dot(xy,s.n))});
  lines.push({a:left.tip,b:out.tip,angle:deg(normal[2]/len)});
  return {lines,left,out};
}

type Arm=ReturnType<typeof cap>['out'];
// 开口处的两束斜褶可能在纸内相遇，甚至一束恰穿另一束的底角。
// 将来线按对面两条平折线依次镜射，折向随每次反射互换，保留折回的中间纸层。
function join(l:Arm,r:Arm){
  const mouth=sub(r.foot,l.foot);
  const [from,to]=-dot(mouth,l.t)<dot(mouth,r.t)?[l,r]:[r,l];
  const {foot,tip,t}=to;
  const d=sub(tip,foot);
  const parts:Region[]=[
    {limits:[[foot,neg(t)]],lift:p=>p,sign:1},
    {limits:[[foot,neg(t)],[sub(foot,d),t]],lift:p=>add(p,t,-2*dot(sub(p,foot),t)),sign:-1},
    {limits:[[sub(foot,d),t]],lift:p=>add(p,d,2),sign:1},
  ];
  return [...to.rays,...unfold(from.rays,parts)];
}

function pocket({at}:Drawing,i:number,h:number,reach:number){
  const V=at(i-1),P=at(i),W=at(i+1);
  const a=unit(sub(P,W)),b=unit(sub(V,P));
  const t=halfTurn(a,b),tau=h*t/2;
  const shift=add(mul(right(a),h),a,2*tau),O=sub(P,shift);
  const lines:Line[]=[],regions:Region[]=[];
  const line=(a:Point,b:Point,angle:number)=>lines.push({a,b,angle});
  lowerCorner(O,b,t,h,line,reach,a);
  const Q=add(P,a,-tau),R=add(P,b,tau);
  regions.push({limits:[[Q,a],[R,neg(b)],[Q,right(sub(R,Q))]],sign:1,lift:p=>p});
  function side(v:Point,n:Point,s:Point){
    const delta=mul(s,-2*tau),q=add(P,s,-tau);
    regions.push({limits:[[P,n],[P,neg(s)]],sign:1,lift:p=>add(p,delta)});
    regions.push({limits:[[P,n],[P,neg(s)],[q,s]],sign:-1,lift:p=>add(add(p,delta),s,-2*dot(sub(p,P),s))});
    line(O,sub(v,shift),90);line(add(P,delta),add(v,delta),-90);
    return add(v,delta);
  }
  const A=side(V,right(b),neg(b)),C=side(W,right(a),a);
  const L=cap(A,unit(sub(V,at(i-2))),neg(b),h,reach);
  const H=cap(C,neg(a),unit(sub(at(i+2),W)),h,reach);
  lines.push(...L.lines,...L.left.rays,...H.lines,...H.out.rays,...join(L.out,H.left));
  return {lines,regions,work:[C,P,A],polys:[W,P,V]};
}

function pattern(slot:Drawing,h:number){
  const {poly,at,top,bottom,side,reserve}=slot;
  const margin=reserve*h+1,width=side+2*margin,reach=4*width;
  const first=pocket(slot,top.i,h,reach),last=pocket(slot,bottom.i,h,reach);
  const n=poly.length,inner=new Set([top.i,bottom.i]);
  const outer:Line[]=[];
  poly.forEach((o,i)=>{
    if(inner.has(i)||inner.has((i+1)%n))return;
    const v=at(i+1),b=unit(sub(v,o)),normal=right(b);
    outer.push({a:o,b:v,angle:-90},{a:add(o,normal,h),b:add(v,normal,h),angle:90});
    if(!inner.has((i+n-1)%n)){
      const corner=cap(o,unit(sub(o,at(i-1))),b,h,reach);
      outer.push(...corner.lines,...corner.left.rays,...corner.out.rays);
    }
  });
  const lifted=[...first.lines,...unfold(outer,first.regions)];
  const all=[...last.lines,...unfold(lifted,last.regions)];
  const pad=(p:Point)=>add(p,[margin,margin]);
  const rim=rect(0,0,width,width),space:Region={limits:box(0,0,width,width),sign:1,lift:p=>p};
  const lines=rim.map((a,i):Line=>({a,b:rim[(i+1)%4],angle:0}));
  for(const l of all){
    const e=clip({a:pad(l.a),b:pad(l.b),angle:l.angle},space);
    if(e&&length(sub(e.a,e.b))>EPS)lines.push(e);
  }
  const doc:Doc={schemaVersion:2,name:'双凹口浮雕',paper:{width,height:width},
    segments:lines.map((e,i)=>({...e,id:'mixed-'+i,assignment:e.angle>0?'V':e.angle<0?'M':'B'}))};
  return {doc,polys:[last.polys],work:[last.work.map(pad)],h};
}

export function mixedDrawing(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  const slot=identify(regions,size);
  if(!slot)return;
  const {poly,side,reserve,maxWall}=slot;
  const ratio=(h:number)=>h/(side+2+2*reserve*h);
  const ratioRange:[number,number]=[ratio(maxWall/8),ratio(maxWall)];
  if(heightRatio!==undefined&&!(heightRatio>=ratioRange[0]&&heightRatio<=ratioRange[1]))
    throw Object.assign(Error('双凹口的折回带无法容纳该凸高，请降低高度或加宽笔画。'),{ratioRange});
  const wall=heightRatio===undefined?(rise==='high'?maxWall:maxWall/2):(side+2)*heightRatio/(1-2*reserve*heightRatio);
  const closed=closeLetterBase(pattern(slot,wall),{left:0,right:side,top:0,bottom:side});
  return {...closed,outline:[poly],wall,method:'双凹口连续折回',ratioRange};
}
