import {pointOnSegment,polygonArea} from '../core/geometry';
import type {Point} from '../core/types';
import type {PreparedOrigamiModel} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/types';

export function containsMaterialPoint(point:Point,polygon:Point[],eps:number,strict=false):boolean {
  let inside=false;
  for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
    const a=polygon[j],b=polygon[i];
    if(pointOnSegment(point,{a,b,id:'boundary',assignment:'B',angle:0},eps))return !strict;
    if((a[1]>point[1])!==(b[1]>point[1])&&point[0]<(b[0]-a[0])*(point[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
  }
  return inside;
}

/** Choose on the unfolded sheet. Coincident layers in the posed model can belong to different faces. */
function diagramAnimationAnchor(mesh:PreparedOrigamiModel,cp:Point[],sourceFaces:number[],point:Point|undefined,eps:number):[number,number,number] {
  let anchor:number[]|undefined,largestArea=0;
  for(let f=0;f<mesh.facesVertices.length;f++){
    if(!sourceFaces.includes(mesh.triangleSourceFaces?.[f]??-1))continue;
    const triangle=mesh.facesVertices[f],polygon=triangle.map(v=>cp[v]);
    if(point&&!containsMaterialPoint(point,polygon,eps))continue;
    const area=Math.abs(polygonArea(polygon));
    // Largest valid triangle wins if no point was set or the point lies on a mesh diagonal.
    if(area>eps*eps&&area>largestArea){anchor=triangle;largestArea=area;}
  }
  if(!anchor)throw Error('固定侧缺少包含所选位置的有效三角纸片，请在纸面内部重新指定固定侧。');
  return [anchor[0],anchor[1],anchor[2]];
}

export function diagramAnimationReference(mesh:PreparedOrigamiModel,cp:Point[],panels:Point[][],previous:Point[][],root:number,selection:Point|undefined,eps:number){
  // The mechanics always use the ordinary starting panel, regardless of which
  // part of the paper the author wants to follow on screen.
  const candidates=panels.map((polygon,f)=>({f,area:Math.abs(polygonArea(polygon)),old:previous[root]&&polygon.every(p=>containsMaterialPoint(p,previous[root],eps))}));
  candidates.sort((a,b)=>Number(b.old)-Number(a.old)||b.area-a.area||a.f-b.f);
  const fixedFace=candidates[0].f,fixedVertices=diagramAnimationAnchor(mesh,cp,[fixedFace],undefined,eps);
  if(!selection)return {fixedFace,fixedVertices};
  const hits=panels.flatMap((poly,f)=>containsMaterialPoint(selection,poly,eps,true)?[f]:[]);
  // A new crease can run through a saved interior selection. Either daughter
  // supplies a valid display frame without changing the fold.
  const oldInterior=previous.filter(poly=>containsMaterialPoint(selection,poly,eps,true)).length===1;
  const touching=hits.length===1?hits:oldInterior?panels.flatMap((poly,f)=>containsMaterialPoint(selection,poly,eps)?[f]:[]):[];
  if(!touching.length)throw Error('无法确定参考纸层，请在原纸面内部重新指定。');
  return {fixedFace,fixedVertices,viewAnchorVertices:diagramAnimationAnchor(mesh,cp,touching,selection,eps)};
}
