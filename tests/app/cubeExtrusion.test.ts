import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cubeExtrusion,cubeTopFaces} from '../../src/app/cubeExtrusion';
import {buildFold} from '../../src/core/geometry';
import {materialFaceContainsMark} from '../../src/core/materialRings';
import {applyRigidFoldTransform,solveRigidFoldGeometry} from '../../src/core/rigidFoldGeometry';

function verify(cells:number[][],paperWidth=300){
  const grid={width:cells[0].length,height:cells.length,cells};
  const doc=cubeExtrusion(grid,paperWidth),tops=cubeTopFaces(grid,paperWidth);
  assert.equal(doc.segments.filter(s=>s.assignment==='B').length,4);
  assert.equal(tops.length,cells.flat().filter(Boolean).length);
  const graph=buildFold(doc).graph;
  const startingFace=graph.faces_vertices!.findIndex(face=>face.some(v=>graph.vertices_coords[v].every(n=>n===0)));
  const solved=solveRigidFoldGeometry(graph,{startingFace});
  assert.equal(solved.status,'ready',JSON.stringify(cells)+' '+solved.message);
  assert.ok(solved.diagnostics.maximumClosureErrorMm<1e-7);
  const unit=(doc.metadata!.cubeExtrusion as {unit:number}).unit;
  for(const {x,y,points} of tops){
    const [a,b]=points[0];
    const face=graph.faces_vertices!.findIndex(ring=>materialFaceContainsMark(graph.vertices_coords,[ring],[a+unit/2,b+unit/2]));
    assert.ok(face>=0);
    for(const [i,p] of points.entries()){
      const q=applyRigidFoldTransform(solved.faceTransforms[face],p);
      const target=[x+1+Number(i===1||i===2),y+1+Number(i>=2),1];
      assert.ok(q.every((v,k)=>Math.abs(v-target[k]*unit)<1e-7),JSON.stringify({cells,x,y,q,target,unit}));
    }
  }
  assert.ok(solved.vertices.every(p=>p[2]>=-1e-7&&p[2]<=unit+1e-7));
  // Closed geometry alone cannot catch a reversed 180-degree crease.
  const folds=graph.vertices_coords.map(()=>[] as number[]);
  graph.edges_vertices.forEach((pair,i)=>pair.forEach(v=>folds[v].push(graph.edges_foldAngle[i]??0)));
  for(const angles of folds)if(angles.every(a=>Math.abs(a)===180)){
    assert.equal(Math.abs(angles.reduce((sum,a)=>sum+a,0)),360);
  }
  return doc;
}

test('cube extrusion reconstructs every 3x3 binary grid from CP hinges alone',()=>{
  for(let mask=0;mask<512;mask++){
    verify(Array.from({length:3},(_,y)=>Array.from({length:3},(_,x)=>(mask>>(3*y+x))&1)));
  }
});
test('cube extrusion shares a roof, preserves fractional widths and rejects extra heights',()=>{
  const doc=verify([[1,1,1,1],[1,1,1,1]],241.5);
  assert.equal(doc.paper.height,241.5*6/8);
  assert.equal(doc.segments.filter(s=>s.angle!>90&&s.angle!<180).length,12);
  verify([[0,1,0,1,1],[1,1,1,0,1],[0,1,0,0,1],[1,1,1,1,1]],217.31);
  assert.throws(()=>cubeExtrusion({width:1,height:1,cells:[[2]]}),/0\/1/);
});
