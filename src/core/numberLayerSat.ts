/**
 * Signed, 1-based face comparisons. Only a level-zero contradiction proves
 * unsatisfiability. A caller trying several geometries can budget conflicts.
 */
export function solveNumberLayerSat(
  variables: number,
  clauses: readonly (readonly number[])[],
  maxConflicts = Infinity,
): Int8Array | 'unsat' | 'unknown' {
  if (!Number.isSafeInteger(variables) || variables < 0 ||
      !(maxConflicts === Infinity || (Number.isSafeInteger(maxConflicts) && maxConflicts >= 0))) {
    throw new RangeError('无效的变量数或冲突预算')
  }

  const size = variables + 1
  const values = new Int8Array(size)
  const phase = new Int8Array(size).fill(1)
  const level = new Int32Array(size)
  const reason: (number[] | undefined)[] = new Array(size)
  const activity = new Float64Array(size)
  const marked = new Int8Array(size)
  const trail: number[] = []
  const starts: number[] = []
  let head = 0
  let increment = 1

  const value = (lit: number) => lit > 0 ? values[lit] : -values[-lit]
  function assign(lit: number, from?: number[]) {
    const v = Math.abs(lit)
    values[v] = phase[v] = lit > 0 ? 1 : -1
    level[v] = starts.length
    reason[v] = from
    trail.push(lit)
  }

  // Each private clause stores its two watched literals at offsets 0 and 1.
  const watches: number[][][] = Array.from({length: 2 * variables + 1}, () => [])
  function watch(c: number[]) {
    watches[variables + c[0]].push(c)
    watches[variables + c[1]].push(c)
  }

  for (const input of clauses) {
    const c: number[] = []
    let tautology = false
    for (const lit of input) {
      const v = Math.abs(lit)
      if (!Number.isInteger(lit) || !v || v > variables) throw new RangeError('层序文字越界')
      const sign = lit > 0 ? 1 : -1
      if (marked[v] === -sign) tautology = true
      if (marked[v]) continue
      marked[v] = sign
      c.push(lit)
    }
    for (const lit of c) marked[Math.abs(lit)] = 0
    if (tautology) continue
    if (!c.length) return 'unsat'
    if (c.length === 1) {
      if (value(c[0]) < 0) return 'unsat'
      if (!value(c[0])) assign(c[0])
    } else {
      watch(c)
    }
  }

  function propagate(): number[] | undefined {
    while (head < trail.length) {
      const lost = -trail[head++]
      const list = watches[variables + lost]
      for (let i = 0; i < list.length;) {
        const c = list[i]
        const slot = c[0] === lost ? 0 : 1
        const other = c[1 - slot]
        if (value(other) > 0) {
          i++
          continue
        }
        let k = 2
        while (k < c.length && value(c[k]) < 0) k++
        if (k < c.length) {
          c[slot] = c[k]
          c[k] = lost
          watches[variables + c[slot]].push(c)
          list[i] = list[list.length - 1]
          list.pop()
          continue
        }
        if (value(other) < 0) return c
        assign(other, c)
        i++
      }
    }
  }

  // Resolve backwards to the first unique implication point. The highest
  // remaining level determines both the backjump and the second watch.
  function learn(conflict: number[]) {
    const learned = [0]
    let pending = 0
    let cursor = trail.length
    let pivot = 0
    let back = 0
    for (;;) {
      for (const lit of conflict) {
        const v = Math.abs(lit)
        if (v === Math.abs(pivot) || marked[v] || !level[v]) continue
        marked[v] = 1
        activity[v] += increment
        if (level[v] === starts.length) pending++
        else {
          learned.push(lit)
          if (level[v] > back) {
            back = level[v]
            learned[learned.length - 1] = learned[1]
            learned[1] = lit
          }
        }
      }
      do { pivot = trail[--cursor] } while (!marked[Math.abs(pivot)])
      marked[Math.abs(pivot)] = 0
      if (--pending === 0) break
      conflict = reason[Math.abs(pivot)]!
    }
    learned[0] = -pivot
    for (const lit of learned) marked[Math.abs(lit)] = 0
    increment /= 0.95
    if (increment > 1e90) {
      increment *= 1e-90
      for (let i = 1; i < size; i++) activity[i] *= 1e-90
    }

    head = starts[back]
    while (trail.length > head) values[Math.abs(trail.pop()!)] = 0
    starts.length = back
    if (learned.length > 1) watch(learned)
    assign(-pivot, learned)
  }

  let conflicts = 0
  for (;;) {
    const conflict = propagate()
    if (conflict) {
      if (!starts.length) return 'unsat'
      if (++conflicts >= maxConflicts) return 'unknown'
      learn(conflict)
      continue
    }
    if (trail.length === variables) return values
    if (!maxConflicts) return 'unknown'
    let best = 0
    for (let v = 1; v <= variables; v++) {
      if (!values[v] && (!best || activity[v] > activity[best])) best = v
    }
    starts.push(trail.length)
    assign(best * phase[best])
  }
}
