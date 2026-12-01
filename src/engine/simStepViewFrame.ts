import {boundingRadius,multiplyMat3,transposeMat3,type Mat3,type CameraUniforms} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/camera';
import type {SimulationStepAnimation} from './simStepAnimation';
import {validateSimulationView} from './simPose';

type V=[number,number,number];
export interface StepViewTransform {rotation:Mat3;translation:V}
const sub=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const add=(a:V,b:V):V=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
const cross=(a:V,b:V):V=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const rotate=(r:Mat3,[x,y,z]:V):V=>[r[0]*x+r[1]*y+r[2]*z,r[3]*x+r[4]*y+r[5]*z,r[6]*x+r[7]*y+r[8]*z];
const unit=(v:V):V=>{const n=Math.hypot(...v);return [v[0]/n,v[1]/n,v[2]/n];};

function materialFrame(positions:ArrayLike<number>,indices:readonly number[]){
  const [a,b,c]=indices.map((i):V=>[positions[3*i],positions[3*i+1],positions[3*i+2]]);
  const ab=sub(b,a),ac=sub(c,a),normal=cross(ab,ac);
  if(Math.hypot(...normal)<=Math.max(1e-20,Math.hypot(...ab)*Math.hypot(...ac)*1e-8))return;
  const x=unit(ab),z=unit(normal),y=cross(z,x);
  const axes:Mat3=[...x,...y,...z],center:V=[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3,(a[2]+b[2]+c[2])/3];
  return {axes,center};
}

export function validateStepViewTransform(value:unknown):StepViewTransform {
  const t=value as StepViewTransform;
  if(!t||!Array.isArray(t.translation)||t.translation.length!==3||!Array.from(t.translation).every(Number.isFinite)||!Array.isArray(t.rotation))throw Error('步骤视角映射无效。');
  const view={yaw:0,pitch:0,zoom:1,orient:t.rotation as Mat3};
  validateSimulationView(view);
  return {rotation:[...view.orient],translation:[...t.translation]};
}

/** Recover material orientation after solving. Rotate around the CURRENT triangle
 * centre so the observed paper can translate and stretch under the normal solver. */
export function stepViewTransform(animation:SimulationStepAnimation,positions:ArrayLike<number>):StepViewTransform|undefined {
  const parent=animation.viewBaseTransform,anchor=animation.viewAnchorVertices;
  if(!anchor)return parent;
  const rest=materialFrame(animation.initialPositions,anchor),frame=materialFrame(positions,anchor);
  if(!rest||!frame)return parent;
  const rotation=multiplyMat3(transposeMat3(rest.axes),frame.axes);
  const translation=sub(frame.center,rotate(rotation,frame.center));
  return parent?{rotation:multiplyMat3(parent.rotation,rotation),translation:add(rotate(parent.rotation,translation),parent.translation)}:{rotation,translation};
}

export function transformViewPositions(t:StepViewTransform|undefined,positions:Float32Array):Float32Array {
  if(!t)return positions;
  const output=new Float32Array(positions.length);
  for(let i=0;i<positions.length;i+=3)output.set(add(rotate(t.rotation,[positions[i],positions[i+1],positions[i+2]]),t.translation),i);
  return output;
}

export function stepViewPositions(animation:SimulationStepAnimation,positions:Float32Array){
  return transformViewPositions(stepViewTransform(animation,positions),positions);
}

export function stepViewCamera(camera:CameraUniforms,t:StepViewTransform|undefined,positions?:Float32Array):CameraUniforms{
  if(!t)return camera;
  const center=rotate(transposeMat3(t.rotation),sub(camera.center,t.translation));
  // Begin with the ordinary framing. If the registered paper swings past its
  // bounds, enlarge the view just enough to retain the full sheet at 1x zoom.
  const fit=positions?Math.max(1,boundingRadius(positions,center)/(camera.depthRange/2)):1;
  return {...camera,rotation:multiplyMat3(camera.rotation,t.rotation),center,
    scale:camera.scale/fit,camDist:camera.camDist*fit,depthRange:camera.depthRange*fit};
}
