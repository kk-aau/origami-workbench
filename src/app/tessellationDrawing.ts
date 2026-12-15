import type {Doc} from '../core/types';
import {validateDoc} from '../core/types';
import {importDocument} from '../core/formats';
import type {XY} from './tessellationParameters';

export function pointBounds(points:readonly XY[]){
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  for(const point of points){minX=Math.min(minX,point[0]);minY=Math.min(minY,point[1]);maxX=Math.max(maxX,point[0]);maxY=Math.max(maxY,point[1]);}
  return {minX,minY,width:maxX-minX,height:maxY-minY};
}
export function tessDocument(fold:unknown,name:string):Doc{
  // Generated small units are valid in their own coordinate frame. Normalize
  // before the file importer applies its world-unit segment tolerance.
  if(fold&&typeof fold==='object'&&!Array.isArray(fold)){
    const graph=fold as Record<string,unknown>,coords=graph.vertices_coords;
    if(Array.isArray(coords)&&coords.length&&
      coords.every(p=>Array.isArray(p)&&p.length===2&&p.every(c=>typeof c==='number'&&Number.isFinite(c)))){
      const ps=coords as XY[],min=[Infinity,Infinity],max=[-Infinity,-Infinity];
      for(const p of ps)for(const k of [0,1]){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}
      const span=Math.max(max[0]-min[0],max[1]-min[1]);
      if(span>0&&span<1e-3)fold={...graph,vertices_coords:ps.map(p=>[(p[0]-min[0])*200/span,(p[1]-min[1])*200/span])};
    }
  }
  const raw=importDocument(JSON.stringify(fold),'fold',name).doc;
  const points=raw.segments.flatMap(s=>[s.a,s.b]);
  if(!points.length)throw new Error('镶嵌结果没有折痕。');
  const {minX,minY,width,height}=pointBounds(points);
  const scale=200/Math.max(width,height);
  const doc:Doc={name,paper:{width:width*scale,height:height*scale},segments:raw.segments.map(s=>({...s,a:[(s.a[0]-minX)*scale,(s.a[1]-minY)*scale],b:[(s.b[0]-minX)*scale,(s.b[1]-minY)*scale]}))};
  validateDoc(doc);return doc;
}
