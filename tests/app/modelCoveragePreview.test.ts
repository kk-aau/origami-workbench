import assert from 'node:assert/strict';
import {test} from 'node:test';
import {flatExactProof} from '../../src/app/flatExactProof';
import {moveFoldedVertices} from '../../src/app/foldedVertexEdit';
import {modelOverlapRegions} from '../../src/app/modelOverlapRegions';
import {computeModelSurface} from '../../src/app/modelSurfaceAnalysis';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import type {ModelOverlapProgress} from '../../src/app/modelOverlapTask';
import type {FlatFoldResult} from '../../src/core/types';

function sheet(width:number):FlatFoldResult {
 return {
  geometry:{status:'ready',message:'',vertices:[[0,0],[width,0],[width,10],[0,10]],faces:[[0,1,2,3]]},
  layers:{status:'solved',message:'',faceOrders:[]},warnings:[]
 };
}

function preview(result:FlatFoldResult){
 const before=structuredClone(result),proof=flatExactProof(result),progress:ModelOverlapProgress[]=[];
 const expected=modelOverlapRegions(result);
 const reply=computeModelSurface({result},event=>progress.push(event));
 assert.deepEqual(reply,{status:'complete',analysis:expected});
 assert.deepEqual(progress,[{stage:'coverage',pass:1,epsilon:expected.epsilon}]);
 assert.deepEqual(result,before);
 assert.equal(flatExactProof(result),proof);
 return expected;
}

test('preview polygons survive a solver proof, structured clone and actual vertex edit',()=>{
 const result=computeFlatFold(blankDoc('预览',100,100)),proof=flatExactProof(result);
 assert.ok(proof);
 const snapshot=structuredClone(result);
 assert.equal(flatExactProof(snapshot),undefined);
 assert.deepEqual(preview(result),preview(snapshot));
 const draft=moveFoldedVertices(result,{group:[0],selected:[0]},[1,1]);
 assert.equal(draft.layers.status,'unknown');
 assert.equal(preview(draft).cells.length,1);
 const surface=computeModelSurface({result,side:'back',bothSides:true});
 assert.ok(surface.status==='complete'&&surface.exact&&surface.opposite);
 assert.equal(surface.exact.side,'back');
 assert.equal(surface.opposite.exact.side,'front');
 assert.equal(flatExactProof(result),proof);
});

test('preview reports a thin-only sheet even when no polygon survives display precision',()=>{
 const result=sheet(5e-9);
 const analysis=preview(result);
 assert.equal(analysis.cells.length,0);
 assert.equal(analysis.omittedThinRegions,1);
 assert.deepEqual(computeModelSurface({result,bothSides:false}),{status:'complete',analysis});
 const surface=computeModelSurface({result,bothSides:true});
 assert.ok(surface.status==='complete'&&surface.exact&&surface.opposite);
 assert.equal(surface.exact.side,'front');
 assert.equal(surface.opposite.exact.side,'back');
 assert.equal(surface.exactAnalysis.verifiedCells,1);
 assert.equal(surface.opposite.exactAnalysis.verifiedCells,1);
 assert.equal(surface.exact.sourceEdgeIds.length,4);
 assert.equal(surface.opposite.exact.sourceEdgeIds.length,4);
 assert.deepEqual(preview(result),analysis);
});

test('mixed draft exposes the wide polygon and an omission count without attempting certification',()=>{
 const result=sheet(5e-9);
 result.geometry.vertices.push([10,0],[20,0],[20,10],[10,10]);
 result.geometry.faces.push([4,5,6,7]);
 result.layers={status:'unknown',message:''};
 const analysis=preview(result);
 assert.equal(analysis.omittedThinRegions,1);
 assert.deepEqual(analysis.cells.map(cell=>cell.faces),[[1]]);
 for(const options of [{side:'front'},{side:'back'},{bothSides:true}] as const){
  assert.equal(computeModelSurface({result,...options}).status,'error');
 }
 result.layers={status:'solved',message:'',faceOrders:[]};
 assert.deepEqual(preview(result),analysis);
 const surface=computeModelSurface({result,side:'back'});
 assert.ok(surface.status==='complete'&&surface.exact);
 assert.equal(surface.exactAnalysis.verifiedCells,2);
 assert.equal(surface.exact.coveredCellCount,2);
});

test('bothSides alone requests a complete front/back pair on the lightweight path',()=>{
 const result=sheet(10);
 result.geometry.faces.push([0,1,2,3]);
 result.layers.faceOrders=[[0,1,1]];
 const pair=computeModelSurface({result,bothSides:true});
 assert.ok(pair.status==='complete'&&!pair.exact&&pair.regions&&pair.opposite);
 assert.deepEqual(pair,computeModelSurface({result,bothSides:true,side:'front'}));
 const back=computeModelSurface({result,side:'back'});
 assert.ok(back.status==='complete'&&!back.exact);
 assert.deepEqual(pair.opposite.regions,back.regions);
 assert.notDeepEqual(pair.regions,back.regions);
});

test('preview depth does not certify a missing order or allow invalid geometry',()=>{
 const result=sheet(10);
 result.geometry.faces.push([0,1,2,3]);
 assert.equal(preview(result).maxDepth,2);
 for(const options of [{side:'front'},{side:'back'},{bothSides:true}] as const){
  assert.equal(computeModelSurface({result,...options}).status,'error');
 }
 result.geometry.faces[0][0]=99;
 assert.throws(()=>computeModelSurface({result}),/索引无效/);
});
