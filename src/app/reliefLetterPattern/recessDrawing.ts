import earcut from 'earcut';
import type {Point,Doc} from '../../core/types';
import type {GridRegions} from '../hanziGridShape';
import {closeLetterBase} from '../reliefLetterBase';
import {convex} from './convex';
import {notch} from './notchDrawing';
import {add,sub,mul,det,dot,unfold,clip,rect,box,EPS,type Region,type Line} from './geometry';

const norm=(p:Point)=>Math.hypot(...p);
const unit=(p:Point)=>mul(p,1/norm(p));
const right=([x,y]:Point):Point=>[y,-x];
const left=([x,y]:Point):Point=>[-y,x];
const equal=(p:Point,q:Point)=>norm(sub(p,q))<EPS;
const matches=({a,b}:Line,p:Point,q:Point)=>equal(a,p)&&equal(b,q)||equal(a,q)&&equal(b,p);
const turn=(p:Point[],i:number)=>det(sub(p[i],p[(i+p.length-1)%p.length]),sub(p[(i+1)%p.length],p[i]));
const positive=(p:Point[])=>p.length>2&&p.every((_,i)=>turn(p,i)>EPS);
type Step={lines:Line[];regions:Region[]};

// 凸孔的中心在地面，周围在顶面。M 是两道外扩线交点，A 是侧壁
// 末端至 M 的中点。两片外翼在 C 折回，把角部三角移至孔外。
function recess(poly:Point[],h:number,size:Point):Step{
  const lines:Line[]=[],regions:Region[]=[];
  const line=(a:Point,b:Point,angle:number)=>lines.push({a,b,angle});
  const ray=(a:Point,n:Point,angle:number)=>line(a,add(a,n,4*Math.max(...size)),angle);
  const parent=convex(poly,h,size);
  function hinge(p:Point,q:Point){
    const edge=parent.lines.find(l=>matches(l,p,q));
    if(!edge)throw Error('孔角折痕没有对齐。');
    line(p,q,edge.angle);
  }
  // 用投影三角形的重心坐标，还原每层对应的纸面。
  function triangle(raw:Point[],world:Point[]){
    const a=sub(world[1],world[0]),b=sub(world[2],world[0]);
    const d=det(a,b),u=sub(raw[1],raw[0]),v=sub(raw[2],raw[0]);
    const lift=(p:Point)=>{
      const q=sub(p,world[0]);
      return add(add(raw[0],u,det(q,b)/d),v,det(a,q)/d);
    };
    regions.push({lift,sign:Math.sign(d*det(u,v)),
      limits:world.map((q,i)=>[q,mul(left(unit(sub(world[(i+1)%3],q))),Math.sign(d))])});
  }
  const corners=poly.map((o,i)=>{
    const prev=poly[(i+poly.length-1)%poly.length],next=poly[(i+1)%poly.length];
    const a=unit(sub(o,prev)),b=unit(sub(next,o));
    const d=h*det(a,b)/(1+dot(a,b)),s=d/2;
    const m=add(add(o,right(a),h),a,d);
    const beta=Math.atan2(det(a,b),-dot(a,b))*180/Math.PI;
    function side(n:Point,t:Point,other:Point){
      const R=add(o,n,h),A=add(R,t,s),C=add(A,n,h/2);
      const q=add(o,other,s),D=add(add(o,t,s),n,h/2);
      line(o,R,-beta);line(R,A,90);line(A,m,-180);
      line(R,C,-180);line(A,C,180);line(m,C,180);
      ray(C,n,180);ray(m,n,-180);hinge(o,A);
      triangle([R,A,C],[o,q,D]);triangle([m,A,C],[o,q,D]);
      const limits:Region['limits']=[[o,t],[D,mul(t,-1)],[o,add(n,t,-h/d)]];
      regions.push({limits,lift:p=>add(p,n,h),sign:1});
      regions.push({limits,lift:p=>add(add(p,n,h),t,d-2*dot(sub(p,o),t)),sign:-1});
      return {R,A,q,n};
    }
    const L=side(right(a),a,mul(b,-1)),R=side(right(b),mul(b,-1),a);
    hinge(L.A,R.A);triangle([m,L.A,R.A],[o,L.q,R.q]);
    regions.push({limits:[[o,left(L.n)],[o,right(R.n)]],sign:1,lift:p=>add(p,sub(m,o))});
    regions.push({limits:[[o,R.n],[o,b],[next,mul(b,-1)]],sign:1,shift:mul(R.n,h),lift:p=>add(p,R.n,h)});
    return {L,R};
  });
  corners.forEach(({R},i)=>{
    const j=(i+1)%corners.length;
    line(poly[i],poly[j],90);line(R.R,corners[j].L.R,-90);
  });
  return {regions,lines};
}

function outlineOf(rings:Point[][]){
  const points=rings.flat();
  const indices=earcut(points.flat(),[rings[0].length],2);
  const faces:Point[][]=[];
  for(let i=0;i<indices.length;i+=3)faces.push(indices.slice(i,i+3).map(j=>points[j]));
  return faces;
}

function identify(regions:GridRegions,size:number){
  // 无孔槽口交给开口折法。直接内扣整条口沿会在空白处留下双竖壁。
  if(regions.length!==1||regions[0].length!==2)return;
  const side=12*(size+2);
  const rings=regions[0].map(r=>r.filter((_,i)=>Math.abs(turn(r,i))>EPS)
    .map(([x,y]):Point=>[12*x+12,12*y+12]));
  const virtual=rings.map(p=>p.map(q=>add(q,[side,side])));
  const outer=virtual[0];
  let hull=outer,mouth:Point[]|undefined;
  const hole=virtual[1].slice().reverse();
  if(!positive(hole))return;
  if(!positive(outer)){
    if(outer.length!==8)return;
    const first=outer.findIndex((_,i)=>turn(outer,i)<0&&turn(outer,(i+1)%8)<0);
    if(first<0)return;
    const [A,B,C,D,E,F,G,H]=Array.from({length:8},(_,i)=>outer[(first+6+i)%8]);
    const u=unit(sub(F,A));
    if(Math.abs(det(u,sub(B,A)))>EPS||Math.abs(det(u,sub(E,A)))>EPS)return;
    if(dot(u,sub(B,A))<=EPS||dot(u,sub(F,E))<=EPS||dot(u,sub(E,B))<=EPS)return;
    hull=[A,F,G,H];mouth=[B,E,D,C];
    if(!positive(hull)||!positive(mouth))return;
  }
  if(mouth){
    const a=mouth[2],b=mouth[3],t=unit(sub(b,a));
    // 孔与槽相邻的边需要容纳整片孔底和两端补偿三角。
    if(!hole.every(p=>det(t,sub(p,a))< -EPS&&dot(t,sub(p,a))>EPS&&dot(t,sub(b,p))>EPS))return;
  }
  const pieces=[hull,...(mouth?[mouth]:[]),hole];
  let limit=side,reach=0;
  for(const p of pieces){
    const edges=p.map((q,i)=>sub(p[(i+1)%p.length],q));
    const factors=edges.map((v,i)=>{
      const a=unit(edges[(i+p.length-1)%p.length]),b=unit(v);
      return det(a,b)/(1+dot(a,b));
    });
    reach+=Math.hypot(1,Math.max(...factors));
    edges.forEach((e,i)=>{limit=Math.min(limit,1.6*norm(e)/(factors[i]+factors[(i+1)%p.length]));});
  }
  if(mouth){
    limit=Math.min(limit,.8*norm(sub(mouth[0],hull[0])),.8*norm(sub(mouth[1],hull[1])));
  }
  if(mouth){
    const a=mouth[2],b=mouth[3],t=unit(sub(b,a));
    for(const p of hole)limit=Math.min(limit,.8*dot(t,sub(p,a)),.8*dot(t,sub(b,p)));
  }
  const maxWall=Math.min(limit,.8*side/reach);
  if(!(maxWall>0))return;
  return {side,mouth,hole,outer:rings[0],outline:outlineOf(rings),maxWall,reserve:mouth?5:Math.max(5,reach+.25)};
}
type Slot=NonNullable<ReturnType<typeof identify>>;

// 对称通道上方若有孔，先在纸面压出负向凸孔，再展开外壳。
// 只在孔完全位于槽底的平移区内使用，保留真实开口。
function openHole(slot:Slot,h:number,base:ReturnType<typeof notch>){
  const {hole,mouth,side,outline}=slot;
  const size=base.doc.paper.width,margin=(size-side)/2;
  const n:Point=mouth?left(unit(sub(mouth[1],mouth[0]))):[0,0];
  const shift=add([margin-side,margin-side],n,h);
  const cut=recess(hole.map(p=>add(p,shift)),h,[size,size]);
  const material:Region={limits:box(0,0,size,size),lift:p=>p,sign:1};
  const boundary=rect(0,0,size,size);
  const all=boundary.map((a,i):Line=>({a,b:boundary[(i+1)%4],angle:0}));
  const outer=base.doc.segments.filter(s=>s.assignment!=='B').map(s=>({a:s.a,b:s.b,angle:s.angle!}));
  for(const line of cut.lines.concat(unfold(outer,cut.regions))){
    const q=clip(line,material);
    if(!q||norm(sub(q.b,q.a))<1e-7)continue;
    if(!all.some(p=>p.angle===q.angle&&matches(p,q.a,q.b)))all.push(q);
  }
  const doc:Doc={...base.doc,name:'开口与内孔浮雕',
    segments:all.map(({a,b,angle},i)=>({a,b,angle,id:'hole-'+i,assignment:angle===0?'B':angle<0?'M':'V'}))};
  const work=base.work.map(poly=>poly.map(p=>{
    const r=cut.regions.find(t=>t.limits.every(([o,n])=>dot(sub(p,o),n)>=-EPS));
    if(!r)throw Error('孔壁穿过了开口的定位点。');
    return r.lift(p);
  }));
  const closed=closeLetterBase({...base,work,doc},{left:0,right:side,top:0,bottom:side});
  return {...closed,outline,wall:h,method:mouth?'开口与内孔分层折回':'凸壳内孔折回'};
}

// 无外槽时孔底直接嵌入凸壳顶面，不需要额外的开口折回。
function shell(outer:Point[],h:number,side:number,margin:number):ReturnType<typeof notch>{
  const size=side+2*margin,work=outer.map(p=>add(p,[margin,margin]));
  const rim=rect(0,0,size,size),space:Region={limits:box(0,0,size,size),lift:p=>p,sign:1};
  const lines=rim.map((a,i):Line=>({a,b:rim[(i+1)%4],angle:0}));
  for(const l of convex(work,h,[size,size]).lines){
    const q=clip(l,space);
    if(q&&norm(sub(q.b,q.a))>EPS)lines.push(q);
  }
  const doc:Doc={schemaVersion:2,name:'凸壳内孔浮雕',paper:{width:size,height:size},
    segments:lines.map(({a,b,angle},i)=>({a,b,angle,id:'outer-'+i,assignment:angle===0?'B':angle<0?'M':'V'}))};
  return {doc,polys:[outer.slice(0,3)],work:[work.slice(0,3)],h};
}

export function recessDrawing(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  const slot=identify(regions,size);
  if(!slot)return;
  const {side,maxWall,reserve}=slot,high=Math.min(4,maxWall);
  const width=side+2,ratio=(h:number)=>h/(width+2*reserve*h);
  const ratioRange:[number,number]=[ratio(high/8),ratio(maxWall)];
  if(heightRatio!==undefined&&!(heightRatio>=ratioRange[0]&&heightRatio<=ratioRange[1]))
    throw Object.assign(Error('凸高超出轮廓与孔底允许的范围。'),{ratioRange});
  const h=heightRatio===undefined?(rise==='high'?high:high/2):width*heightRatio/(1-2*reserve*heightRatio);
  const margin=reserve*h+1;
  let base:ReturnType<typeof notch>;
  if(slot.mouth){
    try{base=notch(slot.outer,h,side,margin,true);}
    catch{return;}
  }else base=shell(slot.outer,h,side,margin);
  return {...openHole(slot,h,base),ratioRange};
}
