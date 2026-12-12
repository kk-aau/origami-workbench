import test from 'node:test';
import assert from 'node:assert/strict';
import ear from 'rabbit-ear';
import {blankDoc} from '../../src/app/state';
import {computeFlatGeometry} from '../../src/core/flatFold';
import {flatContactRoundoffCandidate,flatFittedContactCandidate,flatMaterialFramePlacement,flatPlacedContactCandidate,flatRoundoffRecovery} from '../../src/core/flatRoundoffRecovery';
import {buildFold,distance} from '../../src/core/geometry';
import {defaultAngle,type FlatFoldResult,type Point} from '../../src/core/types';

function model(vertices:Point[]):FlatFoldResult {
  const faces=[[0,1,2,3]];
  return {geometry:{status:'ready',message:'',vertices,faces,graph:{vertices_coords:vertices,
    faces_vertices:faces,edges_vertices:[[0,1],[1,2],[2,3],[3,0]],edges_assignment:['B','B','B','B'],edges_foldAngle:[0,0,0,0]}},
    layers:{status:'no-solution',message:''},warnings:[]};
}

test('roundoff recovery uses one bounded geometry for solver and renderer while retaining material identities',()=>{
  const input=model([[0,0],[1,0],[1,1+1e-12],[0,1]]),before=structuredClone(input);
  const result=flatRoundoffRecovery(input,4e-6)!;
  assert.ok(result);
  assert.equal(result.layers.status,'unknown');
  assert.equal(result.geometry.graph!.vertices_coords,result.geometry.vertices);
  assert.deepEqual(result.geometry.vertices,[[0,0],[1,0],[1,1],[0,1]]);
  assert.equal(result.geometry.faces,input.geometry.faces);
  assert.equal(result.geometry.graph!.edges_vertices,input.geometry.graph!.edges_vertices);
  assert.equal(result.warnings.length,1);
  assert.deepEqual(input,before);
  const restored=structuredClone(input);restored.geometry.modified=true;
  assert.equal(flatRoundoffRecovery(restored,4e-6),null);
});

test('roundoff recovery refuses to collapse distinct material corners or flip a face',()=>{
  const smallCorner=model([[0,0],[1e-10,0],[1,1],[0,1]]);
  assert.equal(flatRoundoffRecovery(smallCorner,4e-6),null);
  const thin=model([[0,0],[1,0],[1,1e-10],[0,1e-10]]);
  assert.equal(flatRoundoffRecovery(thin,4e-6),null);
});

test('unchanged geometry and invalid precision do not trigger repeat recovery',()=>{
  const input=model([[0,0],[1,0],[1,1],[0,1]]);
  assert.equal(flatRoundoffRecovery(input,4e-6),null);
  assert.equal(flatRoundoffRecovery(input,0),null);
  assert.equal(flatRoundoffRecovery(input,NaN),null);
});

// Four routes meet at a vertex. Moving just one crease endpoint perturbs
// the closure, while extending the whole right paper edge creates a real gap.
function fourFaces(endpointOffset:number,gap=0){
  const doc=blankDoc('四条折痕',100,100);
  const ends:Point[]=[[0,50],[50+endpointOffset,0],[100,50],[50,100]];
  ends.forEach((b,i)=>{
    const assignment=i===2?'M':'V';
    doc.segments.push({id:'fold'+i,a:[50,50],b,assignment,angle:defaultAngle(assignment)});
  });
  const graph=buildFold(doc).graph;
  for(const p of graph.vertices_coords)if(p[0]===100)p[0]+=gap;
  // Independent pre-calibration input for testing both accepted and rejected
  // candidates. The normal computeFlatGeometry entry point calibrates early.
  const faces=graph.faces_vertices!,matrices=ear.graph.makeFacesMatrix2(graph,[0]),vertices:Point[]=[];
  for(const [i,face] of faces.entries())for(const v of face){
    vertices[v]=ear.math.multiplyMatrix2Vector2(matrices[i],graph.vertices_coords[v]);
  }
  const folded:FlatFoldResult={geometry:{status:'ready',message:'',startingFace:0,faces,vertices,
    graph:{...graph,vertices_coords:vertices}},layers:{status:'unknown',message:''},warnings:[]};
  return {graph,folded};
}

test('decimal recovery with source material cannot round a positive paper-edge gap to zero',()=>{
  const {graph,folded}=fourFaces(0,1e-9);
  assert.ok(flatRoundoffRecovery(folded,1e-6));
  assert.equal(flatRoundoffRecovery(folded,1e-6,graph),null);
});

test('verified closure disagreement calibrates one geometry in rotated and reflected placements',()=>{
  for(const sign of [1,-1]){
    const {graph,folded}=fourFaces(2e-7);
    const placed=folded.geometry.vertices.map(([x,y]):Point=>
      [270+x*Math.cos(.7)-sign*y*Math.sin(.7),-180+x*Math.sin(.7)+sign*y*Math.cos(.7)]);
    folded.geometry.vertices=placed;folded.geometry.graph!.vertices_coords=placed;
    const before=structuredClone(folded),candidate=flatContactRoundoffCandidate(folded,1e-6,graph);
    assert.ok(candidate);assert.deepEqual(folded,before);
    assert.equal(candidate.layers.status,'unknown');
    assert.equal(candidate.geometry.graph!.vertices_coords,candidate.geometry.vertices);
    assert.equal(candidate.geometry.faces,folded.geometry.faces);
    assert.equal(candidate.geometry.graph!.edges_assignment,folded.geometry.graph!.edges_assignment);
    const maxMotion=Math.max(...placed.map((p,i)=>distance(p,candidate.geometry.vertices[i])));
    assert.ok(maxMotion>0&&maxMotion<=1e-6);
    for(const face of folded.geometry.faces)for(const i of face)for(const j of face){
      assert.ok(Math.abs(distance(graph.vertices_coords[i],graph.vertices_coords[j])-distance(candidate.geometry.vertices[i],candidate.geometry.vertices[j]))<=1e-6);
    }
  }
});

test('fixed-face placement requires a checked reference from the same material source',()=>{
  const {graph,folded}=fourFaces(2e-7),reference=computeFlatGeometry(graph,1e-6);
  const target=computeFlatGeometry(graph,1e-6,{startingFace:1});
  assert.equal(flatPlacedContactCandidate(target,folded,graph,1e-6),null);
  assert.equal(flatPlacedContactCandidate(target,structuredClone(reference),graph,1e-6),null);
  assert.equal(flatPlacedContactCandidate(target,reference,structuredClone(graph),1e-6),null);
  assert.equal(flatPlacedContactCandidate({...target,geometry:{...target.geometry,modified:true}},reference,graph,1e-6),null);
});

test('a material-frame reference transports vertex identity and rejects altered sources, holes, or restored references',()=>{
  const {graph,folded}=fourFaces(2e-7),eps=1e-6,origin:Point=[17,-9],axis:Point=[Math.cos(.47),Math.sin(.47)];
  const remap=graph.vertices_coords.map((_,i)=>graph.vertices_coords.length-1-i);
  const localCP=graph.vertices_coords.map(([x,y]):Point=>[
    (x-origin[0])*axis[0]+(y-origin[1])*axis[1],(y-origin[1])*axis[0]-(x-origin[0])*axis[1]]).reverse();
  const local={...graph,vertices_coords:localCP,edges_vertices:graph.edges_vertices.map(([i,j]):[number,number]=>[remap[i],remap[j]]),
    faces_vertices:graph.faces_vertices!.map(face=>face.map(i=>remap[i]))};
  const reference=computeFlatGeometry(local,eps),faceMap=local.faces_vertices.map((_,i)=>i);
  const place=(target=folded,source=graph,proof=reference,map=remap,basis=axis)=>
    flatMaterialFramePlacement(target,source,eps,eps,local,proof,map,{origin,axis:basis},faceMap);
  const accepted=place();
  assert.ok(accepted);
  assert.equal(accepted.geometry.faces,folded.geometry.faces);
  assert.equal(accepted.geometry.graph!.edges_vertices,folded.geometry.graph!.edges_vertices);
  for(const v of graph.faces_vertices![0])assert.ok(distance(accepted.geometry.vertices[v],graph.vertices_coords[v])<=eps);
  assert.equal(place(folded,graph,structuredClone(reference)),null);
  assert.equal(place(folded,graph,reference,[...remap.slice(1),remap[1]]),null);
  assert.equal(place(folded,graph,reference,remap,[1,1]),null);
  assert.equal(place({...folded,geometry:{...folded.geometry,modified:true}}),null);
  const changed=structuredClone(graph);
  changed.edges_assignment[changed.edges_assignment.indexOf('V')]='M';
  assert.equal(place({...folded,geometry:{...folded.geometry,graph:{...changed,vertices_coords:folded.geometry.vertices}}},changed),null);
  const opened={...graph,faces_holes:graph.faces_vertices!.map((face,i)=>i===0?[face.slice(0,3)]:[])};
  assert.equal(place({...folded,geometry:{...folded.geometry,graph:{...opened,vertices_coords:folded.geometry.vertices}}},opened),null);
  const split=structuredClone(graph);
  const shared=split.edges_faces!.find(row=>row.length===2)!;shared.pop();
  assert.equal(place({...folded,geometry:{...folded.geometry,graph:{...split,vertices_coords:folded.geometry.vertices}}},split),null);
});

for(const calibrate of [flatContactRoundoffCandidate,flatFittedContactCandidate])test(`a real paper-edge separation below epsilon survives ${calibrate.name}`,()=>{
  const gap=8.5e-7,{graph,folded}=fourFaces(8e-8,gap),candidate=calibrate(folded,1e-6,graph);
  assert.ok(candidate);
  const a=graph.vertices_coords.findIndex(([x,y])=>x===0&&y===0),
    b=graph.vertices_coords.findIndex(([x,y])=>x>100&&y===0);
  const separation=distance(candidate.geometry.vertices[a],candidate.geometry.vertices[b]);
  assert.ok(separation>gap-1e-7&&separation<gap+1e-7);
  const exact=fourFaces(0,gap);
  assert.equal(calibrate(exact.folded,1e-6,exact.graph),null);
});

for(const calibrate of [flatContactRoundoffCandidate,flatFittedContactCandidate])test(`${calibrate.name} refuses modified geometry, source mismatches and excessive motion`,()=>{
  const {graph,folded}=fourFaces(2e-7);
  const assignment=structuredClone(graph),edge=structuredClone(graph);
  assignment.edges_assignment[assignment.edges_assignment.indexOf('V')]='M';
  edge.edges_vertices[0]=[...edge.edges_vertices[0]].reverse() as [number,number];
  assert.equal(calibrate(folded,1e-6,assignment),null);
  assert.equal(calibrate(folded,1e-6,edge),null);
  assert.equal(calibrate({...folded,geometry:{...folded.geometry,modified:true}},1e-6,graph),null);
  const excessive=fourFaces(1e-6);
  assert.equal(calibrate(excessive.folded,1e-6,excessive.graph),null);
});

test('multi-face fitting discards an entire outlying traversal and needs two independent complete traversals',t=>{
  const eps=1e-6,gap=8.5e-7,{graph,folded}=fourFaces(8e-8,gap);
  const original=ear.graph.makeFacesMatrix2;
  let usable=new Set([0,1,2]);
  t.mock.method(ear.graph,'makeFacesMatrix2',(input:typeof graph,roots:number[])=>{
    const matrices=original(input,roots);
    if(!usable.has(roots[0]))matrices[3][4]+=50*eps;
    return matrices;
  });
  const result=flatFittedContactCandidate(folded,eps,graph);
  assert.ok(result);
  const left=graph.vertices_coords.findIndex(([x,y])=>x===0&&y===0);
  const right=graph.vertices_coords.findIndex(([x,y])=>x>100&&y===0);
  assert.ok(Math.abs(distance(result.geometry.vertices[left],result.geometry.vertices[right])-gap)<1e-7);
  usable=new Set([0]);
  assert.equal(flatFittedContactCandidate(folded,eps,graph),null);
});
