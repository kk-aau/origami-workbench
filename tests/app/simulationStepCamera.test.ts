import test from 'node:test';
import assert from 'node:assert/strict';
import {simulationDegreeFourFixture} from '../fixtures/simulationStepComplex';
import {simulationStepCameraBounds} from '../../src/engine/simStepCamera';
import {planSimulationStepPath,createSimulationStepPathEvaluator} from '../../src/engine/simStepPath';
import {stepViewCamera,stepViewPositions,stepViewTransform,type StepViewTransform} from '../../src/engine/simStepViewFrame';
import {cameraUniforms,toViewSpace} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/camera';
import type {SimulationStepAnimation} from '../../src/engine/simStepAnimation';

test('the fixed playback camera encloses a whole nonlinear excursion even when its endpoints agree',()=>{
  const {prepared,animation}=simulationDegreeFourFixture(0,true),motion=planSimulationStepPath(prepared,animation);
  const input={...animation,motion},saved=structuredClone(input),bounds=simulationStepCameraBounds(prepared,input),path=createSimulationStepPathEvaluator(prepared,input,motion);
  for(let i=0;i<=256;i++){
    const pose=path.evaluate(i/256);
    for(let v=0;v<prepared.vertexCount;v++)assert.ok(Math.hypot(...bounds.center.map((value,axis)=>pose[v*3+axis]-value))<bounds.radius);
  }
  assert.deepEqual(input,saved,'camera preparation cannot translate or rescale the material or its pins');
});

test('translation of the whole initial material pose translates the camera without changing its scale',()=>{
  const {prepared,animation}=simulationDegreeFourFixture(0,true),motion=planSimulationStepPath(prepared,animation),input={...animation,motion};
  const bounds=simulationStepCameraBounds(prepared,input),offset=[4,-3,6];
  const shifted={...input,initialPositions:input.initialPositions.map((v,i)=>v+offset[i%3])};
  const translated=simulationStepCameraBounds(prepared,shifted);
  for(let axis=0;axis<3;axis++)assert.ok(Math.abs(translated.center[axis]-bounds.center[axis]-offset[axis])<1e-6);
  assert.ok(Math.abs(translated.radius-bounds.radius)<1e-6);
});

test('following three points keeps their heading, displacement and stretch, including under a user orbit',()=>{
  const animation:SimulationStepAnimation={version:1,sourceSignature:'test',fixedVertices:[0,1,2],ranges:[],
    initialPositions:[0,0,0,1,0,0,0,1,0,0,0,2],viewAnchorVertices:[0,1,2]};
  // A translated, quarter-turned triangle with a slightly elongated first edge.
  const raw=Float32Array.from([4,5,6,4,6.02,6,4,5,7,6,5,6]),saved=raw.slice();
  const shown=stepViewPositions(animation,raw);
  assert.ok(Math.abs(shown[3]-shown[0]-1.02)<1e-6);
  assert.ok(Math.abs(shown[7]-shown[1]-1)<1e-6);
  for(let k=0;k<3;k++){
    const center=(p:Float32Array)=>(p[k]+p[3+k]+p[6+k])/3;
    assert.ok(Math.abs(center(shown)-center(raw))<5e-7);
  }
  const base=cameraUniforms({yaw:.6,pitch:-.4,roll:.3,zoom:1.5},[2,3,4],3,640,480);
  const mapped=stepViewCamera(base,stepViewTransform(animation,raw));
  for(let i=0;i<raw.length;i+=3){
    const p=toViewSpace(raw[i],raw[i+1],raw[i+2],mapped),q=toViewSpace(shown[i],shown[i+1],shown[i+2],base);
    assert.ok(p.every((n,k)=>Math.abs(n-q[k])<1e-6));
  }
  assert.deepEqual(raw,saved);
});

test('framing contains registered excursions after a preceding step has rotated and translated the view',()=>{
  const {prepared,animation}=simulationDegreeFourFixture(0,true),motion=planSimulationStepPath(prepared,animation);
  const viewBaseTransform:StepViewTransform={rotation:[0,-1,0,1,0,0,0,0,1],translation:[2,3,4]};
  const [a,b,c]=prepared.facesVertices.find(tri=>tri.some(v=>!animation.fixedVertices.includes(v)))!;
  const input:SimulationStepAnimation={...animation,motion,viewAnchorVertices:[a,b,c],viewBaseTransform};
  const frame=simulationStepCameraBounds(prepared,input),path=createSimulationStepPathEvaluator(prepared,input,motion);
  const camera=cameraUniforms({yaw:0,pitch:0,zoom:1},frame.center,frame.radius,640,480);
  for(let i=0;i<=128;i++){
    const pose=path.evaluate(i/128);
    const mapped=stepViewCamera(camera,stepViewTransform(input,pose),pose);
    for(let v=0;v<prepared.vertexCount;v++)assert.ok(Math.hypot(...mapped.center.map((n,k)=>n-pose[3*v+k]))<=mapped.depthRange/2+1e-7);
  }
});
