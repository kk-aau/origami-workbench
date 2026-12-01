import type {CameraUniforms} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/camera';
import type {RenderSettings} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/meshRenderer';

export interface SimulationSceneOptions {
  enabled:boolean;
  gradient:boolean;
  lighting:boolean;
  shadows:boolean;
  lightAzimuth:number;
  lightElevation:number;
  lightIntensity:number;
  shadowOpacity:number;
}

export const DEFAULT_SIMULATION_SCENE:Readonly<SimulationSceneOptions>=Object.freeze({
  enabled:true,gradient:true,lighting:true,shadows:true,
  lightAzimuth:-35,lightElevation:50,lightIntensity:1,shadowOpacity:.24,
});

export function normalizeSimulationScene(value:unknown):SimulationSceneOptions|null{
  const next={...DEFAULT_SIMULATION_SCENE};
  if(!value||typeof value!=='object'||Array.isArray(value))return null;
  const prototype=Object.getPrototypeOf(value);
  if(prototype!==Object.prototype&&prototype!==null)return null;
  const fields=value as Record<string,unknown>;
  if(Object.keys(fields).some(key=>!Object.hasOwn(next,key)))return null;
  for(const key of ['enabled','gradient','lighting','shadows'] as const){
    if(!Object.hasOwn(fields,key))continue;
    if(typeof fields[key]!=='boolean')return null;
    next[key]=fields[key];
  }
  for(const [key,min,max] of [['lightAzimuth',-180,180],['lightElevation',10,90],['lightIntensity',0,2],['shadowOpacity',0,1]] as const){
    const n=fields[key];
    if(!Object.hasOwn(fields,key))continue;
    if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max)return null;
    next[key]=n;
  }
  return next;
}

/** Model Y is the sheet's initial upward direction. The key stays in world
 * coordinates when the user orbits the model or rolls the camera. */
export function applySimulationScene(output:RenderSettings,scene:SimulationSceneOptions,camera:CameraUniforms,radius:number){
  if(!scene.enabled)return;
  const azimuth=scene.lightAzimuth*Math.PI/180,elevation=scene.lightElevation*Math.PI/180;
  const worldLight:[number,number,number]=[Math.sin(azimuth)*Math.cos(elevation),Math.sin(elevation),Math.cos(azimuth)*Math.cos(elevation)];
  const m=camera.rotation,[x,y,z]=worldLight;
  output.lightDir=[m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
  output.lighting=output.lighting&&scene.lighting;
  output.studioLightIntensity=scene.lightIntensity;
  output.studioBackdrop={gradient:scene.gradient,worldLight,radius,shadowOpacity:scene.shadows&&output.showFaces?scene.shadowOpacity:0};
}
