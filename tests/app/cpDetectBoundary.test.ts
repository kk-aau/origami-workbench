import {test} from 'node:test';
import assert from 'node:assert/strict';
import {confirmContact,quarterTurn,supportedContact} from '../../src/app/cpDetectBoundary';
import {runPixelInference,type PixelVertex} from '../../src/app/cpDetectPixelInference';

const point=(y:number,score:number):PixelVertex=>({x:992,y,kind:'boundary_contact',boundary_side:'right',score});
test('旋转绕矫正纸面中心，逆映射保留纸边和交点偏移',()=>{
  for(const size of [512,1024]){
    for(const p of [{x:32,y:45.125},{x:141,y:size-32},{x:123,y:156}]){
      for(const k of [1,2,3])assert.deepEqual(quarterTurn(quarterTurn(p,k,size),4-k,size),p);
    }
  }
});

test('低分边缘点不直接入图，需不同方向的两次高分且落点一致',()=>{
  const original=point(400,.19),a=point(400.1,.8),b=point(399.9,.72);
  assert.equal(confirmContact(original,[],.55),undefined);
  assert.equal(confirmContact(original,[[a,b]],.55),undefined);
  assert.equal(confirmContact(original,[[a],[point(400,.549)]],.55),undefined);
  assert.equal(confirmContact(original,[[a],[{...b,boundary_side:'left'}]],.55),undefined);
  assert.equal(confirmContact(original,[[point(400.9,.9)],[point(399.1,.9)]],.55),undefined);
  assert.equal(confirmContact(original,[[b],[],[a]],.55),a);
});

test('原图墨色、连续折痕证据和邻近顶点排重同时成立才复核',()=>{
  const n=1024,image={width:n,data:new Uint8ClampedArray(4*n*n).fill(255)};
  const crease=new Float32Array(n*n),aux=new Float32Array(n*n);
  const vertex:PixelVertex={x:800,y:400,score:.89,kind:'interior_junction'};
  const supported=(vs=[vertex])=>supportedContact(point(400,.2),vs,image,crease,aux,false);
  for(let x=800;x<=992;x++)crease[400*n+x]=.95;
  assert(!supported());
  for(let x=800;x<=992;x++)image.data[4*(400*n+x)]=0;
  assert(supported());assert(!supported([vertex,point(401,.8)]));
  aux.fill(1);assert(!supported());
  aux.fill(0);crease.fill(0,400*n+811,400*n+905);assert(!supported());
});

test('均匀空白图不触发旋转推理、不添加纸边接点，释放每个张量',async()=>{
  const width=512;
  let calls=0,released=0,checks=0;
  const dispose=()=>{released++;};
  const output=new Float32Array(5*width*width);output.fill(-20,0,width*width);
  const session={inputNames:['image'],outputNames:['vertices'],async run(){
    calls++;
    return {vertices:{data:output,dims:[1,5,width,width],dispose}};
  }};
  const data=new Uint8ClampedArray(4*width*width).fill(255);
  const result=await runPixelInference(session,(values,dims)=>({data:values,dims,dispose}),
    {width,height:width,data},.55,'vertices',undefined,()=>checks++);
  assert.deepEqual(result.vertices,[]);
  assert.equal(calls,4);assert.equal(released,8);assert.equal(checks,0);
});

