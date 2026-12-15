import test from 'node:test';
import assert from 'node:assert/strict';
import {computeFlatGeometry} from '../../src/core/flatFold';
import {materialCanonical} from '../../src/core/materialFaceCommon';
import type {FoldGraph} from '../../src/core/types';

// Adjacent cut banks occupy the same segment but have separate vertex IDs.
function cut():FoldGraph{
 return {
  vertices_coords:[[0,0],[1,0],[1,1],[0,1],[1,0],[2,0],[2,1],[1,1]],
  edges_vertices:[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4]],
  edges_assignment:Array(8).fill('B'),edges_foldAngle:Array(8).fill(0),
  faces_vertices:[[0,1,2,3],[4,5,6,7]],faces_edges:[[0,1,2,3],[4,5,6,7]],
  edges_faces:[[0],[0],[0],[0],[1],[1],[1],[1]],
  faces_faces:[Array(4).fill(null),Array(4).fill(null)]
 };
}

test('valid separate indexed pieces cannot infer relative placement from a single fixed face',()=>{
 for(const shift of [0,3]){
  const g=cut();
  for(const p of g.vertices_coords.slice(4))p[0]+=shift;
  const before=structuredClone(g);
  for(const startingFace of [0,1]){
   const result=computeFlatGeometry(g,2e-6,{startingFace});
   assert.equal(result.geometry.status,'unsupported');
   assert.match(result.geometry.message,/独立.*相对/);
   assert.deepEqual(result.geometry.vertices,[]);
   assert.equal(result.layers.status,'unknown');
  }
  assert.deepEqual(g,before);
  assert.equal(computeFlatGeometry(g,2e-6,{startingFace:2}).geometry.status,'invalid');
 }
});

test('boundary count cannot excuse incomplete incidence, damage or invalid geometry',()=>{
 const changes:((g:FoldGraph)=>void)[]=[
  g=>{delete g.faces_edges;},g=>{delete g.edges_faces;},g=>{delete g.faces_faces;},
  g=>{g.faces_edges![1][1]=2;},g=>{g.edges_faces![6]=[0];},g=>{g.faces_faces![1][0]=0;},
  g=>{g.edges_vertices[7]=[7,0];},g=>{g.edges_assignment[1]='V';},g=>{g.edges_foldAngle[2]=180;},
  g=>{g.vertices_coords.push([2,3]);},g=>{g.vertices_coords[0][0]=NaN;},
  g=>{g.vertices_coords[2]=[0,0];},g=>{g.vertices_coords[6]=[1,-1];},
  g=>{g.faces_holeEdges=[[],[]];},
  g=>{g.foldedVertices=g.vertices_coords;},g=>{g.frame_classes=['foldedForm'];},g=>{g.file_frames=[];},
 ];
 for(const change of changes){
  const g=cut();change(g);
  const result=computeFlatGeometry(g,2e-6);
  assert.equal(result.geometry.status,'invalid',String(change));
  assert.equal(result.layers.status,'unknown');
 }
});

test('an outer and an inner loop can belong to the same connected material',()=>{
 const ring=materialCanonical(
  [[0,0],[3,0],[3,3],[0,3],[1,1],[2,1],[2,2],[1,2]],
  [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]],
  [...Array(8).fill('B'),...Array(4).fill('F')],Array(12).fill(0),
  [[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]],
  [[0,9,4,8],[1,10,5,9],[2,11,6,10],[3,8,7,11]]
 );
 assert.equal(computeFlatGeometry(ring,2e-6).geometry.status,'invalid');
 ring.faces_holes=[[],[],[],[]];
 ring.faces_holeEdges=[[],[],[],[]];
 ring.faces_holeFaces=[[],[],[],[]];
 assert.equal(computeFlatGeometry(ring,2e-6).geometry.status,'ready');
});

test('an inconsistent explicit ring declaration remains a material region error',()=>{
 const g=cut();g.faces_holes=[];
 const result=computeFlatGeometry(g,2e-6);
 assert.equal(result.geometry.status,'error');
 assert.match(result.geometry.message,/内环关联无效/);
 assert.equal(result.layers.status,'unknown');
});

function barePieces():FoldGraph{
 const g=cut();
 delete g.faces_edges;delete g.edges_faces;delete g.faces_faces;
 return g;
}

test('standalone B polygons may omit all incidence when vertex IDs uniquely identify each edge',()=>{
 const g=barePieces();
 // A third, triangular piece and a permuted edge list rule out fixed face
 // counts and any reliance on the original winding of an individual edge.
 g.vertices_coords.push([3,0],[4,0],[3,2]);
 g.faces_vertices!.push([8,9,10]);
 g.edges_vertices.push([8,9],[9,10],[10,8]);
 g.edges_assignment.push('B','B','B');
 g.edges_foldAngle.push(0,0,0);
 g.edges_vertices.reverse();
 for(const pair of g.edges_vertices)pair.reverse();
 const before=structuredClone(g);
 for(const startingFace of [0,1,2]){
  const r=computeFlatGeometry(g,1e-7,{startingFace});
  assert.equal(r.geometry.status,'unsupported');
  assert.equal(r.geometry.vertices.length,0);
  assert.equal(r.layers.status,'unknown');
 }
 assert.deepEqual(g,before);
});

test('implicit boundary incidence cannot repair contradictory, ambiguous or oversized input',()=>{
 const changes:((g:FoldGraph)=>void)[]=[
  g=>{g.faces_edges=cut().faces_edges;},g=>{g.edges_faces=cut().edges_faces;},
  g=>{g.faces_faces=cut().faces_faces;},g=>{g.faces_edges=undefined;},
  g=>{g.faces_vertices!.push([...g.faces_vertices![0]]);},
  g=>{g.faces_vertices![1]=[4,6,5,7];},
  g=>{g.faces_vertices![1]=[4,5,6,3];},
  g=>{g.edges_vertices=[[0,1],[1,0],[2,3],[3,2],...g.edges_vertices.slice(4)];},
  g=>{g.edges_assignment[1]='V';g.edges_foldAngle[1]=180;},
  g=>{g.edges_foldAngle[0]=90;},g=>{g.vertices_coords[2]=[0,0];},
  g=>{g.vertices_coords[6]=[1,-1];},g=>{g.faces_vertices![0].reverse();},
  g=>{g.vertices_coords.push([3,3]);},
  g=>{Reflect.deleteProperty(g,'vertices_coords');},
  g=>{g.faces_vertices![0]=Array(65537).fill(0);},
  g=>{g.file_frames=[];},
 ];
 for(const change of changes){
  const g=barePieces();change(g);
  const r=computeFlatGeometry(g,1e-7);
  assert.equal(r.geometry.status,'invalid',String(change));
  assert.equal(r.layers.status,'unknown');
 }
});

test('implicit incidence respects the indexed material vertex budget',()=>{
 const g=barePieces();
 for(let i=0;g.vertices_coords.length<=8192;i++){
  const first=g.vertices_coords.length,x=3+2*i;
  g.vertices_coords.push([x,0],[x+1,0],[x,1]);
  g.faces_vertices!.push([first,first+1,first+2]);
  g.edges_vertices.push([first,first+1],[first+1,first+2],[first+2,first]);
  g.edges_assignment.push('B','B','B');
  g.edges_foldAngle.push(0,0,0);
 }
 const r=computeFlatGeometry(g,1e-7);
 assert.equal(r.geometry.status,'invalid');
 assert.equal(r.layers.status,'unknown');
});
