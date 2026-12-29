import {voxelFold} from './voxelFold';
import {reconstruct} from './reliefVerification';
import {reliefRoute,type ReliefInput} from './reliefFold';
import type {ReliefPaperGeometry} from './reliefPaper';

type V=[number,number,number];
const diff=(a:V,b:V):V=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
const normalize=(v:V):V=>{const l=Math.hypot(...v);return [v[0]/l,v[1]/l,v[2]/l];};
const dot=(a:V,b:V)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];

/** Re-fold only the requested batches. The unused carrier sheet remains flat. */
export function voxelSequence(input:ReliefInput,completed:number):ReliefPaperGeometry{
  const {method,layout}=reliefRoute(input);
  if(!method)throw Error('请先选择一种立方体凸出法。');
  const {doc,plan,unit}=voxelFold(input.grid,method,input.paperWidth,completed,layout);
  const {corner,graph,faces,coords,maxError}=reconstruct(doc);
  const origin=corner(0,0),dx=diff(corner(doc.paper.width,0),origin),dy=diff(corner(0,doc.paper.height),origin);
  const u=normalize(dx),v=normalize(dy);
  const w:V=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
  const base=plan.steps[plan.steps.length-completed];
  const width=(base?.width??plan.cols)*unit,height=(base?.height??plan.rows)*unit;
  const gap=Math.max(maxError,Math.abs(Math.hypot(...dx)-width),Math.abs(Math.hypot(...dy)-height),unit*Math.abs(dot(u,v)));
  if(!(gap<unit*1e-7))throw Error('本批折角没有形成预期底板。');
  const vertices=coords.map((p):V=>{
    const r=diff(p,origin);
    return [dot(r,u),dot(r,v),dot(r,w)];
  });
  return {unit,vertices,faces,graph:{vertices_coords:graph.vertices_coords}};
}
