import test from 'node:test';
import assert from 'node:assert/strict';
import {applySimulationScene,DEFAULT_SIMULATION_SCENE,normalizeSimulationScene} from '../../src/engine/simScene';
import {paintSimulationBackdrop} from '../../src/engine/simStudioRaster';
import {cameraUniforms} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/camera';
import type {RenderSettings} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/meshRenderer';

const camera=cameraUniforms({yaw:.2,pitch:.45,zoom:1},[0,0,0],2,180,140);
const settings:RenderSettings={
  frontColor:[1,1,1],backColor:[.35,.45,.55],mountainColor:[1,0,0],valleyColor:[0,0,1],borderColor:[0,0,0],
  lighting:true,lightDir:[0,0,1],showFaces:true,showEdges:true,creaseWidthPx:1,faceAlpha:1,background:[.8,.8,.8],
};
const vertices=Float32Array.of(-1,0,-1,1,0,-1,1,.7,1,-1,.7,1);
const faces=Uint32Array.of(0,1,2,0,2,3);

test('scene preferences retain useful defaults for older data and reject malformed settings atomically',()=>{
  assert.deepEqual(normalizeSimulationScene({lighting:false}),{...DEFAULT_SIMULATION_SCENE,lighting:false});
  for(const input of [null,[],{bad:1},{enabled:1},{lightIntensity:NaN},{shadowOpacity:1.01},{lightElevation:0}])assert.equal(normalizeSimulationScene(input),null);
  const paint=structuredClone(settings);
  applySimulationScene(paint,{...DEFAULT_SIMULATION_SCENE,enabled:false},camera,2);
  assert.deepEqual(paint,settings);
  applySimulationScene(paint,{...DEFAULT_SIMULATION_SCENE,lighting:false},camera,2);
  assert.equal(paint.lighting,false);
  assert.deepEqual(paint.background,settings.background);
});

test('ground shadow follows light azimuth, composes only once, and separates from the background gradient',()=>{
  function paint(scene:Partial<typeof DEFAULT_SIMULATION_SCENE>,indices=faces){
    const result=structuredClone(settings);
    applySimulationScene(result,{...DEFAULT_SIMULATION_SCENE,gradient:false,...scene},camera,2);
    const pixels=new Uint8ClampedArray(camera.width*camera.height*4);
    paintSimulationBackdrop(pixels,vertices,indices,camera,result);
    return pixels;
  }
  const plain=paint({shadows:false}),studio=paint({}),rotated=paint({lightAzimuth:145});
  assert.notDeepEqual(studio,plain);
  assert.notDeepEqual(rotated,studio);
  assert.deepEqual(studio,paint({},new Uint32Array([...faces,...faces])));
  assert.deepEqual(paint({shadowOpacity:0}),plain);
  const gradient=paint({gradient:true,shadows:false});
  assert.ok(gradient[0]>gradient[gradient.length-4]);
  assert.equal(plain[0],plain[plain.length-4]);
});
