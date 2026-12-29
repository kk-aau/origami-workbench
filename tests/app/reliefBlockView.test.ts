import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readReliefGrid, reliefSample } from '../../src/app/reliefGrid'
import { reliefProjection } from '../../src/app/reliefProjection'
import { voxelHit, voxelScene, voxelTarget } from '../../src/app/voxelProjection'

const drawing=readReliefGrid([[0,0,1,1,0],[0,1,2,2,1],[0,1,2,2,1],[0,0,1,1,0]])
const view={yaw:36,pitch:35}

function polygons(svg:string) {
  return Array.from(svg.matchAll(/<polygon ([^>]+)>(?:<title>[^<]+<\/title><\/polygon>)?(?:<path d="([^"]+)"[^>]*>)?/g),
    ([,attributes,path=''])=>{
      const data=Object.fromEntries(Array.from(attributes.matchAll(/(?:data-)?([\w-]+)="([^"]+)"/g),([,key,val])=>[key,val]))
      const {stroke,'pointer-events':events,...hit}=data
      const points=hit.points.split(' ')
      return {hit,stroke,events,edges:points.map((point,i)=>path.includes('M'+point+'L'+points[(i+1)%4]))}
    })
}

test('整列预览保留底板、逐格命中和遮挡顺序，2×2、3×3 车顶只描外圈',()=>{
  for(const [grid,size] of [[drawing,2],[reliefSample('car'),3]] as const) {
    for(const yaw of [36,216]) {
      const plain=reliefProjection(grid,{...view,yaw})
      const grouped=reliefProjection(grid,{...view,yaw},true)
      assert.match(plain,/<text /)
      assert.doesNotMatch(grouped,/<text /)
      assert.ok(grouped.includes('<title>列高 '+size+' 层</title>'))
      const faces=polygons(grouped)
      assert.deepEqual(faces.map(f=>f.hit),polygons(plain).map(f=>f.hit))
      assert.ok(faces.some(f=>f.hit.face==='ground' && f.stroke==='#b1c3b9'))
      const roof=faces.filter(f=>f.hit.face==='top' && Number(f.hit.height)===size)
      assert.equal(roof.length,size*size)
      assert.equal(roof.flatMap(f=>f.edges).filter(Boolean).length,4*size)
      for(const {hit,edges,stroke,events} of roof) {
        assert.equal(stroke,hit.fill)
        assert.equal(events,'fill')
        const x=Number(hit.x),y=Number(hit.y)
        assert.deepEqual(edges,[y===size-1,x===size+1,y===2*size-2,x===2])
      }
    }
  }
})

test('侧壁横跨相邻方块，台阶遮住邻面时保留转角',()=>{
  const grid=readReliefGrid([[2,2],[0,1]])
  const walls=polygons(reliefProjection(grid,view,true)).filter(f=>f.hit.face==='y' && f.hit.y==='0')
  assert.deepEqual(walls.map(f=>f.edges),[
    [true,true,false,true], [false,false,true,true], [true,true,true,false],
  ])
  const scene=voxelScene(grid,view,true)
  assert.deepEqual(scene.faces.filter(f=>f.face==='y+' && f.y===0).map(f=>f.edges),
    walls.map(f=>f.edges.slice().reverse()))
})

test('分层预览保留每个车顶格的添加和删除坐标，底板仍分格',()=>{
  const scene=voxelScene(drawing,view,true)
  assert.deepEqual(scene.faces.map(({edges,...face})=>face),voxelScene(drawing,view).faces)
  assert.ok(scene.faces.filter(f=>f.face==='ground').every(f=>f.edges===undefined))
  for(const x of [2,3]) for(const y of [1,2]) {
    const hit=voxelHit(scene,...scene.point(x+.5,y+.5,2))!
    assert.equal(hit.face,'top')
    assert.deepEqual(hit.edges,[y===1,x===3,y===2,x===2])
    assert.deepEqual(voxelTarget(drawing,hit,false),{x,y,z:2,error:''})
    assert.deepEqual(voxelTarget(drawing,hit,true),{x,y,z:1,error:''})
  }
})

test('悬挑下表面连成一片，支撑与开口边界仍可辨认和操作',()=>{
  const grid=readReliefGrid([[2,2,2,0]],[[0,1,1,0]])
  const scene=voxelScene(grid,{yaw:0,pitch:-90},true)
  for(const x of [1,2]) {
    const bottom=voxelHit(scene,...scene.point(x+.5,.5,1))!
    assert.equal(bottom.face,'bottom')
    assert.deepEqual(bottom.edges,[true,x===2,true,x===1])
    assert.deepEqual(voxelTarget(grid,bottom,false),{x,y:0,z:0,error:''})
  }
  const side=voxelScene(grid,{yaw:90,pitch:0},true)
  assert.equal(voxelHit(side,...side.point(1,.5,.5))?.x,0)
  assert.equal(voxelHit(side,...side.point(1,.5,1.5))?.x,2)
})
