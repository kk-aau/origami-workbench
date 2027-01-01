import assert from 'node:assert/strict';
import test from 'node:test';
import { spectrum, type TreeEdges } from '../../src/app/explori/spectral';
import { mergedEdges, rank, rankVector, type MatchCandidate } from '../../src/app/explori/rank';

const irregular = [[9,12,2.5],[9,1000,.75],[9,1234,.2],[1234,55,1.1],[1234,91,1.4142],[55,7,.6]] as const;
const star = [[0,1,1],[0,2,1],[0,3,1],[0,4,1]] as const;
const close = (n: number, expected: number, tolerance = 1e-7) =>
  assert.ok(Math.abs(n - expected) < tolerance, `${n} != ${expected}`);

// Reference samples from SEARCH-22.5 9733600 extract_eigenvalues + compute_wks_signature (SciPy).
test('ExplOri CWKS agrees with the generalized Laplacian for asymmetric, repeated and stiff modes', () => {
  const cases: [TreeEdges, number[]][] = [
    [irregular, [.00631493004,.03756429628,.08528212458,.18731337786,.39082810283,.85893332958]],
    [star, [.0001866924,.07167104632,.09853503108,.20237286389,.39695692062,.86523598433]],
    [[[0,3,.5],[1,3,.5],[2,4,.2928932188134524],[3,4,.20710678118654757],
      [4,5,.20710678118654757],[4,6,.2928932188134524]],
      [.00300418818,.05296739936,.08708551526,.1943564117,.39617645741,.85748124123]],
    [[[0,1,1e-5],[0,2,.15],[0,3,1],[3,4,.18],[3,5,.38],[3,6,.32]],
      [.0012415112,.0029997034,.07003586739,.16515123844,.37642434239,.8610202074]],
  ];
  for (const [edges, expected] of cases) {
    const vector = spectrum(edges);
    assert.equal(vector.length, 64);
    assert.equal(vector[63], 1);
    assert.ok(vector.every((v,i) => v >= (vector[i-1] ?? 0)));
    [0,7,16,27,39,51].forEach((j,i) => close(vector[j], expected[i]));
  }
});

test('ExplOri handles long chains without recursive graph traversal or trimming edges', () => {
  const chain = Array.from({length:4096}, (_,i) => [i,i+1,1] as const);
  assert.equal(mergedEdges(chain),1);
  assert.equal(spectrum(chain)[63],1);
  assert.notDeepEqual(spectrum(chain),spectrum([[0,1,4096]]));
});

test('ExplOri uses ceil at the actual subdivision boundary without rounding unequal lengths', () => {
  const equal: TreeEdges = [...star,[0,5,1]];
  const longer: TreeEdges = [[0,1,1 + Number.EPSILON],...equal.slice(1)];
  close(spectrum(equal)[51], .87180787325);
  close(spectrum(longer)[51], .86862790585);
});

test('ExplOri reproduces Python 3.11 subdivision at both sides of an accumulated-length boundary', () => {
  // Two library trees whose segment counts change with a compensated total.
  const book: TreeEdges = [[0,2,.2],[1,2,.2],[2,5,.1],[3,5,.1],[4,5,.1],[5,6,.1],[5,7,.1],
    [5,8,.1],[5,9,.30000000000000004],[5,12,.30000000000000004],[8,10,.2],[8,11,.2]];
  const diag: TreeEdges = [[0,8,.4459029062228063],[1,9,.3693980625181295],[2,4,.07650484370467686],
    [3,4,.07650484370467686],[4,6,.18469903125906473],[4,8,.26120387496374164],
    [5,7,.15300968740935378],[7,8,.031689343849711005],[7,12,.3693980625181295],
    [8,9,.031689343849711005],[8,10,.07650484370467692],[9,11,.15300968740935378]];
  close(spectrum(book)[51], .829416215419769);
  close(spectrum(diag)[51], .85581362247467);
});

test('ExplOri accepts sparse labels and is invariant to relabeling, scale and traversal order', () => {
  const changed = [...irregular].reverse().map(([a,b,l]) => [b+1e12,a+1e12,l*16] as const);
  assert.deepEqual(spectrum(irregular), spectrum(changed));
  assert.equal(mergedEdges(changed), 5);
  assert.equal(mergedEdges([[0,1,2],[1,2,1],[2,3,1]]), 1);
});

test('ExplOri validates the undirected tree before spectral analysis or edge counting', () => {
  const invalid: TreeEdges[] = [
    [], [[1,1,1]], [[0,1,1],[1,0,1]], [[0,1,1],[2,3,2]], [[0,1,1],[1,2,1],[2,0,1]],
    [[0,-1,2]], [[0,1.5,2]], [[0,1,Infinity]], [[0,1,NaN]], [[0,1,0]], [[0,1,-1]],
  ];
  for (const edges of invalid) {
    assert.throws(() => spectrum(edges));
    assert.throws(() => mergedEdges(edges));
  }
});

test('ExplOri uses squared L2, a base-10 distance term and a natural-log edge ratio', () => {
  const candidates = [star,irregular].map((tree,i) =>
    ({id:String(i), vector:spectrum(tree), edges:mergedEdges(tree), hash:String(i)}));
  const result = rank(irregular, candidates, 5, 50);
  assert.deepEqual(result, rankVector(spectrum(irregular),5,candidates,5,50));
  assert.deepEqual(result[0], { id:'1', score:-6, distance:0, quality:'excellent' });
  close(result[1].distance,.01240146621152);
  close(result[1].score,-1.4937113957);
  assert.equal(result[1].quality,'fair');
});

const profile = (delta = 0) => {
  const values = new Float64Array(64);
  values[0] = delta;
  values.fill(1,1);
  return values;
};
function hit(id: string, delta: number, edges = 5, hash = id): MatchCandidate {
  return {id, vector:profile(delta), edges, hash};
}

test('ExplOri reranks only the requested pool and deduplicates CPs after scoring, with stable fallback', () => {
  const candidates = [
    hit('C',.15), hit('A',.05,50,'same'), hit('B',.1,5,'same'), hit('D',.15), hit('E',.12,50),
  ];
  const ids = (limit: number, pool: number) =>
    rankVector(profile(),5,candidates,limit,pool).map(m => m.id);
  assert.deepEqual(ids(2,2), ['A','E']);
  assert.deepEqual(ids(2,3), ['B','E']);
  assert.deepEqual(ids(2,5), ['B','C']);
  assert.deepEqual(ids(3,4), ['B','C','E']);
  assert.deepEqual(ids(8,50), ['B','C','D','E']);
  assert.deepEqual(candidates.map(c => c.id), ['C','A','B','D','E']);
});

test('ExplOri labels quality in score order and rejects corrupted candidate records', () => {
  const matches = rankVector(profile(),5,[.01,.04,.2,.5,.8].map((d,i)=>hit(String(i),d)),5,50);
  assert.deepEqual(matches.map(m=>m.quality),['excellent','good','fair','weak','poor']);
  assert.deepEqual(rankVector(profile(),5,[],5,50),[]);
  assert.throws(()=>rankVector([1],5,[],5,50));
  assert.throws(()=>rankVector(profile(),5,[],0,50));
  for (const candidate of [hit('x',NaN),hit('x',0,0),hit('x',0,5,''),{...hit('x',0),vector:[1]}]) {
    assert.throws(()=>rankVector(profile(),5,[candidate],5,50));
  }
});
