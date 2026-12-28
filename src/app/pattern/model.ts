import type {TessPaperSpec} from '../tessellationParameters';
import type {DesignRules} from './fieldTypes';

export type XY=[number,number];
export type Scalar=number|string;
export interface Variable {name:string;value:Scalar;min?:number;max?:number}
export interface Vertex {id:string;x:Scalar;y:Scalar;locked?:boolean}
export interface Edge {id:string;a:string;b:string;kind:'segment'|'line'}
export interface Circle {id:string;center:string;through:string}
export interface Face {id:string;points:string[]}
export const arity={coincident:2,distance:2,horizontal:2,vertical:2,collinear:3,cocircular:4,equalLength:4,parallel:4,perpendicular:4,equalAngle:6,symmetric:4,angle:3} as const;
export type Relation=keyof typeof arity;
export interface Constraint {id:string;kind:Relation;points:string[];value?:Scalar}
export interface Sketch {points:Vertex[];edges:Edge[];circles:Circle[];faces:Face[];constraints:Constraint[]}
export interface ArraySpec {kind:'single'|'grid'|'radial'|'spiral';columns:Scalar;rows:Scalar;ux:Scalar;uy:Scalar;vx:Scalar;vy:Scalar;cx:Scalar;cy:Scalar;count:Scalar;turn:Scalar;scale:Scalar;mirror:boolean}
export interface SpiralSpec {arms:Scalar;shift:Scalar;layers:Scalar;turn:Scalar;align:boolean;subdivide:boolean}
export interface TileSettings {width:Scalar;tilt:Scalar;offset:Scalar;assignment:'M'|'V'|'auto'}
export type Method='uniform'|'local'|'weave'|'tile'|'dual'|'flagstone'|'woven'|'pleat'|'tiling';
export interface FoldSpec {
 method:Method;angle:Scalar;scale:Scalar;width:Scalar;
 overrides:Record<string,TileSettings>;paper?:TessPaperSpec;
 design?:DesignRules;
 /** Only inactive fields with a meaning distinct from the active one. */
 remembered?:Record<string,Scalar>;
 seamOrder?:'rows'|'columns';
}
export interface PatternDocument extends Sketch {
 format:'zhezhi-pattern';version:1;name:string;source:'sketch'|'spiral';
 variables:Variable[];array:ArraySpec;spiral:SpiralSpec;fold:FoldSpec;
 /** Numeric provenance of the original disk, independent of editable points. */
 detachedSpiral?:Pick<import('./spiral').SpiralSource,'arms'|'shift'|'layers'|'turn'|'subdivide'>;
 layout:Record<string,XY>;
}
export interface Mesh {vertices:XY[];vertexIds?:string[];faces:number[][];faceIds:string[];sourceIds:string[]}
export type Values=Record<string,number>;
export type Resolve=(value:Scalar)=>number;
export function blankPattern():PatternDocument{
 return {format:'zhezhi-pattern',version:1,name:'未命名镶嵌',source:'sketch',
  points:[],edges:[],circles:[],faces:[],constraints:[],variables:[],layout:{},
  array:{kind:'single',columns:2,rows:2,ux:1,uy:0,vx:0,vy:1,cx:0,cy:0,count:6,turn:60,scale:1,mirror:false},
  spiral:{arms:6,shift:0,layers:3,turn:30,align:false,subdivide:false},
  fold:{method:'uniform',angle:36,scale:.3,width:.2,overrides:{}}};
}
export const idFor=(prefix:string)=>prefix+'-'+crypto.randomUUID();
export type Tool='select'|'point'|'segment'|'line'|'circle'|'face'|'pan'|'vectorU'|'vectorV';
export type Selection=string[];
export interface EditorProps {
 doc:PatternDocument;commit:(next:PatternDocument)=>void;
 selection:Selection;select:(ids:Selection)=>void;
 tool:Tool;setTool:(tool:Tool)=>void;notice:(message:string)=>void;
 coords:Record<string,XY>;values:Values;mesh?:Mesh;
}
