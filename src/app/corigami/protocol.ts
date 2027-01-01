import type {Point} from '../../core/types';

/** Screen-space X / Y, +Z towards the viewer. The metric branch length is
 * measured in BP grid units and is independent of the projected drawing. */
export interface CoNode {id:number; name:string; x:number; y:number; z:number}
export interface CoEdge {n1:number; n2:number; length:number; width:number}
export interface CoTree {nodes:CoNode[];edges:CoEdge[];root:number|null;nextId:number}
export const stickId=(a:number,b:number)=>'s'+Math.min(a,b)+'_'+Math.max(a,b);
export const edgeKey=({n1,n2}:CoEdge)=>stickId(n1,n2);
export type CoStrategy='auto'|'pack'|'stack';
/** Sparse, user-supplied overrides only. No sentinel strings or implicit
 * defaults cross the document / worker boundary. */
export type CoOptions=Record<string,boolean|number|string>;
export type CoTool='pose'|'bend'|'narrow'|'crimp'|'curve'|'pleat'|'reverse';
export interface CoOperation {
  id:string; kind:CoTool; target:string; at:number; angle:number; enabled:boolean;
}
export interface CoRegion {
  kind:'flap'|'river'|'reserved'; sticks:string[];
  /** Top-left origin, measured in grid units. */
  rects:[number,number,number,number][];
}
export type CoVec3=[number,number,number];
/** Vertex pair in the unshaped mesh and its signed elevation in grid units. */
export type CoContour=[number,number,number];
export interface CoMesh {
  /** Unit square with Y downwards. xyz is the folded frame, +Y up. */
  xy:Point[]; xyz:CoVec3[];
  edges:[number,number][]; angles:number[]; assignments:('M'|'V'|'F'|'B'|'U')[];
  faces:number[][]; faceRegions:(number|null)[]; regions:CoRegion[]; grid:number;
  baseAngles?:number[]; shaping?:boolean[];
}
export interface CoSelection {
  node?:number; stick?:string; region?:number; face?:number; edge?:number;
}
export const emptyCoTree=():CoTree=>({nodes:[],edges:[],root:null,nextId:0});
/** Integer grid coordinates in the same upper-left system as CoRegion.rects.
 * A move records its original position to guard against a changed packing. */
export interface CoMove {
  first:string; second:string; axis:'x'|'y'; position:number; delta:number;
}
export interface CoSeam extends Omit<CoMove,'delta'> {
  start:number; end:number; min:number; max:number;
}
export interface CoInput {
  tree:CoTree; strategy:CoStrategy; operations:CoOperation[]; resume?:string;moves?:CoMove[];
  options?:CoOptions;
}
export interface CoRawResult {
  contours?:CoContour[];
  base:Record<string,unknown>; shaped?:Record<string,unknown>|null;
  strategy:'pack'|'stack'; global:boolean|null; warnings:string[]; state?:string;
  seams?:CoSeam[];
}
export type CoRequest={id:number;type:'run';input:CoInput};
export type CoReply={id:number;type:'progress';stage:string;detail?:string}|
  {id:number;type:'result';result:CoRawResult}|{id:number;type:'error';stage?:string;message:string};
export interface CoSolution {
  contours?:CoContour[];
  /** Source keys must match current source and operation history respectively. */
  sourceKey:string;operationKey:string;base:CoMesh;shaped?:CoMesh;
  strategy:'pack'|'stack'|'import';global:boolean|null;warnings:string[];state?:string;
  seams?:CoSeam[];moves?:CoMove[];
}
export interface CoLine {a:Point;b:Point;angle:number;border:boolean}
export interface CoManual {source:'base'|'shaped';lines:CoLine[];mesh?:CoMesh;issue?:string}
export interface CoDocument {
  version:1;tree:CoTree;paperWidth:number;strategy:CoStrategy;
  options?:CoOptions;
  operations:CoOperation[];solution?:CoSolution;manual?:CoManual;
}
export type CoStage='base'|'shaped'|'manual';
export const stageLabel=(stage:CoStage,imported=false)=>stage==='base'?(imported?'导入姿态':'基形'):stage==='manual'?'手改稿':'整形';
export function optionPairs(options:CoOptions|undefined,shaping:boolean){
  return options?Object.keys(options).filter(k=>k.startsWith('shaping.')===shaping).sort()
    .map(k=>[k,options[k]] as const):[];
}
export function sourceKey(tree:CoTree,strategy:CoStrategy,options?:CoOptions){
  const params=optionPairs(options,false);
  const key=[1,strategy,tree.root,tree.nodes.map(n=>[n.id,n.x,n.y,n.z]),tree.edges.map(e=>[e.n1,e.n2,e.length,e.width])];
  return JSON.stringify(params.length?[...key,params]:key);
}
export function operationKey(operations:CoOperation[],options?:CoOptions){
  const actions=operations.filter(o=>o.enabled).map(o=>[o.kind,o.target,o.at,o.angle]);
  const pose=actions.some(row=>row[0]==='pose');
  const shaping=actions.length?optionPairs(options,true).filter(([key])=>
    pose||key==='shaping.cp_tolerance'||key==='shaping.timeout_seconds'):[];
  return JSON.stringify(shaping.length?{actions,shaping}:actions);
}
export function currentSolution(d:CoDocument){
  return d.solution?.sourceKey===sourceKey(d.tree,d.strategy,d.options)?d.solution:undefined;
}
export function currentShape(d:CoDocument){
  const s=currentSolution(d);
  return s?.operationKey===operationKey(d.operations,d.options)?s.shaped:undefined;
}
export function stageMesh(d:CoDocument,stage:CoStage){
  if(stage==='manual')return d.manual?.mesh;
  if(stage==='shaped')return currentShape(d);
  return currentSolution(d)?.base;
}
export const preferredStage=(d:CoDocument):CoStage=>d.manual?'manual':currentShape(d)?'shaped':'base';

// A native project round-trip may reorder object keys. Ordered vertices,
// edges, face identities and stick chains still have to match exactly.
export function sameIndexedMesh(a:CoMesh,b:CoMesh){
  if(a===b)return true;
  if(a.grid!==b.grid||a.regions.length!==b.regions.length)return false;
  const same=(a:unknown,b:unknown):boolean=>a===b||Array.isArray(a)&&Array.isArray(b)&&
    a.length===b.length&&a.every((v,i)=>same(v,b[i]));
  return same(a.xy,b.xy)&&same(a.xyz,b.xyz)&&same(a.edges,b.edges)&&same(a.faces,b.faces)&&
    same(a.angles,b.angles)&&same(a.assignments,b.assignments)&&same(a.faceRegions,b.faceRegions)&&
    same(a.baseAngles,b.baseAngles)&&same(a.shaping,b.shaping)&&a.regions.every((r,i)=>{
      const q=b.regions[i];
      return r.kind===q.kind&&same(r.sticks,q.sticks)&&same(r.rects,q.rects);
    });
}

