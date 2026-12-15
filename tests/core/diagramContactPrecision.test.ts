import assert from 'node:assert/strict';
import test from 'node:test';
import {blankDoc,line} from '../../src/app/state';
import {flatExactProof} from '../../src/app/flatExactProof';
import {alignDiagramFoldResult,applyDiagramFoldMatrix,type DiagramFoldAnchor} from '../../src/app/diagramFoldLink';
import {inheritDiagramFixedAnchor} from '../../src/app/diagramStepInheritance';
import {buildDiagramFold,distance,epsilonFor} from '../../src/core/geometry';
import {computeFlatFold,computeFlatGeometry,recomputeFlatLayers} from '../../src/core/flatFold';
import {flatArithmeticContactCandidate,flatArithmeticContactFrame} from '../../src/core/flatRoundoffRecovery';
import type {FlatFoldResult,Point} from '../../src/core/types';

// The hinge ends can disagree by a few ulps after repeated inverse maps.
// An independent change in the paper width is a physical gap, even when
// the gap and the hinge disagreement are of the same order of magnitude.
function crossedFold(offset=4e-12,gap=0){
  const doc=blankDoc('四线交点',100+gap,100);
  const tips:Point[]=[[0,50],[50+offset,0],[100+gap,50],[50,100]];
  tips.forEach((tip,i)=>doc.segments.push(line([50,50],tip,i===2?'M':'V')));
  return doc;
}

function certified(r:FlatFoldResult){
  assert.equal(r.layers.status,'solved',r.layers.message);
  assert.deepEqual(r.geometry.vertices,r.geometry.graph!.vertices_coords);
  const proof=flatExactProof(r);
  assert.ok(proof&&proof.topology.cellCount>0);
  assert.equal(proof.certificate.verifiedCells,proof.topology.cellCount);
}

test('one material contact frame reaches the preview and the solver for every fixed face',()=>{
  const doc=crossedFold(),before=structuredClone(doc),graph=buildDiagramFold(doc).graph;
  const original=structuredClone(graph),eps=epsilonFor(doc);
  assert.equal(graph.faces_vertices!.length,4);
  for(const [startingFace,face] of graph.faces_vertices!.entries()){
    const opts={flatCreases:'marks' as const,startingFace,solutionIndex:0};
    const direct=computeFlatGeometry(graph,eps,opts);
    let preview:FlatFoldResult|undefined;
    const result=computeFlatFold(doc,r=>{preview??=r;},opts);
    certified(result);
    assert.equal(preview?.layers.status,'unknown');
    assert.deepEqual(result.geometry.vertices,preview!.geometry.vertices);
    assert.deepEqual(result.geometry.vertices,direct.geometry.vertices);
    assert.deepEqual(result.geometry.faces,graph.faces_vertices);
    assert.equal(result.geometry.vertices.length,graph.vertices_coords.length);
    assert.equal(new Set(result.geometry.vertices.map(p=>p.join(','))).size,4);
    for(const v of face)assert.ok(distance(result.geometry.vertices[v],graph.vertices_coords[v])<1e-10);
    const reloaded=JSON.parse(JSON.stringify(result)) as FlatFoldResult;
    const checked=recomputeFlatLayers(reloaded,{solutionIndex:0},doc);
    certified(checked);
    assert.deepEqual(checked.geometry.vertices,result.geometry.vertices);
    assert.deepEqual(checked.layers.faceOrders,result.layers.faceOrders);
  }
  assert.deepEqual(doc,before);
  assert.deepEqual(graph,original);
});

test('a measurable paper edge separation across a hinge survives arithmetic-scale closure fitting',()=>{
  for(const gap of [1e-9,1e-11,4e-12,1e-12]){
    const doc=crossedFold(4e-12,gap),graph=buildDiagramFold(doc).graph;
    const left=graph.vertices_coords.findIndex(([x,y])=>x===0&&y===0);
    const right=graph.vertices_coords.findIndex(([x,y])=>x>99&&y===0);
    assert.ok(left>=0&&right>=0);
    for(const startingFace of graph.faces_vertices!.keys()){
      const r=computeFlatFold(doc,undefined,{flatCreases:'marks',startingFace,solutionIndex:0});
      certified(r);
      const separation=distance(r.geometry.vertices[left],r.geometry.vertices[right]);
      assert.ok(separation>gap/2,`gap ${gap} was lost on face ${startingFace}`);
    }
  }
});

test('splitting a hinge with flat marks preserves both a paper gap and a genuine contact',()=>{
  for(const gap of [0,1e-12,4e-12,8e-12]){
    const doc=crossedFold(4e-12,gap);
    doc.segments.push(line([50,75],[80,75],'F'),line([50+2e-12,25],[80,25],'F'));
    const graph=buildDiagramFold(doc).graph;
    assert.equal(graph.faces_vertices!.length,4);
    const a=graph.vertices_coords.findIndex(([x,y])=>x===0&&y===100);
    const b=graph.vertices_coords.findIndex(([x,y])=>x>=100&&y===100);
    assert.ok(a>=0&&b>=0);
    for(const startingFace of graph.faces_vertices!.keys()){
      const r=computeFlatFold(doc,undefined,{flatCreases:'marks',startingFace,solutionIndex:0});
      certified(r);
      const d=distance(r.geometry.vertices[a],r.geometry.vertices[b]);
      if(gap)assert.ok(d>gap/2,`F split: ${gap} became ${d} on face ${startingFace}`);
      else assert.equal(d,0);
    }
  }
});

test('a distinct material corner is not a noisy hinge endpoint even at equal distance from the centre',()=>{
  for(const gap of [1e-12,4e-12]){
    const doc=crossedFold(4e-12,gap);
    const rim:Point[]=[[0,0],[100,0],[100+gap,100-gap],[0,100]];
    doc.segments=doc.segments.filter(s=>s.assignment!=='B');
    rim.forEach((p,i)=>doc.segments.push(line(p,rim[(i+1)%4],'B')));
    const graph=buildDiagramFold(doc).graph;
    const a=graph.vertices_coords.findIndex(([x,y])=>x===0&&y===100);
    const b=graph.vertices_coords.findIndex(([x,y])=>x>=100&&y>99);
    assert.ok(a>=0&&b>=0);
    for(const startingFace of graph.faces_vertices!.keys()){
      const r=computeFlatFold(doc,undefined,{flatCreases:'marks',startingFace,solutionIndex:0});
      certified(r);
      const d=distance(r.geometry.vertices[a],r.geometry.vertices[b]);
      assert.ok(d>gap/2,`changed corner: ${gap} became ${d} on face ${startingFace}`);
    }
  }
});

test('a contact reference cannot override a changed drawing, different CP, or an exact fold',()=>{
  const doc=crossedFold(),eps=epsilonFor(doc),graph=buildDiagramFold(doc).graph;
  const input=computeFlatGeometry(graph,eps);
  const altered=structuredClone(input);
  altered.geometry.modified=true;
  assert.equal(flatArithmeticContactFrame(altered,eps,graph,()=>input),null);
  const wrong=structuredClone(graph);
  wrong.edges_assignment[wrong.edges_assignment.indexOf('M')]='V';
  assert.equal(flatArithmeticContactFrame(input,eps,wrong,()=>input),null);
  const stale=structuredClone(input);
  stale.geometry.vertices=structuredClone(stale.geometry.vertices);
  stale.geometry.vertices[0][0]+=1e-4;
  assert.equal(flatArithmeticContactFrame(stale,eps,graph,()=>input),null);
  assert.equal(flatArithmeticContactCandidate(input,eps,graph),null);
  const exact=buildDiagramFold(crossedFold(0)).graph;
  const folded=computeFlatGeometry(exact,eps);
  assert.deepEqual(folded.warnings,[]);
  assert.equal(flatArithmeticContactFrame(folded,eps,exact,()=>assert.fail('exact fold should not traverse again'),0),null);
  assert.equal(flatArithmeticContactFrame(input,eps,graph,()=>assert.fail('not arithmetic drift'),1e-7),null);
});

test('inheriting a verified stationary face does not amplify the original placement error',()=>{
  const doc=crossedFold(),graph=buildDiagramFold(doc).graph,face=graph.faces_vertices![0];
  const result=computeFlatFold(doc,undefined,{flatCreases:'marks',startingFace:0,solutionIndex:0});
  const point=face.reduce<Point>((q,i)=>[q[0]+graph.vertices_coords[i][0]/face.length,q[1]+graph.vertices_coords[i][1]/face.length],[0,0]);
  const c=Math.cos(.77),s=Math.sin(.77);
  for(const parity of [1,-1]){
    let anchor:DiagramFoldAnchor={point,matrix:[c+2e-14,s,-s*parity,(c-3e-14)*parity,25,-8]};
    const original=structuredClone(anchor);
    const first=alignDiagramFoldResult(doc,result,anchor);
    const pose=(r:FlatFoldResult)=>({sourceDoc:doc,sourceStateId:'paper',sourceRevision:1,result:r});
    for(const v of face)assert.ok(distance(first.geometry.vertices[v],applyDiagramFoldMatrix(anchor.matrix,graph.vertices_coords[v]))<1e-10);
    let current=first;
    for(let i=0;i<40;i++){
      const next=alignDiagramFoldResult(doc,result,anchor);
      const inherited=inheritDiagramFixedAnchor(pose(current),pose(next),anchor,'next');
      assert.ok(inherited);
      assert.notEqual(inherited.matrix,anchor.matrix);
      assert.deepEqual(inherited.matrix,original.matrix);
      anchor=inherited;
      current=next;
    }
    assert.deepEqual(current.geometry.vertices,first.geometry.vertices);
    const verified=recomputeFlatLayers(current,{solutionIndex:0},doc);
    certified(verified);
    for(const ring of result.geometry.faces)for(const a of ring)for(const b of ring){
      const d=(v:Point[])=>distance(v[a],v[b]);
      assert.ok(Math.abs(d(result.geometry.vertices)-d(current.geometry.vertices))<1e-12);
    }
  }
});
