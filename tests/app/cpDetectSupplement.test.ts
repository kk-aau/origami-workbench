import assert from 'node:assert/strict';
import {test} from 'node:test';
import {supplementEvidence, validateSupplement} from '../../src/app/cpDetectSupplement';
import type {PixelEvidence, PixelSession, PixelTensor} from '../../src/app/cpDetectPixelInference';

const size = 1024;
function image() {
  return {width: size, height: size, data: new Uint8ClampedArray(4 * size ** 2).fill(255)} as ImageData;
}
function evidence(): PixelEvidence {
  return {
    vertices: [{x: 992, y: 64, score: .93, kind: 'boundary_contact', boundary_side: 'right'}],
    crease: new Float32Array(size ** 2), auxiliary: new Float32Array(size ** 2), tiles: 9, inferenceMs: 1,
  };
}

test('缩放视图在纸面坐标下拼接四个独占区，只增强折痕通道，原始证据不变', async () => {
  const source = image(), original = evidence();
  source.data[(32 * size + 33) * 4] = 0;
  original.crease[0] = 1;
  original.auxiliary[50] = .75;
  let calls = 0, disposed = 0;
  const tensor = (data: Float32Array, dims: number[]) => ({data, dims, dispose() { disposed++; }});
  const progress: number[][] = [];
  const session: PixelSession = {
    inputNames: ['image'], outputNames: ['vertices'],
    async run({image: input}) {
      assert.deepEqual(input.dims, [1, 3, 512, 512]);
      if (!calls) {
        // 有效区起点是矫正图 (32,32)，下一列回映到 x=33.25。
        assert.equal(input.data[64 * 512 + 65], .25);
        assert.equal(input.data[512 ** 2 + 64 * 512 + 65], 1);
        assert.equal(input.data[0], 1);
      }
      const output = new Float32Array(5 * 512 ** 2).fill(-20);
      output.fill(calls++, 3 * 512 ** 2, 4 * 512 ** 2);
      return {vertices: tensor(output, [1, 5, 512, 512]), extra: tensor(new Float32Array(1), [1])};
    },
  };
  const result = await supplementEvidence(session, tensor, source, original, (n, total) => progress.push([n, total]));
  assert.deepEqual(progress, [[1, 4], [2, 4], [3, 4], [4, 4]]);
  assert.equal(disposed, 12);
  assert.equal(result.tiles, 13);
  assert(result.inferenceMs >= original.inferenceMs);
  assert.equal(result.vertices, original.vertices);
  assert.equal(result.auxiliary, original.auxiliary);
  assert.equal(result.auxiliary[50], .75);
  assert.notEqual(result.crease, original.crease);
  assert.equal(result.crease[0], 1);
  const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));
  for (const [x, y, expected] of [[32, 32, .5], [511, 32, .4 + .2 * sigmoid(1)], [512, 32, sigmoid(1)],
    [32, 512, sigmoid(2)], [512, 512, sigmoid(3)], [1023, 1023, sigmoid(3)]]) {
    assert(Math.abs(result.crease[y * size + x] - expected) < 1e-6);
    assert.equal(original.crease[y * size + x], 0);
  }
});

test('推理报错、输出形状错误及非有限值均中止复核并释放已创建张量', async () => {
  const source = image(), original = evidence();
  for (const failure of ['run', 'shape', 'nan']) {
    let disposed = 0;
    const tensor = (data: Float32Array, dims: number[]): PixelTensor => ({data, dims, dispose() { disposed++; }});
    const session: PixelSession = {
      inputNames: ['image'], outputNames: ['vertices'],
      async run() {
        if (failure === 'run') throw new Error('推理失败');
        const data = new Float32Array(5 * 512 ** 2).fill(NaN);
        return {vertices: tensor(data, failure === 'shape' ? [1] : [1, 5, 512, 512])};
      },
    };
    await assert.rejects(supplementEvidence(session, tensor, source, original), /推理失败|尺寸无效|无效数值/);
    assert.equal(disposed, failure === 'run' ? 1 : 2);
    assert(original.crease.every(x => x === 0));
  }
});

function graph() {
  return {
    vertices_coords: [[0, 0], [1, 0], [1, 1], [0, 1], [.25, .5], [.75, .5], [.25, .75], [.75, .75]],
    edges_vertices: [[0, 1], [1, 2], [2, 3], [3, 0], [0, 4], [5, 2], [3, 6], [7, 2]],
    edges_assignment: ['B', 'B', 'B', 'B', 'V', 'V', 'M', 'M'],
  };
}
function add(g: ReturnType<typeof graph>, a: number, b: number, assignment: string) {
  g.edges_vertices.push([a, b]);
  g.edges_assignment.push(assignment);
  return g;
}
function stroke(source: ImageData, y = 512, color = 'M', from = 272, to = 752) {
  for (let x = from; x <= to; x++) {
    const pixel = 4 * (y * size + x);
    source.data.set(color === 'M' ? [240, 30, 20, 255] : [20, 60, 230, 255], pixel);
  }
  return source;
}
const compare = (source: ImageData, candidate = add(graph(), 4, 5, 'M'), original = graph()) =>
  validateSupplement(source, JSON.stringify(original), JSON.stringify(candidate));

test('原边顺序和书写方向可变，端点索引与山谷不变，新增线必须全部有原图支持', () => {
  const source = stroke(image());
  const candidate = add(add(graph(), 5, 4, 'M'), 6, 7, 'V');
  candidate.edges_vertices[4].reverse();
  candidate.edges_vertices.reverse();
  candidate.edges_assignment.reverse();
  assert.equal(compare(source), 1);
  assert.equal(compare(source, graph()), 0);
  assert.equal(compare(source, candidate), 0);
  stroke(source, 752, 'V');
  assert.equal(compare(source, candidate), 2);
  assert.equal(validateSupplement(source, '{}', 'bad json'), 0);
});

test('拒绝丢线、换点、改山谷、改纸边、重复线、大幅漂移或无明确线型的新增边', () => {
  const source = stroke(stroke(image()), 752, 'V');
  const candidate = () => add(add(graph(), 4, 5, 'M'), 6, 7, 'V');
  const lost = candidate();
  lost.edges_vertices.shift();
  lost.edges_assignment.shift();
  assert.equal(compare(source, lost), 0);
  const moved = candidate();
  moved.vertices_coords[4][0] += .3 / 960;
  assert.equal(compare(source, moved), 2);
  moved.vertices_coords[4][0] += 1 / 960;
  assert.equal(compare(source, moved), 0);
  const corner = candidate();
  corner.vertices_coords[0][0] = .2 / 960;
  assert.equal(compare(source, corner), 0);
  const collapsed = candidate(), previous = graph();
  previous.vertices_coords.push([.25, .5 - 1.2 / 960]);
  collapsed.vertices_coords.push([.25, .5 - .5 / 960]);
  assert.equal(compare(source, collapsed, previous), 0);
  const reassigned = candidate();
  reassigned.edges_assignment[4] = 'M';
  assert.equal(compare(source, reassigned), 0);
  const swapped = candidate();
  swapped.edges_vertices[4] = [0, 5];
  assert.equal(compare(source, swapped), 0);
  assert.equal(compare(source, add(candidate(), 5, 4, 'M')), 0);
  for (const kind of ['U', 'B', 'F', 'A']) assert.equal(compare(source, add(graph(), 4, 5, kind)), 0);
});

test('拒绝空白、错色、断口、平行线借色与大片同色背景', () => {
  assert.equal(compare(image()), 0);
  assert.equal(compare(stroke(image(), 512, 'V')), 0);
  assert.equal(compare(stroke(stroke(image(), 512, 'M', 272, 510), 512, 'M', 517, 752)), 0);
  assert.equal(compare(stroke(image(), 514)), 0);
  const solid = image();
  for (let y = 508; y <= 516; y++) stroke(solid, y);
  assert.equal(compare(solid), 0);
});

test('即使原图有墨迹，未建交点的交叉、穿过已有顶点或重叠也拒绝', () => {
  const source = stroke(image());
  const cross = add(graph(), 1, 3, 'V');
  assert.equal(compare(source, add(structuredClone(cross), 4, 5, 'M'), cross), 0);
  const through = graph();
  through.vertices_coords.push([.5, .5]);
  assert.equal(compare(source, add(structuredClone(through), 4, 5, 'M'), through), 0);
  const overlap = add(through, 4, 8, 'M');
  assert.equal(compare(source, add(structuredClone(overlap), 4, 5, 'M'), overlap), 0);
});
