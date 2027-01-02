import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {designResultDocument, newBaseDesign, type DesignResult} from '../../src/app/baseDesign';
import {computeDesignWasm} from '../../src/app/designWasm';
import {createOriKernel} from '../../src/app/oriKernelProtocol';
import {validatePrecreaseResult} from '../../src/app/precrease';
import {computePrecreaseWasm} from '../../src/app/precreaseWasm';

const box = newBaseDesign('box');
const build = {kind: 'box', action: 'build', project: box.model};
const quarters = {
  segments: [50,0,50,200,100,0,100,200,150,0,150,200], colors: [2,2,2], paper: [0,0,200,200],
  referenceRank: 3, approximate: false, landmarksFirst: false, grid: false,
};

test('both synchronous WASM kernels refuse a non-worker context before fetching', async t => {
  const fetch = t.mock.method(globalThis, 'fetch');
  await assert.rejects(computeDesignWasm(build), {status: 403});
  await assert.rejects(computePrecreaseWasm(quarters), {status: 403});
  assert.equal(fetch.mock.callCount(), 0);
});

test('the local WASM binaries implement the desktop design and precrease requests', async t => {
  // Node supplies neither a browser worker realm nor file: fetch. Adapt only
  // these two boundaries. All calculation runs in the actual Rust/C++ binaries.
  Object.defineProperty(globalThis, 'DedicatedWorkerGlobalScope', {
    configurable: true, value: class {static [Symbol.hasInstance](scope: unknown) {return scope === globalThis;}},
  });
  t.after(() => { Reflect.deleteProperty(globalThis, 'DedicatedWorkerGlobalScope'); });
  let corrupt = true;
  t.mock.method(globalThis, 'fetch', async (url: URL) => {
    assert.equal(url.protocol, 'file:');
    assert.match(url.pathname, /\/src\/wasm\/(design|precrease)\/[^/]+\.wasm$/);
    return new Response(corrupt ? 'corrupt' : await readFile(url), {headers: {'Content-Type':'application/wasm'}});
  });
  await assert.rejects(computeDesignWasm(build), {status: 503});
  await assert.rejects(computePrecreaseWasm(quarters), {status: 503});
  assert.ok(!Object.hasOwn(globalThis, '__zhezhiRfQuery'));
  corrupt = false;

  const tree = newBaseDesign('tree');
  const optimize = await computeDesignWasm({kind:'tree', project:tree.model, action:'optimize'}) as DesignResult;
  const built = await computeDesignWasm({kind:'tree', project:optimize.project, action:'build'}) as DesignResult;
  assert.ok(built.kind === 'tree' && built.snapshot.cp_status_report.status === 'has_full_cp');
  assert.ok(designResultDocument(tree, built).segments.length > 8);
  const exported = await computeDesignWasm({kind:'tree', project:built.project, action:'export'}) as DesignResult;
  assert.ok(exported.kind === 'tree' && exported.nativeFile);
  const reopened = await computeDesignWasm({kind:'tree', action:'import', text:exported.nativeFile}) as DesignResult;
  assert.ok(reopened.kind === 'tree');
  assert.deepEqual(reopened.project.edges, built.project.edges);

  const answer = await computeDesignWasm(build) as DesignResult;
  assert.ok(answer.kind === 'box' && answer.ready);
  assert.ok(designResultDocument(box, answer).segments.length > 20);
  const command = {type:'moveNodes', positions:[{id:1,x:5,y:6},{id:2,x:17,y:6}]};
  const edit = await computeDesignWasm({...build, action:'edit', command}) as DesignResult;
  assert.ok(edit.kind === 'box');
  assert.deepEqual(edit.project.design.layout, answer.project.design.layout);
  assert.deepEqual(edit.project.design.tree.nodes.filter(n => n.id === 1 || n.id === 2)
    .map(({id,x,y}) => ({id,x,y})), command.positions);
  await assert.rejects(computeDesignWasm({...build, action:'edit', command:{type:'unknown'}}), {status:422});

  const exact = validatePrecreaseResult(await computePrecreaseWasm(quarters)).sheets[0].sequence;
  assert.equal(exact?.status, 'complete');
  assert.equal(exact?.steps.length, 3);
  assert.ok(exact?.steps.every(step => step.witnesses.length > 0));
  const near = {...quarters, segments:[50.2,0,50.2,200], colors:[2]};
  const partial = validatePrecreaseResult(await computePrecreaseWasm(near)).sheets[0].sequence;
  assert.equal(partial?.status, 'partial_unsolved');
  const approx = validatePrecreaseResult(await computePrecreaseWasm({...near, approximate:true})).sheets[0].sequence;
  assert.equal(approx?.status, 'complete');
  assert.ok(approx && approx.diagnostics.rf_lines_folded > 0 && approx.steps.some(step => !step.exact));
  await assert.rejects(computePrecreaseWasm({...quarters, referenceRank:7}), {status:422});
  assert.ok(!Object.hasOwn(globalThis, '__zhezhiRfQuery'));

  for (const response of ['{', '{}', '{"result":null}', '{"result":{"kind":"tree","project":{}}}']) {
    const compute = createOriKernel('design', async () => () => response);
    await assert.rejects(compute(build), {status:422});
  }
});
