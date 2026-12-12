import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync, readFileSync} from 'node:fs';
import {normalizeDiagramCP} from '../../src/app/diagramCP';
import {readIndexedDiagram, writeIndexedDiagram} from '../../src/app/diagramIndexedFile';
import {adoptDiagramPose, getDiagramStepInitialView, type DiagramProject} from '../../src/app/diagramProject';
import {createDiagramSpatialPoseAsync, prepareDiagramSpatialHistoryAsync, restoreDiagramSpatialLayers, validateDiagramSpatialPose} from '../../src/app/diagramSpatialPose';
import {diagramSpatialRetryAnchor} from '../../src/app/diagramStepInheritance';
import {resolveStartingFace} from '../../src/app/flatFoldSettings';
import {buildDiagramFold} from '../../src/core/geometry';

// Set ZHEZHI_HAT_CONTACT_FIXTURE to the original step-54 .zds, or put a copy
// at the path below. The private project is never written to by this test.
const supplied = process.env.ZHEZHI_HAT_CONTACT_FIXTURE;
const fixture = supplied || new URL('../../.runtime/regression-fixtures/hat-contact-54.zds', import.meta.url);
const skip = !supplied && !existsSync(fixture) ? '设置 ZHEZHI_HAT_CONTACT_FIXTURE 可运行真实工程回归' : false;
const fixtureHash = '788b1756deed93e8ebab09cf500214dd79402861dc9d9f4a0aea0f30efadc2bc';
const sha256 = (input:Uint8Array|string) => createHash('sha256').update(input).digest('hex');
const cpFingerprints = (project:DiagramProject) => project.states.map(s => [s.id, s.revision, sha256(JSON.stringify(s.doc))]);

test('帽子第 54 步自动校准、保存重开复核和错误折角对照', {skip}, async () => {
  const bytes = readFileSync(fixture);
  assert.equal(sha256(bytes), fixtureHash, '应使用首次计算第 54 步前的原始实件');
  const {project} = await readIndexedDiagram(new Blob([bytes]));
  const sourceCPs = cpFingerprints(project);
  const index = project.steps.findIndex(s => s.id === project.activeStepId);
  assert.equal(index, 53);
  const step = project.steps[index], prior = project.steps[index - 1].pose;
  assert.ok(prior?.spatial);
  assert.ok(!step.pose);
  const source = project.states.find(s => s.id === step.beforeId)!;
  const doc = normalizeDiagramCP(source.doc).doc;
  const origin = resolveStartingFace(doc, buildDiagramFold(doc).graph);
  assert.equal(origin.stale, false);
  const anchor = diagramSpatialRetryAnchor(project, index, source.id, doc, origin.face);
  assert.ok(anchor, '应继承上一步的固定纸面');
  const history = project.steps.slice(0, index + 1).flatMap(s => {
    const pose = s.paperStates?.spatial ?? s.paperStates?.flat ?? s.pose;
    return pose ? [pose] : [];
  });
  if (history.at(-1) !== prior) history.push(prior);
  // The calculation worker receives a clone, distinct from the project being saved.
  const inputs = structuredClone({history, prior});
  await prepareDiagramSpatialHistoryAsync(inputs.history);
  const compute = (cp:typeof doc) => createDiagramSpatialPoseAsync(cp, origin.face, anchor, inputs.prior, inputs.prior.spatial!.camera);
  const solved = await compute(doc);
  assert.equal(solved.result.geometry.status, 'ready');
  assert.equal(solved.result.geometry.faces.length, 174);
  assert.equal(solved.result.layers.status, 'solved');
  assert.equal(solved.spatial.flatHingeCalibration, 2);
  assert.ok((solved.result.layers.faceOrders?.length ?? 0) > 0);

  const view = getDiagramStepInitialView(project, step.id);
  const adopted = adoptDiagramPose(project, step.id, source.id, solved.result, view, solved.spatial);
  const savedPose = adopted.steps[index].pose!;
  const reloaded = (await readIndexedDiagram(await writeIndexedDiagram(adopted))).project;
  // Indexed chunks are immutable. Restoration runs on a worker clone.
  const reopened = structuredClone(reloaded.steps[index].pose!);
  assert.equal(reopened.sourceStateId, source.id);
  assert.deepEqual(reopened.sourceDoc, source.doc);
  assert.deepEqual(cpFingerprints(reloaded), sourceCPs);
  validateDiagramSpatialPose(reopened, true);
  restoreDiagramSpatialLayers(reopened, inputs.prior);
  assert.equal(reopened.spatial?.flatHingeCalibration, 2);
  assert.deepEqual(reopened.spatial?.vertices, savedPose.spatial?.vertices);
  assert.deepEqual(reopened.result.layers.faceOrders, savedPose.result.layers.faceOrders);
  assert.equal(reopened.result.layers.status, 'solved');
  assert.deepEqual(reopened.spatial?.camera, savedPose.spatial?.camera);
  assert.deepEqual(reopened.view, savedPose.view);

  const wrong = structuredClone(doc);
  const crease = wrong.segments.find(s => s.assignment === 'V' && s.angle === 90);
  assert.ok(crease);
  crease.angle = 80;
  await assert.rejects(compute(wrong), /目标折角无法闭合/);
  assert.equal(crease.angle, 80);
  assert.deepEqual(cpFingerprints(project), sourceCPs);
  assert.equal(sha256(readFileSync(fixture)), fixtureHash);
});
