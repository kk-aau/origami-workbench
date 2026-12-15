import type {WovenGraph} from './wovenGraph';

export function wovenGraphFaceCycles(graph:WovenGraph):{inner:number[][];outer:number[][]}|null{
 const {vertices:p,edges}=graph,neighbors:number[][]=p.map(()=>[]),seen=new Set<string>();
 const inner:number[][]=[],outer:number[][]=[];
 edges.forEach(([a,b])=>{neighbors[a].push(b);neighbors[b].push(a);});
 neighbors.forEach((ns,v)=>ns.sort((a,b)=>Math.atan2(p[a][1]-p[v][1],p[a][0]-p[v][0])-Math.atan2(p[b][1]-p[v][1],p[b][0]-p[v][0])));
 for(const first of [...edges,...edges.map(([a,b])=>[b,a] as [number,number])]){
  if(seen.has(first.join(',')))continue;const face:number[]=[];let [a,b]=first;
  while(!seen.has(`${a},${b}`)){seen.add(`${a},${b}`);face.push(a);const ns=neighbors[b];[a,b]=[b,ns[(ns.indexOf(a)+ns.length-1)%ns.length]];}
  if(a!==first[0]||b!==first[1]||face.length<3||new Set(face).size!==face.length)return null;
  const area=face.reduce((s,a,i)=>{const b=face[(i+1)%face.length];return s+p[a][0]*p[b][1]-p[a][1]*p[b][0];},0);
  if(area===0)return null;(area>0?inner:outer).push(face);
 }
 return {inner,outer};
}

/** Source-index components; coordinate equality never joins separate inputs. */
export function wovenGraphComponents(graph:WovenGraph):number[][] {
 const neighbors=graph.vertices.map(()=>[] as number[]);graph.edges.forEach(([a,b])=>{neighbors[a].push(b);neighbors[b].push(a);});
 const seen=new Set<number>(),components:number[][]=[];
 for(let first=0;first<neighbors.length;first++){
  if(seen.has(first))continue;const queue=[first];seen.add(first);
  for(let k=0;k<queue.length;k++)for(const v of neighbors[queue[k]])if(!seen.has(v)){seen.add(v);queue.push(v);}
  components.push(queue.sort((a,b)=>a-b));
 }
 return components;
}
