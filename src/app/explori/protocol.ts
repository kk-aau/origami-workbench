import type {Doc} from '../../core/types';

export type Symmetry22='diag'|'book'|'none';
export type Branch22=[number,number,number];
export interface Node22 {id:number;x:number;y:number}
/** Exact nominal length before projecting to the canvas. Absent for freehand edges. */
export interface Edge22 {u:number;v:number;sourceLength?:number}
export interface Sketch22 {nodes:Node22[];edges:Edge22[];nextId:number}
export type Point22=[number,number];
export type Line22=[number,number,number,number];
/** Normalized square. X right, Y down. 0 is an unassigned hinge, 1 a border.
 * Keep a flat reference separate from an unassigned fold. */
export type Crease22=[0|1|2|3|4,number,number,number,number];
export interface Candidate22 {
  id:string;n:number;symmetry:Symmetry22;tree:Branch22[];
  cp:Crease22[];tiles:Line22[];
}
export interface Query22 {
  groups:string[];limit:number;pool:number;
}
export const group22=(n:number,symmetry:Symmetry22)=>n+'-'+symmetry;
export interface Design22 {
  format:'origami-explori';version:1;tree:Sketch22;paperWidth:number;query:Query22;
  choice?:Candidate22;
  /** Authored or checked mountain/valley copy. No stored validation verdict. */
  assigned?:Crease22[];
}
export const symmetryLabels:Record<Symmetry22,string>={diag:'对角',book:'中轴',none:'无对称约束'};
export interface Result22 {
  candidate:Candidate22;distance:number;score:number;
  quality:'excellent'|'good'|'fair'|'weak'|'poor';
}
export interface Material22 {
  doc:Doc;source:'original'|'assigned'|'reassigned';
  geometry:'ready'|'invalid';layers:'solved'|'no-solution'|'unknown';
  message:string;maxDepth?:number;cells?:number;
  polygons?:Point22[][];changed:number[];
  /** Top and bottom regions in the original frame. Flip the bottom view only at render time. */
  visible?:Record<'front'|'back',{d:string;face:number;front:boolean}[]>;
}

