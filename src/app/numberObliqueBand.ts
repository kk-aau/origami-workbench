import type {Point} from '../core/types';
import junction from './numberObliqueJunction.json';
import {decodeNumberLayout} from './numberOrigamiLayout';
import {checkNet,joinNumberNet,type NumberNet} from './numberObliqueNet';

// The seven unusual creases share a 6 x 7 rectangle. Each entry describes
// one facet of that junction: (paper x,y, image u,v), and its normal. The
// remaining paper is a continuous grid routed around the same interface.
// Several facets can therefore supply different parts of one stroke.
export type NumberJunction=[NumberNet['points'],number][];
const junctions=junction as NumberJunction[];

export function unfoldNumberBand(encoded:string,replacement?:NumberJunction):NumberNet{
  const {side,vertices,centers,start,style,mirrors}=decodeNumberLayout(encoded,true);
  const pieces=replacement??junctions[style];
  checkNet(start>=0&&start+6<=side&&pieces);
  const points:NumberNet['points']=[],ids=new Map<number,number>();
  const edges=new Map<number,[number,number,number]>();
  function point(x:number,y:number,u:number,v:number){
    const key=2*x*(2*side+1)+2*y,at=ids.get(key);
    if(at!==undefined){
      checkNet(points[at][2]===u&&points[at][3]===v);
      return at;
    }
    ids.set(key,points.length);
    return points.push([x,y,u,v])-1;
  }
  function edge(a:number,b:number,normal:number){
    const id=Math.min(a,b)*8192+Math.max(a,b);
    const previous=edges.get(id);
    if(!previous)edges.set(id,[a,b,normal]);
    else if(previous[2]===normal)edges.delete(id);
  }
  for(const [ring,normal] of pieces){
    const p=ring.map(([x,y,u,v])=>point(x+start,y,u,v));
    for(let i=0;i<p.length;i++)edge(p[i],p[(i+1)%p.length],normal);
  }
  for(const [i,[cx,cy]] of centers.entries()){
    if(cx<0)continue;
    const x=i%side,y=Math.floor(i/side),u=cx+.5,v=cy+.5;
    const center=point(x+.5,y+.5,u,v);
    const corners:Point[]=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
    const indices=corners.map(([a,b])=>point(a,b,...vertices[b*(side+1)+a]));
    for(let k=0;k<4;k++){
      const a=indices[k],b=indices[(k+1)%4],p=points[a],q=points[b];
      const normal=Math.sign((p[2]-u)*(q[3]-v)-(p[3]-v)*(q[2]-u));
      edge(a,b,normal);edge(b,center,normal);edge(center,a,normal);
    }
  }
  // Reflect both paper and image together. This preserves the material
  // normal. The target colour solver still checks every resulting region.
  if(mirrors)for(const p of points){
    if(mirrors&1){p[0]=side-p[0];p[2]=15-p[2];}
    if(mirrors&2){p[1]=side-p[1];p[3]=5-p[3];}
  }
  return joinNumberNet({side,points,edges:Array.from(edges.values(),([a,b])=>[a,b])});
}
