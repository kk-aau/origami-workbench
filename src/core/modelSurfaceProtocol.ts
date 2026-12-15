import type {FlatFoldResult,Point} from './types';

/** Data shared by the solver, the surface worker and the panes that consume it.
 * Only certified public contours cross the worker boundary. */
export type FlatSide = 'front' | 'back';

export interface ModelOverlapCell {polygon:Point[];holes?:Point[][];faces:number[];area:number}
export interface ModelOverlapRegions {cells:ModelOverlapCell[];maxDepth:number;omittedThinRegions:number;epsilon:number}

export type ModelRegionLayerOrder={status:'ordered';topToBottom:number[]}|{status:'unconfirmed'|'conflict';message:string};
export interface ModelLayerRegion extends ModelOverlapCell {layers:ModelRegionLayerOrder}

export interface ModelRegionShadow {
 a:Point;b:Point;inward:Point;upperFace:number;lowerFace:number;
 /** Union of visible cells of the receiving face, excluding holes/occluded cells. */
 clipRegions:number[];
}
export interface ModelRegionShadows {strips:ModelRegionShadow[];ambiguousEdges:number}

export interface ModelRegionBoundary {a:Point;b:Point;leftRegion:number|null;rightRegion:number|null}
export interface ModelRegionBoundaries {edges:ModelRegionBoundary[];ambiguousEdges:number}

export interface ExactModelShadowStrip {
 /** Index in the compact surface's boundary arrays, not in the full topology. */
 edge:number;upperFace:number;lowerFace:number;clipFill:number;inward:Point;
}
export interface ExactModelSurfaceShadows {strips:ExactModelShadowStrip[];ambiguousEdges:0}
/** Only visible contours cross the worker boundary. There is one compound
 * nonzero-fill path per visible original face, retaining its picking identity. */
export interface ExactModelSurface {
 kind:'exact';side:FlatSide;cellCount:number;coveredCellCount:number;
 vertexXY:Float64Array;
 faceIds:Uint32Array;faceCellCounts:Uint32Array;
 faceRingOffsets:Uint32Array;ringVertexOffsets:Uint32Array;ringVertices:Uint32Array;
 boundaryVertices:Uint32Array;boundaryFaces:Int32Array;
 /** Provenance and certified a→b direction survive collapsed display endpoints. */
 sourceEdgeIds:Uint32Array;sourceLineIds:Uint32Array;boundaryDirectionXY:Float64Array;
 shadows?:ExactModelSurfaceShadows;
}

export interface ExactSurfaceAnalysis {
 cellCount:number;verifiedCells:number;emptyCells:number;maxDepth:number;faceCount:number;
 geometryBinding:string;
}
export interface ExactSurfaceData {exact:ExactModelSurface;exactAnalysis:ExactSurfaceAnalysis}

export interface ModelSurface {regions:ModelLayerRegion[];boundaries:ModelRegionBoundaries;shadows?:ModelRegionShadows}
export interface ModelOverlapOptions {bothSides?:boolean;shadows?:boolean}
export interface ModelOverlapProgress {stage:'coverage'|'layers'|'boundaries';pass:number;epsilon:number}
export interface ModelOverlapRequest extends ModelOverlapOptions {result:FlatFoldResult;side?:FlatSide}
export type ModelOverlapReply=({status:'complete';analysis:ModelOverlapRegions;regions?:ModelLayerRegion[];boundaries?:ModelRegionBoundaries;shadows?:ModelRegionShadows;opposite?:ModelSurface;exact?:never;exactAnalysis?:never}|({status:'complete';analysis?:never;regions?:never;boundaries?:never;shadows?:never;opposite?:ExactSurfaceData}&ExactSurfaceData))|{status:'error'|'cancelled'|'timeout';message:string};
export interface ModelOverlapTask {promise:Promise<ModelOverlapReply>;cancel():void}

export interface FlatFoldPublication {type:'result';result:FlatFoldResult;surface?:ModelOverlapReply}
