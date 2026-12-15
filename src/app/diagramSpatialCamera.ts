import type {RigidFoldTransform3D} from '../core/rigidFoldGeometry';
import type {DiagramSpatialPose} from './diagramSpatialPose';

export const DEFAULT_DIAGRAM_SPATIAL_CAMERA:DiagramSpatialPose['camera']={yaw:0,elevation:0};
export const finite=(n:unknown):n is number=>typeof n==='number'&&Number.isFinite(n);
export const vector=(p:unknown,n:number,limit=1e6):p is number[]=>Array.isArray(p)&&p.length===n&&p.every(v=>finite(v)&&Math.abs(v)<=limit);
export function checkCamera(camera:DiagramSpatialPose['camera']){
  if(!camera||!finite(camera.yaw)||!finite(camera.elevation)||Math.abs(camera.yaw)>360||Math.abs(camera.elevation)>360)throw Error('空间视角必须包含有限的旋转角和俯仰角。');
  if(camera.frame)checkTransform(camera.frame);
  if(camera.rotation)checkTransform({rotation:camera.rotation,translation:[0,0,0]});
  if(camera.pivot&&!vector(camera.pivot,3)||camera.offset&&!vector(camera.offset,3))throw Error('视角旋转中心无效。');
}
export function cameraTrig(degrees:number):[number,number]{
  if(degrees%90===0){
    const turns=(degrees/90+4)%4;
    return [[1,0,-1,0][turns],[0,1,0,-1][turns]];
  }
  const radians=degrees*Math.PI/180;
  return [Math.cos(radians),Math.sin(radians)];
}
export function projectDiagramSpatialPoint(p:readonly number[],camera=DEFAULT_DIAGRAM_SPATIAL_CAMERA):[number,number,number]{
  checkCamera(camera);if(!vector(p,3))throw Error('空间投影顶点无效。');
  if(camera.frame){const {rotation:r,translation:t}=camera.frame,q=p.map((v,k)=>v-t[k]);p=[r[0]*q[0]+r[3]*q[1]+r[6]*q[2],r[1]*q[0]+r[4]*q[1]+r[7]*q[2],r[2]*q[0]+r[5]*q[1]+r[8]*q[2]];}
  if(camera.rotation){const r=camera.rotation,q=p.map((v,k)=>v-(camera.pivot?.[k]??0));return [0,1,2].map(i=>r[i*3]*q[0]+r[i*3+1]*q[1]+r[i*3+2]*q[2]+(camera.offset?.[i]??0)) as [number,number,number];}
  const [c,s]=cameraTrig(camera.yaw),[ce,se]=cameraTrig(camera.elevation);
  return [c*p[0]+s*p[1],(-s*p[0]+c*p[1])*ce-p[2]*se,(-s*p[0]+c*p[1])*se+p[2]*ce];
}
export function checkTransform(t:RigidFoldTransform3D){
  if(!t||!vector(t.rotation,9,1+1e-8)||!vector(t.translation,3))throw Error('空间纸面变换必须是有限的行优先 3×3 旋转矩阵与三维平移。');
  const r=t.rotation;
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)if(Math.abs(r[i]*r[j]+r[i+3]*r[j+3]+r[i+6]*r[j+6]-(i===j?1:0))>1e-8)throw Error('空间纸面变换包含缩放或剪切。');
  const det=r[0]*(r[4]*r[8]-r[5]*r[7])-r[1]*(r[3]*r[8]-r[5]*r[6])+r[2]*(r[3]*r[7]-r[4]*r[6]);
  if(Math.abs(det-1)>1e-8)throw Error('空间纸面变换不是保持材料方向的三维旋转。');
}
