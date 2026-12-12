import {cross,distance,parameter,pointOnSegment,sub} from '../core/geometry';
import type {FoldGraph,Point,Segment} from '../core/types';

export type SinkCrease=Pick<Segment,'a'|'b'>;

export function selectableSinkCrease(graph:FoldGraph,index:number):SinkCrease|undefined {
  const vertices=graph.edges_vertices[index];
  if(!vertices||!['M','V','B','F'].includes(graph.edges_assignment[index]))return;
  return {a:graph.vertices_coords[vertices[0]],b:graph.vertices_coords[vertices[1]]};
}

/** Wide SVG hit strokes can overlap in a dense CP, independent of visual stacking order. */
export function nearestSinkCrease(graph:FoldGraph,point:Point,radius:number){
  let best=radius*radius,chosen:number|undefined;
  graph.edges_vertices.forEach((_,index)=>{
    const edge=selectableSinkCrease(graph,index);
    if(!edge)return;
    const {a,b}=edge,t=Math.max(0,Math.min(1,parameter(point,edge)));
    const dx=point[0]-a[0]-t*(b[0]-a[0]),dy=point[1]-a[1]-t*(b[1]-a[1]),d2=dx*dx+dy*dy;
    if(d2<best){best=d2;chosen=index;}
  });
  return chosen;
}

/** Follow only the unique straight continuation on the same material vertices. */
export function connectedSinkCrease(graph:FoldGraph,index:number,eps:number):SinkCrease|undefined {
  const seed=selectableSinkCrease(graph,index);
  if(!seed)return;
  const axis=sub(seed.b,seed.a),length=distance(seed.a,seed.b);
  const neighbors=new Map<number,number[]>(),angle=graph.edges_foldAngle[index];
  graph.edges_vertices.forEach(([a,b],edge)=>{
    const otherAngle=graph.edges_foldAngle[edge];
    if(graph.edges_assignment[edge]!==graph.edges_assignment[index])return;
    if(angle===null||otherAngle===null){if(angle!==otherAngle)return;}
    else if(Math.abs(otherAngle-angle)>1e-6)return;
    if([a,b].some(vertex=>Math.abs(cross(sub(graph.vertices_coords[vertex],seed.a),axis))>eps*length))return;
    for(const [v,w] of [[a,b],[b,a]]){
      const list=neighbors.get(v);
      if(list)list.push(w);else neighbors.set(v,[w]);
    }
  });
  const extend=(from:number,at:number,sign:number)=>{
    while(neighbors.get(at)?.length===2){
      const next=neighbors.get(at)!.find(v=>v!==from);
      if(next===undefined||sign*(parameter(graph.vertices_coords[next],seed)-parameter(graph.vertices_coords[at],seed))*length<=eps)break;
      from=at;at=next;
    }
    return graph.vertices_coords[at];
  };
  const [a,b]=graph.edges_vertices[index];
  return {a:extend(b,a,-1),b:extend(a,b,1)};
}

export function containsSinkCrease(whole:SinkCrease,part:SinkCrease,eps:number){
  return pointOnSegment(part.a,whole,eps)&&pointOnSegment(part.b,whole,eps);
}

export function toggleSinkCrease(selected:readonly SinkCrease[],edge:SinkCrease,eps:number):SinkCrease[]{
  if(!selected.some(item=>containsSinkCrease(item,edge,eps))){
    return [...selected.filter(item=>!containsSinkCrease(edge,item,eps)),edge];
  }
  // A previous stroke may have split an already chosen edge in the after CP.
  return selected.flatMap(item=>{
    if(!containsSinkCrease(item,edge,eps))return [item];
    const [start,end]=parameter(edge.a,item)<=parameter(edge.b,item)?[edge.a,edge.b]:[edge.b,edge.a];
    return [{a:item.a,b:start},{a:end,b:item.b}].filter(piece=>distance(piece.a,piece.b)>eps);
  });
}
