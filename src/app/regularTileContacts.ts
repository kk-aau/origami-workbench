import type {Doc,FoldGraph} from '../core/types';
import {flatCreaseIncidence} from '../core/flatCreaseSupport';
import {bindFlatRays,type FlatRay,type FlatRayConstruction} from '../core/flatRayContacts';
import {sourceNear} from './generatedSourceBinding';
import {readTessParams,tessConstructionKey,type TessParams} from './tessellationParameters';
import {embedTilingSpecs} from './tileSpecs';
import {assembleTiles} from './tileAssembly';
import type {TessResult} from './tessellation';

type RegularRecipe=Extract<TessParams,{family:'custom'}>;
const initialSources=new WeakMap<TessResult,string>();
function applicable(p:TessParams):p is RegularRecipe{
 return p.family==='custom'&&p.customOutput==='tile-twists'&&!!p.tileSpecs?.length&&!!p.tileTwists?.length&&
  p.tileTwists.length===p.tileSpecs.length&&p.tileSpecs.every(t=>t.tiletype==='UnitRegularPolygonTile')&&
  p.tileTwists.every(t=>!t.construction&&t.offset===0&&t.angleMode==='twist'&&t.twistAngle===30)&&
  p.tileSpecs.some((spec,i)=>(spec.sides===3||spec.sides===6)&&
   p.tileTwists![i].centralTypes.length===spec.sides&&p.tileTwists![i].centralTypes.every(t=>t==='M'))&&
  !p.paper&&!p.pruneBoundary&&p.repeatX===1&&p.repeatY===1&&!p.range1&&!p.range2;
}
function initialSnapshot(result:TessResult,doc:Doc){
 return JSON.stringify([result.fold,result.stats,result.source,doc.paper,doc.segments,
  (doc.metadata?.tessellation as {parameters?:unknown}|undefined)?.parameters]);
}

/** Only fresh generator responses enter here. Comparing a drawing to a
 * second rendering of a mutable fold would accept synchronized edits. */
export function rememberRegularTileSource(result:TessResult,params:TessParams){
 if(result.source.output!=='tile-twists'||result.stats?.checks?.geometry?.status!=='passed'||
    result.stats?.checks?.local?.status!=='passed')return;
 try{
  if(applicable(params))initialSources.set(result,initialSnapshot(result,result.doc));
 }catch{ /* Never block ordinary generation on optional contact evidence. */ }
}

export type CheckedTileRays=FlatRayConstruction&{snapshot:string};
export function currentTileRays(input:{key:string;checked:boolean;startingFace?:number;graph:FoldGraph;contactRays?:CheckedTileRays}){
 const {key,checked,startingFace,graph,contactRays}=input;
 // An explicit null also disables the synchronous graph's WeakMap fallback.
 if(checked!==true||!contactRays||typeof key!=='string'||!key||!Number.isInteger(startingFace))return null;
 return contactRays.snapshot===JSON.stringify([key,startingFace,graph,contactRays.rays])?contactRays:null;
}

/** At a 30-degree centered twist, reflection in the central edge turns
 * the outgoing 30-degree pleat onto the angle bisector of a regular triangle
 * or the short diagonal of a regular hexagon. The stored recipe, not
 * proximity of folded edges, establishes these exact contact directions. */
export function regularTileContacts(result:TessResult,doc:Doc,key:string,graph:FoldGraph,startingFace?:number){
 // A missing or unverifiable construction still uses the ordinary solver.
 try{
  const initial=initialSources.get(result);
  if(!initial||initial!==initialSnapshot(result,doc)||
     (doc!==result.doc&&initial!==initialSnapshot(result,result.doc)))return;
  const contacts=checkedContacts(result,doc,key,graph);
  if(contacts)return {...contacts,snapshot:JSON.stringify([key,startingFace,graph,contacts.rays])};
 }catch{return;}
}

function checkedContacts(result:TessResult,doc:Doc,key:string,graph:FoldGraph){
 const raw=(doc.metadata?.tessellation as {parameters?:unknown}|undefined)?.parameters;
 const params=readTessParams(raw);
 if(!params||!applicable(params)||!params.tileSpecs||!params.tileTwists||tessConstructionKey(params)!==key)return;
 const {tileSpecs,tileDecorations,...native}=params;
 const source=(result.fold as {zhezhi_face_tile_source?:number[]}).zhezhi_face_tile_source;
 if(!Array.isArray(source)||source.some(i=>!Number.isInteger(i)||i<0||i>=tileSpecs.length)||
    source.length!==graph.faces_vertices?.length||result.stats.checks.geometry.status!=='passed'||
    result.stats.checks.local.status!=='passed'||!sourceNear((result.stats as {parameters?:unknown}).parameters,native,0)||
    !sourceNear(result.source.tileTwists,params.tileTwists,0))return;
 const mesh=assembleTiles(embedTilingSpecs(tileSpecs).map(t=>t.points));
 if(!sourceNear(mesh.vertices,params.vertices,0)||!sourceNear(mesh.faces,params.faces,0))return;
 const rays:FlatRay[]=[];
 const {faces_edges,edges_faces}=flatCreaseIncidence(graph);
 const valleys=graph.vertices_coords.map(()=>[] as number[]);
 graph.edges_vertices.forEach(([a,b],edge)=>{
  if(graph.edges_assignment[edge]==='V'){valleys[a].push(edge);valleys[b].push(edge);}
 });
 for(const [f,ring] of graph.faces_vertices.entries()){
  const spec=tileSpecs[source[f]],twist=params.tileTwists[source[f]],n=ring.length;
  if((n!==3&&n!==6)||spec.sides!==n||twist.centralTypes.length!==n||
    !twist.centralTypes.every(t=>t==='M')||!faces_edges![f].every(e=>graph.edges_assignment[e]==='M'))continue;
  for(const [j,origin] of ring.entries()){
   if(valleys[origin].length!==1)return;
   const edge=valleys[origin][0],previous=faces_edges![f][(j+n-1)%n];
   if(!edges_faces![edge].some(owner=>faces_edges![owner].includes(previous)))return;
   rays.push({edge,origin,through:n===3?[...ring]:[ring[(j+n-2)%n]]});
  }
 }
 if(rays.length)return bindFlatRays(graph,rays);
}
