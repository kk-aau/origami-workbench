import test from 'node:test';
import assert from 'node:assert/strict';
import {traceModelBase,traceModelRecipe} from '../fixtures/materialTraceModel';
import {executeMaterialRecipe} from '../../src/core/materialRecipeExecution';
import {editMaterialFaces} from '../../src/core/materialFaceEdit';
import {inspectMaterialCurveModel} from '../../src/core/materialCurveModel';
import {inspectMaterialTopology} from '../../src/core/materialTopology';
import {computeFlatFold} from '../../src/core/flatFold';
import {flatExactProof,rememberFlatExactProof} from '../../src/core/flatExactProof';
import {flatExactProof as publicationProof,releaseFlatExactProof} from '../../src/app/flatExactProof';
import {flatFoldPublication} from '../../src/app/flatFoldPublication';

test('直线、射线和批量划分都只在编辑入口记录一次，重放不追加参数组',()=>{
  for(const kind of ['material-face-trace','material-face-ray','material-face-traces'] as const){
    const source=traceModelBase(),recipe=traceModelRecipe(source,kind);
    const before=structuredClone({source,recipe});
    const raw=executeMaterialRecipe(source,recipe);
    assert.equal(raw.doc.metadata?.materialCurveModel,undefined);
    assert.deepEqual(raw,editMaterialFaces(source,{...recipe,parametric:false}));
    const command={...recipe,parametric:true};
    assert.throws(()=>executeMaterialRecipe(source,command),/保存参数开关/);
    const recorded=editMaterialFaces(source,command);
    const saved=inspectMaterialCurveModel(recorded.doc);
    assert.ok(saved.ok);
    assert.equal(saved.model.groups.length,1);
    const group=saved.model.groups[0];
    assert.equal(Object.hasOwn(group.recipe,'parametric'),false);
    const replayed=executeMaterialRecipe(source,group.recipe);
    assert.deepEqual(replayed,raw);
    const indexed=inspectMaterialTopology(recorded.doc),geometry=inspectMaterialTopology(raw.doc);
    assert.ok(indexed.ok&&geometry.ok);
    assert.deepEqual(indexed.graph,geometry.graph);
    assert.deepEqual(indexed.foldedVertices,geometry.foldedVertices);
    assert.deepEqual({source,recipe},before);
  }
});

test('平折与纸面交付共享同一份证明，克隆、原地改动和释放均不会复用旧证明',()=>{
  const source=traceModelBase(),recipe=traceModelRecipe(source,'material-face-trace');
  const fold=computeFlatFold(executeMaterialRecipe(source,recipe).doc);
  const proof=flatExactProof(fold);
  assert.ok(proof,fold.layers.message);
  assert.equal(publicationProof(fold),proof);
  assert.equal(publicationProof(structuredClone(fold)),undefined);
  releaseFlatExactProof(fold);
  assert.equal(flatExactProof(fold),undefined);
  const incomplete={...proof.certificate,verifiedCells:proof.certificate.verifiedCells-1};
  assert.throws(()=>rememberFlatExactProof(fold,{...proof,certificate:incomplete}),/证书/);
  assert.equal(publicationProof(fold),undefined);
  rememberFlatExactProof(fold,proof);
  const vertex=fold.geometry.vertices[0],x=vertex[0];
  vertex[0]+=1;
  assert.equal(publicationProof(fold),undefined);
  vertex[0]=x;
  assert.equal(flatExactProof(fold),undefined);
  rememberFlatExactProof(fold,proof);
  const reply=flatFoldPublication(fold);
  assert.equal(reply.surface?.status,'complete');
  assert.ok(reply.surface?.opposite);
  assert.equal(flatExactProof(fold),undefined);
});
