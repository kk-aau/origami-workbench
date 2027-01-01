import earcut from 'earcut';
import type {Point,Doc} from '../../core/types';
import {polygonArea} from '../../core/polygonArea';
import type {GridRegions} from '../hanziGridShape';
import {closeLetterBase} from '../reliefLetterBase';
import {convex} from './convex';
import {add,sub,det,dot,mul,rect,type Line} from './geometry';

const pitch=12;
const EPS=1e-8;
const norm=(p:Point)=>Math.hypot(...p);
const unit=(p:Point)=>mul(p,1/norm(p));
const turn=(p:Point[],i:number)=>det(sub(p[i],p[(i+p.length-1)%p.length]),sub(p[(i+1)%p.length],p[i]));
function simplify(p:Point[]){
  return p.filter((_,i)=>Math.abs(turn(p,i))>1e-10);
}
function pieces(rings:Point[][]){
  const points=rings.flat();
  const index:number[]=[];
  let start=0;
  for(const ring of rings){
    if(start)index.push(start);
    start+=ring.length;
  }
  const tri=earcut(points.flat(),index);
  const active=new Set<number[]>(),adj=new Map<number,number[]>();
  const key=(a:number,b:number)=>a*points.length+b;
  function change(row:number[],add:boolean){
    if(add)active.add(row);else active.delete(row);
    for(let j=0;j<row.length;j++){
      const k=key(row[j],row[(j+1)%row.length]);
      if(add)adj.set(k,row);else adj.delete(k);
    }
  }
  const cycle=(p:number[],i:number)=>p.slice(i).concat(p.slice(0,i));
  for(let i=0;i<tri.length;i+=3){
    const row=tri.slice(i,i+3);
    if(polygonArea(row.map(k=>points[k]))<0)row.reverse();
    change(row,true);
  }
  // Cancel shared diagonals when their removal gives one convex panel.
  for(const row of active){
    for(let j=0;j<row.length;j++){
      const a=row[j],b=row[(j+1)%row.length];
      const next=adj.get(key(b,a));
      if(!next||next===row)continue;
      const q=cycle(row,(j+1)%row.length).slice(0,-1).concat(cycle(next,(next.indexOf(b)+1)%next.length).slice(0,-1));
      const v=q.map(k=>points[k]);
      if(!v.every((_,i)=>turn(v,i)>=-1e-10))continue;
      change(row,false);change(next,false);change(q,true);
      break;
    }
  }
  const result=Array.from(active,row=>simplify(row.map(i=>points[i])));
  const area=rings.reduce((s,p,i)=>s+(i?-1:1)*Math.abs(polygonArea(p)),0);
  if(result.some(p=>p.length<3||!p.every((_,i)=>turn(p,i)>1e-10))||
    Math.abs(result.reduce((s,p)=>s+polygonArea(p),0)-area)>1e-8)throw Error('分区后无法保留原轮廓。');
  return result;
}

function offsets(p:Point[]){
  return p.map((q,i)=>{
    const a=unit(sub(q,p[(i+p.length-1)%p.length])),b=unit(sub(p[(i+1)%p.length],q));
    const cot=det(a,b)/(1+dot(a,b));
    return add([a[1],-a[0]],a,cot);
  });
}
function support(p:Point[],d:Point[]){
  let h=Infinity;
  for(let i=0;i<p.length;i++){
    const j=(i+1)%p.length,len=norm(sub(p[j],p[i]));
    const t=(v:Point)=>Math.sqrt(Math.max(0,dot(v,v)-1));
    h=Math.min(h,1.55*len/(t(d[i])+t(d[j])));
  }
  return h;
}
function angles(polys:Point[][]){
  const PI=Math.PI;
  const a=polys.flatMap(p=>p.map((q,i)=>{
    const [x,y]=sub(q,p[(i+1)%p.length]);return (Math.atan2(y,x)+PI)%PI;
  })).sort((x,y)=>x-y);
  const v=a.map((q,i)=>{const t=a[i+1]??(a[0]+PI);return {gap:t-q,theta:(t+q)/2};});
  return v.sort((a,b)=>b.gap-a.gap);
}
function layout(polys:Point[][],wall:number,side:number,theta:number){
  const c=Math.cos(theta),s=Math.sin(theta);
  const rotate=([x,y]:Point):Point=>[(x-side/2)*c+(y-side/2)*s,(y-side/2)*c-(x-side/2)*s];
  const rad=side*(Math.abs(c)+Math.abs(s))/2+.47;
  let x=0,L=-rad,R=rad;
  const strips=polys.map((P,i)=>{
    const sign=i%2?-1:1;
    const p=P.map(rotate);
    if(sign<0){p.reverse();for(const r of p)r[1]*=-1;}
    const ds=offsets(p).map(d=>mul(d,wall));
    const a=p.reduce((i,r,j)=>r[1]<p[i][1]?j:i,0),b=p.reduce((i,r,j)=>r[1]>p[i][1]?j:i,0);
    const shift=x-ds[a][0],q=p.map(v=>add(v,[shift,0]));
    x=shift+ds[b][0];
    L=Math.min(L,x-rad,...q.map((v,i)=>v[0]+ds[i][0]));
    R=Math.max(R,x+rad,...q.map((v,i)=>v[0]+ds[i][0]));
    return {q,top:ds[a][1],bottom:ds[b][1],sign};
  });
  return {width:R-L+1,dx:.5-L,rad,strips};
}

// The strip alternates front and back. Each pair shares just one turn
// instead of reserving another full-length blank return layer.
function prepare(polys:Point[][],wall:number,side:number,theta:number){
  const {width,dx,rad,strips}=layout(polys,wall,side,theta);
  let height=0;
  const lines:Line[]=[],work:Point[][]=[];
  const blocks=strips.map(tile=>{
    const {q,top,bottom}=tile;
    const left=q.map(p=>add(p,[dx,0]));
    // A side ray exits through a long edge. Beyond the last ray the
    // supporting paper translates rigidly, ready for the next reversal.
    const slope=left.reduce((k,p,i)=>{
      const a=sub(p,left[(i+1)%left.length]);return Math.max(k,Math.abs(a[0]/a[1]));
    },1);
    if(!Number.isFinite(slope))throw Error('这条折线无法在纸带中封口。');
    const mid=(width+side)*(1+slope);
    const block=convex(left.map(([x,y])=>[x,y+mid]),wall,[width,2*mid]);
    let low=-rad+top,high=rad+bottom;
    const local=block.lines.map(({a,b,angle})=>{
      const [u,v]=sub(b,a);
      const t=b[0]<0?-a[0]/u:b[0]>width?(width-a[0])/u:1;
      const start:Point=[a[0],a[1]-mid],end:Point=[a[0]+t*u,a[1]-mid+t*v];
      low=Math.min(low,start[1],end[1]);high=Math.max(high,start[1],end[1]);
      return {a:start,b:end,angle};
    });
    low-=.83;high+=.63;
    return {local,left,low,high,top,bottom,sign:tile.sign};
  });
  for(let i=0;i+1<blocks.length;i++){
    const a=blocks[i],b=blocks[i+1];
    const length=Math.max(a.high-a.bottom,b.top-b.low);
    a.high=length+a.bottom;
    b.low=b.top-length;
  }
  for(const {local,left,low,high,sign} of blocks){
    if(lines.length)lines.push({a:[0,height],b:[width,height],angle:sign*180});
    const origin:Point=[0,height-low];
    work.push(left.map(v=>add(v,origin)));
    for(const line of local)lines.push({a:add(line.a,origin),b:add(line.b,origin),angle:line.angle*sign});
    height+=high-low;
  }
  const corners=rect(0,0,width,height);
  const all=corners.map((a,i):Line=>({a,b:corners[(i+1)%4],angle:0})).concat(lines);
  return {width,height,work,all};
}

export function decomposeInk(regions:GridRegions){return regions.flatMap(pieces);}

export function stripDrawing(ink:Point[][],size:number,rise:'low'|'high',heightRatio?:number){
  const polys=ink.map(p=>p.map(([x,y]):Point=>[(x+1)*pitch,(y+1)*pitch]));
  polys.sort((a,b)=>polygonArea(b)-polygonArea(a));
  const limit=Math.min(8,...polys.map(p=>support(p,offsets(p)))),side=(size+2)*pitch;
  if(!Number.isFinite(limit)||!(limit>EPS))throw Error('转角太尖，无法确定合法的凸起高度。');
  const high=Math.min(4,limit);
  const candidates=angles(polys);
  // Changing the orientation of the entire unfolded strip can avoid a
  // near-coincident crossing without moving a single target edge. Try
  // the most economical candidates first, never relax the closure check.
  const plans:{theta:number;area:number}[]=[];
  for(const a of candidates){
    if(a.gap<candidates[0].gap*.65)break;
    for(const theta of [a.theta,a.theta+Math.PI]){
      const sheet=prepare(polys,high,side,theta);
      plans.push({theta,area:sheet.width*sheet.height});
    }
  }
  plans.sort((a,b)=>a.area-b.area);
  let first:unknown;
  for(const {theta} of plans){
    try{return assemble(polys,high,limit,side,theta,rise,heightRatio);}
    catch(e){first??=e;}
  }
  throw first??Error('未找到可闭合的纸带方向。');
}

function assemble(polys:Point[][],high:number,limit:number,side:number,theta:number,
  rise:'low'|'high',heightRatio?:number){
  const ratio=(z:number)=>z/layout(polys,z,side,theta).width;
  let h=high*(rise==='high'?1:.5);
  const min=high/8;
  const ratioRange:[number,number]=[ratio(min),ratio(limit)];
  if(heightRatio!==undefined){
    if(!(heightRatio>=ratioRange[0]&&heightRatio<=ratioRange[1]))
      throw Object.assign(Error('当前分区不能达到该凸高。请切换快捷档或调整高度。'),{ratioRange});
    let lower=min,upper=limit;
    while(upper-lower>1e-11){
      h=(lower+upper)/2;
      if(ratio(h)<heightRatio)lower=h;else upper=h;
    }
  }
  const {width,height,work,all}=prepare(polys,h,side,theta);
  const doc:Doc={schemaVersion:2,name:'分区浮雕',paper:{width,height},segments:all.map(({a,b,angle},i)=>({
    a,b,angle,id:'panel-'+i,assignment:angle===0?'B':angle>0?'V':'M'}))};
  const base=closeLetterBase({doc,polys,work,h},{left:0,right:side,top:0,bottom:side});
  return {...base,wall:h,ratioRange,method:'分区折回 · '+polys.length+' 片'};
}
