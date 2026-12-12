import {buildFold,distance,polygonArea} from './geometry';
import {flatMaterialFramePlacement} from './flatRoundoffRecovery';
import type {Doc,FlatFoldResult,FoldGraph,Point,Segment} from './types';

// A face keeps its material identity across a different first corner, but
// reversing its winding or permuting its corners changes its identity.
function ringKey(ring:number[]):string|undefined {
  if(ring.length<3||new Set(ring).size!==ring.length)return;
  let first=0;
  for(let i=1;i<ring.length;i++)if(ring[i]<ring[first])first=i;
  return [...ring.slice(first),...ring.slice(0,first)].join(',');
}

function buildMaterialFrame(source:FoldGraph,epsilon:number) {
  const cp=source.vertices_coords,faces=source.faces_vertices,edges=source.edges_vertices;
  if(!faces?.length||source.faces_holes?.some(r=>r.length))return;
  let longest=0,origin:Point=[0,0],axis:Point=[1,0];
  for(const [e,[a,b]] of edges.entries()){
    if(source.edges_assignment[e]!=='B')continue;
    const length=distance(cp[a],cp[b]);
    if(length>longest){
      longest=length;origin=cp[a];axis=[(cp[b][0]-cp[a][0])/length,(cp[b][1]-cp[a][1])/length];
    }
  }
  if(longest<=epsilon)return;
  const points:Point[]=cp.map(([x,y])=>[
    (x-origin[0])*axis[0]+(y-origin[1])*axis[1],
    (y-origin[1])*axis[0]-(x-origin[0])*axis[1],
  ]);
  const segments:Segment[]=edges.map(([a,b],e)=>({
    id:String(e),a:points[a],b:points[b],assignment:source.edges_assignment[e] as Segment['assignment'],angle:source.edges_foldAngle[e],
  }));
  // buildFold derives its planarization epsilon from the paper size. Retain
  // the source precision while sorting the planar faces in material axes.
  const side=epsilon*1e8;
  const doc:Doc={name:'材料坐标',paper:{width:side,height:side},segments};
  const {graph,edgeSourceIds}=buildFold(doc,{flatCreases:source.zhezhi_flatCreases});
  if(graph.vertices_coords.length!==cp.length||graph.edges_vertices.length!==edges.length||
     graph.faces_vertices?.length!==faces.length||graph.faces_holes?.some(r=>r.length))return;

  // Require a bijection on the directed material edges. Source IDs establish
  // the correspondence independently of how close neighbouring vertices lie.
  const vertexMap=new Array<number>(cp.length).fill(-1),usedEdges=new Set<number>();
  for(const [local,[a,b]] of graph.edges_vertices.entries()){
    const ids=edgeSourceIds[local];
    if(ids.length!==1)return;
    const original=Number(ids[0]);
    if(!Number.isInteger(original)||original<0||original>=edges.length||usedEdges.has(original))return;
    if(graph.edges_assignment[local]!==source.edges_assignment[original]||graph.edges_foldAngle[local]!==source.edges_foldAngle[original])return;
    usedEdges.add(original);
    const [i,j]=edges[original];
    if(vertexMap[i]!==-1&&vertexMap[i]!==a||vertexMap[j]!==-1&&vertexMap[j]!==b)return;
    vertexMap[i]=a;vertexMap[j]=b;
  }
  if(vertexMap.some(i=>i===-1)||new Set(vertexMap).size!==cp.length)return;
  const localFaces=new Map<string,number>();
  for(const [i,ring] of graph.faces_vertices.entries()){
    const key=ringKey(ring);
    if(key===undefined||localFaces.has(key))return;
    localFaces.set(key,i);
  }
  const faceMap:number[]=[];
  for(const face of faces){
    const key=ringKey(face.map(v=>vertexMap[v])),local=key===undefined?undefined:localFaces.get(key);
    if(local===undefined)return;
    faceMap.push(local);
  }
  if(new Set(faceMap).size!==faces.length)return;
  return {graph,vertexMap,faceMap,frame:{origin,axis}};
}

/** Last-resort reference traversals for a measured closure conflict. Every
 * yielded placement still needs a full layer solve on its displayed vertices. */
export function* flatMaterialFrameReferences(input:FlatFoldResult,source:FoldGraph,epsilon:number,closureResidual:number,
  compute:(graph:FoldGraph,epsilon:number,startingFace:number)=>FlatFoldResult):Generator<FlatFoldResult> {
  if(input.geometry.status!=='ready'||input.geometry.modified||!Number.isFinite(epsilon)||epsilon<=0||
     !Number.isFinite(closureResidual)||closureResidual<=epsilon/100||closureResidual>20*epsilon)return;
  let material:ReturnType<typeof buildMaterialFrame>;
  try{material=buildMaterialFrame(source,epsilon);}catch{return;}
  if(!material)return;
  const {graph,vertexMap,faceMap,frame}=material,faces=graph.faces_vertices!;
  const areas=faces.map(face=>Math.abs(polygonArea(face.map(v=>graph.vertices_coords[v]))));
  const ordered=areas.map((_,i)=>i).sort((a,b)=>areas[b]-areas[a]);
  const implicated=input.layers.conflicts?.flatMap(c=>c.faces.map(i=>faceMap[i]))??[];
  const references=new Set([0,faceMap[input.geometry.startingFace??0],...implicated,...ordered]);
  let previous:Point[]|undefined;
  for(const root of references){
    if(!Number.isInteger(root)||root<0||root>=faces.length)continue;
    const reference=compute(graph,epsilon,root);
    const result=flatMaterialFramePlacement(input,source,epsilon,closureResidual,graph,reference,vertexMap,frame,faceMap);
    if(!result)continue;
    const current=result.geometry.vertices;
    if(previous&&current.every(([x,y],i)=>x===previous![i][0]&&y===previous![i][1]))continue;
    previous=current;
    yield result;
  }
}
