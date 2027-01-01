import type {NumberOrigamiModel} from './numberOrigamiPaper';
import type {Point} from '../core/types';
import {checkNet,joinNumberNet,turnNumberNet,type NumberNet} from './numberObliqueNet';
import type {TurnPoint} from './numberObliqueRadical';

// A local fan edits the material graph, before assigning any mountain or
// valley. Its indices refer to the ordinary model of this digit and side.
// New vertices carry (x,y) and their folded positions (u,v) in Q(sqrt(2)).
export type NumberFan=[cut:number[],pins:TurnPoint[],add:[number,number][]];
type Grid={version:2;vertices:Point[];centers:Point[]};
type Oblique=NumberNet&{version:3};

export function fanBase(model:NumberOrigamiModel):NumberNet{
  const {divisions:side,doc}=model;
  const record=doc.metadata?.numberOrigami as Grid|Oblique;
  checkNet(record&&(record.version===2||record.version===3));
  if(record.version===3){
    checkNet(!record.turns&&record.side===side);
    return {side,points:record.points,edges:record.edges};
  }
  const points:NumberNet['points']=[],map=new Map<string,number>();
  const point=([a,b]:Point)=>{
    const x=a*side/doc.paper.width,y=b*side/doc.paper.width,key=[x,y].join();
    const prev=map.get(key);
    if(prev!==undefined)return prev;
    const center=Number.isInteger(x)&&Number.isInteger(y)?0:.5;
    const i=x-center,j=y-center;
    checkNet(Number.isInteger(i)&&Number.isInteger(j));
    const [u,v]=center?record.centers[i+side*j]:record.vertices[i+(side+1)*j];
    map.set(key,points.length);
    return points.push([x,y,u+center,v+center])-1;
  };
  const edges:NumberNet['edges']=doc.segments.map(s=>[point(s.a),point(s.b)]);
  return joinNumberNet({side,points,edges});
}

export function applyNumberFan(model:NumberOrigamiModel,[cut,pins,add]:NumberFan){
  return applyFanToNet(fanBase(model),[cut,pins,add]);
}

export function applyFanToNet(base:NumberNet,[cut,pins,add]:NumberFan){
  const skip=new Set(cut);
  checkNet(skip.size===cut.length&&cut.every(i=>Number.isInteger(i)&&base.edges[i]));
  const points=base.points.map(p=>p.map(v=>[2*v,0]) as TurnPoint);
  // turnNumberNet retains the exact coefficient tuples in the returned
  // document. Editing that document must never mutate the shared recipe.
  points.push(...structuredClone(pins));
  const edges=base.edges.filter((_,i)=>!skip.has(i)).concat(add);
  checkNet(edges.every(([a,b])=>a!==b&&points[a]&&points[b]));
  // The old apex may have lost its last edge. joinNumberNet removes
  // isolated grid points and coalesces runs before the full net check.
  return turnNumberNet({side:base.side,points,edges});
}
