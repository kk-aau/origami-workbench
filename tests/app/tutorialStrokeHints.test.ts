import test from 'node:test';
import assert from 'node:assert/strict';
import type {Point} from '../../src/core/types';
import type {Resolution} from '../../src/tutorial/contracts';
import {guideRoute} from '../../src/tutorial/overlayGeometry';
import {idleStroke,modelPoint,strokeCue,remainingStroke,strokeGuide} from '../../src/tutorial/strokeHints';

function point(x:number,y:number):Resolution{
  return {status:'resolved',identity:x+','+y,kind:'point',revision:'now',
    geometry:{space:'model',rings:[[[x,y]]],toClient:[2,0,0,2,10,20]}};
}
const a=point(0,0),b=point(100,0),targets=[a,b],route=guideRoute(targets,[]);
const sample=(pointer:Point)=>({...idleStroke,start:[0,0] as Point,pointer});

test('悬停只腾出端点，真实模型起点才标为已选',()=>{
  assert.equal(strokeCue(idleStroke,a,1),undefined);
  const hover={...idleStroke,pointer:[12,18] as Point};
  assert.deepEqual(strokeCue(hover,a,1),{hover:true,chosen:false});
  assert.deepEqual(strokeCue(sample([138,22]),a,1),{hover:false,chosen:true});
  assert.equal(strokeCue({...sample([110,20]),start:[3,0]},a,1),undefined);
  assert.equal(strokeGuide(idleStroke,targets,route,1),undefined);
  assert.deepEqual(strokeGuide(hover,[a],[[110,310],[10,20]],1)?.remaining,[]);
});

test('一次大幅移动、回退和抵达终点都使用当前指针，吸附预览滞后不会盖住线段',()=>{
  const previous=[0,0] as Point;
  for(const x of [60,160,110]){
    const cue=strokeGuide({...sample([x,20]),cursor:previous},targets,route,1)!;
    assert.deepEqual(cue.remaining,[[x+16,20],[199,20]]);
  }
  assert.deepEqual(strokeGuide(sample([210,20]),targets,route,1)?.remaining,[]);
  assert.deepEqual(strokeGuide({...sample([170,20]),cursor:[100,0]},targets,route,1)?.remaining,[]);
  assert.deepEqual(strokeGuide({...sample([110,20]),start:[10,0]},targets,route,1)?.remaining,[[26,20],[199,20]]);
});

test('折线方向投影支持缩放、旋转、反向移动和很短的线段',()=>{
  assert.deepEqual(remainingStroke([40,260],[40,60],[70,160]),[[40,144],[40,71]]);
  assert.deepEqual(remainingStroke([210,20],[10,20],[110,20]),[[94,20],[21,20]]);
  assert.deepEqual(remainingStroke([12,9],[12,9],[14,22]),[]);
  assert.deepEqual(remainingStroke([12,9],[18,11],[22,11]),[]);
  assert.deepEqual(remainingStroke([0,0],[100,0],[-50,0]),[[16,0],[89,0]]);
});

test('按钮、非点几何和空绑定不使用画线反馈',()=>{
  const ui:Resolution={status:'resolved',identity:'tool',kind:'ui',revision:'now',geometry:{space:'client',rect:[0,0,30,30]}};
  assert.equal(modelPoint(ui),undefined);
  assert.equal(strokeGuide(sample([10,20]),[ui],[[15,15]],1),undefined);
  assert.equal(strokeGuide(sample([10,20]),[],[],1),undefined);
  assert.equal(strokeGuide(sample([10,20]),[{status:'missing',reason:'失效'}],[[15,15]],1),undefined);
});
