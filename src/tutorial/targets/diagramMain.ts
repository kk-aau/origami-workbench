import type {DiagramPose} from '../../app/diagramProject';
import type {DiagramLineAnnotation} from '../../app/diagramAnnotations';
import type {prepareDiagramLocalLayerProbe} from '../../app/diagramLocalLayerProbe';
import {buildDiagramPoseFold} from '../../app/diagramFoldGeometry';
import {diagramIllustrationMesh} from '../../app/diagramIllustrationMesh';
import {epsilonFor} from '../../core/geometry';
import type {Point} from '../../core/types';
import {candidate,GeometryTargetIndex,ringKey,type Candidate} from './cp';

// Source material identifies the target; the current drawing supplies its displayed outline.
export function diagramMainTargets(pose:DiagramPose|null,vertices:Point[],visibleOrder:number[],lines:DiagramLineAnnotation[],probe?:ReturnType<typeof prepareDiagramLocalLayerProbe>|null) {
  const rows:Candidate[]=[];
  const faces=new Map<number,Candidate>();
  if(pose){
    const {graph,edgeSourceIds}=buildDiagramPoseFold(pose);
    const mesh=diagramIllustrationMesh(pose),eps=epsilonFor(pose.sourceDoc);
    const visibleVertices=new Set<number>();
    const boundaryIds=new Map<string,string[]>(),edgeKey=(a:number,b:number)=>a<b?a+','+b:b+','+a;
    graph.edges_vertices.forEach(([a,b],i)=>boundaryIds.set(edgeKey(a,b),edgeSourceIds[i]));
    const materialId=pose.sourceStateId;
    for(const face of visibleOrder){
      const outer=graph.faces_vertices?.[face],drawn=mesh.rings[face];
      if(!outer||!drawn)continue;
      const source=[outer,...graph.faces_holes?.[face]??[]];
      const signatures=source.map(r=>ringKey(r.map(i=>graph.vertices_coords[i]),eps));
      const sourceIds=[...new Set(source.flatMap(r=>r.flatMap((v,i)=>boundaryIds.get(edgeKey(v,r[(i+1)%r.length]))??[])))].sort();
      const rings=drawn.map(r=>r.map(i=>vertices[i]));
      if(rings.some(r=>r.some(p=>!p)))continue;
      const faceTarget=candidate('material-face',{materialId,outerSignature:signatures[0],holeSignatures:signatures.slice(1).sort(),sourceIds},rings,materialId);
      faces.set(face,faceTarget);rows.push(faceTarget);
      for(const r of source)for(const v of r)visibleVertices.add(v);
    }
    const incident=graph.vertices_coords.map(()=>new Set<string>());
    const visibleFaces=new Set(visibleOrder);
    graph.edges_vertices.forEach(([a,b],i)=>{
      const sourceIds=[...new Set(edgeSourceIds[i])].sort();
      for(const id of sourceIds){incident[a].add(id);incident[b].add(id);}
      const adjacent=graph.edges_faces?.[i];
      if(!visibleVertices.has(a)||!visibleVertices.has(b)||adjacent?.length&&!adjacent.some(face=>visibleFaces.has(face)))return;
      rows.push(candidate('edge',{grain:'atomic',sourceIds,endpoints:ringKey([graph.vertices_coords[a],graph.vertices_coords[b]],eps)},[[vertices[a],vertices[b]]],materialId));
    });
    for(const v of visibleVertices)rows.push(candidate('point',{sourceIds:[...incident[v]].sort(),position:ringKey([graph.vertices_coords[v]],eps)},[[vertices[v]]],materialId));
  }
  for(const line of lines){
    rows.push(candidate('edge',{grain:'atomic',annotationId:line.id},[[line.a,line.b]],''));
    for(const endpoint of ['a','b'] as const)rows.push(candidate('point',{annotationId:line.id,endpoint},[[line[endpoint]]],''));
  }
  return new GeometryTargetIndex(rows,'material-face',probe?p=>{
    const hit=probe.at(p);
    return hit?.order.status==='ordered'?faces.get(hit.face):undefined;
  }:undefined);
}
