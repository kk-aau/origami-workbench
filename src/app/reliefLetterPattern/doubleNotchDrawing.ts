import type {Doc,Point} from '../../core/types';
import type {GridRegions} from '../hanziGridShape';
import {reconstruct} from '../reliefVerification';
import {bevelCorner} from './bevelDrawing';
import {insertFlatBand} from './flatBand';
import {orthogonal} from './orthogonal';
import {add,sub,det,dot,clip,box,rect,cross,dot3,sub3,type Line,type Vec3} from './geometry';

const eps=1e-7;
const mm=(v:number)=>(v+1)*12;
const rotate=([x,y]:Point,side:number):Point=>[side-y,x];

// 两处相对的槽口在中心连成同一条斜笔。按外框、两根直笔、槽底和
// 斜边确定尺寸。允许顶点轮换、反向与整图旋转，不从文字内容猜字形。
function identify(regions:GridRegions,size:number){
  if(regions.length!==1||regions[0].length!==1)return;
  const ring=regions[0][0];
  if(!ring.every(p=>p.every(v=>v>=0&&v<=size)))return;
  const poly=ring.filter((p,i)=>{
    const a=sub(p,ring[(i+ring.length-1)%ring.length]),b=sub(ring[(i+1)%ring.length],p);
    return Math.abs(det(a,b))>1e-10||dot(a,b)<=0;
  });
  if(poly.length!==18)return;
  for(const turn of [false,true])for(const dir of [1,-1])for(let k=0;k<18;k++){
    const local=poly.map((_,i):Point=>{
      const [x,y]=poly[(k+dir*i+18)%18];
      return turn?[y,size-x]:[x,y];
    });
    const [[outer,t],[l],[,u],[start],[right],,,,[end]]=local;
    const a=size-right,c=right-start,d=size-local[5][1];
    const gap=Math.min(l-outer,a-l,start-a,c,u-t,d-u,size/2-d,u+c-d,size-d-u-c);
    if(!(gap>eps&&end===size-outer))continue;
    const half:Point[]=[[outer,t],[l,t],[l,u],[start,u],[right,u+c],
      [right,size-d],[size-l,size-d],[size-l,t],[end,t]];
    const shape=half.concat(half.map(([x,y]):Point=>[size-x,size-y]));
    if(!local.every((p,i)=>Math.hypot(...sub(p,shape[i]))<1e-10))continue;
    const side=mm(size+1);
    const project=(p:Point,width:number)=>turn?rotate(p,width):p;
    const outline=[shape.map(([x,y])=>project([mm(x),mm(y)],side))];
    return {side,project,outline,outer,t,l,u,a,c,d,gap:12*gap};
  }
}

type Slot=NonNullable<ReturnType<typeof identify>>;
function cut(lines:Line[],x:number,y:number,u:number,v:number){
  const limits=box(x,y,u,v);
  const out:Line[]=[];
  for(const l of lines){
    const p=clip(l,{limits,lift:q=>q,sign:1});
    if(p&&Math.hypot(...sub(p.a,p.b))>eps)out.push(p);
  }
  return out;
}
const shift=(lines:Line[],x:number)=>lines.map(({a,b,angle})=>({a:add(a,[x,0]),b:add(b,[x,0]),angle}));

function pattern({side,project,outer,t,l,u,a,c,d,gap}:Slot,size:number,h:number){
  const square=(i:number)=>side+i*h;
  const mirror=(v:number)=>size-v;
  const bounds=(v:number[])=>[0,...v.map(mm),side];
  const sym=(x:number,y:number)=>bounds([x,y,mirror(y),mirror(x)]);
  // 中央一整片屋面削去对角的两个三角。先展开斜壁再穿入两条空褶，
  // 横褶在斜壁的反向纸层上反号，不把斜墙截成台阶。
  let center=orthogonal([[1]],{x:bounds([a,mirror(a)]),y:bounds([u,mirror(u)])},h).lines;
  center=bevelCorner(center,h,[mm(mirror(a))+h,mm(u)+h],{o:[mirror(a),u],sx:-1,sy:1,cut:c*12});
  center=bevelCorner(center,h,[mm(a)+h,mm(mirror(u))+h],{o:[a,mirror(u)],sx:1,sy:-1,cut:c*12});
  center=insertFlatBand(center,square(2),square(2),mm(d)+h,-1,h);
  center=insertFlatBand(center,square(2),square(3),mm(mirror(d))+2*h,1,h);
  center=shift(center,h);

  // 只取两处凹角各自的反折翼。其余区域使用贯通的斜墙。
  // 截线在平移区内，接合处没有重叠竖墙或新增纸边。
  const turns=orthogonal([[1,1,0],[0,1,0],[0,1,1]],{x:sym(outer,a),y:sym(u,d)},h).lines;
  const x=mm(a)+2*h+gap*.45,y=mm(d)+2*h+gap*.45,w=square(4);
  let middle=[
    ...cut(turns,0,0,x,y),...cut(turns,w-x,w-y,w,w),
    ...cut(center,x,0,w,y),...cut(center,0,y,w,w-y),...cut(center,0,w-y,w-x,w),
  ];
  middle=insertFlatBand(middle,w,w,mm(t),1,h);
  middle=insertFlatBand(middle,w,square(5),mm(mirror(t))+5*h,-1,h);

  // 两臂从斜笔同一张纸上向外续折。每边两道空褶与槽底的折带逐条对齐。
  let arm=orthogonal([[1,0],[1,1],[1,0]],{
    x:bounds([outer,l,size/2]),y:bounds([t,u,d,mirror(t)]),
  },h).lines;
  arm=insertFlatBand(arm,square(3),w,mm(size-u-c)+3*h,-1,h);
  arm=insertFlatBand(arm,square(3),square(5),mm(mirror(d))+3*h,1,h);
  const boundary=mm((l+a)/2)+2*h,width=square(6);
  const left=cut(arm,0,0,boundary,width);
  const flip=([x,y]:Point):Point=>[width-x,width-y];
  const rim=rect(0,0,width,width);
  const lines=[
    ...rim.map((a,i)=>({a,b:rim[(i+1)%4],angle:0})),
    ...cut(shift(middle,h),boundary,0,width-boundary,width),
    ...left,...left.map(({a,b,angle})=>({a:flip(a),b:flip(b),angle})),
  ];
  const doc:Doc={schemaVersion:2,name:'双槽斜笔',paper:{width,height:width},
    segments:lines.map(({a,b,angle},i)=>({
      id:'diagonal-'+i,a:project(a,width),b:project(b,width),angle,
      assignment:angle===0?'B':angle>0?'V':'M',
    }))};
  return doc;
}

export function doubleNotchDrawing(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  const slot=identify(regions,size);
  if(!slot)return;
  const {side,outline}=slot,limit=Math.min(6,.75*slot.gap),high=Math.min(4,limit);
  const ratio=(h:number)=>h/(side+6*h);
  const ratioRange:[number,number]=[ratio(high/8),ratio(limit)];
  if(heightRatio!==undefined&&!(heightRatio>=ratioRange[0]&&heightRatio<=ratioRange[1]))
    throw Object.assign(Error('双槽斜笔放不下该凸高，请降低高度或加宽槽口。'),{ratioRange});
  const wall=heightRatio===undefined?(rise==='high'?high:high/2):side*heightRatio/(1-6*heightRatio);
  const doc=pattern(slot,size,wall),g=reconstruct(doc),o=g.corner(0,0);
  const unit=(p:Vec3):Vec3=>{
    const v=sub3(p,o);
    if(Math.abs(Math.hypot(...v)-side)>eps)throw Error('双槽斜笔底板边长不符。');
    return [v[0]/side,v[1]/side,v[2]/side];
  };
  const u=unit(g.corner(doc.paper.width,0)),v=unit(g.corner(0,doc.paper.height)),n=cross(u,v);
  if(g.maxError>=eps||Math.abs(dot3(u,v))*side>=eps)throw Error('双槽斜笔底板无法闭合。');
  const vertices=g.coords.map((p):Vec3=>{
    const d=sub3(p,o);
    return [dot3(d,u),dot3(d,v),dot3(d,n)];
  });
  return {doc,g,vertices,outline,wall,ratioRange,footprint:{width:side,height:side},method:'双槽斜笔收褶'};
}
