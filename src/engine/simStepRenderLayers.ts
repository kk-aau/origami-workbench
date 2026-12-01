import type {PreparedOrigamiModel} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/types';
import type {SimulationStepAnimation} from './simStepAnimation';
import {findSimulationStepCoincidentLayers} from './simStepCoincidentLayers';
import {coincidentStepCoordinates} from './simStepClosedHinges';
import {trianglePlaneLookup,reliablePlane,sameTrianglePlane} from './simTrianglePlane';

/** A capture-only view of a rigid stack. Material faces, CP and solver state
 * stay intact. Common motion is proved over ALL phases, not just this frame.
 * Dynamic/bending recordings need a different, per-keyframe affine proof. */
export function simulationStepRenderLayers(prepared:PreparedOrigamiModel,animation:SimulationStepAnimation,positions:Float32Array){
  const planeGroups=Array<number>(prepared.indices.length/3).fill(-1);
  if(!animation.motion||animation.dynamic||animation.flex||animation.materialMode==='bendable')return {positions,planeGroups};
  const proof=findSimulationStepCoincidentLayers(prepared,animation);
  const seedPlane=trianglePlaneLookup(Float64Array.from(animation.initialPositions),prepared.indices);
  const currentPlane=trianglePlaneLookup(positions,prepared.indices);
  const representatives=new Map<number,number[]>();
  for(let triangle=0;triangle<planeGroups.length;triangle++){
    const source=prepared.triangleSourceFaces?.[triangle]??triangle,body=proof.faceBodies[source];
    if(body===undefined||body<0||!reliablePlane(seedPlane(triangle))||!reliablePlane(currentPlane(triangle)))continue;
    const planes=representatives.get(body)??[];
    // Do not join by rounded screen coordinates, nor transitively through
    // successively tilted planes. Each triangle must match the same anchor.
    const anchor=planes.find(other=>sameTrianglePlane(seedPlane(triangle),seedPlane(other))&&sameTrianglePlane(currentPlane(triangle),currentPlane(other)));
    planeGroups[triangle]=anchor??triangle;
    if(anchor===undefined){planes.push(triangle);representatives.set(body,planes);}
  }
  const vertices=proof.vertexGroups.filter(group=>coincidentStepCoordinates(positions,[group],animation.initialPositions));
  if(!vertices.length)return {positions,planeGroups};
  const shared=positions.slice();
  for(const group of vertices)for(const vertex of group.slice(1))for(let k=0;k<3;k++)shared[3*vertex+k]=positions[3*group[0]+k];
  return {positions:shared,planeGroups};
}
