import type {Mesh,PatternDocument,Scalar,Values} from './model';

/** Drafts retain author identities. Indices are created only for a solved mesh. */
export interface DesignRules {
  faces: Record<string,{angle?:Scalar;scale?:Scalar}>;
  edges: Array<{a:string;b:string;width:Scalar}>;
  bands: Array<{a:string;b:string;width:Scalar}>;
  over:'horizontal'|'vertical';
  anchor?:string;
  handed:1|-1;
}

export interface FieldWire {
  kind:'local'|'grid'|'radial';
  width:number;
  faces:Array<{face:number;angle?:number;scale?:number}>;
  edges:Array<{a:number;b:number;width:number}>;
  over:DesignRules['over'];
  anchor?:number;
  handed:1|-1;
}
export type FieldOrigin=['face',number]|['edge',number,number]|['vertex',number]|['cap'];
export interface FieldInfo {
  kind:FieldWire['kind'];
  origins:FieldOrigin[];
  root:number;
  actualFaces?:Array<{angle:number;scale:number}|null>;
  actualEdges?:Array<{a:number;b:number;width:number}>;
  crossings?:Array<{vertex:number;over:DesignRules['over']}>;
  grid?:{rows:number;columns:number};
}
export type DesignTarget={type:'face';index:number}|{type:'vertex';index:number}|{type:'edge';a:number;b:number};
export interface DesignControlsProps {
  doc:PatternDocument;
  /** Last committed snapshot. A changing live draft must not restart a gesture. */
  base:PatternDocument;
  mesh:Mesh;
  values:Values;
  info?:FieldInfo;
  targets:DesignTarget[];
  pick:(targets:DesignTarget[])=>void;
  commit:(next:PatternDocument)=>void;
  preview:(next?:PatternDocument)=>void;
  notice:(message:string)=>void;
  disabled:boolean;
}
