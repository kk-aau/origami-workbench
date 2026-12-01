import {toViewSpace,projectViewPoint,type CameraUniforms} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/camera';
import type {RenderSettings} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/meshRenderer';

/** A low-resolution union of projected triangles, softened before compositing.
 * Overlapping or subdivided triangles cannot darken the same pixel twice. */
function groundShadow(positions:Float32Array,indices:Uint32Array,camera:CameraUniforms,scene:NonNullable<RenderSettings['studioBackdrop']>){
  let bottom=Infinity;
  for(const index of indices)bottom=Math.min(bottom,positions[index*3+1]);
  const ground=bottom-scene.radius*.025;
  if(camera.center[1]+camera.camDist*camera.rotation[7]<=ground)return;
  const scale=Math.min(.5,320/Math.max(camera.width,camera.height));
  const width=Math.max(1,Math.ceil(camera.width*scale)),height=Math.max(1,Math.ceil(camera.height*scale));
  const mask=new Uint8Array(width*height),columns=width/camera.width,rows=height/camera.height;
  type Point=[number,number,number];
  const [lx,ly,lz]=scene.worldLight;
  const vertices:Point[]=[];
  for(let i=0;i<positions.length;i+=3){
    const distance=(positions[i+1]-ground)/ly;
    vertices.push(toViewSpace(positions[i]-lx*distance,ground,positions[i+2]-lz*distance,camera));
  }
  function clip(points:Point[],limit:number,keepLower:boolean):Point[]{
    const clipped:Point[]=[];
    for(let j=0;j<points.length;j++){
      const a=points[j],b=points[(j+1)%points.length],aInside=keepLower?a[2]<=limit:a[2]>=limit,bInside=keepLower?b[2]<=limit:b[2]>=limit;
      if(aInside)clipped.push(a);
      if(aInside!==bInside){
        const t=(limit-a[2])/(b[2]-a[2]);
        clipped.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1]),limit]);
      }
    }
    return clipped;
  }
  for(let i=0;i<indices.length;i+=3){
    let face=[vertices[indices[i]],vertices[indices[i+1]],vertices[indices[i+2]]];
    if(face.some(p=>p[2]>camera.depthRange))face=clip(face,camera.depthRange,true);
    if(face.some(p=>p[2]<-camera.depthRange))face=clip(face,-camera.depthRange,false);
    if(face.length<3)continue;
    const polygon=face.map(p=>{const [x,y]=projectViewPoint(p,camera);return [x*columns,y*rows];});
    const first=Math.max(0,Math.ceil(Math.min(...polygon.map(p=>p[1]))-.5)),last=Math.min(height,Math.ceil(Math.max(...polygon.map(p=>p[1]))-.5));
    for(let y=first;y<last;y++){
      const sample=y+.5;
      let left=Infinity,right=-Infinity;
      for(let j=0;j<polygon.length;j++){
        const a=polygon[j],b=polygon[(j+1)%polygon.length];
        if((a[1]>sample)===(b[1]>sample))continue;
        const x=a[0]+(b[0]-a[0])*(sample-a[1])/(b[1]-a[1]);
        left=Math.min(left,x);right=Math.max(right,x);
      }
      if(left<right)mask.fill(1,y*width+Math.min(width,Math.max(0,Math.ceil(left-.5))),y*width+Math.min(width,Math.max(0,Math.ceil(right-.5))));
    }
  }
  const softened=new Float32Array(mask.length);
  // Match the GPU's two bilinear samples at ±0.85 texels on each axis.
  const weights=[.425,.15,.425];
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let value=0;
    for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++){
      const col=Math.max(0,Math.min(width-1,x+k)),row=Math.max(0,Math.min(height-1,y+j));
      value+=weights[k+1]*weights[j+1]*mask[row*width+col];
    }
    softened[y*width+x]=value;
  }
  return {mask:softened,width,height};
}

export function paintSimulationBackdrop(pixels:Uint8ClampedArray,positions:Float32Array,indices:Uint32Array,camera:CameraUniforms,settings:RenderSettings){
  const scene=settings.studioBackdrop;
  const shadow=scene&&scene.shadowOpacity>0?groundShadow(positions,indices,camera,scene):undefined;
  const {width,height}=camera;
  for(let y=0;y<height;y++){
    const t=1-(y+.5)/height,sky=t*t*(3-2*t);
    const [r,g,b]=settings.background.map(c=>255*(scene?.gradient?c*.88*(1-sky)+(c*.62+.38)*sky:c));
    const sy=shadow?Math.max(0,Math.min(shadow.height-1,(y+.5)*shadow.height/height-.5)):0;
    const y0=Math.floor(sy),dy=sy-y0;
    const row0=shadow?y0*shadow.width:0,row1=shadow?Math.min(y0+1,shadow.height-1)*shadow.width:0;
    for(let x=0;x<width;x++){
      let light=1;
      if(shadow){
        const sx=Math.max(0,Math.min(shadow.width-1,(x+.5)*shadow.width/width-.5)),x0=Math.floor(sx),x1=Math.min(x0+1,shadow.width-1),dx=sx-x0;
        light-=scene!.shadowOpacity*((shadow.mask[row0+x0]*(1-dx)+shadow.mask[row0+x1]*dx)*(1-dy)+(shadow.mask[row1+x0]*(1-dx)+shadow.mask[row1+x1]*dx)*dy);
      }
      const i=(y*width+x)*4;
      pixels[i]=r*light;pixels[i+1]=g*light;pixels[i+2]=b*light;pixels[i+3]=255;
    }
  }
}
