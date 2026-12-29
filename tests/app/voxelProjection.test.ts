import { test } from 'node:test'
import assert from 'node:assert/strict'
import { voxelHit, voxelProjection, voxelScene, voxelTarget } from '../../src/app/voxelProjection'
import type { ReliefGrid } from '../../src/app/reliefGrid'

const arm:ReliefGrid={width:3,height:1,cells:[[2,2,0]],gaps:[[0,1,0]]}
test('悬臂可从侧面横向接长，也可只删除选中体素',()=>{
  const scene=voxelScene(arm,{yaw:90,pitch:0})
  const side=voxelHit(scene,...scene.point(2,.5,1.5))!
  assert.equal(side.face,'x+')
  assert.deepEqual(voxelTarget(arm,side,false),{x:2,y:0,z:1,error:''})
  assert.deepEqual(voxelTarget(arm,side,true),{x:1,y:0,z:1,error:''})
  assert.equal(voxelHit(scene,...scene.point(2,.5,.5))?.x,0)
  assert.equal(scene.faces.filter(f=>f.face==='x+').length,2)
})

test('仰视显示悬臂底面，可向下补块，底板不遮挡底面',()=>{
  const scene=voxelScene(arm,{yaw:0,pitch:-90})
  const side=voxelHit(scene,...scene.point(1.5,.5,1))!
  assert.equal(side.face,'bottom')
  assert.equal(voxelTarget(arm,side,false).z,0)
  const base=voxelHit(scene,...scene.point(.5,.5,0))!
  assert.ok(voxelTarget(arm,base,false).error)
  const ground=voxelHit(scene,...scene.point(2.5,.5,0))!
  assert.deepEqual(voxelTarget(arm,ground,false),{x:2,y:0,z:0,error:''})
})

test('狭长隧道从两端看，近墙遮挡远墙，贯通孔内仍可命中远端堵块',()=>{
  const grid:ReliefGrid={width:1,height:64,cells:Array.from({length:64},()=>[3]),
    gaps:Array.from({length:64},(_,y)=>[y===4?0:2])}
  for(const yaw of [0,180]) {
    const scene=voxelScene(grid,{yaw,pitch:.2})
    assert.equal(voxelHit(scene,...scene.point(.5,4,1.5))?.y,4)
    assert.equal(voxelHit(scene,...scene.point(.5,4,.5))?.y,yaw===0?63:0)
  }
})

test('第 32 层和边缘侧面不能越界添加，SVG 标记相同的露出面',()=>{
  const grid:ReliefGrid={width:1,height:1,cells:[[32]]}
  const view={yaw:36,pitch:35}
  const scene=voxelScene(grid,view)
  assert.equal(scene.faces.length,65)
  assert.ok(scene.faces.every(face=>voxelTarget(grid,face,false).error))
  const svg=voxelProjection(grid,view)
  assert.equal(svg.match(/<polygon /g)?.length,65)
  assert.match(svg,/data-z="31" data-face="top"/)
  assert.doesNotMatch(svg,/NaN|Infinity/)
})

test('斜穿缺层孔时可见远方实体，邻近视线命中孔口',()=>{
  const grid:ReliefGrid={width:5,height:5,cells:Array.from({length:5},()=>Array(5).fill(3)),
    gaps:Array.from({length:5},(_,y)=>Array.from({length:5},(_,x)=>Math.abs(x-y)<=1?2:0))}
  const scene=voxelScene(grid,{yaw:45,pitch:1})
  assert.equal(voxelHit(scene,...scene.point(.5,.5,1.5)),undefined)
  assert.equal(voxelHit(scene,...scene.point(4.5,2.5,1.5))?.x,4)
  grid.gaps![0][0]=0
  const blocked=voxelScene(grid,{yaw:45,pitch:1})
  assert.equal(voxelHit(blocked,...blocked.point(.5,.5,1.5))?.x,0)
})
