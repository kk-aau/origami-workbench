import {test} from 'node:test';
import assert from 'node:assert/strict';
import {fillNumberLattice} from '../../src/app/numberOrigamiLattice';
import type {Point} from '../../src/core/types';

function boundary(n: number): Point[] {
  return Array.from({length: n*4}, (_, i) => {
    const k = i%n;
    return ([[k,0],[n,k],[n-k,n],[0,n-k]] as Point[])[Math.floor(i/n)];
  });
}

test('preserves a flat square, accepting optional repeated endpoint', () => {
  const ring = boundary(5);
  const flat = fillNumberLattice(5,ring,()=>0.5,{margin:0});
  assert.ok(flat);
  assert.equal(flat.peak,1);
  assert.deepEqual(flat,fillNumberLattice(5,[...ring,ring[0]],()=>0.5,{margin:0}));
  assert.deepEqual(flat.centers,Array.from({length:25},(_,i)=>[i%5,Math.floor(i/5)]));
});

test('rejects incompatible distances, nonintegral points and out-of-bounds paths', () => {
  const ring = boundary(4);
  for (const p of [[3,0],[1.5,0],[0,-1]] as Point[]) {
    ring[1] = p;
    assert.equal(fillNumberLattice(4,ring,()=>0.5,{margin:0}),null);
  }
});

test('preserves all perimeter pins and counts every triangle including coincident folds', () => {
  const n = 20, m = n+1;
  const source = boundary(n);
  const path = source.map(([x,y]): Point => [Math.min(x,n-x),Math.min(y%10,10-y%10)]);
  for (const margin of [0,1,2,3]) {
    let seed = 1;
    const result = fillNumberLattice(n,path,()=> (seed = Math.imul(seed,1664525)+1013904223 >>> 0)/2**32,{margin});
    assert.ok(result);
    const {vertices,centers,peak} = result;
    assert.equal(vertices.length,m*m);
    assert.equal(centers.length,n*n);
    assert.deepEqual(source.map(([x,y])=>vertices[x+y*m]),path);
    const counts = new Map<string,number>();
    centers.forEach(([x,y],f)=>{
      assert.ok(x>=-margin && x<15+margin && y>=-margin && y<5+margin);
      const i = f%n + Math.floor(f/n)*m;
      const corners = [i,i+1,i+m+1,i+m].map(k=>vertices[k]);
      corners.forEach(([a,b],j)=>{
        const [u,v] = corners[(j+1)%4];
        assert.equal(Math.abs(a-u)+Math.abs(b-v),1);
        assert.equal(Math.abs(2*a-2*x-1),1);
        assert.equal(Math.abs(2*b-2*y-1),1);
        const key = [x,y,a+u,b+v].join(',');
        counts.set(key,(counts.get(key)??0)+1);
      });
    });
    assert.equal(peak,Math.max(...counts.values()));
  }
});
