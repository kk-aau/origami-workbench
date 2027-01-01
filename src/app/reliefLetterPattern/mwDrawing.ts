import type {Point,Doc} from '../../core/types';
import {notch} from './notchDrawing';
import {bevelDrawing} from './bevelDrawing';
import {closeLetterBase} from '../reliefLetterBase';
import type {GridRegions} from '../hanziGridShape';
import {clip,box,add,sub,rect,type Line} from './geometry';
import {latinGlyph} from '../reliefAlphabet';
import {insertFlatBand as insert} from './flatBand';
const eps=1e-7;
const offset=(p:Point)=>(q:Point)=>add(p,q);
const transpose=(lines:Line[]):Line[]=>lines.map(({a:[x,y],b:[u,v],angle})=>({a:[y,x],b:[v,u],angle}));

const side=168;
const mm=([x,y]:Point):Point=>[12*(1+x),12*(1+y)];
const turn=(w:number,h:number)=>([x,y]:Point):Point=>[w-x,h-y];
const contour=latinGlyph('M')[0][0];
const upper=contour.slice(0,7).concat(contour.slice(-1));
const tongue=contour.slice(7,-1);

// 只匹配这两个具体轮廓，允许改变起点和绕向。编辑过的字稿继续走通用构造。
function matches(path:Point[],target:Point[]){
  const n=path.length;
  if(n!==target.length)return false;
  const first=target.findIndex(([x,y])=>path[0][0]===x&&path[0][1]===y);
  return first>=0&&[1,-1].some(d=>path.every(([x,y],i)=>{
    const [u,v]=target[(first+d*i+n)%n];
    return x===u&&y===v;
  }));
}
function inner(doc:Doc,move:(p:Point)=>Point=p=>p){
  return doc.segments.filter(s=>s.assignment!=='B').map(({a,b,angle}):Line=>({a:move(a),b:move(b),angle:angle!}));
}

// 上槽向两侧外扩时，每侧平移 t = h tan(θ/2)。两道半宽 t/2 的纵褶
// 穿过中央下笔。反向的两条开槽同时在上片预留四道纵褶和两道横褶。
function pattern(h:number,reverse:boolean){
  const margin=5*h+.5;
  const t=h*3.5/(Math.hypot(2,3.5)+2);
  const raw=notch(upper.map(mm),h,side,margin,true),w=raw.doc.paper.width;
  const xs=[3.5,4,8,8.5].map((x,i)=>margin+12*(1+x)+(i<2?-t:t));
  const ys=[6,6.5].map(y=>margin+12*(1+y)+h);
  const width=w+4*h,height=w+2*h;
  let top=transpose(inner(raw.doc));
  xs.forEach((x,i)=>top=insert(top,w,w+i*h,x+i*h,i%2?1:-1,h));
  top=transpose(top);
  ys.forEach((y,i)=>top=insert(top,width,w+i*h,y+i*h,-1,h));

  // 下片先展开两条侧槽和中笔的两道斜切，然后把上槽的两对平褶
  // 加回到相同位置。底部出纸线沿纵向直达纸边。
  const frame:Point[]=[[1.5,1],[10.5,1],[10.5,11],...tongue,[1.5,11]];
  const ref=bevelDrawing([[frame]],12,'low',h/(side+6*h));
  let bottom=transpose(inner(ref.doc,offset([margin-h-t,margin])));
  for(const [i,pos] of [5.5,6.5].entries()){
    bottom=insert(bottom,height,width-(2-i)*t,margin+12*(1+pos)+2*h-t+i*t,i?-1:1,t);
  }
  bottom=transpose(bottom);
  for(const s of bottom)for(const p of [s.a,s.b]){
    if(Math.abs(p[1]-margin-ref.doc.paper.height)<eps)p[1]=height;
  }

  // 矩形接合线放在半宽反折翼外，接合线本身不切纸、不另起墙。
  const rim=rect(0,0,width,height),lines:Line[]=rim.map((a,i)=>({a,b:rim[(i+1)%4],angle:0}));
  function put(list:Line[],x:number,y:number,u:number,v:number){
    const limits=box(x,y,u,v);
    for(const s of list){
      const p=clip(s,{limits,lift:q=>q,sign:1});
      if(p&&Math.hypot(...sub(p.a,p.b))>eps)lines.push(p);
    }
  }
  const l=xs[0]-.625*h,r=width-l,up=ys[0]-.625*h;
  put(top,0,0,width,up);put(top,0,up,l,height);put(top,r,up,width,height);put(bottom,l,up,r,height);
  const rotate=reverse?turn(width,height):(p:Point)=>p;
  const doc:Doc={schemaVersion:2,name:reverse?'W':'M',paper:{width,height},segments:lines.map(({a,b,angle},i)=>({
    a:rotate(a),b:rotate(b),angle,id:'mw'+i,assignment:angle===0?'B':angle>0?'V':'M',
  }))};
  const work=raw.work.map(p=>p.map(([x,y])=>rotate([
    x+h*xs.filter(v=>v<x).length,y+h*ys.filter(v=>v<y).length,
  ])));
  const polys=reverse?raw.polys.map(p=>p.map(turn(side,side))):raw.polys;
  return {doc,polys,work,h};
}

export function mwDrawing(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  if(size!==12||regions.length!==1||regions[0].length!==1)return;
  const path=regions[0][0],reverse=matches(path,latinGlyph('W')[0][0]);
  if(!reverse&&!matches(path,contour))return;
  const ratio=(h:number)=>h/(side+1+14*h);
  const ratioRange:[number,number]=[ratio(.5),ratio(5)];
  if(heightRatio!==undefined&&!(heightRatio>=ratioRange[0]&&heightRatio<=ratioRange[1]))
    throw Object.assign(Error('当前笔画间距无法容纳该凸高。'),{ratioRange});
  const wall=heightRatio===undefined?(rise==='high'?4:2):(side+1)*heightRatio/(1-14*heightRatio);
  const closed=closeLetterBase(pattern(wall,reverse),{left:0,right:side,top:0,bottom:side});
  const outline=[latinGlyph(reverse?'W':'M')[0][0].map(mm)];
  return {...closed,outline,wall,ratioRange,method:'双侧槽与中央斜笔折回'};
}
