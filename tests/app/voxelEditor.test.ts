import assert from 'node:assert/strict'
import {test} from 'node:test'
import {emptyReliefGrid,hasVoxel,readReliefGrid,reliefSample,setVoxel} from '../../src/app/reliefGrid'
import {corners,voxelClick,voxelCover,voxelFrame,voxelHit,voxelPointer,voxelScene,voxelTarget} from '../../src/app/voxelProjection'

const view={yaw:36,pitch:35}

test('底板与旋转中心按预留空间固定，连续加减不跟随轮廓缩放，超高可扩容并复位',()=>{
  const grid=emptyReliefGrid(5,4)
  const start=voxelFrame(voxelScene(grid,view))
  for(const z of [0,1,2]) {
    const changed=setVoxel(grid,4,3,z,true)
    assert.deepEqual(voxelFrame(voxelScene(changed,view),start.fit),start)
  }
  const tall=voxelFrame(voxelScene(setVoxel(grid,0,0,20,true),view))
  assert.ok(tall.fit>=22)
  assert.deepEqual(voxelFrame(voxelScene(grid,view),tall.fit),tall)
  assert.ok(start.fit<tall.fit)
  for(const layer of [4,6,9,32]) {
    const preview=voxelFrame(voxelScene(grid,view),0,layer)
    const built=voxelFrame(voxelScene(setVoxel(grid,0,0,layer-1,true),view),preview.fit,layer)
    assert.deepEqual(built,preview)
  }
  for(const pitch of [-90,-35,0,35,90]) for(const yaw of [0,33,180,224,332]){
    const scene=voxelScene(grid,{yaw,pitch})
    const frame=voxelFrame(scene,0,32)
    const [x,y]=scene.point(2.5,2,16)
    assert.ok(Math.abs(frame.left+frame.width/2-x)<1e-10)
    assert.ok(Math.abs(frame.top+frame.height/2-y)<1e-10)
    for(const i of [0,5]) for(const j of [0,4]) for(const k of [0,32]) {
      const [u,v]=scene.point(i,j,k)
      assert.ok(Math.abs(u-x)<frame.width/2 && Math.abs(v-y)<frame.height/2)
    }
  }
})

test('外层平移缩放及非整数尺寸下命中与预览一致，画布外禁止操作',()=>{
  const scene=voxelScene(emptyReliefGrid(5,4),view)
  const frame=voxelFrame(scene)
  for(const zoom of [.5,1,7.25,32]){
    const box={left:98.31-zoom*100,top:53.5-zoom*70,width:zoom*430.5,height:zoom*309.25}
    const k=Math.min(box.width/frame.width,box.height/frame.height)
    for(let y=0;y<4;y++) for(let x=0;x<5;x++){
      const [u,v]=scene.point(x+.5,y+.5,0)
      const point=voxelPointer(frame,box,box.left+box.width/2+(u-frame.left-frame.width/2)*k,
        box.top+box.height/2+(v-frame.top-frame.height/2)*k)!
      const hit=voxelHit(scene,...point)!
      assert.deepEqual([hit.x,hit.y],[x,y])
    }
    assert.equal(voxelPointer(frame,box,box.left-1,box.top+1),undefined)
    assert.equal(voxelPointer(frame,box,box.left+1,box.top+box.height),undefined)
  }
})

test('底板可指定放置层并留下真实空位，已占用位置、越界与右键空地均拒绝',()=>{
  const grid=emptyReliefGrid(3,3)
  const floor=voxelScene(grid,view).faces.find(f=>f.x===1 && f.y===1)!
  assert.equal(voxelTarget(grid,floor,false).z,0)
  const t=voxelTarget(grid,floor,false,3)
  assert.deepEqual(t,{x:1,y:1,z:2,error:''})
  const raised=setVoxel(grid,t.x,t.y,t.z,true)
  assert.deepEqual([0,1,2].map(z=>hasVoxel(raised,1,1,z)),[false,false,true])
  assert.ok(voxelTarget(raised,floor,true,3).error)
  assert.ok(voxelTarget(raised,floor,false,3).error)
  for(const layer of [0,1.5,33]) assert.ok(voxelTarget(grid,floor,false,layer).error)
  const scene=voxelScene(raised,view)
  for(const [face,x,y,z] of [['top',1,1,3],['x+',2,1,2],['y+',1,2,2]] as const) {
    const hit=scene.faces.find(f=>f.face===face)!
    assert.deepEqual(voxelTarget(raised,hit,false,7),{x,y,z,error:''})
    assert.deepEqual(voxelTarget(raised,hit,true,7),{x:1,y:1,z:2,error:''})
  }
})

test('左右键只在同一按键、指针、命中面和层号上生效，旋转后回到原位也不落块',()=>{
  const scene=voxelScene(reliefSample('overhang'),view)
  const hit=scene.faces.find(f=>f.face==='top')!
  for(const button of [0,2]) {
    const start={id:1,x:10,y:10,button,view,moved:false,remove:button===2,hit,layer:3}
    const end={pointerId:1,clientX:11,clientY:10,button,shiftKey:false}
    assert.ok(voxelClick(start,end,hit,3))
    assert.ok(!voxelClick({...start,moved:true},end,hit,3))
    assert.ok(!voxelClick(start,{...end,clientX:14},hit,3))
    assert.ok(!voxelClick(start,{...end,pointerId:2},hit,3))
    assert.ok(!voxelClick(start,{...end,button:2-button},hit,3))
    assert.ok(!voxelClick(start,end,hit,4))
    assert.ok(!voxelClick(start,end,scene.faces[0],3))
    assert.ok(!voxelClick(start,end,{...hit},3))
    assert.ok(!voxelClick(start,end,undefined,3))
  }
})

test('遮挡只裁去目标前方的实体，密集场景命中与逆绘制顺序完全相同',()=>{
  const arm=readReliefGrid([[1,0,1]])
  for(const yaw of [90,270]){
    const scene=voxelScene(arm,{yaw,pitch:0})
    const front=scene.faces.at(-1)!
    const cover=voxelCover(scene,{x:1,y:0,z:0})
    assert.equal(cover.split('M').length,2)
    for(const p of corners(front)) assert.ok(cover.includes(p.join(',')))
    assert.equal(voxelCover(scene,front),'')
  }
  const cells=Array.from({length:18},(_,y)=>Array.from({length:20},(_,x)=>(x+y)%2?7:0))
  for(const yaw of [36,200]){
    const scene=voxelScene(readReliefGrid(cells),{yaw,pitch:20})
    const nearFirst=scene.faces.slice().reverse()
    for(let i=0;i<scene.faces.length;i+=91){
      const {origin,a,b}=scene.faces[i]
      const u=origin[0]+(a[0]+b[0])/2,v=origin[1]+(a[1]+b[1])/2
      const expected=nearFirst.find(({origin:[x,y],a,b})=>{
        const det=a[0]*b[1]-a[1]*b[0]
        const s=((u-x)*b[1]-(v-y)*b[0])/det,t=((v-y)*a[0]-(u-x)*a[1])/det
        return Math.min(s,t)>=-1e-9 && Math.max(s,t)<=1+1e-9
      })
      assert.equal(voxelHit(scene,u,v),expected)
    }
  }
})
