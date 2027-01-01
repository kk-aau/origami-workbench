import {computeVerifiedFirst} from '../../core/flatFold';
import {flatExactProof,releaseFlatExactProof} from '../../core/flatExactProof';
import {distance,polygonArea} from '../../core/geometry';
import {pointBounds} from '../../core/pointBounds';
import type {Doc,FlatFoldResult,FoldGraph} from '../../core/types';
import {completeExactSurface} from '../completeExactSurface';
import {flatPresentation} from '../flatPresentation';
import {modelExactSurfacePath} from '../modelExactSurface';
import {meshDoc} from './mesh';
import type {CoMesh} from './protocol';
import {gridCopy,mergedCopy} from './verifyCopies';

interface Outcome {
  geometry:FlatFoldResult['geometry']['status'];
  layers:FlatFoldResult['layers']['status'];
  message:string;
  faces:number;
}
export interface CoCheck extends Outcome {
  /** All top-level fields describe doc. Only original describes the input. */
  original:Outcome;
  variant:'original'|'merged'|'grid';
  doc:Doc;
  merged:number;
  omittedFlat:number;
  maxMove:number;
  preview?:ReturnType<typeof certifiedPreview>;
}

function certifiedPreview(result:FlatFoldResult){
  const proof=flatExactProof(result);
  if(!proof)throw Error('没有取得与当前几何绑定的完整层序证书。');
  const {exact,exactAnalysis:{maxDepth,verifiedCells}}=completeExactSurface(result,proof,{shadows:false});
  const {frontMaterial,vertices}=flatPresentation(result,'front');
  const paths=Array.from(exact.faceIds,(face,fill)=>({
    face,front:frontMaterial[face],d:modelExactSurfacePath(exact,fill,p=>p),
  }));
  const {minX,minY,maxX,maxY}=pointBounds(vertices),w=maxX-minX,h=maxY-minY,pad=Math.max(w,h)*.04;
  const viewBox=[minX-pad,minY-pad,w+2*pad,h+2*pad].join(' ');
  return {viewBox,paths,maxDepth,verifiedCells};
}

// A CoMesh already splits intersections. A silent weld, split or deletion
// would mean the solver tested a different CP. Only interpolation roundoff
// is allowed when matching vertices back to the millimetre source.
function checkSource(doc:Doc,g:FoldGraph){
  const tol=doc.paper.width*64*Number.EPSILON;
  const vertices=new Map<string,number>();
  if(g.edges_vertices.length!==doc.segments.length)throw Error('展开图重新分段或丢失了折线。');
  g.edges_vertices.forEach(([a,b],i)=>{
    const s=doc.segments[i];
    if(g.edges_assignment[i]!==s.assignment||g.edges_foldAngle[i]!==s.angle)throw Error('展开图改变了赋型或折角。');
    for(const [id,p] of [[a,s.a],[b,s.b]] as const){
      const key=p.join(',');
      if((vertices.get(key)??id)!==id||distance(g.vertices_coords[id],p)>tol)throw Error('展开图顶点与基形坐标不一致。');
      vertices.set(key,id);
    }
  });
  if(vertices.size!==g.vertices_coords.length)throw Error('展开图顶点发生合并。');
  const area=(ring:number[])=>Math.abs(polygonArea(ring.map(v=>g.vertices_coords[v])));
  let sum=0;
  for(const [i,ring] of (g.faces_vertices??[]).entries()){
    const size=area(ring)-(g.faces_holes?.[i]??[]).reduce((n,h)=>n+area(h),0);
    if(!(size>0))throw Error('展开图含退化的材料面。');
    sum+=size;
  }
  const paper=doc.paper.width*doc.paper.height;
  if(Math.abs(sum-paper)>paper*1e-9)throw Error('展开图没有完整覆盖方形原纸。');
}

function attempt(doc:Doc):Outcome&Pick<CoCheck,'preview'> {
  let sourceIssue='';
  const result=computeVerifiedFirst(doc,graph=>{
    try{checkSource(doc,graph);}
    catch(error){sourceIssue=error instanceof Error?error.message:String(error);throw error;}
  });
  try{
    if(sourceIssue)return {geometry:'invalid',layers:'unknown',faces:0,message:sourceIssue};
    const {geometry,layers}=result;
    const outcome:Outcome={geometry:geometry.status,layers:layers.status,faces:geometry.faces.length,
      message:geometry.status==='ready'?layers.message:geometry.message};
    if(layers.status!=='solved')return outcome;
    try{return {...outcome,preview:certifiedPreview(result)};}
    catch(error){
      return {...outcome,layers:'error',message:'纸面覆盖复核未通过。'+(error instanceof Error?error.message:String(error))};
    }
  }finally{releaseFlatExactProof(result);}
}

/** No reliance on the upstream pose, saved layer flags or the order of mesh
 * faces. Only complete, certified candidates can produce a coloured preview. */
export function verifyBase(mesh:CoMesh,paperWidth:number,onVariant?:(name:string)=>void):CoCheck {
  const doc=meshDoc(mesh,paperWidth,'COrigami 基形');
  onVariant?.('原始基形');
  const bad=doc.segments.find(s=>s.assignment!=='U'&&s.angle!==(s.assignment==='M'?-180:s.assignment==='V'?180:0));
  const {preview,...original}=bad
    ? {geometry:'unsupported' as const,layers:'unknown' as const,faces:0,preview:undefined,
       message:'基形含非完全平折角或赋型与角度不一致（'+bad.id+'）。请检查基形，整形姿态需另行验证。'}
    : attempt(doc);
  const first:CoCheck={...original,original,variant:'original',doc,merged:0,omittedFlat:0,maxMove:0,preview};
  if(original.geometry!=='invalid'&&original.layers!=='no-solution')return first;
  if(doc.segments.some(s=>s.assignment==='U'))return first;

  function alternative(candidate:Doc,merged:number,grid?:ReturnType<typeof gridCopy>):CoCheck {
    onVariant?.(candidate.name);
    const result=attempt(candidate),maxMove=grid?.maxMove??0,omittedFlat=grid?.omittedFlat??0;
    const changes=[grid?'格线复原副本，最大位移 '+maxMove.toPrecision(5)+' mm':'合并共线副本'];
    if(omittedFlat)changes.push('略去 '+omittedFlat+' 条展平标记');
    if(merged)changes.push('共线合并减少 '+merged+' 段');
    const reason=original.geometry==='ready'?'原图几何通过，未找到层序解':'原图几何未通过';
    const message=reason+'。以下仅为'+changes.join('，')+'。'+result.message;
    return {...result,original,variant:grid?'grid':'merged',doc:candidate,merged,maxMove,omittedFlat,message};
  }
  function tryMerge(source:Doc,faces:number,grid?:ReturnType<typeof gridCopy>){
    const copy=mergedCopy(source);
    if(!copy)return;
    const checked=alternative(copy,source.segments.length-copy.segments.length,grid);
    if(checked.layers==='solved'&&checked.faces===faces)return checked;
  }
  if(original.geometry==='ready'){
    const merged=tryMerge(doc,original.faces);
    if(merged)return merged;
  }
  const grid=gridCopy(doc,mesh.grid);
  if(!grid)return first;
  const aligned=alternative(grid.doc,0,grid);
  if(aligned.geometry!=='ready')return first;
  if(aligned.layers==='solved')return aligned;
  if(aligned.layers==='no-solution'){
    const merged=tryMerge(grid.doc,aligned.faces,grid);
    if(merged)return merged;
  }
  return original.geometry==='ready'?first:aligned;
}
