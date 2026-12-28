import type {FoldGraph} from '../core/types';
import {materialAreaRings} from '../core/materialWeak';
import {ringKey} from '../tutorial/targets/cp';

// The CP material boundary survives changes to stacking, camera and list order.
// Ambiguous, malformed or oversized keys leave the original button unregistered.
export function layerTargetKeys(graph:FoldGraph,epsilon:number,stateId:string,windowId?:string){
  const duplicates=new Set<string>(),seen=new Set<string>();
  const keys=(graph.faces_vertices??[]).map((_,face)=>{
    try{
      const [outer,...holes]=materialAreaRings(graph,face).map(ring=>ringKey(ring.map(v=>graph.vertices_coords[v]),epsilon));
      const key=JSON.stringify([stateId,windowId??null,outer,...holes.sort()]);
      if(seen.has(key))duplicates.add(key);
      seen.add(key);
      return key;
    }catch{return undefined;}
  });
  return keys.map(key=>key&&key.length<=256&&!duplicates.has(key)?key:undefined);
}
