import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareSimulationDocument} from '../../src/engine/simmodel';
import {spatialEndpointMesh,SpatialEndpointDisplay} from '../../src/engine/simSpatialEndpoint';
import {simulationSourceSignature,validateSimulationLayerOrder} from '../../src/engine/simLayerOrder';
import {simulationNormalization} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/model';

const source={vertices_coords:[[0,0],[2,0],[2,1],[0,1]],faces_vertices:[[0,1,2],[0,2,3]],
  edges_vertices:[[0,1],[1,2],[2,3],[3,0],[0,2]],edges_assignment:['B','B','B','B','V'],edges_foldAngle:[0,0,0,0,90]};
const target:[number,number,number][]=source.vertices_coords.map(([x,y])=>[x,y,0]);

test('spatial endpoint maps every refined vertex by material coordinates and accepts only one proper rigid pose',()=>{
  const {prepared}=prepareSimulationDocument(source,{mesh:'standard'});
  const reference=spatialEndpointMesh(source,target,prepared)!;
  const scale=simulationNormalization(prepared.originalPositions).scale;
  const observed=new Float32Array(reference.length);
  for(const [i,[x,,z]] of prepared.fold.vertices_coords.entries()){
    assert.ok(Math.abs(reference[3*i]-x/scale)<1e-6&&Math.abs(reference[3*i+2]-z/scale)<1e-6);
    observed.set([.1+z/scale,.2,-.3-x/scale],i*3);
  }
  const original=observed.slice();
  let builds=0;
  const display=new SpatialEndpointDisplay(reference,positions=>{
    builds++;
    const indices=prepared.indices;
    return {positions,indices,edgesVertices:prepared.edgesVertices,edgesAssignment:prepared.edgesAssignment,layerCount:2,
      sourceVertices:Uint32Array.from({length:positions.length/3},(_,i)=>i),contactVertices:new Uint8Array(positions.length/3).fill(1),layerNormals:[[0,1,0]],layerGap:.0001,
      gapBasePositions:Float64Array.from(positions),gapDirections:new Float64Array(positions.length),gapTriangleNormals:new Float64Array(indices.length),gapLimit:.001,gapWindingValidated:true};
  });
  const registered=display.verify(observed,5e-4);
  assert.ok(registered);
  assert.deepEqual(observed,original);
  observed[1]+=.008;
  assert.equal(display.verify(observed,5e-4),null);
  assert.equal(display.place(.0001,observed),null,'stop drawing on the first mismatched pose');
  for(let step=0;step<30;step++){
    const live=original.map((v,i)=>v+step*.001*(i%3+1));
    assert.ok(display.verify(live,5e-4));
    const placed=display.place(.0001,live)!;
    assert.ok(placed.positions.every((coordinate,i)=>Math.abs(coordinate-live[i])<1e-6));
  }
  assert.equal(builds,1,'a continuing solve, gap reads and re-entry share one overlap arrangement');
  assert.equal(spatialEndpointMesh(source,target.slice(1),prepared),null);
});

test('a spatial certificate validates the target vertex triples and its scope',()=>{
  const signature=simulationSourceSignature(source),order={sourceSignature:signature,sourceFaceCount:2,scope:'spatial',targetVertices:target,faceOrders:[[0,1,1]]};
  assert.deepEqual(validateSimulationLayerOrder(order,signature,2),order);
  assert.equal(validateSimulationLayerOrder({...order,scope:'flat'},signature,2),null);
  assert.equal(validateSimulationLayerOrder({...order,targetVertices:[[0,0,0],[1,1,1],[1,NaN,2]]},signature,2),null);
});
