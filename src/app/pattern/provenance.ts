import {tessDocument,type TessGraph,type TessParams,type TessResult} from '../tessellation';
import type {FoldSpec,Mesh} from './model';
import {seamOrder} from './seams';

export interface PatternOrigin {sourceId:string;instanceId:string;sourceIndex:number}
type TileFold=TessGraph&{zhezhi_face_tile_instance?:number[];zhezhi_face_tile_source?:number[]};

// Verify the exact compiler frame, including its optional similarity transform.
// Coordinates never select an owner. Only indexed topology and metadata do.
function sameMesh(mesh:Mesh,params:Extract<TessParams,{family:'custom'}>,order:number[]){
  const n=mesh.faces.length;
  if(!n||mesh.sourceIds.length!==n||mesh.faceIds.length!==n||new Set(mesh.faceIds).size!==n||
    JSON.stringify(params.faces)!==JSON.stringify(order.map(i=>mesh.faces[i])))return false;
  const xs=mesh.vertices.map(p=>p[0]),ys=mesh.vertices.map(p=>p[1]);
  const x=Math.min(...xs),y=Math.min(...ys),right=Math.max(...xs),top=Math.max(...ys);
  const span=Math.max(right-x,top-y),factor=8/span;
  const vertices=span<1||Math.max(right,top,-x,-y)>10?
    mesh.vertices.map(([a,b])=>[(a-x)*factor,(b-y)*factor]):mesh.vertices;
  return JSON.stringify(vertices)===JSON.stringify(params.vertices);
}

/** Query a current prepared candidate. sourceIndex indexes the expanded mesh,
 * so two instances of one sketch face retain separate identities. */
export function patternProvenance(result:TessResult,mesh:Mesh,segmentId:string,ordering?:FoldSpec['seamOrder']):PatternOrigin[]{
  const order=seamOrder(mesh,ordering);
  const params=(result.doc.metadata?.tessellation as {parameters?:TessParams}|undefined)?.parameters;
  const fold=result.fold as TileFold,indices=result.mother?.zhezhi_custom_face_index;
  if(params?.family!=='custom'||params.customOutput!=='tile-twists'||params.paper||params.pruneBoundary||
    params.repeatX!==1||params.repeatY!==1||params.lattice||result.source.output!=='tile-twists'||
    !sameMesh(mesh,params,order)||!Array.isArray(indices)||indices.length!==mesh.faces.length||
    new Set(indices).size!==indices.length||indices.some(i=>!Number.isInteger(i)||i<0||i>=indices.length))return [];
  const faces=fold?.faces_vertices,sources=fold?.zhezhi_face_tile_source,instances=fold?.zhezhi_face_tile_instance;
  if(!Array.isArray(faces)||!Array.isArray(sources)||!Array.isArray(instances)||
    sources.length!==faces.length||instances.length!==faces.length)return [];

  // importFold assigns fold-<edge index>. Never use the displayed segment order.
  const edge=Number(segmentId.slice(5));
  if(!Number.isSafeInteger(edge)||edge<0||segmentId!=='fold-'+edge)return [];
  const selected=result.doc.segments.filter(s=>s.id===segmentId);
  if(selected.length!==1||!['M','V'].includes(selected[0].assignment))return [];
  try{
    const original=tessDocument(fold,'CP').segments.find(s=>s.id===segmentId);
    if(!original||original.assignment!==selected[0].assignment||
      !original.a.every((v,i)=>v===selected[0].a[i])||!original.b.every((v,i)=>v===selected[0].b[i]))return [];
  }catch{return [];}
  const [a,b]=fold.edges_vertices[edge];
  const matches=(u:number,v:number)=>u===a&&v===b||u===b&&v===a;
  if(fold.edges_vertices.filter(([u,v])=>matches(u,v)).length!==1)return [];
  const owners=new Set<number>();
  let sides=0;
  for(const [i,face] of faces.entries()){
    if(!Array.isArray(face)||face.length<3||new Set(face).size!==face.length)return [];
    if(!face.some((v,j)=>matches(v,face[(j+1)%face.length])))continue;
    const source=sources[i],instance=instances[i];
    if(!Number.isInteger(instance)||indices[instance]!==source||!Number.isInteger(source)||
      !mesh.sourceIds[source]||!mesh.faceIds[source])return [];
    owners.add(order[source]);
    sides++;
  }
  if(sides!==2)return [];
  return [...owners].sort((a,b)=>a-b).map(sourceIndex=>({
    sourceIndex,sourceId:mesh.sourceIds[sourceIndex],instanceId:mesh.faceIds[sourceIndex],
  }));
}
