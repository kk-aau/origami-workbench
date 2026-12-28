import type {Doc,Point} from '../core/types';
import {distance} from '../core/geometry';
import {checkTransformPoint} from '../core/pointTransform';
import {getPaperBounds} from './paper';
import {placementMatrix,type CPPlacement,type PlacementSource} from './cpPlacement';
import type {StageNode} from './cpStageBoundary';

export type StageView={x:number;y:number;w:number;h:number};
export type StageHandle='move'|'rotate'|'nw'|'ne'|'se'|'sw';
export type StagePointer={
  raw:Point;units:number;touch:boolean;shift:boolean;alt:boolean;middle?:boolean;
  snap:(p:Point)=>Point;
};
export const corners=['nw','ne','se','sw'] as const;
const minus=(p:Point,q:Point):Point=>[p[0]-q[0],p[1]-q[1]];
const plus=(p:Point,q:Point):Point=>[p[0]+q[0],p[1]+q[1]];
const times=(p:Point,k:number):Point=>[p[0]*k,p[1]*k];
const dot=(a:Point,b:Point)=>a[0]*b[0]+a[1]*b[1];
const cross=(a:Point,b:Point)=>a[0]*b[1]-a[1]*b[0];

export function stagePoint(pose:CPPlacement,p:Point):Point{
  if(pose.match&&p[0]===pose.match.reference[0]&&p[1]===pose.match.reference[1])return pose.match.end;
  const [a,b]=placementMatrix(pose),[x,y]=minus(p,pose.anchor);
  return plus(pose.at,[a*x-b*y,b*x+a*y]);
}
export function unstagePoint(pose:CPPlacement,p:Point):Point{
  const [a,b]=placementMatrix(pose),[x,y]=minus(p,pose.at),den=a*a+b*b;
  return plus(pose.anchor,[(a*x+b*y)/den,(-b*x+a*y)/den]);
}
export function moveStage(pose:CPPlacement,at:Point):CPPlacement{
  checkTransformPoint(at);
  const match=pose.match&&{...pose.match,end:plus(pose.match.end,minus(at,pose.at))};
  if(match)checkTransformPoint(match.end);
  return {...pose,at,match};
}
/** Change the pivot while leaving the staged drawing in place. */
export function pivotStage(pose:CPPlacement,anchor:Point):CPPlacement{
  return {...pose,at:stagePoint(pose,anchor),anchor,match:undefined};
}
export function changeStage(pose:CPPlacement,patch:Partial<CPPlacement>):CPPlacement{
  const next={...pose,...patch};
  // A confirmed two-point fit locks the exact pair only until an independent
  // scale or angle adjustment. Moving and changing ink retain that pair.
  if(patch.scale!==undefined||patch.rotation!==undefined)delete next.match;
  placementMatrix(next);
  return next;
}

export function stageSize({bounds}:PlacementSource,scale=1){
  const width=(bounds.maxX-bounds.minX)*scale,height=(bounds.maxY-bounds.minY)*scale;
  return {width,height,side:Math.max(width,height)};
}

/** Seed just once per selection. Later zooming/panning must never resize the CP. */
export function fitStage(doc:Doc,source:PlacementSource,pose:CPPlacement,view:StageView):CPPlacement{
  const paper=getPaperBounds(doc);
  let x=Math.max(view.x,paper.x),y=Math.max(view.y,paper.y);
  let w=Math.min(view.x+view.w,paper.x+paper.width)-x,h=Math.min(view.y+view.h,paper.y+paper.height)-y;
  if(w<view.w*.1||h<view.h*.1)({x,y,w,h}=view);
  const {width,height}=stageSize(source);
  const [a,b]=placementMatrix({...pose,match:undefined,scale:1});
  const ratio=Math.max((Math.abs(a)*width+Math.abs(b)*height)/w,(Math.abs(b)*width+Math.abs(a)*height)/h);
  const scale=ratio>.62 ? .52/ratio : ratio>0&&ratio<.12 ? .24/ratio : 1;
  const next={...pose,scale,match:undefined,at:[0,0] as Point};
  // Even when A is a corner, put the whole model in view.
  next.at=minus([x+w/2,y+h/2],stagePoint(next,source.center));
  return next;
}

export function stageFrame(source:PlacementSource,pose:CPPlacement,units:number){
  const center=stagePoint(pose,source.center);
  const [a,b]=placementMatrix(pose);
  const {width,height}=stageSize(source,pose.scale);
  const u:Point=[a/pose.scale,b/pose.scale],v:Point=[-u[1],u[0]];
  // Give a one-line selection and very small parts distinct, hittable handles.
  const hw=Math.max(width/2,18*units),hh=Math.max(height/2,18*units);
  const point=(x:number,y:number)=>plus(center,plus(times(u,x),times(v,y)));
  const handles={nw:point(-hw,-hh),ne:point(hw,-hh),se:point(hw,hh),sw:point(-hw,hh),
    rotate:point(0,-hh-32*units)};
  const actual={nw:point(-width/2,-height/2),ne:point(width/2,-height/2),
    se:point(width/2,height/2),sw:point(-width/2,height/2)};
  return {center,hw,hh,handles,actual,top:point(0,-height/2),u,v};
}
export function stageHit(source:PlacementSource,pose:CPPlacement,p:Point,units:number,touch=false):StageHandle|'outside'{
  const f=stageFrame(source,pose,units),radius=(touch?18:11)*units;
  if(distance(p,f.handles.rotate)<=radius)return 'rotate';
  for(const corner of corners)if(distance(p,f.handles[corner])<=radius)return corner;
  const q=minus(p,f.center);
  return Math.abs(dot(q,f.u))<=f.hw+radius&&Math.abs(dot(q,f.v))<=f.hh+radius?'move':'outside';
}

/** Hit the nearest point in model space. The four padded handles are also
 * usable at low zoom, but the underlying model coordinates never change. */
export function stageNodeAt(nodes:StageNode[],source:PlacementSource,pose:CPPlacement,p:Point,units:number,touch=false){
  const local=unstagePoint(pose,p);
  const {handles}=stageFrame(source,pose,units);
  let best:StageNode|undefined,limit=(touch?18:10)*units;
  const {minX,maxX,minY,maxY}=source.bounds;
  const scanned=local[0]>=minX-limit/pose.scale&&local[0]<=maxX+limit/pose.scale&&
    local[1]>=minY-limit/pose.scale&&local[1]<=maxY+limit/pose.scale&&
    Math.min(Math.abs(local[0]-minX),Math.abs(local[0]-maxX),Math.abs(local[1]-minY),Math.abs(local[1]-maxY))*pose.scale<=limit;
  for(let i=0;i<(scanned?nodes.length:4);i++){
    const node=nodes[i];if(!node)break;
    const real=distance(local,node.point)*pose.scale;
    const d=i<4?Math.min(distance(p,handles[corners[i]]),real):real;
    if(d<limit){best=node;limit=d;}
  }
  return best;
}

export interface StageDrag {
  start:CPPlacement;press:Point;kind:StageHandle|'outside'|'translate-node'|'edge'|'pinned';pivot:Point;
  handle:Point;offset:Point;units:number;
  node?:StageNode;moved?:boolean;
}
export function beginStageDrag(source:PlacementSource,pose:CPPlacement,e:StagePointer,node?:StageNode,fixed?:StageNode):StageDrag{
  const hit=stageHit(source,pose,e.raw,e.units,e.touch);
  const kind=node?corners.find(c=>c===node.id)??'edge':hit;
  const f=stageFrame(source,pose,e.units);
  let handle=kind==='move'||kind==='outside'||kind==='edge'?pose.at:f.handles[kind];
  let pivot=pose.at;
  if(node&&e.middle){
    return {start:pose,kind:'translate-node',node,handle:stagePoint(pose,node.point),pivot,press:e.raw,offset:[0,0],units:e.units};
  }
  if(fixed&&(node&&distance(fixed.point,node.point)<1e-8||kind==='move'||kind==='outside'))
    return {start:pose,kind:'pinned',node,handle,pivot,press:e.raw,offset:[0,0],units:e.units};
  if(kind==='edge'&&node){
    handle=stagePoint(pose,node.point);
    if(!fixed&&(e.alt||distance(pivot,handle)<1e-8))
      pivot=stagePoint(pose,minus(times(source.center,2),node.point));
  }else if(kind!=='move'&&kind!=='outside'&&kind!=='rotate'){
    const {minX,minY,maxX,maxY}=source.bounds;
    const right=kind.endsWith('e'),bottom=kind.startsWith('s');
    handle=stagePoint(pose,[right?maxX:minX,bottom?maxY:minY]);
    if(!fixed&&(e.alt||distance(pivot,handle)<1e-8))
      pivot=stagePoint(pose,[right?minX:maxX,bottom?minY:maxY]);
  }
  const offset=kind==='outside'||kind==='move'&&distance(e.raw,pose.at)<(e.touch?15:9)*e.units?[0,0] as Point:minus(handle,e.raw);
  return {start:pose,kind,node,handle,pivot,press:e.raw,offset,units:e.units};
}

export function dragStage(d:StageDrag,e:StagePointer):{pose:CPPlacement;target?:Point}{
  const {kind,start,pivot,handle}=d;
  const pointer=plus(e.raw,d.offset);
  if(kind==='pinned')return {pose:start};
  if(kind==='translate-node'&&d.node){
    const target=e.snap(pointer),pose=moveStage(start,plus(start.at,minus(target,handle)));
    if(distance(start.anchor,d.node.point)===0)pose.at=target;
    else{
      const [a,b]=placementMatrix(start);
      pose.match={reference:d.node.point,end:target,basis:{a,b}};
    }
    return {pose,target};
  }
  if(kind==='move'||kind==='outside'){
    const at=e.snap(pointer);
    return {pose:moveStage(start,at),target:at};
  }
  const v=minus(handle,pivot),den=dot(v,v);
  if(!den)return {pose:start};
  if(kind==='rotate'){
    const p=minus(pointer,pivot);
    if(Math.hypot(...p)<3*d.units)return {pose:start};
    let rotation=start.rotation+Math.atan2(cross(v,p),dot(v,p))*180/Math.PI;
    const quarter=Math.round(rotation/90)*90;
    if(e.shift)rotation=Math.round(rotation/15)*15;
    else if(Math.abs(rotation-quarter)<=1.5)rotation=quarter;
    return {pose:changeStage(start,{rotation:rotation%360})};
  }
  // Proportional resize has one degree of freedom. An off-ray snap must
  // never report an exact match or unexpectedly turn the model.
  const snapped=e.snap(pointer),sv=minus(snapped,pivot);
  const exact=dot(v,sv)>0&&Math.abs(cross(v,sv))<=1e-8*Math.sqrt(den);
  const factor=dot(v,exact?sv:minus(pointer,pivot))/den;
  if(factor<=0||factor*Math.sqrt(den)<Math.min(2*d.units,Math.sqrt(den)*.05))return {pose:start};
  const at=plus(pivot,times(minus(start.at,pivot),factor));
  const pose=changeStage(start,{scale:start.scale*factor,at});
  return {pose,target:exact?snapped:undefined};
}
