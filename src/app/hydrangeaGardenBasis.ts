import {interpolateMaterialPoint,splitIntersections} from '../core/geometry';
import {defaultAngle,type Doc,type Point} from '../core/types';
import {joinChanges} from './hydrangeaJoinGeometry';

type Stroke=[number,number,number,number,'M'|'V'];

// 以纸心为原点、半边长为 8。只画一瓣，由正方形的八个对称变换补全。
const core:Stroke[]=[
  [2,-2,2,2,'V'],[2,2,4,0,'M'],[2,2,6,2,'V'],[4,0,4,2,'V'],
  [4,0,6,2,'M'],[4,2,4,4,'M'],[4,4,6,2,'M']
];
const petals:Stroke[]=[
  [4,2,4,4,'M'],[4,2,5,3,'V'],[4,2,6,2,'M'],[4,4,5,3,'V'],
  [4,4,6,4,'M'],[4,6,6,4,'V'],[5,3,6,2,'M'],[5,3,6,4,'V']
];
const lock:Stroke[]=[
  [5,1,7,1,'M'],[5,1,5,2,'V'],[5,2,5,3,'M'],[5,3,7,3,'V'],[7,2,7,3,'M'],[7,1,7,2,'V']
];
const rim:Stroke[]=[
  [6,2,8,0,'M'],[6,2,8,2,'V'],[6,2,8,4,'M'],[6,4,8,4,'V'],
  [6,4,7,3,'V'],[7,3,8,2,'M'],[6,4,8,6,'M']
];

function construct(rings:number):Doc {
  if(!Number.isInteger(rings)||rings<0||rings>10)throw RangeError('紫阳花圈数须为 0 到 10 的整数。');
  const name=rings===0?'留白格':rings===1?'紫阳花基本形 C':`递归紫阳花 · ${rings} 圈`;
  const doc:Doc={name,paper:{width:160,height:160},segments:[]};
  function line(a:Point,b:Point,assignment:'M'|'V'|'B'){
    doc.segments.push({id:'g'+doc.segments.length,a,b,assignment,angle:defaultAngle(assignment)});
  }
  const corners:Point[]=[[0,0],[0,160],[160,160],[160,0]];
  corners.forEach((a,i)=>line(a,corners[(i+1)%4],'B'));
  function draw(strokes:Stroke[],depth=0){
    const scale=10/2**Math.floor(depth/2);
    for(const [x,y,u,v,t] of strokes){
      for(const sx of [-1,1])for(const sy of [-1,1]){
        function point(a:number,b:number):Point {
          if(depth%2)[a,b]=[(a+b)/2,(a-b)/2];
          return [80+sx*a*scale,80+sy*b*scale];
        }
        const a=point(x,y),b=point(u,v);
        line(a,b,t);
        line([a[1],a[0]],[b[1],b[0]],t);
      }
    }
  }
  if(rings===0){
    const ports=[40,50,60,70,90,100,110,120],cuts=[0,...ports,160];
    const bridge=['V','V','M','M','M','M','V','V'] as const;
    ports.forEach((p,i)=>{
      const t=bridge[i],opposite=t==='M'?'V':'M';
      line([0,p],[160,p],t);
      for(let j=0;j<cuts.length-1;j++)line([p,cuts[j]],[p,cuts[j+1]],j%2?opposite:t);
    });
  }else{
    // 每次向内旋转 45°，半径乘 1/√2。两步等价于缩半，所有坐标保持二进制精确。
    // 增圈时用瓣带和下一层花芯替换旧芯，原位的部分折线会随之改变山谷。
    const depth=rings===1?1:rings-2;
    draw(core,depth);
    for(let i=0;i<depth;i++)draw(petals,i);
    // 基本形在 (5,1) 没有锁瓣，谷线直通，不留二度顶点。
    if(rings===1)draw([[4,0,6,2,'V'],[6,2,8,2,'M'],[6,4,8,4,'V']]);
    else{
      draw(rim);
      draw([[4,4,6,4,'V']],depth);
      for(let i=0;i<depth;i++)draw([[5,1,6,2,'V']],i);
      for(let i=0;i<=depth;i++)draw(lock,i);
    }
  }
  doc.segments=splitIntersections(doc,false,interpolateMaterialPoint).segments;
  return doc;
}

function creaseLength(cp:Doc){
  let length=0;
  for(const {a,b,assignment} of cp.segments)if(assignment==='M'||assignment==='V'){
    length+=Math.hypot(a[0]-b[0],a[1]-b[1]);
  }
  return length;
}

// 至多 11 份，只在模块内部复用。单元库全量匹配时，先按归一化折痕总长排除无关图。
const templates=new Map<number,{doc:Doc,length:number}>();
function template(rings:number){
  let entry=templates.get(rings);
  if(!entry){
    const doc=construct(rings);
    entry={doc,length:creaseLength(doc)};
    templates.set(rings,entry);
  }
  return entry;
}

/** 0 为承接八口的留白格，1 为四口基本形 C，2 至 10 为八口递归锁瓣。 */
export function gardenBasis(rings:number):Doc {
  return structuredClone(template(rings).doc);
}

/** 以实际纸边归一化。名称、画布、端点次序和同色分段均不决定单元身份。 */
export function isGardenBasis(cp:Doc,rings:number):boolean {
  try{
    let left=Infinity,top=Infinity,right=-Infinity;
    for(const s of cp.segments){
      if((s.assignment==='M'||s.assignment==='V')&&s.angle!==defaultAngle(s.assignment))return false;
      if(s.assignment==='B')for(const [x,y] of [s.a,s.b]){
        left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);
      }
    }
    if(!(right>left))return false;
    const scale=160/(right-left),expected=template(rings);
    // 粗筛允许每段两端各有微小误差。是否命中仍由完整纸边及山谷覆盖决定。
    const tolerance=4e-6*(cp.segments.length+expected.doc.segments.length);
    if(Math.abs(creaseLength(cp)*scale-expected.length)>tolerance)return false;
    const point=([x,y]:Point):Point=>[(x-left)*scale,(y-top)*scale];
    const segments=cp.segments.map(s=>({...s,a:point(s.a),b:point(s.b)}));
    return joinChanges({...cp,segments},expected.doc).length===0;
  }catch{
    return false;
  }
}
