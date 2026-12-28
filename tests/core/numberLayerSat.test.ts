import test from 'node:test'
import assert from 'node:assert/strict'
import {solveNumberLayerSat as solve} from '../../src/core/numberLayerSat'

test('层序 SAT 处理空式、重复文字、永真式与根层矛盾', () => {
  assert.deepEqual(solve(0, []), new Int8Array([0]))
  assert.equal(solve(0, [[]]), 'unsat')
  assert.deepEqual(solve(2, [[1, 1], [-1, -2], [2, -2]], 0), new Int8Array([0, 1, -1]))
  assert.equal(solve(2, [[1], [-1, 2], [-2]], 0), 'unsat')
  for (const lit of [0, -3, 1.5]) assert.throws(() => solve(2, [[lit]]), RangeError)
})

test('层序 SAT 预算用尽时保留未知状态，完整计算能证明无解', () => {
  const clauses = [[1, 2], [-1, 2], [1, -2], [-1, -2]]
  assert.equal(solve(2, clauses, 1), 'unknown')
  assert.equal(solve(2, clauses), 'unsat')
})

test('层序 SAT 与小规模穷举结果一致且不改写输入', () => {
  let seed = 24819
  const random = (bound: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return Math.floor(seed / 2 ** 32 * bound)
  }
  for (let i = 0; i < 500; i++) {
    const n = 3 + random(6)
    const clauses = Array.from({length: random(n * 7)}, () =>
      Object.freeze(Array.from({length: 2 + random(4)}, () => (random(2) ? 1 : -1) * (1 + random(n)))))
    const check = (truth: (v: number) => boolean) =>
      clauses.every(c => c.some(lit => truth(Math.abs(lit)) === (lit > 0)))
    const result = solve(n, clauses)
    if (typeof result === 'string') {
      assert.equal(result, 'unsat')
      for (let mask = 0; mask < 1 << n; mask++) assert.equal(check(v => !!(mask & (1 << (v - 1)))), false)
    } else {
      assert.equal(result[0], 0)
      assert.ok(result.slice(1).every(v => Math.abs(v) === 1))
      assert.ok(check(v => result[v] === 1))
    }
  }
})
