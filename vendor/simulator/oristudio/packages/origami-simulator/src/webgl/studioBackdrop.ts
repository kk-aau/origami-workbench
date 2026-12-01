import type {CameraUniforms} from './camera.js';

export interface StudioBackdrop {
  gradient:boolean;
  worldLight:[number,number,number];
  radius:number;
  shadowOpacity:number;
}

/** Project the current position textures onto a horizontal receiver. The
 * first pass finds the actual lowest vertex in a single depth texel; moving
 * folds can cross the original paper plane without clipping the shadow. */
export class StudioBackdropRenderer {
  readonly program:WebGLProgram;
  readonly uniforms=new Map<string,WebGLUniformLocation|null>();
  private minimum:WebGLTexture;
  private mask:WebGLTexture;
  private boundsBuffer:WebGLFramebuffer;
  private maskBuffer:WebGLFramebuffer;
  private width=0;
  private height=0;

  constructor(private gl:WebGL2RenderingContext,viewGLSL:string,compile:(gl:WebGL2RenderingContext,vertex:string,fragment:string)=>WebGLProgram){
    this.program=compile(gl,`#version 300 es
precision highp float;
precision highp int;
${viewGLSL}
uniform int u_pass, u_textureDim;
uniform highp sampler2D u_lastPosition, u_originalPosition, u_minimum;
uniform vec3 u_worldLight;
uniform float u_radius, u_eyeY;
void main(){
  if(u_pass==2){
    vec2 corner=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
    gl_Position=vec4(corner*2.0-1.0,0,1);return;
  }
  ivec2 coord=ivec2(gl_VertexID%u_textureDim,gl_VertexID/u_textureDim);
  vec3 p=texelFetch(u_originalPosition,coord,0).xyz+texelFetch(u_lastPosition,coord,0).xyz;
  if(u_pass==0){
    float y=(p.y-u_center.y)/u_radius;
    gl_Position=vec4(0,0,y/(1.0+abs(y)),1);gl_PointSize=1.0;return;
  }
  float y=texelFetch(u_minimum,ivec2(0),0).r*2.0-1.0;
  float ground=u_center.y+u_radius*(y/max(1e-7,1.0-abs(y))-0.025);
  if(u_eyeY<=ground){gl_Position=vec4(2,2,2,1);return;}
  p-=u_worldLight*((p.y-ground)/u_worldLight.y);
  gl_Position=toClip(toView(p));
}`,`#version 300 es
precision highp float;
precision highp int;
uniform int u_pass;
uniform vec2 u_viewport, u_softness;
uniform vec3 u_background;
uniform sampler2D u_mask;
uniform float u_gradient, u_opacity;
out vec4 color;
void main(){
  if(u_pass!=2){color=vec4(1);return;}
  vec2 uv=gl_FragCoord.xy/u_viewport;
  vec3 sky=mix(u_background*.88,mix(u_background,vec3(1),.38),smoothstep(0.0,1.0,uv.y));
  float shadow=0.0;
  if(u_opacity>0.0){
    // Four bilinear taps form a small area-light penumbra on the mask.
    for(int x=-1;x<=1;x+=2)for(int y=-1;y<=1;y+=2)
      shadow+=texture(u_mask,uv+vec2(x,y)*u_softness).r*.25;
  }
  color=vec4(mix(u_background,sky,u_gradient)*(1.0-u_opacity*shadow),1);
}`);
    const texture=(filter:number)=>{
      const tex=gl.createTexture();if(!tex)throw Error('无法创建三维场景纹理。');
      gl.bindTexture(gl.TEXTURE_2D,tex);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,filter);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,filter);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      return tex;
    };
    const framebuffer=()=>{
      const fbo=gl.createFramebuffer();if(!fbo)throw Error('无法创建三维场景缓冲区。');return fbo;
    };
    gl.activeTexture(gl.TEXTURE5);
    this.minimum=texture(gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.DEPTH_COMPONENT24,1,1,0,gl.DEPTH_COMPONENT,gl.UNSIGNED_INT,null);
    this.boundsBuffer=framebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.boundsBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.TEXTURE_2D,this.minimum,0);
    gl.drawBuffers([gl.NONE]);gl.readBuffer(gl.NONE);
    this.mask=texture(gl.LINEAR);
    this.maskBuffer=framebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,this.maskBuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,this.mask,0);
    gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
  }

  draw(camera:CameraUniforms,scene:StudioBackdrop,background:[number,number,number],target:WebGLFramebuffer|null,faceCount:number){
    const gl=this.gl;
    const location=(name:string)=>{
      if(!this.uniforms.has(name))this.uniforms.set(name,gl.getUniformLocation(this.program,name));
      return this.uniforms.get(name)!;
    };
    const scale=Math.min(.5,320/Math.max(camera.width,camera.height));
    const width=Math.max(1,Math.ceil(camera.width*scale)),height=Math.max(1,Math.ceil(camera.height*scale));
    // Null out sampled attachments before each write, including after the
    // previous frame, to avoid WebGL's framebuffer feedback prohibition.
    gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,null);
    gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,this.mask);
    if(width!==this.width||height!==this.height){
      gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,width,height,0,gl.RED,gl.UNSIGNED_BYTE,null);
      this.width=width;this.height=height;
    }
    gl.bindTexture(gl.TEXTURE_2D,null);
    gl.uniform1i(location('u_minimum'),5);gl.uniform1i(location('u_mask'),6);
    gl.uniform1f(location('u_radius'),scene.radius);gl.uniform1f(location('u_eyeY'),camera.center[1]+camera.camDist*camera.rotation[7]);
    gl.uniform3fv(location('u_worldLight'),scene.worldLight);
    gl.disable(gl.BLEND);
    if(scene.shadowOpacity>0){
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.boundsBuffer);gl.viewport(0,0,1,1);
      gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.clearDepth(1);gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform1i(location('u_pass'),0);gl.drawElements(gl.POINTS,faceCount,gl.UNSIGNED_INT,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,this.maskBuffer);gl.viewport(0,0,width,height);
      gl.disable(gl.DEPTH_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
      gl.activeTexture(gl.TEXTURE5);gl.bindTexture(gl.TEXTURE_2D,this.minimum);
      gl.uniform1i(location('u_pass'),1);gl.drawElements(gl.TRIANGLES,faceCount,gl.UNSIGNED_INT,0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,camera.width,camera.height);gl.disable(gl.DEPTH_TEST);
    gl.activeTexture(gl.TEXTURE6);gl.bindTexture(gl.TEXTURE_2D,this.mask);
    gl.uniform1i(location('u_pass'),2);gl.uniform3fv(location('u_background'),background);
    gl.uniform1f(location('u_gradient'),scene.gradient?1:0);gl.uniform1f(location('u_opacity'),scene.shadowOpacity);
    gl.uniform2f(location('u_softness'),.85/width,.85/height);
    gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST);gl.activeTexture(gl.TEXTURE0);
  }

  dispose(){
    const gl=this.gl;
    gl.deleteProgram(this.program);gl.deleteTexture(this.minimum);gl.deleteTexture(this.mask);
    gl.deleteFramebuffer(this.boundsBuffer);gl.deleteFramebuffer(this.maskBuffer);
  }
}
