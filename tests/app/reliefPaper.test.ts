import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paperMesh, paperSize, renderPaper, type ReliefPaperGeometry } from '../../src/app/reliefPaper'

function sample(geometry: ReliefPaperGeometry, pitch = 90) {
  const data = new Uint8ClampedArray(100*100*4)
  renderPaper(paperMesh(geometry),{ yaw:0,pitch },{ width:100,height:100,data } as ImageData)
  return (x:number,y:number) => [...data.slice(4*(100*y+x),4*(100*y+x)+4)]
}

test('front and back depth tests are independent of face order', () => {
  const square: [number,number][] = [[0,0],[1,0],[1,1],[0,1]]
  const geometry: ReliefPaperGeometry = {
    vertices: [0,1].flatMap(z => square.map(([x,y]): [number,number,number] => [x,y,z])),
    unit:1, faces:[[0,1,2,3],[4,5,6,7]], graph:{vertices_coords:[...square,...square]},
  }
  const top = sample(geometry)(50,50), bottom = sample(geometry,-90)(50,50)
  assert.ok(top[1]>top[0] && bottom[1]<bottom[0])
  geometry.faces.reverse()
  assert.deepEqual(sample(geometry)(50,50),top)
  assert.deepEqual(sample(geometry,-90)(50,50),bottom)
  assert.equal(paperMesh(geometry).edges.length,16)
})

test('concave paper leaves the cutout clear', () => {
  const cp: [number,number][] = [[0,0],[2,0],[2,1],[1,1],[1,2],[0,2]]
  const pixel = sample({vertices:cp.map(([x,y]) => [x,y,0]),unit:1,faces:[[0,1,2,3,4,5]],graph:{vertices_coords:cp}})
  assert.equal(pixel(75,75)[3],0)
  assert.equal(pixel(25,75)[3],255)
})

test('oversized displays do not create unbounded pixel buffers', () => {
  for (const [w,h] of [[8000,4000],[10000,30],[20,9000]]) {
    const [x,y] = paperSize(w,h,3)
    assert.ok(x*y<=1500000 && Math.max(x,y)<=3072)
  }
})

test('三层台阶实际折后网格正反两面均可见', async () => {
  const { orthogonalTerrain, terrainTopFaces } = await import('../../src/app/orthogonalTerrain')
  const { verifyRelief } = await import('../../src/app/reliefVerification')
  const grid = { width:3, height:1, cells:[[1,2,3]] }
  const paper = verifyRelief(orthogonalTerrain(grid,210), grid, terrainTopFaces(grid,210))
  for (const pitch of [35,-35]) {
    const pixel = sample(paper,pitch)
    let filled = 0
    for (let x=0;x<100;x++) for (let y=0;y<100;y++) filled += pixel(x,y)[3] === 255 ? 1 : 0
    assert.ok(filled > 300)
  }
})
