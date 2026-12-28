import test from 'node:test'
import assert from 'node:assert/strict'
import {motionSurface} from '../../src/app/pattern/motionSurface'
import {polygonArea} from '../../src/core/geometry'
import type {FlatFoldResult,Point} from '../../src/core/types'

function rect(x:number,y:number,w:number,h:number):Point[]{
 return [[x,y],[x+w,y],[x+w,y+h],[x,y+h]]
}
function model(polygons:Point[][],faceOrders:[number,number,number][]):FlatFoldResult{
 let index=0
 return {
   geometry:{status:'ready',message:'',vertices:polygons.flat(),faces:polygons.map(p=>p.map(()=>index++))},
   layers:{status:'solved',message:'',faceOrders},warnings:[]
 }
}
function areas(s:ReturnType<typeof motionSurface>){
 assert.ok(s)
 return s.paths.map(p=>[p.face,p.rings.reduce((sum,r)=>sum+polygonArea(r),0)])
}

test('反向面法线、正背面及内部孔洞，裁切分片不产生额外描边',()=>{
 const f=model([rect(0,0,4,4),rect(1,1,2,2).reverse()],[[0,1,1]])
 const front=motionSurface(f,f.geometry.vertices,false)
 assert.deepEqual(areas(front),[[0,12],[1,4]])
 assert.deepEqual(areas(motionSurface(f,f.geometry.vertices,true)),[[0,16]])
 assert.equal(front!.edges.reduce((s,[[x,y],[u,v]])=>s+Math.hypot(x-u,y-v),0),24)
})

test('允许分区环序，拒绝调参后同一区域的循环遮挡',()=>{
 const f=model([rect(0,0,6,1),rect(0,0,1,6),[[5,0],[6,0],[0,6],[0,5]]],
   [[0,1,1],[1,2,1],[2,0,1]])
 for(const back of [false,true]){
   const surface=motionSurface(f,f.geometry.vertices,back)
   assert.equal(surface?.paths.length,3)
   assert.equal(surface?.uncertain,false)
   assert.equal(motionSurface(f,[...f.geometry.vertices.slice(0,8),...rect(0,0,2,2)],back),undefined)
 }
})

test('接触变成新重叠时单独标示未知区域，不推断面序',()=>{
 const f=model([rect(0,0,2,2),rect(2,0,2,2)],[])
 f.layers.faceOrder=[0,1]
 assert.equal(motionSurface(f,f.geometry.vertices,false)?.uncertain,false)
 const result=motionSurface(f,[...rect(0,0,2,2),...rect(1.875,0,2,2)],false)
 assert.equal(result?.uncertain,true)
 assert.deepEqual(areas(result),[[0,3.75],[1,3.75]])
 // The backing spans both affected faces. Opaque fills above it leave
 // exactly the 0.125 × 2 intersection unpainted.
 assert.deepEqual(result?.unknownRings.map(polygonArea),[4,4])
 assert.equal(motionSurface(f,[...rect(0,0,2,2).reverse(),...rect(1,0,2,2)],false),undefined)
})
