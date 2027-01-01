import type {Doc,Point} from '../core/types';
import {add,sub,dot,det,mul,rect,clip,strips,unfold,type Line,type Region} from './reliefLetterPattern/geometry';
import {placeStrokes,type SpacingFold} from './reliefLetterPattern/convex';
import {orthogonal} from './reliefLetterPattern/orthogonal';
import {diagonal} from './reliefLetterPattern/diagonal';

const design={width:286,height:710,offset:70,extra:298};

// 轮廓顺序保持原稿。展开顺序由上方三点和两条横画的避让关系另行确定。
function upperStrokes(){
  const strokes:{outline:Point[];dy:number}[]=[
    {outline:[[2,2.75],[2.75,2.25],[3.5,3.5],[2.75,4]],dy:-2},
    {outline:rect(5.1,8.25,9,7.5+Math.SQRT2),dy:1},
    {outline:[[5.25,5.5],[6.25,5.5],[5.5,6.5],[4.5,6.5]],dy:0},
    {outline:[[9,1.75],[9.75,2.25],[8.5,3.75],[7.75,3.25]],dy:-2},
    {outline:[[5,2.5],[5.75,2],[6.5,3.25],[5.75,3.75]],dy:-2},
    {outline:[[1.25,1.25],[10.25,.25],[10.75,1.25],[1.75,2.25]],dy:-2},
    {outline:rect(1.15,6.5,10.85,7.5),dy:1},
  ];
  return strokes;
}

// 冖和相邻笔画共用折线。已折平的褶带只留一份，其余接缝累加两侧折角。
function join(lines:Line[],incoming:Line[]){
  const changes=new Map<Line,number>(),remaining:Line[]=[];
  for(const line of incoming){
    let shared=false;
    for(const old of lines){
      const d=sub(old.b,old.a),n=dot(d,d);
      const p=sub(line.a,old.a),q=sub(line.b,old.a);
      if(Math.abs(det(d,p))>1e-6||Math.abs(det(d,q))>1e-6)continue;
      const a=dot(d,p)/n,b=dot(d,q)/n,lo=Math.min(a,b),hi=Math.max(a,b);
      if(hi<1e-8||lo>1-1e-8)continue;
      shared=true;
      if(Math.abs(old.angle)===180)continue;
      if(Math.abs(lo)>1e-6||Math.abs(hi-1)>1e-6)throw Error('笔画接缝未对齐。');
      changes.set(old,old.angle+line.angle);
    }
    if(!shared)remaining.push(line);
  }
  for(const [line,angle] of changes)line.angle=angle;
  lines.push(...remaining);
}

export const letterRatioRange:[number,number]=[.95/design.width,5/design.width];

function heightPlan(rise:'low'|'high',ratio?:number){
  const h=ratio===undefined?(rise==='low'?2:4):ratio*design.width;
  if(ratio!==undefined&&(!Number.isFinite(ratio)||ratio<letterRatioRange[0]||ratio>letterRatioRange[1]))
    throw Object.assign(Error('该轮廓下凸高超出范围，请调低或切换快捷档。'),{ratioRange:letterRatioRange});
  // 先让左点避开中点的外褶。低凸高时两点的展开间隔不足，再收一次避开中撇。
  const shallow=h<1.7;
  const spacing:SpacingFold[]=[{after:3,stroke:0,delta:h<1.36?[-4.5,-4.86]:[-2,-1.8],ratio:shallow ? .49 : .51}];
  if(h<1.36)spacing.push({after:2,stroke:0,delta:[-4,-4],ratio:.49});
  return {h,spacing,shallow};
}

export function letterPattern(rise:'low'|'high',heightRatio?:number):{
  doc:Doc;polys:Point[][];work:Point[][];h:number;
}{
  const {width,height,offset}=design,{h,spacing,shallow}=heightPlan(rise,heightRatio);
  const project=([x,y]:Point):Point=>[x*12+offset,y*12+offset];
  const strokes=upperStrokes(),polys=strokes.map(s=>s.outline.map(project));
  const lower=diagonal(h,design);
  const work=[0,3,2,4,5,6].map(i=>polys[i].map(p=>add(p,[0,h*strokes[i].dy])));
  // 「又」短横在斜向和纵向折回带之间，展开时还要通过冖的四条收纸带。
  work.push(polys[1].map(p=>add(add(p,lower.barShift),[2*h,h])));
  // 让右下的交叉和左上的点同时留在原纸内。只在裁纸时旋转全图，
  // 笔画、底板及侧壁的尺寸保持不变。延长折线的工作范围覆盖旋转前的四角。
  const steps=placeStrokes(work,h,[400,850],spacing);
  // 浅浮雕的窄折带改用较小的倾角和左侧留量，避开纸边附近的极短交线。
  const theta=shallow ? .023 : .027;
  const right:Point=[Math.cos(theta),-Math.sin(theta)],down:Point=[Math.sin(theta),Math.cos(theta)];
  const start:Point=[shallow?2:0,8];
  const lift=(p:Point):Point=>[dot(sub(p,start),right),dot(sub(p,start),down)];
  const sheet:Region={limits:[[start,right],[start,down],
    [add(start,right,width),mul(right,-1)],[add(start,down,height),mul(down,-1)]],lift,sign:1};
  function expand(lines:Line[],from=steps.length){
    for(let i=from-1;i>=0;i--)lines=unfold(lines,steps[i].regions);
    const result:Line[]=[];
    for(const line of lines){
      const q=clip(line,sheet);
      if(q&&Math.hypot(...sub(q.a,q.b))>=1e-7)result.push(q);
    }
    return result;
  }

  const corners=rect(0,0,width,height);
  const lines:Line[]=corners.map((a,i)=>({a,b:corners[(i+1)%4],angle:0}));
  // Keep the construction precision until the shared planar splitting pass.
  steps.forEach((step,i)=>{
    for(const {a,b,angle} of expand(step.lines,i))lines.push({a,b,angle});
  });

  // 冖在半格坐标中展开，留出两侧共四条收纸带，随后把下部折痕也穿过它们。
  const crown=orthogonal(Array.from({length:4},(_,i)=>Array.from({length:24},(_,j)=>
    Number(i<2||j<2||j>=22))),6,h);
  const origin:Point=[offset-6-2*h,offset+4.5*12-6-2*h];
  join(lines,expand(crown.lines.map(({a,b,angle})=>({a:add(origin,a),b:add(origin,b),angle}))));
  for(const poly of [rect(0,4.5,12,5.5),rect(0,5.5,1,6.5),rect(11,5.5,12,6.5)])polys.push(poly.map(project));

  const regions=strips(crown.x.map(({position,direction})=>({position:position+offset-6,direction})),h)
    .map(({lo,hi,at,sign}):Region=>({
      limits:[[[lo,0],[1,0]],[[hi,0],[-1,0]]],sign,lift:([x,y])=>[at(x)-2*h,y+h],
    }));
  join(lines,expand(unfold(lower.lines,regions)));
  polys.push(...lower.polys);
  const doc:Doc={
    schemaVersion:2,name:'浮雕字 · 爱',paper:{width,height},
    segments:lines.map(({a,b,angle},i)=>({id:'letter-'+i,a,b,angle,assignment:angle===0?'B':angle<0?'M':'V'})),
  };
  return {doc,polys,work:work.map(poly=>poly.map(lift)),h};
}
