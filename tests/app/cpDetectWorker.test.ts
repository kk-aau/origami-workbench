import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {CpDetectClient, type CpDetectRequest} from '../../src/app/cpDetectClient';
import {candidateTopology, reviewProject, solveCandidate} from '../../src/app/cpDetectPipeline';
import {runPixelInference} from '../../src/app/cpDetectPixelInference';
import {readPixelModel} from '../../src/app/cpDetectModel';
import {importDocument} from '../../src/core/formats';
import {
  initSync, cp_detect_auto_rectify_rgba, cp_detect_manual_rectify_pixel_rgba,
  cp_detect_decode_pixel_evidence, cp_detect_solve_exact_to_fold,
} from '../../src/wasm/cpdetect/oristudio_cp_detect_wasm.js';

class TestWorker {
  onmessage: ((event: {data: unknown}) => void) | null = null;
  onerror: ((event: {message: string}) => void) | null = null;
  onmessageerror: (() => void) | null = null;
  requests: CpDetectRequest[] = [];
  stopped = 0;
  terminate() { this.stopped++; }
  postMessage(request: CpDetectRequest) { this.requests.push(structuredClone(request)); }
  emit(data: unknown) { this.onmessage?.({data}); }
}
const completed = (id: number) => ({type: 'result', op: 'solve', id, value: {ok: true, text: '测试完成'}});

test('切换、停止、关闭会真正终止线程，重试携带原输入并丢弃旧进度和结果', async () => {
  const workers: TestWorker[] = [], progress: string[] = [];
  const client = new CpDetectClient(p => progress.push(p.stage), () => {
    const worker = new TestWorker();
    workers.push(worker);
    return worker as unknown as Worker;
  });
  const first = client.solve('input-A', 'auto');
  const late = workers[0].onmessage!;
  const second = client.solve('input-B', 'manual');
  await assert.rejects(first, {name: 'AbortError'});
  client.cancel();
  await assert.rejects(second, {name: 'AbortError'});
  const retry = client.solve('input-B', 'manual');
  const current = workers[2];
  assert.deepEqual(current.requests[0], {id: 3, op: 'solve', solveInput: 'input-B', mode: 'manual'});
  late({data: completed(1)});
  late({data: {id: 1, type: 'progress', progress: {stage: 'model'}}});
  current.emit(completed(2));
  current.emit({id: 3, type: 'progress', progress: {stage: 'solve', loaded: 0, total: 0}});
  current.emit(completed(3));
  assert.equal((await retry).ok, true);
  assert.deepEqual(progress, ['solve']);
  client.cancel();
  client.cancel();
  assert.deepEqual(workers.map(w => w.stopped), [1, 1, 1]);
  assert.ok(workers.every(w => !w.onmessage && !w.onerror && !w.onmessageerror));
});

test('启动、发送、进度观察、通信或推理异常后可在新线程重试', async () => {
  const workers: TestWorker[] = [];
  let attempts = 0;
  const client = new CpDetectClient(async () => { throw new Error('进度异常'); }, () => {
    if (++attempts === 1) throw new Error('启动失败');
    const worker = new TestWorker();
    if (attempts === 2) worker.postMessage = () => { throw new Error('发送失败'); };
    workers.push(worker);
    return worker as unknown as Worker;
  });
  const start = () => client.solve('input', 'manual');
  await assert.rejects(start(), /启动失败/);
  await assert.rejects(start(), /发送失败/);
  let pending = start();
  workers[1].emit({id: 3, type: 'progress', progress: {stage: 'solve'}});
  await assert.rejects(pending, /进度异常/);
  pending = start();
  workers[2].onmessageerror!();
  await assert.rejects(pending, /无法读取/);
  pending = start();
  workers[3].onerror!({message: '线程崩溃'});
  await assert.rejects(pending, /线程崩溃/);
  pending = start();
  workers[4].emit({id: 6, type: 'error', message: '模型异常'});
  await assert.rejects(pending, /模型异常/);
  pending = start();
  workers[5].emit({id: 7, type: 'unknown'});
  await assert.rejects(pending, /无效结果/);
  assert.ok(workers.every(w => w.stopped === 1));
  pending = start();
  workers[6].emit(completed(8));
  assert.equal((await pending).ok, true);
  client.cancel();
});

test('自选模型不接受长度错误或同长伪文件', async () => {
  await assert.rejects(readPixelModel(new File(['1'], 'model.onnx'), () => {}), /大小/);
  const data = new Uint8Array(1_553_712);
  let loaded = 0;
  await assert.rejects(readPixelModel(new File([data], 'model.onnx'), n => {loaded = n;}), /SHA-256/);
  assert.equal(loaded, data.length);
});

test('内置模型只读取工坊本地文件，核对随附清单、模型指纹和阈值', async t => {
  const base = '/models/cp-detector/workbench-synthetic-v1/';
  const directory = new URL('../../public' + base, import.meta.url);
  const manifest = JSON.parse(readFileSync(new URL('manifest.json', directory), 'utf8'));
  const bytes = readFileSync(new URL('model.onnx', directory));
  const requests: string[] = [];
  t.mock.method(globalThis, 'fetch', async (path: string, options: RequestInit) => {
    requests.push(path);
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.redirect, 'error');
    if (path === base + 'manifest.json') return Response.json(manifest);
    assert.equal(path, base + 'model.onnx');
    return new Response(bytes);
  });
  const progress: number[] = [];
  const loaded = await readPixelModel(undefined, n => progress.push(n));
  assert.deepEqual(requests, [base + 'manifest.json', base + 'model.onnx']);
  assert.equal(loaded.threshold, manifest.inference.threshold);
  assert.equal(loaded.bytes.length, manifest.model.size_bytes);
  assert.equal(progress.at(-1), bytes.length);
  bytes[0] ^= 1;
  await assert.rejects(readPixelModel(undefined, () => {}), /SHA-256/);
  manifest.model.url = 'https://example.invalid/model.onnx';
  await assert.rejects(readPixelModel(undefined, () => {}), /清单/);
  assert.equal(requests.length, 5);
});

test('像素管线分块、顶点和概率平面，成功与张量形状错误均释放资源', async () => {
  const image = {width: 512, height: 512, data: new Uint8ClampedArray(512 * 512 * 4).fill(255)};
  const pixels = 512 * 512, progress: number[] = [];
  let released = 0, n = 0;
  const dispose = () => { released++; };
  const session = {
    inputNames: ['image'], outputNames: ['vertices'],
    async run() {
      const data = new Float32Array(5 * pixels);
      data.fill(-20, 0, pixels);
      if (++n === 1) data[(64 + 255) * 512 + 64 + 255] = 10;
      return {vertices: {data, dims: [1, n === 5 ? 4 : 5, 512, 512], dispose}};
    },
  };
  const run = () => runPixelInference(session, (data, dims) => ({data, dims, dispose}), image, 0.35, 'vertices',
    (done, total) => {assert.equal(total, 4); progress.push(done);});
  const result = await run();
  assert.deepEqual(progress, [1, 2, 3, 4]);
  assert.equal(result.vertices.length, 1);
  assert.equal(result.vertices[0].x, 255);
  assert.equal(result.crease[pixels - 1], 0.5);
  assert.equal(result.auxiliary[0], 0.5);
  assert.equal(released, 8);
  await assert.rejects(run(), /shape/);
  assert.equal(released, 10);
});

test('真实 WASM 矫正、像素证据解码、手动求解和修复底图按纸边对齐', () => {
  const wasm = readFileSync(new URL('../../src/wasm/cpdetect/oristudio_cp_detect_wasm_bg.wasm', import.meta.url));
  initSync({module: wasm});
  const size = 1024;
  const image = new Uint8Array(size * size * 4).fill(255), crease = new Float32Array(size * size);
  for (let y = 32; y <= 992; y++) for (let x = 32; x <= 992; x++) {
    const i = y * size + x;
    if (x === 32 || y === 32 || x === 992 || y === 992) image.fill(0, i * 4, i * 4 + 3);
    if (Math.abs(x - y) <= 1) {
      crease[i] = 1;
      image.fill(0, i * 4 + 1, i * 4 + 3);
    }
  }
  const auto = cp_detect_auto_rectify_rgba(image, size, size, size);
  const quad = JSON.parse(auto.reportJson()).source_quad;
  auto.free();
  assert.ok(Math.abs(quad.top_left.x - 32) < 1);
  const manual = cp_detect_manual_rectify_pixel_rgba(image, size, size, size, JSON.stringify(quad));
  assert.equal(manual.rgba().length, image.length);
  manual.free();
  const decoded = cp_detect_decode_pixel_evidence(image, crease, new Float32Array(crease.length), size, '[]', true, null);
  const compiler = decoded.report.quality_report.compiler_report;
  assert.deepEqual(candidateTopology(compiler.topology_diagnostics), {blocked: false, repairSites: 0});
  assert.equal(JSON.parse(decoded.fold_json).cp_detector.source, 'exact_solve_candidate');
  const input = JSON.stringify(compiler.exact_solve_input);
  const immediate = cp_detect_solve_exact_to_fold(input, '{"timeout_seconds":0}');
  assert.equal(immediate.solved.movement_report.timed_out, true);
  const result = solveCandidate(input, 'manual');
  assert.ok(result.ok && result.exact && result.foldJson);
  const fold = JSON.parse(result.foldJson);
  assert.equal(fold.cp_detector.exact_solve.movement_report.timeout_seconds, -1);
  assert.deepEqual(fold.edges_assignment, ['B', 'B', 'B', 'B', 'M']);
  // PNG 文件头夹具只检验工程封装、尺寸和配准，不代替浏览器图像编解码。
  const head = Buffer.alloc(33);
  head.write('89504e470d0a1a0a0000000d49484452', 'hex');
  head.writeUInt32BE(size, 16); head.writeUInt32BE(size, 20);
  const project = reviewProject(result.foldJson, '对角线', 'data:image/png;base64,' + head.toString('base64'), 1);
  const {doc} = importDocument(project, 'json');
  assert.equal(doc.name, '对角线');
  assert.equal(doc.background?.opacity, 0.5);
  const {origin, axis} = doc.background!.placement;
  assert.equal(origin[0] + 32 * axis[0], 0);
  assert.ok(Math.abs(origin[1] + 992 * axis[0] - 1) <= Number.EPSILON);
  const direct = importDocument(reviewProject(result.foldJson, '定稿'), 'json').doc;
  assert.equal(direct.name, '定稿');
  assert.equal(direct.background, undefined);
  assert.deepEqual(direct.paper, {width:300, height:300});
  const reviewed = importDocument(reviewProject(result.foldJson, '自选尺寸', doc.background!.dataUrl, 240), 'json').doc;
  assert.equal(reviewed.name, '自选尺寸');
  assert.deepEqual(reviewed.paper, {width:240, height:240});
  assert.deepEqual(reviewed.background!.placement, {origin:[-8,-8],axis:[0.25,0]});
  for (const [copy, scale] of [[direct,300],[reviewed,240]] as const) {
    assert.equal(copy.segments.length,doc.segments.length);
    for (const [i,line] of copy.segments.entries()) {
      const original=doc.segments[i];
      assert.deepEqual(line.a,original.a.map(n=>n*scale));
      assert.deepEqual(line.b,original.b.map(n=>n*scale));
      assert.equal(line.assignment,original.assignment);
      assert.equal(line.angle,original.angle);
    }
  }
  for(const side of [0, -1, NaN, Infinity])assert.throws(()=>reviewProject(result.foldJson!, '检查',undefined,side),/边长/);
});

test('自动预算、未接受及部分解保留，手动完整主求解先于上游提案回退', () => {
  const options: Array<{timeout_seconds: number; work_budget: number | null; recognition_fallback: boolean}> = [];
  const run = (_: string, args: string) => {
    options.push(JSON.parse(args));
    if (options.length === 3) return {solved: {status: 'ambiguous', movement_report: {accepted: true}}, fold: {approximate: true}};
    return {solved: {status: 'failed', movement_report: {timed_out: true}}, fold: {failed: true}, partial_fold: {partial: true}};
  };
  const auto = solveCandidate('input', 'auto', run);
  assert.equal(auto.ok, false);
  assert.equal(auto.foldJson, undefined);
  assert.equal(auto.partialFoldJson, '{"partial":true}');
  const manual = solveCandidate('input', 'manual', run);
  assert.equal(manual.ok, true);
  assert.equal(manual.exact, false);
  assert.match(manual.text, /近似/);
  assert.equal(manual.foldJson, '{"approximate":true}');
  assert.deepEqual(options.map(o => [o.timeout_seconds, o.work_budget, o.recognition_fallback]), [
    [25, null, true], [-1, null, false], [-1, null, true],
  ]);
  assert.deepEqual(candidateTopology({blockers: [], combinatorial: {
    odd_degree_vertices: [1, 2], maekawa_failures: [1], boundary_failures: [2, 3],
    degenerate_edges: [[3, 4]], unmodeled_crossings: [[5, 6]],
  }}), {blocked: false, repairSites: 5});
});
