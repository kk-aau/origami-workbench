import type {Point} from '../core/types';
import type {DiagramPose} from './diagramProject';

/** A drawing-only node on one indexed material face. CP and solver IDs stay intact. */
export interface DiagramPaperAnchor {face:number;cp:Point;point:Point}
export interface DiagramPaperDeformation {nodes:DiagramPaperAnchor[]}
export interface DiagramPaperAnchorEndpoint {point:Point;faces:readonly number[]}

/** Base-fold coordinates followed by the stored per-material drawing anchors. */
export function diagramPaperVertices(pose:DiagramPose):Point[] {
  return [...pose.result.geometry.vertices,...(pose.paperDeformation?.nodes.map(node=>node.point)??[])];
}
