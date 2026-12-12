import assert from 'node:assert/strict';
import {openAsBlob} from 'node:fs';
import test from 'node:test';
import {readIndexedDiagram} from '../../src/app/diagramIndexedFile';
import {planEditorContactGroups} from '../../src/app/editorContactGroups';
import {flatExactProof} from '../../src/app/flatExactProof';
import {prepareModelSnapshot} from '../../src/app/modelSnapshot';
import {prepareProjectImport} from '../../src/app/prepareProjectImport';
import {blankDoc,exampleDoc,line} from '../../src/app/state';
import {computeFlatFold,computeFlatGeometry,recomputeFlatLayers,solveEditorFlatRequest} from '../../src/core/flatFold';
import {installFlatComputationProgress} from '../../src/core/flatComputationProgress';
import {flatMaterialFrameReferences} from '../../src/core/flatMaterialFrame';
import {buildFold,distance,epsilonFor} from '../../src/core/geometry';
import {exportModelSnapshot} from '../../src/core/modelSnapshot';
import type {Assignment,FlatFoldOptions,FlatFoldResult,Point} from '../../src/core/types';

// Two reflection paths around the interior four-crease vertex differ below
// the source paper's precision. The five faces all overlap after folding.
function fiveFaces(angle=0) {
  const vertices:Point[]=[
    [15.29611562,14.16666690],[31.66666641,14.16666702],[13.57022626,9.99999986],
    [40,9.99999972],[8.68867194,14.88155402],[6.66666623,12.85954758],
    [6.66666666,16.90355952],[11.63495030,17.82783225],[6.66666664,22.79611577],
    [11.84433657,5.83333291],[6.66666715,11.01100272],
  ];
  const edges:[number,number,Assignment][]=[
    [0,1,'B'],[0,2,'M'],[2,3,'B'],[1,3,'B'],[4,5,'V'],[6,4,'V'],[5,6,'B'],
    [7,4,'V'],[8,7,'B'],[6,8,'B'],[9,10,'B'],[2,9,'B'],[2,4,'M'],[10,5,'B'],[0,7,'B'],
  ];
  const doc=blankDoc('五个纸面',100,100);
  const radians=angle*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
  const points=angle===0?vertices:vertices.map(([x,y]):Point=>[x*c-y*s+12,x*s+y*c+18]);
  doc.segments=edges.map(([a,b,assignment])=>line(points[a],points[b],assignment));
  return doc;
}

const modes:[string,FlatFoldOptions][]=[['editor',{}],['diagram',{flatCreases:'marks',solutionIndex:0}]];

test('intersecting accordion folds retain certified flat contact after sub-micron construction noise',()=>{
  const doc=blankDoc('交叉手风琴折',100,100);
  doc.segments=[];
  // Four vertical bays, three horizontal ones. Consecutive vertical bays
  // reverse the mountain/valley sign of the second accordion operation.
  let seed=3;
  const offset=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return (seed/2**32-.5)*1e-6;};
  const points=Array.from({length:4},(_,y)=>Array.from({length:5},(_,x):Point=>[
    25*x+(x>0&&x<4?offset():0),100*y/3+(y>0&&y<3?offset():0),
  ]));
  for(let y=0;y<=3;y++)for(let x=0;x<4;x++)doc.segments.push(line(points[y][x],points[y][x+1],y===0||y===3?'B':(x+y)%2?'M':'V'));
  for(let x=0;x<=4;x++)for(let y=0;y<3;y++)doc.segments.push(line(points[y][x],points[y+1][x],x===0||x===4?'B':x%2?'V':'M'));
  for(const [,options] of modes){
    const result=computeFlatFold(doc,undefined,options);
    assertCertified(result,12);
    const graph=buildFold(doc,options).graph;
    for(const face of result.geometry.faces)for(const a of face)for(const b of face){
      assert.ok(Math.abs(distance(result.geometry.vertices[a],result.geometry.vertices[b])-distance(graph.vertices_coords[a],graph.vertices_coords[b]))<=epsilonFor(doc));
    }
  }
});

function assertCertified(result:FlatFoldResult,faceCount:number) {
  assert.equal(result.geometry.status,'ready',result.geometry.message);
  assert.equal(result.geometry.faces.length,faceCount);
  assert.equal(result.layers.status,'solved',result.layers.message);
  const proof=flatExactProof(result);
  assert.ok(proof);
  assert.ok(proof.topology.cellCount>0);
  assert.equal(proof.certificate.verifiedCells,proof.topology.cellCount);
  assert.deepEqual(result.geometry.graph!.vertices_coords,result.geometry.vertices);
}

function assertPreviewMatches(preview:FlatFoldResult|undefined,final:FlatFoldResult) {
  assert.ok(preview,'the geometry callback must run before the layer result');
  assert.equal(preview.layers.status,'unknown');
  assert.deepEqual(preview.geometry.vertices,final.geometry.vertices);
  assert.deepEqual(preview.geometry.graph!.vertices_coords,final.geometry.vertices);
  assert.deepEqual(preview.geometry.faces,final.geometry.faces);
}

for(const [mode,options] of modes){
  for(const angle of [0,137,255])test(`${mode} certifies the five-face ${angle}° CP from every fixed face`,()=>{
    const doc=fiveFaces(angle),before=structuredClone(doc),eps=epsilonFor(doc);
    const source=buildFold(doc,{flatCreases:options.flatCreases}).graph;
    const savedSource=structuredClone(source);
    for(const [startingFace,face] of source.faces_vertices!.entries()){
      const geometry=computeFlatGeometry(source,eps,{startingFace});
      let preview:FlatFoldResult|undefined;
      const result=computeFlatFold(doc,g=>{preview??=g;},{...options,startingFace});
      assertCertified(result,5);
      assert.ok(preview);
      if(angle===0)assertPreviewMatches(preview,result);
      assert.deepEqual(preview!.geometry.vertices,geometry.geometry.vertices);
      assert.equal(result.geometry.startingFace,startingFace);
      for(const v of face)assert.ok(distance(result.geometry.vertices[v],source.vertices_coords[v])<=eps);
      assert.equal(result.layers.faceOrders!.length,10);
      assert.deepEqual(result.geometry.faces,source.faces_vertices);
      assert.deepEqual(result.geometry.graph!.edges_vertices,source.edges_vertices);
      assert.deepEqual(result.geometry.graph!.edges_assignment,source.edges_assignment);
    }
    assert.deepEqual(source,savedSource);
    assert.deepEqual(doc,before);
  });

  test(`${mode} keeps an exact fold and a real sub-epsilon gap at its actual size`,()=>{
    for(const gap of [0,8.5e-7]){
      const doc=blankDoc('沿竖直折痕对折',100,100),hinge=(100-gap)/2;
      doc.segments.push(line([hinge,0],[hinge,100],'V'));
      const source=buildFold(doc,{flatCreases:options.flatCreases}).graph;
      const a=source.vertices_coords.findIndex(([x,y])=>x===0&&y===0);
      const b=source.vertices_coords.findIndex(([x,y])=>x===100&&y===0);
      assert.ok(a>=0&&b>=0);
      let preview:FlatFoldResult|undefined;
      const result=computeFlatFold(doc,g=>{preview??=g;},options);
      assertCertified(result,2);
      assertPreviewMatches(preview,result);
      assert.ok(Math.abs(distance(result.geometry.vertices[a],result.geometry.vertices[b])-gap)<1e-12);
      assert.deepEqual(result.warnings,[]);
    }
  });

  test(`${mode} preserves impossible mountain/valley assignments and hard layer constraints`,()=>{
    const doc=fiveFaces();
    doc.segments[4]={...doc.segments[4],assignment:'M',angle:-180};
    const impossible=computeFlatFold(doc,undefined,options);
    assert.equal(impossible.layers.status,'no-solution');
    assert.ok(impossible.layers.conflicts?.some(c=>c.kind==='maekawa'));
    assert.equal(flatExactProof(impossible),undefined);

    const contradictory=computeFlatFold(fiveFaces(),undefined,{
      ...options,relativeConstraints:[{above:0,below:1},{above:1,below:0}],
    });
    assert.equal(contradictory.layers.status,'no-solution');
    assert.equal(flatExactProof(contradictory),undefined);
  });
}

test('the material frame rejects a changed face ring and requires a measured closure discrepancy',()=>{
  const doc=fiveFaces(255),eps=epsilonFor(doc),source=buildFold(doc).graph;
  const raw=computeFlatGeometry(source,eps);
  const replaced=structuredClone(source),ring=replaced.faces_vertices!.find(f=>f.length>=4)!;
  [ring[1],ring[2]]=[ring[2],ring[1]];
  const unexpected=():never=>{throw Error('a traversal of an unmatched material graph was requested');};
  assert.deepEqual([...flatMaterialFrameReferences(raw,replaced,eps,eps,unexpected)],[]);
  assert.deepEqual([...flatMaterialFrameReferences(raw,source,eps,0,unexpected)],[]);
});

const projectFile=process.env.ZHEZHI_BADGE_CONTACT_FIXTURE;
test('timeout recovery preserves ambiguous and explicitly chosen layers and cannot clear a real contact contradiction',()=>{
  const pleats=blankDoc('多解褶',100,100);
  for(let x=20;x<100;x+=20)pleats.segments.push(line([x,0],[x,100],'V'));
  const unassigned=computeFlatGeometry(buildFold(pleats,{flatCreases:'marks'}).graph,epsilonFor(pleats));
  for(const index of [0,1]){
    const expected=recomputeFlatLayers(unassigned,{solutionIndex:index});
    assert.equal(expected.layers.status,'solved');assert.ok(Number(expected.layers.solutionCountExact)>1);
    const timedOut:FlatFoldResult={...unassigned,layers:{status:'timeout',message:'超时',solutionIndex:index}};
    const replay=recomputeFlatLayers(timedOut,{solutionIndex:index},pleats);
    assert.deepEqual(replay.geometry,expected.geometry);assert.deepEqual(replay.layers,expected.layers);
  }
  const pinned=[{below:1,above:4}],timeout:FlatFoldResult={...unassigned,layers:{status:'timeout',message:'超时'}};
  for(const options of [{solutionIndex:0,relativeConstraints:pinned},{solutionIndex:0,layerPreferences:pinned}]){
    const expected=recomputeFlatLayers(unassigned,options),replayed=recomputeFlatLayers(timeout,options,pleats);
    assert.deepEqual(replayed.geometry,expected.geometry);assert.deepEqual(replayed.layers,expected.layers);
  }
  const broken=exampleDoc('waterbomb');
  for(const s of broken.segments)if(s.assignment!=='B'){s.assignment='M';s.angle=-180;}
  const impossible=computeFlatGeometry(buildFold(broken,{flatCreases:'marks'}).graph,epsilonFor(broken));
  impossible.layers={status:'timeout',message:'超时'};
  const checked=recomputeFlatLayers(impossible,{solutionIndex:0},broken);
  assert.equal(checked.layers.status,'no-solution');assert.equal(flatExactProof(checked),undefined);
});

const timeoutFile=process.env.ZHEZHI_BADGE_TIMEOUT_FIXTURE;
test('a saved unedited timeout independently proves the original contact conflict before certifying the unique fitted stack',{skip:!timeoutFile},async()=>{
  const {project}=await readIndexedDiagram(await openAsBlob(timeoutFile!));
  const step=project.steps[34],input=step.pose!.result,sourceDoc=project.states.find(s=>s.id===step.beforeId)!.doc;
  assert.equal(input.layers.status,'timeout');assert.equal(input.layers.conflicts,undefined);
  const before=structuredClone(input),labels=new Set<string>();
  installFlatComputationProgress(p=>labels.add(p.label));
  try{
    const result=await solveEditorFlatRequest({kind:'layers',result:input,sourceDoc,options:{solutionIndex:0}},planEditorContactGroups);
    assertCertified(result,232);assert.equal(result.layers.solutionCountExact,'1');assert.equal(result.layers.solutionIndex,0);
    assert.equal(result.layers.selfDiagnosis?.missingPairs,0);assert.equal(result.layers.faceOrders?.length,17708);
    assert.ok(labels.has('建立纸层接触约束'));assert.ok(!labels.has('构造约束并搜索纸层顺序'));
    assert.deepEqual(input,before);
  }finally{installFlatComputationProgress();}
});

test('the final badge CP is certified from its saved source in the diagram and editor',{skip:!projectFile},async()=>{
  const {project}=await readIndexedDiagram(await openAsBlob(projectFile!));
  const last=project.steps.at(-1)!;
  const after=project.states.find(s=>s.id===last.afterId)!;
  const doc=after.doc,before=structuredClone(doc);
  let preview:FlatFoldResult|undefined;
  const editor=await solveEditorFlatRequest({doc},planEditorContactGroups,g=>{preview??=g;});
  assertCertified(editor,551);
  assertPreviewMatches(preview,editor);

  const saved=prepareModelSnapshot(exportModelSnapshot(doc,editor));
  assert.deepEqual(saved.result.geometry.vertices,editor.geometry.vertices);
  const reopened=await solveEditorFlatRequest({kind:'layers',result:saved.result,sourceDoc:saved.doc},planEditorContactGroups);
  assertCertified(reopened,551);
  assert.deepEqual(reopened.geometry.vertices,editor.geometry.vertices);
  assert.deepEqual(reopened.layers.faceOrders,editor.layers.faceOrders);

  preview=undefined;
  const diagram=computeFlatFold(doc,g=>{preview??=g;},{flatCreases:'marks',solutionIndex:0});
  assertCertified(diagram,124);
  assertPreviewMatches(preview,diagram);
  for(const [options,faceCount] of [[{startingFace:275},551],[{flatCreases:'marks',solutionIndex:0,startingFace:1},124]] as const){
    preview=undefined;
    const placed=await solveEditorFlatRequest({doc,options},planEditorContactGroups,g=>{preview??=g;});
    assertCertified(placed,faceCount);
    assertPreviewMatches(preview,placed);
    assert.equal(placed.geometry.startingFace,options.startingFace);
    const source=buildFold(doc,{flatCreases:'flatCreases' in options?options.flatCreases:undefined}).graph;
    for(const v of placed.geometry.faces[options.startingFace]){
      assert.ok(distance(placed.geometry.vertices[v],source.vertices_coords[v])<=epsilonFor(doc));
    }
  }
  assert.deepEqual(doc,before);
});

const subdividedCPFile=process.env.ZHEZHI_SUBDIVIDED_CONTACT_FIXTURE;
test('the editor certifies a subdivided CP with its original F marks, material faces and fixed paper frame',{skip:!subdividedCPFile},async()=>{
  const doc=prepareProjectImport(JSON.parse(await (await openAsBlob(subdividedCPFile!)).text()));
  const before=structuredClone(doc),source=buildFold(doc).graph,eps=epsilonFor(doc);
  assert.equal(doc.segments.length,1273);
  assert.equal(doc.segments.filter(s=>s.assignment==='F').length,336);
  assert.equal(source.edges_vertices.length,1273);
  assert.equal(source.faces_vertices?.length,655);

  const result=await solveEditorFlatRequest({doc,includeSource:true},planEditorContactGroups);
  assertCertified(result,655);
  assert.equal(result.layers.selfDiagnosis?.status,'verified');
  assert.equal(result.layers.selfDiagnosis?.missingPairs,0);
  const {vertices,faces,graph,startingFace}=result.geometry;
  assert.ok(graph);
  assert.equal(vertices.length,source.vertices_coords.length);
  assert.deepEqual(faces,source.faces_vertices);
  assert.deepEqual(graph.edges_vertices,source.edges_vertices);
  assert.deepEqual(graph.edges_assignment,source.edges_assignment);
  assert.deepEqual(graph.edges_foldAngle,source.edges_foldAngle);
  assert.equal(startingFace,0);
  for(const v of faces[startingFace])assert.ok(distance(vertices[v],source.vertices_coords[v])<=eps);
  for(const [faceIndex,face] of faces.entries()){
    for(let i=0;i<face.length;i++)for(let j=i+1;j<face.length;j++){
      const a=face[i],b=face[j],material=distance(source.vertices_coords[a],source.vertices_coords[b]);
      assert.ok(Math.abs(distance(vertices[a],vertices[b])-material)<=eps,`face ${faceIndex}, vertices ${a}–${b}`);
    }
  }
  assert.deepEqual(doc,before);
});
