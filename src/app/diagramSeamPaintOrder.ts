import {polygonArea} from '../core/geometry';
import type {FoldGraph} from '../core/types';
import {buildDiagramPoseFold} from './diagramFoldGeometry';
import type {DiagramPose} from './diagramProject';
import {diagramMaterialParentFaces} from './diagramSpatialPose';

/** Display preference for a depth tie between overlapping pieces of paper.
 * The cut preview can divide one step face into several material faces. */
export function seamCoplanarOrder(graph:FoldGraph,pose?:DiagramPose){
  if(!pose||pose.result.geometry.status!=='ready')return ()=>0;
  const {geometry,layers}=pose.result;
  const order=layers.status==='solved'&&layers.faceOrder?layers.faceOrder:pose.displayOrder;
  const rows=layers.status==='solved'?layers.faceOrders:undefined;
  if(!order?.length&&!rows?.length)return ()=>0;
  const source=buildDiagramPoseFold(pose).graph,faces=source.faces_vertices!;
  if(faces.length!==geometry.faces.length||faces.some((ring,f)=>ring.length!==geometry.faces[f].length||
    ring.some((v,i)=>v!==geometry.faces[f][i])))return ()=>0;
  const parents=diagramMaterialParentFaces(graph,source,'preview');
  const materialSigns=(g:FoldGraph)=>g.faces_vertices!.map(r=>Math.sign(polygonArea(r.map(i=>g.vertices_coords[i]))));
  const currentSigns=materialSigns(graph),sourceSigns=materialSigns(source);
  const screenSigns=geometry.faces.map(r=>Math.sign(polygonArea(r.map(i=>geometry.vertices[i]))));
  const ranks=new Map(order?.length===faces.length?order.map((id,index)=>[id,index]):[]);
  const relations=new Map(rows?.map(row=>[Math.min(row[0],row[1])*faces.length+Math.max(row[0],row[1]),row]));
  return (a:number,b:number,frontA:boolean,frontB:boolean)=>{
    const pa=parents[a],pb=parents[b];
    if(pa<0||pb<0||pa===pb)return 0;
    const row=relations.get(Math.min(pa,pb)*faces.length+Math.max(pa,pb));
    // FOLD signs are relative to the second face's winding. Splitting its
    // unfolded region can also change the ring winding used by the preview.
    const signA=(frontA?1:-1)*currentSigns[a]*sourceSigns[pa];
    const signB=(frontB?1:-1)*currentSigns[b]*sourceSigns[pb];
    if(row)return row[0]===pa?row[2]*signB:-row[2]*signA;
    const rankA=ranks.get(pa),rankB=ranks.get(pb);
    if(rankA===undefined||rankB===undefined)return 0;
    const side=screenSigns[pb]*signB||screenSigns[pa]*signA;
    return Math.sign(rankA-rankB)*side;
  };
}
