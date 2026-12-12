import ear from 'rabbit-ear';
import {flatCreaseIncidence} from './flatCreaseSupport';
import {hasWeakMaterialRings} from './materialWeak';
import type {FoldGraph} from './types';

/** Horizontal, vertical and 45° flat folds are signed permutations of X/Y.
 * Form their exact reflections directly to retain coincident contacts. */
export function makeFlatFaceMatrices(graph:FoldGraph,startingFace:number):number[][] {
  return exactHingeMatrices(graph,startingFace)??ear.graph.makeFacesMatrix2(graph,[startingFace]);
}

function exactHingeMatrices(graph:FoldGraph,startingFace:number):number[][]|undefined {
  const faces=graph.faces_vertices,points=graph.vertices_coords;
  if(!faces?.[startingFace]||graph.faces_holes?.some(r=>r.length))return;
  const identity=[1,0,0,1,0,0],reflections:number[][]=[];
  for(const [e,[i,j]] of graph.edges_vertices.entries()){
    const kind=graph.edges_assignment[e];
    if(kind==='B'||kind==='F'){reflections.push(identity);continue;}
    if(kind!=='V'&&kind!=='M'&&kind!=='U')return;
    const [x,y]=points[i],[X,Y]=points[j],dx=X-x,dy=Y-y;
    if((dx===0&&dy===0)||!Number.isFinite(dx)||!Number.isFinite(dy))return;
    if(dx===0)reflections.push([-1,0,0,1,2*x,0]);
    else if(dy===0)reflections.push([1,0,0,-1,0,2*y]);
    else if(Math.abs(dx)===Math.abs(dy)){
      const sign=Math.sign(dx)*Math.sign(dy);
      reflections.push([0,sign,sign,0,x-sign*y,y-sign*x]);
    }else return;
  }
  // An indexed slit can have separate coincident material banks. Only use
  // the simple region path when all original corners have distinct positions.
  if(hasWeakMaterialRings(graph)||new Set(points.map(p=>p.join(','))).size!==points.length||
    new Set(graph.edges_vertices.map(([a,b])=>a<b?`${a},${b}`:`${b},${a}`)).size!==graph.edges_vertices.length)return;
  let incidence:FoldGraph;
  try{incidence=flatCreaseIncidence(graph);}catch{return;}
  const faceEdges=incidence.faces_edges!,owners=incidence.edges_faces!;
  const matrices:number[][]=Array(faces.length),queue:number[]=[startingFace];
  matrices[startingFace]=identity;
  for(let n=0;n<queue.length;n++){
    const f:number=queue[n],face:number[]=faces[f],edges:number[]=faceEdges[f];
    if(edges?.length!==face.length)return;
    for(const [k,e] of edges.entries()){
      const edge=graph.edges_vertices[e],pair:number[]=owners[e],a=face[k],b=face[(k+1)%face.length];
      if(!edge||!pair?.includes(f)||pair.length>2||!(a===edge[0]&&b===edge[1]||a===edge[1]&&b===edge[0]))return;
      const other=pair.find(i=>i!==f);
      if((graph.faces_faces&&((graph.faces_faces[f]?.[k]??undefined)!==other))||
        pair.length===2&&(other===undefined||!Number.isInteger(other)||!faces[other]||graph.edges_assignment[e]==='B'))return;
      if(other===undefined||matrices[other])continue;
      matrices[other]=ear.math.multiplyMatrices2(matrices[f],reflections[e]);
      queue.push(other);
    }
  }
  return queue.length===faces.length?matrices:undefined;
}
