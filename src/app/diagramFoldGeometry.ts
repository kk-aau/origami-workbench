import {buildFold,buildDiagramFold,distance,type BuildFoldResult} from '../core/geometry';
import type {Doc,Point,Segment} from '../core/types';
import type {DiagramPose} from './diagramProject';

/** Legacy poses keep their exact source/result indexing until recomputed. */
export function buildDiagramPoseDocFold(doc:Doc,pose:Pick<DiagramPose,'result'>):BuildFoldResult {
  return pose.result.geometry.graph?.zhezhi_flatCreases==='marks'?buildDiagramFold(doc):buildFold(doc);
}
export function buildDiagramPoseFold(pose:Pick<DiagramPose,'sourceDoc'|'result'>):BuildFoldResult {
  return buildDiagramPoseDocFold(pose.sourceDoc,pose);
}

/** Attribute edits use the original CP endpoints. A true interior division
 * still uses the graph vertex shared by the incident edges. */
export function diagramMaterialEdgePoints(fold:BuildFoldResult,index:number,eps:number,sourceById:(id:string)=>Segment|undefined){
  const [v,w]=fold.graph.edges_vertices[index],ids=fold.edgeSourceIds[index];
  const source=ids?.length===1?sourceById(ids[0]):undefined;
  const point=(vertex:number):Point=>{
    const p=fold.graph.vertices_coords[vertex];
    if(source){
      const atA=distance(p,source.a)<=eps,atB=distance(p,source.b)<=eps;
      if(atA!==atB)return [...(atA?source.a:source.b)];
    }
    return [...p];
  };
  return {a:point(v),b:point(w)};
}
