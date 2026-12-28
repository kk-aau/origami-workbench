import {validateDoc,type Doc,type Point,type Segment} from '../core/types';
import {collinearOverlap,distance,epsilonFor} from '../core/geometry';
import {hasMaterialTopology} from '../core/materialTopology';
import {checkTransformPoint} from '../core/pointTransform';
import {overlappingSegmentPairs} from '../core/segmentPairs';
import {circleGeometry,type CircleObject} from './circleTools';
import type {DisplayLayers} from './displayLayers';
import {swapGeneratedLines} from './drawingSwap';
import {splitEditableSegmentsWithMap} from './planarize';

export type CPPlacement={
  at:Point;anchor:Point;scale:number;rotation:number;swap:boolean;
  boundary:'omit'|'auxiliary'|'keep';includeAuxiliary:boolean;
  // An already solved mapping can be translated without fitting its scale
  // again from the rounded difference of two large world coordinates.
  match?:{reference:Point;end:Point;basis?:{a:number;b:number}};
};
export interface PlacementSource {
  doc:Doc;
  center:Point;
  bounds:{minX:number;minY:number;maxX:number;maxY:number};
}

function checkDrawing(doc:Doc){
  if(doc.metadata?.curveDesign)throw Error('曲面设计不支持插入普通 CP，请使用直线折痕工程。');
  if(hasMaterialTopology(doc))throw Error('请使用完整材料复制与粘贴，以保留材料切口和纸面拓扑。');
  validateDoc(doc);
}

export function preparePlacementSource(input:Doc):PlacementSource {
  checkDrawing(input);
  const segments=input.segments.filter(s=>!s.localCPFrame).map<Segment>(({id,a,b,assignment,angle,displayColor})=>({
    id,a:[...a],b:[...b],assignment,angle,...(displayColor?{displayColor}:{})
  }));
  const circles=(input.objects??[]).filter((o):o is CircleObject=>o.kind==='circle')
    .map<CircleObject>(({id,color,center,radius})=>({kind:'circle',id,color,center:[...center],radius}));
  if(!segments.length&&!circles.length)throw Error('来源没有可插入的线段或辅助圆。');
  const doc:Doc={name:input.name,paper:{width:input.paper.width,height:input.paper.height},segments,
    ...(circles.length?{objects:circles}:{})};
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  function extend([x,y]:Point,r=0){
    minX=Math.min(minX,x-r);maxX=Math.max(maxX,x+r);
    minY=Math.min(minY,y-r);maxY=Math.max(maxY,y+r);
  }
  const boundary=segments.filter(s=>s.assignment==='B');
  for(const s of boundary.length?boundary:segments){extend(s.a);extend(s.b);}
  if(!boundary.length)for(const c of circles)extend(c.center,c.radius);
  return {doc,bounds:{minX,minY,maxX,maxY},center:[(minX+maxX)/2,(minY+maxY)/2]};
}

// Divide the destination vector by the source vector in the complex plane.
// This preserves orientation and avoids converting back through degrees.
function alignment(anchor:Point,reference:Point,at:Point,end:Point){
  for(const p of [anchor,reference,at,end])checkTransformPoint(p);
  const ux=reference[0]-anchor[0],uy=reference[1]-anchor[1],vx=end[0]-at[0],vy=end[1]-at[1];
  if(Math.hypot(ux,uy)<=1e-6)throw Error('原图的两个参考点重合或过近，请另选参考点。');
  if(Math.hypot(vx,vy)<=1e-6)throw Error('目标两点重合或过近，请将第二点移远。');
  const norm=ux*ux+uy*uy;
  return {a:(ux*vx+uy*vy)/norm,b:(ux*vy-uy*vx)/norm};
}

export function alignCPPlacement(pose:CPPlacement,reference:Point,at:Point,end:Point):CPPlacement {
  const {a,b}=alignment(pose.anchor,reference,at,end);
  return {...pose,anchor:[...pose.anchor],at:[...at],scale:Math.hypot(a,b),rotation:Math.atan2(b,a)*180/Math.PI,
    match:{reference:[...reference],end:[...end],basis:{a,b}}};
}

/** SVG and CP share a downward Y axis. Keep exact quarter turns exact. */
export function placementMatrix({at,anchor,scale,rotation,match}:CPPlacement):[number,number,number,number,number,number] {
  checkTransformPoint(anchor);checkTransformPoint(at);
  if(!Number.isFinite(scale)||scale<=0)throw Error('缩放比例必须为正的有限数值。');
  if(!Number.isFinite(rotation))throw Error('旋转角度必须为有限数值。');
  const deg=rotation%360,rad=deg*Math.PI/180;
  if(match){checkTransformPoint(match.reference);checkTransformPoint(match.end);}
  const {a,b}=match?match.basis??alignment(anchor,match.reference,at,match.end):{
    a:Math.abs(deg)%180===90?0:scale*Math.cos(rad),
    b:deg%180===0?0:scale*Math.sin(rad)
  };
  const tx=at[0]-a*anchor[0]+b*anchor[1],ty=at[1]-b*anchor[0]-a*anchor[1];
  if(!Number.isFinite(tx)||!Number.isFinite(ty))throw Error('缩放后的坐标超出范围。');
  return [a,b,b===0?0:-b,a,tx,ty];
}

export function placementGeometry(source:PlacementSource,pose:CPPlacement):{segments:Segment[];circles:CircleObject[]} {
  const [a,b,c,d]=placementMatrix(pose);
  // Evaluate relative to the pivot so the snapped anchor remains exact.
  function mapPoint(p:Point):Point {
    if(p[0]===pose.anchor[0]&&p[1]===pose.anchor[1])return [...pose.at];
    const match=pose.match;
    if(match&&p[0]===match.reference[0]&&p[1]===match.reference[1])return [...match.end];
    const x=p[0]-pose.anchor[0],y=p[1]-pose.anchor[1];
    const mapped:Point=[pose.at[0]+(a*x+c*y),pose.at[1]+(b*x+d*y)];
    checkTransformPoint(mapped);
    return mapped;
  }
  const segments:Segment[]=[],circles:CircleObject[]=[];
  for(const s of source.doc.segments){
    if(s.assignment==='B'&&pose.boundary==='omit')continue;
    const assignment=s.assignment==='B'&&pose.boundary==='auxiliary'?'A':s.assignment;
    if(s.assignment==='A'&&!pose.includeAuxiliary)continue;
    segments.push({...s,assignment,a:mapPoint(s.a),b:mapPoint(s.b)});
  }
  if(pose.includeAuxiliary)for(const o of source.doc.objects??[]){
    if(o.kind==='circle')circles.push({...o,...circleGeometry(mapPoint(o.center),o.radius*pose.scale)});
  }
  return {segments:swapGeneratedLines(segments,pose.swap),circles};
}

/** Split before discarding coverage. Interpolating t=1 to build a trimmed
 * copy can round the untouched endpoint, moving it off the snapped point. */
function appendSegments(base:Doc,segments:Segment[],hasCoverage:boolean,eps:number,checkReplacement:(old:Segment,added:Segment)=>void){
  if(!segments.length)return {doc:base,drawnIds:[],replaced:false};
  const reserved=new Set([...base.segments,...base.objects??[]].map(o=>o.id));
  let index=0;
  const additions=segments.map(s=>{
    let id:string;
    do{id='library-line:'+ ++index;}while(reserved.has(id)||id===s.id);
    return {...s,id};
  });
  const combined=[...base.segments,...additions];
  const result=splitEditableSegmentsWithMap({...base,segments:combined});
  const drawnIds=additions.flatMap(s=>result.descendants.get(s.id)??[]);
  // Two distinct intersections can snap to the same editor vertex. Their
  // shorter fragments may now coincide even if the input lines did not.
  if(!hasCoverage&&result.doc.segments===combined)return {doc:result.doc,drawnIds,replaced:false};
  // Decide the final incoming stroke for each interval before removing any
  // piece. A matching old line may coexist with another conflicting old line.
  const pieces=result.doc.segments,inserted=new Set(drawnIds),lastCover=new Map<number,number>();
  const matches=(a:Point,b:Point)=>distance(a,b)<=eps;
  for(const [i,j] of overlappingSegmentPairs(pieces,eps)){
    const first=pieces[i],last=pieces[j];
    if(!inserted.has(last.id))continue;
    if(!collinearOverlap(first,last,eps)&&!collinearOverlap(last,first,eps))continue;
    if(!(matches(first.a,last.a)&&matches(first.b,last.b)||matches(first.a,last.b)&&matches(first.b,last.a)))
      throw Error('重合区间未能精确分段，请调整位置。');
    lastCover.set(i,j);
  }
  const removed=new Set<string>();
  let replaced=false;
  for(const [i,j] of lastCover){
    const first=pieces[i],last=pieces[j];
    if(lastCover.has(j))throw Error('重合区间精度不足，请调整位置。');
    const same=first.assignment===last.assignment&&first.angle===last.angle;
    if(!same)checkReplacement(first,last);
    if(same&&!inserted.has(first.id))removed.add(last.id);
    else{
      removed.add(first.id);
      if(!inserted.has(first.id))replaced=true;
    }
  }
  return {doc:{...result.doc,segments:pieces.filter(s=>!removed.has(s.id))},drawnIds:drawnIds.filter(id=>!removed.has(id)),replaced};
}

export function applyCPPlacement(base:Doc,source:PlacementSource,pose:CPPlacement,
  {layers,overwrite}:{layers:DisplayLayers;overwrite:boolean}):{doc:Doc;segmentIds:Set<string>;circleIds:Set<string>} {
  checkDrawing(base);
  const {segments,circles}=placementGeometry(source,pose);
  if(!segments.length&&!circles.length)throw Error('当前选项没有可插入的内容，请检查纸边和辅助线设置。');
  if(!layers.main&&segments.some(s=>s.assignment!=='A'))throw Error('主线层已隐藏，请先显示主线。');
  if(!layers.auxiliary&&(circles.length||segments.some(s=>s.assignment==='A')))
    throw Error('辅助层已隐藏，请先显示辅助层或取消插入辅助对象。');

  const eps=epsilonFor(base);
  function checkReplacement(old:Segment,added:Segment){
    if(old.assignment==='B')throw Error('不能覆盖纸边，请调整插入位置或纸边设置。');
    if(!(old.assignment==='A'?layers.auxiliary:layers.main))throw Error('插入图样与隐藏线重合，请先显示该图层。');
    if(added.assignment==='A'&&old.assignment!=='A')throw Error('辅助线不能覆盖主线，请取消辅助线或调整位置。');
    if(!overwrite)throw Error('重合线段的类型或折角不同。如需替换，请勾选“覆盖重合折痕”。');
  }
  if(segments.some(s=>distance(s.a,s.b)<=eps))throw Error('变换结果含过短线段，请增大缩放比例或检查来源。');
  let hasCoverage=false;
  // Check new-vs-old and new-vs-new before the editor splits or replaces any line.
  const all=[...base.segments,...segments];
  for(const [i,j] of overlappingSegmentPairs(all,eps)){
    if(j<base.segments.length)continue;
    const old=all[i],added=all[j];
    if(!collinearOverlap(old,added,eps)&&!collinearOverlap(added,old,eps))continue;
    hasCoverage=true;
    if(old.assignment===added.assignment&&old.angle===added.angle)continue;
    checkReplacement(old,added);
  }
  const overlay=appendSegments(base,segments,hasCoverage,eps,checkReplacement);
  const segmentIds=new Set(overlay.drawnIds),circleIds=new Set<string>();
  const doc=overlay.doc;
  // An overwritten line still owns its identity in the previous history frame.
  const used=new Set([...doc.segments,...doc.objects??[],...source.doc.objects??[]].map(o=>o.id));
  if(circles.length)for(const s of base.segments)used.add(s.id);
  const objects=[...doc.objects??[]];
  let n=0;
  for(const circle of circles){
    if(objects.some(o=>o.kind==='circle'&&distance(o.center,circle.center)<=eps&&Math.abs(o.radius-circle.radius)<=eps))continue;
    let id:string;
    do{id='library-circle:'+ ++n;}while(used.has(id));
    used.add(id);circleIds.add(id);
    objects.push({...circle,id});
  }
  if(!segmentIds.size&&!circleIds.size&&!overlay.replaced)throw Error('插入内容已存在，请调整位置或变换参数。');
  const result=circleIds.size?{...doc,objects}:doc;
  validateDoc(result);
  return {doc:result,segmentIds,circleIds};
}
