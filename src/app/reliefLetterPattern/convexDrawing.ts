import type {Doc,Point} from '../../core/types';
import {pointOnSegment,polygonArea} from '../../core/geometry';
import type {GridRegions} from '../hanziGridShape';
import {reconstruct} from '../reliefVerification';
import {orientLetter} from '../reliefLetterBase';
import {convex,separator} from './convex';
import {EPS,add,box,clip,det,dot,mul,rect,sub,unfold,type Line,type Region} from './geometry';

const pitch=12;
type Step=ReturnType<typeof convex>;
interface Piece {id:number;poly:Point[]}
interface Plan {steps:Step[];first:Piece}

function fail(message:string,point:Point):never{
  throw Object.assign(new Error(message),{point:[...point]});
}

function contour(rings:GridRegions[number],size:number){
  const ring=rings[0];
  if(!ring||ring.length<3)fail('请先画出闭合的笔画。',ring?.[0]??[0,0]);
  if(rings.length>1)fail('带孔笔画需要单独安排内侧壁。',rings[1][0]??ring[0]);
  const points=ring.filter((p,i)=>{
    if(!p.every(x=>Number.isFinite(x)&&x>=0&&x<=size))fail('笔画超出网格。',p.every(Number.isFinite)?p:[0,0]);
    const a=sub(p,ring[(i+ring.length-1)%ring.length]),b=sub(ring[(i+1)%ring.length],p);
    const turn=det(a,b);
    if(turn<0||(!turn&&dot(a,b)<=0))fail('此处的转角不属于顺时针凸轮廓。',p);
    return turn>0;
  });
  if(points.length<3)fail('笔画没有围出面积。',ring[0]);
  return points;
}

// 相邻两角沿这条边各占 h·tan(转角/2)/2，留出中间的连续侧壁。
function wallLimit(poly:Point[]){
  const edges=poly.map((p,i)=>sub(poly[(i+1)%poly.length],p));
  const turns=edges.map((b,i)=>{
    const a=edges[(i+edges.length-1)%edges.length];
    return det(a,b)/(Math.hypot(...a)*Math.hypot(...b)+dot(a,b));
  });
  const height=edges.reduce((limit,e,i)=>Math.min(limit,
    1.6*pitch*Math.hypot(...e)/(turns[i]+turns[(i+1)%edges.length])),Infinity);
  // 角平分线上的最大平移量，极尖角还需避免伸出原纸。
  return {height,reach:Math.hypot(1,Math.max(...turns))};
}

// 若整片刚好跨过相邻外褶，先尝试沿分离轴插入一对反褶。
// 两组顶点间方向的两个极值限定了可分离方向。加上每个平移区
// 的半平面约束后，可行位移仍为凸集。比较各边垂足及两边交点，
// 取最短位移。在界线内让出 0.05 mm，避免生成零宽的折回带。
function spacing(poly:Point[],rest:Point[],regions:Region[],available:number){
  const ref=sub(rest[0],poly[0]);
  const unit=(p:Point)=>mul(p,1/Math.hypot(...p));
  let lo=0,hi=0,lower=ref,upper=ref;
  for(const p of poly)for(const q of rest){
    const d=sub(q,p),angle=Math.atan2(det(ref,d),dot(ref,d));
    if(angle<lo){lo=angle;lower=d;}
    if(angle>hi){hi=angle;upper=d;}
  }
  if(hi-lo>=Math.PI-EPS||!Math.hypot(...ref))return;
  let best=available,delta:Point|undefined;
  for(const region of regions){
    if(!region.shift)continue;
    const limits=region.limits.map(([o,d])=>{
      const n=unit(d);
      return {n,b:dot(o,n)-Math.min(...rest.map(p=>dot(p,n)))+.05};
    });
    limits.push({n:unit(lower),b:.05},{n:unit(upper),b:.05});
    const consider=(d:Point)=>{
      const length=Math.hypot(...d);
      if(length>=best||!limits.every(({n,b})=>dot(n,d)>=b-EPS))return;
      best=length;delta=mul(d,-1);
    };
    for(const [i,{n,b}] of limits.entries()){
      consider(mul(n,b));
      for(let j=0;j<i;j++){
        const {n:m,b:c}=limits[j],k=det(n,m);
        if(Math.abs(k)>EPS)consider([(b*m[1]-c*n[1])/k,(c*n[0]-b*m[0])/k]);
      }
    }
  }
  return delta;
}

// 从最后一笔往前放。若某个顶面不能整片平移，排除这个后缀，
// 不必列出所有剩余笔序再逐一展开。先找无需额外平褶的组合。
function arrange(ink:Point[][],wall:number,side:number,reserve:number){
  const pending=ink.map((poly,id)=>({poly,id})).sort((a,b)=>polygonArea(b.poly)-polygonArea(a.poly));
  const failed=new Set<string>();
  let blocked=pending[0].id;
  function solve(pieces:Piece[],available:number):Plan|undefined{
    const key=available+';'+pieces.map(({id,poly})=>[id,...poly[0]].join()).join('|');
    if(failed.has(key))return;
    const options=pieces.map(piece=>({piece,step:convex(piece.poly,wall,[side,side])}));
    for(const gap of available>0?[false,true]:[false])for(const {piece,step} of options){
      if(pieces.length===1)return {steps:[step],first:piece};
      const rest=pieces.filter(q=>q!==piece),prior:Piece[]=[];
      let candidate=step,fold:Step|undefined,used=0;
      if(gap){
        const points=rest.flatMap(p=>p.poly);
        const delta=spacing(piece.poly,points,step.regions,available);
        if(!delta)continue;
        const work=[piece.poly,points];
        used=Math.hypot(...delta);
        fold=separator(work,1,0,delta,4*side,.5,true);
        candidate=convex(work[0],wall,[side,side]);
      }
      for(const other of rest){
        const target=candidate.regions.find(r=>r.shift&&other.poly.every(p=>
          r.limits.every(([o,n])=>dot(sub(p,o),n)>=-EPS)));
        if(!target){blocked=other.id;break;}
        prior.push({id:other.id,poly:other.poly.map(target.lift)});
      }
      if(prior.length!==rest.length)continue;
      const plan=solve(prior,available-used);
      if(plan){
        plan.steps.push(candidate);
        if(fold)plan.steps.push(fold);
        return plan;
      }
    }
    failed.add(key);
  }
  let plan=solve(pending,0);
  if(!plan){failed.clear();plan=solve(pending,reserve);}
  return {plan,blocked};
}

function boundary(left:number,top:number,right:number,bottom:number){
  const pts=rect(left,top,right,bottom);
  return pts.map((a,i):Line=>({a,b:pts[(i+1)%4],angle:0}));
}

// 只展开底板四边就能确定原纸尺寸。调高时先解 wall/width，
// 最后才展开内部折线并重建折角。原纸宽度随凸高和笔序改变。
function measure(plan:Plan,wall:number,side:number){
  let rim=boundary(side,side,2*side,2*side);
  for(let i=plan.steps.length-1;i>=0;i--)rim=unfold(rim,plan.steps[i].regions);
  let l=side,t=side,r=2*side,b=2*side;
  for(const line of rim)for(const [x,y] of [line.a,line.b]){
    l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);
  }
  const margin=.25;
  const origin:Point=[l-margin,t-margin],width=r-l+2*margin,height=b-t+2*margin;
  return {plan,wall,origin,width,height,right:r+margin,bottom:b+margin,ratio:wall/width};
}

type Layout=ReturnType<typeof measure>;

function fitHeight(target:number,low:Layout,high:Layout,at:(wall:number)=>Layout|undefined){
  // 同一组纸边交点内，展开宽度对 h 为仿射函数。用两端的残差
  // 线性插值；跨越收褶区或更换笔序时用二分保证区间持续收缩。
  let bisect=false;
  while(high.wall>low.wall){
    const a=low.wall-target*low.width,b=high.wall-target*high.width;
    if(Math.abs(a)<=1e-9)return low;
    if(Math.abs(b)<=1e-9)return high;
    const span=high.wall-low.wall;
    const h=low.wall+span*(bisect ? .5 : -a/(b-a));
    if(!(h>low.wall&&h<high.wall))break;
    const m=at(h);
    if(!m)break;
    if(Math.abs(m.wall-target*m.width)<=1e-9)return m;
    if((m.ratio<target)===(a<0))low=m;
    else high=m;
    bisect=high.wall-low.wall>span*.75;
  }
}

function sheet(layout:Layout,ink:Point[][],side:number){
  const {plan,wall,origin,width,height,right,bottom}=layout;
  const space:Region={limits:box(0,0,3*side,3*side),lift:p=>p,sign:1};
  let creases:Line[]=[];
  // 先收左右余纸，横褶经过左右翻面区时反号。四周均展开到同一张 CP。
  for(const q of [side,2*side]){
    creases.push({a:[q,0],b:[q,3*side],angle:-180});
    for(let i=0;i<3;i++)creases.push({a:[side*i,q],b:[side*(i+1),q],angle:i===1?-180:180});
  }
  for(let i=plan.steps.length-1;i>=0;i--){
    const {lines,regions}=plan.steps[i];
    // 后续折线沿着已有的平褶行进时，两侧反射副本重合。
    // 只保留此前那道折痕，避免对同一段纸重复赋予相反的折角。
    const changes=new Map<Line,number>();
    const lifted=unfold(creases,regions).filter(s=>{
      const bounded=clip(s,space);
      if(!bounded)return false;
      const old=lines.find(t=>pointOnSegment(bounded.a,t,EPS)&&pointOnSegment(bounded.b,t,EPS));
      if(!old)return true;
      if(Math.abs(old.angle)===180)return false;
      if(!pointOnSegment(old.a,s,EPS)||!pointOnSegment(old.b,s,EPS))throw Error('两笔只能共用一段侧壁，请错开端点。');
      changes.set(old,old.angle+s.angle);
      return false;
    });
    creases=lines.map(s=>changes.has(s)?{...s,angle:changes.get(s)!}:s).concat(lifted);
  }
  const local=(p:Point)=>sub(p,origin);
  const material:Region={limits:box(...origin,right,bottom),lift:local,sign:1};
  const lines=boundary(0,0,width,height);
  for(const line of creases){
    const q=clip(line,material);
    if(q&&Math.hypot(...sub(q.b,q.a))>1e-7)lines.push(q);
  }
  const doc:Doc={schemaVersion:2,name:'格子自绘浮雕',paper:{width,height},
    segments:lines.map(({a,b,angle},i)=>({a,b,angle,id:'stroke-'+i,assignment:angle===0?'B':angle<0?'M':'V'}))};
  const left=side-origin[0],top=side-origin[1];
  const anchor=plan.first.id;
  const polys=[ink[anchor].map(local)];
  const g=reconstruct(doc),raw=orientLetter(g,{polys,h:wall,work:[plan.first.poly.map(local)]});
  if(!(g.maxError<1e-7))throw Error('斜笔折角在纸面交接处没有闭合。');
  const vertices=raw.map(([x,y,z]):[number,number,number]=>[x-left,y-top,z]);
  if(vertices.some(([x,y,z])=>x< -1e-7||x>side+1e-7||y< -1e-7||y>side+1e-7||z< -1e-7||z>wall+1e-7))
    throw Error('斜笔或底纸超出预期范围。');
  const outline=ink.map(r=>r.map(p=>sub(p,[side,side])));
  return {g,vertices,doc,outline,footprint:{width:side,height:side},wall,method:ink.length===1?'凸多边形封口':'多笔逆序收褶'};
}

export function convexDrawing(regions:GridRegions,size:number,rise:'low'|'high',heightRatio?:number){
  if(!Number.isInteger(size)||size<12||size>16)fail('网格边长应为 12 至 16 格。',[0,0]);
  if(!regions.length)fail('请先画出闭合的笔画。',[0,0]);
  const contours=regions.map(p=>contour(p,size));
  const side=(size+2)*pitch;
  const ink=contours.map(r=>r.map(p=>add([side+pitch,side+pitch],mul(p,pitch))));
  const limits=contours.map(wallLimit);
  const extent=limits.reduce((sum,l)=>sum+l.reach,0);
  // 给各层可能的最大平移及辅助分离褶预留纸面。两档使用相同字稿。
  const maxWall=Math.min(...limits.map(l=>l.height),.85*side/extent);
  const high=Math.min(4,maxWall);
  const wall=rise==='high'?high:high/2;
  if(!(wall>0))fail('笔画的尖角没有留出侧壁宽度。',contours[0][0]);
  let point=contours[0][0];
  try{
    if(heightRatio!==undefined&&(!Number.isFinite(heightRatio)||heightRatio<=0))
      fail('凸高与原纸宽度的比例必须是正数。',point);
    const at=(height:number)=>{
      const {plan,blocked}=arrange(ink,height,3*side,side-extent*height-1);
      if(plan)return measure(plan,height,side);
      point=contours[blocked][0];
    };
    // 两个预设都作为求解锚点。更换笔序时纸宽可能跳变，同一稿件
    // 从任一档切换到手动模式都使用同一组区间。
    const low=at(high/2),tall=at(high);
    let layout=rise==='high'?tall:low;
    if(!layout&&heightRatio===undefined)
      fail('这笔横跨相邻笔画的收褶区，请错开端点或调整间距。',point);
    // 宽分离褶与极低侧壁相交时，狭长面片会放大重建误差。
    let lower=at(Math.min(.05,high/16));
    if(lower&&lower.plan.steps.length>ink.length&&lower.width>1.25*side)
      lower=at(high/4);
    const upper=maxWall>high?(at(maxWall)??at((maxWall+high)/2)):undefined;
    const anchors=[lower,low,tall,upper].filter((x):x is Layout=>!!x);
    if(!anchors.length)fail('当前笔画间距不足，无法安排收褶。',point);
    const ratios=anchors.map(a=>a.ratio);
    const ratioRange:[number,number]=[Math.min(...ratios),Math.max(...ratios)];
    if(heightRatio!==undefined){
      if(heightRatio<ratioRange[0]-1e-12||heightRatio>ratioRange[1]+1e-12)
        fail('凸高超出当前笔画的可调范围，请检查短边和尖角。',point);
      layout=anchors.find(a=>Math.abs(a.ratio-heightRatio)<=1e-12);
      for(let i=1;!layout&&i<anchors.length;i++){
        const a=anchors[i-1],b=anchors[i];
        if((a.ratio-heightRatio)*(b.ratio-heightRatio)<0)
          layout=fitHeight(heightRatio,a,b,at);
      }
    }
    if(!layout)fail('此凸高下笔画的收褶位置无法对齐，请稍微调整高度。',point);
    return {...sheet(layout,ink,side),ratioRange};
  }catch(e){
    if(e instanceof Error&&'point' in e)throw e;
    fail(e instanceof Error?e.message:'未能闭合笔画折痕。',point);
  }
}
