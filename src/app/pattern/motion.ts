import type {FlatFoldResult} from '../../core/types';
import type {TessGraph,TessParams,TessResult,XY} from '../tessellation';
import type {PatternDocument} from './model';
import type {Evaluation} from './evaluate';
import {compileDesign} from './fieldCommands';
import {evaluateScalar} from './expressions';
import {radialMotion} from './radialMotion';
import {gridMotion} from './gridMotion';
import {localMotion} from './localMotion';
import {foldMotion} from './foldMotion';

type Custom=Extract<TessParams,{family:'custom'}>;
export type MotionBasis={result:TessResult;params:Custom;flat?:FlatFoldResult};
/** Only a display mesh. Deliberately has no Doc, adoption flags or solved status. */
export interface MotionFrame {
  graph:TessGraph;
  cp:XY[];
  folded?:XY[];
  reference?:FlatFoldResult;
  state:'live'|'hold';
  note?:string;
  target:TessParams;
}

/** A fold-only gesture doesn't need another sketch solve, index remap or
 * request. A changed constraint, variable, vertex or source invalidates this
 * shortcut. The committed input always goes back through compilePattern. */
export function motionInput(base:PatternDocument,draft:PatternDocument,solved:Evaluation){
  const {params,mesh}=solved;
  if(!mesh||params?.family!=='custom'||params.customOutput!=='field'||!params.design||
    draft.fold.method!==base.fold.method||draft.fold===base.fold||
    draft.fold.paper!==base.fold.paper||draft.source!==base.source||
    draft.points!==base.points||draft.edges!==base.edges||draft.faces!==base.faces||
    draft.circles!==base.circles||draft.constraints!==base.constraints||draft.variables!==base.variables||
    draft.array!==base.array||draft.spiral!==base.spiral||draft.detachedSpiral!==base.detachedSpiral)return;
  try{
    const values=compileDesign(draft,mesh,value=>evaluateScalar(value,solved.values));
    if(values.design.kind!==params.design.kind)return;
    // A constrained patch needs the real least-squares solve.
    if(values.design.kind==='local'&&(values.design.edges.length||values.design.faces.length))return;
    return {...params,...values};
  }catch{return;}
}

function sameNetwork(a:Custom,b:Custom){
  return a.customOutput==='field'&&b.customOutput==='field'&&a.design?.kind===b.design?.kind&&
    !a.paper&&!b.paper&&a.faces.length===b.faces.length&&a.vertices.length===b.vertices.length&&
    (a.vertices===b.vertices||a.vertices.every(([x,y],i)=>x===b.vertices[i][0]&&y===b.vertices[i][1]))&&
    (a.faces===b.faces||a.faces.every((f,i)=>f.length===b.faces[i].length&&f.every((v,j)=>v===b.faces[i][j])));
}

export function motionFrame(basis:MotionBasis,target:TessParams):MotionFrame|undefined{
  const {result,params,flat}=basis;
  if(target.family!=='custom'||!target.design||!sameNetwork(params,target))return;
  const graph=result.fold as TessGraph;
  const update=target.design.kind==='radial'?radialMotion:target.design.kind==='grid'?gridMotion:localMotion;
  const points=update(result,params,target);
  const folded=points&&foldMotion(result,points);
  if(points&&folded)return {graph,cp:points,folded,reference:flat,state:'live',target};
  // A topology-compatible fallback is labelled explicitly. It cannot be
  // inspected, saved as the new CP, or passed back into the solver.
  const note=!points&&target.design.kind==='radial'&&params.design?.handed===target.design.handed?
    '中心未闭合 · 试着加大转角或减小缩放':undefined;
  return {graph,cp:graph.vertices_coords,folded:flat?.geometry.vertices??foldMotion(result,graph.vertices_coords),
    reference:flat,state:'hold',target,note};
}
