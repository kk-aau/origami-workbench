import type {FoldGraph} from '../core/types';
import {computeFlatGeometry,recomputeFlatLayers} from '../core/flatFold';
import {solveRigidFoldGeometry} from '../core/rigidFoldGeometry';
import {solveSpatialLayerContacts} from '../app/diagramSpatialLayerSolver';
import {simulationLayerOrder,simulationLayerOrderSupported,simulationSourceSignature,validateSimulationLayerOrder,type SimulationLayerOrder} from './simLayerOrder';

/** A flat-contact display certificate, never a solver pose or motion proof.
 * Older measured full folds contain decimal roundoff around signed 180°.
 * Canonicalize only a private certification copy; retain the original source
 * identity so a later CP edit cannot reuse these material-face relations. */
export function computeSimulationEndpointLayers(source:FoldGraph,startingFace?:number):SimulationLayerOrder|null {
  const signature=simulationSourceSignature(source);if(!signature||!Array.isArray(source.edges_assignment))return null;
  const flat={...source,edges_foldAngle:source.edges_vertices.map((_,e)=>{
    const assignment=source.edges_assignment[e],angle=source.edges_foldAngle?.[e];
    const target=assignment==='M'?-180:assignment==='V'?180:0;
    return typeof angle==='number'&&Math.abs(angle-target)<=180*Number.EPSILON*4096?target:angle;
  })} as FoldGraph;
  if(!simulationLayerOrderSupported(flat)){
    // Mixed-angle origami can have several independent stacks in different
    // planes. Use the diagram solver on the actual target in world space.
    const driven=flat.edges_foldAngle??[];
    if(!driven.some((angle,e)=>typeof angle==='number'&&Math.abs(angle)>0&&['M','V'].includes(flat.edges_assignment[e])))return null;
    const pose=solveRigidFoldGeometry(flat,{startingFace,preferStableHinges:true});
    if(pose.status!=='ready')return null;
    const {vertices,faceTransforms,measuredAngles}=pose;
    const spatial={version:1 as const,vertices,faceTransforms,measuredAngles,camera:{yaw:0,elevation:0}};
    const {contacts}=solveSpatialLayerContacts(flat,spatial,[],undefined,undefined,true);
    const count=pose.faces.length;
    return validateSimulationLayerOrder({sourceSignature:signature,sourceFaceCount:count,faceOrders:contacts,scope:'spatial',targetVertices:vertices},signature,count);
  }
  const xs=flat.vertices_coords.map(p=>p[0]),ys=flat.vertices_coords.map(p=>p[1]);
  const epsilon=Math.max(1,Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys))*1e-8;
  const geometry=computeFlatGeometry(flat,epsilon,{startingFace});
  if(geometry.geometry.status!=='ready')return null;
  const order=simulationLayerOrder(flat,recomputeFlatLayers(geometry));
  return order?{...order,sourceSignature:signature}:null;
}
