import { test } from 'node:test'
import assert from 'node:assert/strict'
import { reliefProjection } from '../../src/app/reliefProjection'

function faces(cells: number[][], yaw = 36, pitch = 35) {
  const svg = reliefProjection({ cells, width: cells[0].length, height: cells.length }, { yaw, pitch })
  assert.doesNotMatch(svg, /NaN|Infinity/)
  return Array.from(svg.matchAll(/<polygon [^>]+>/g), ([tag]) =>
    Object.fromEntries(Array.from(tag.matchAll(/(?:data-)?(\w+)="([^"]+)"/g), ([,key,value]) => [key,value])))
}

test('a tall column has two exposed faces per level and its cap is at full height', () => {
  const tower = faces([[12]])
  assert.equal(tower.length, 25)
  for (const axis of ['x','y']) {
    assert.deepEqual(tower.filter(f => f.face === axis).map(f => Number(f.level)),
      Array.from({ length: 12 }, (_,i) => i+1))
  }
  assert.equal(tower.at(-1)?.height, '12')
  assert.equal(tower.at(-1)?.points.split(' ')[0], '0,-983')
})

test('shared walls disappear and a step exposes only levels above its neighbor', () => {
  const walls = faces([[4,4,2]]).filter(f => f.face === 'x')
  assert.deepEqual(walls.map(f => [f.x,f.level]), [['1','3'],['1','4'],['2','1'],['2','2']])
})

test('camera reversal changes occlusion order and removes back faces', () => {
  const grid = [[0,1],[1,2]]
  assert.equal(faces(grid)[0].face, 'ground')
  assert.equal(faces(grid,216).at(-1)?.face, 'ground')
  assert.equal(faces(grid,0).some(f => f.face === 'x'), false)
  assert.deepEqual(faces(grid,0,90).map(f => f.face), ['ground','top','top','top'])
})
