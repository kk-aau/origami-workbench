import type {Doc,Point} from './types';
import {textBounds} from './textLayout';

export interface Bounds { x: number; y: number; width: number; height: number }
export const positive = (value: number, fallback = 200): number => Number.isFinite(value) && value > 0 ? value : fallback;
export const finitePoint = (p: unknown): p is Point => Array.isArray(p) && p.length >= 2 && typeof p[0] === 'number' && typeof p[1] === 'number' && Number.isFinite(p[0]) && Number.isFinite(p[1]);
const fallbackBounds = (doc: Doc): Bounds => ({ x: 0, y: 0, width: positive(doc.paper?.width), height: positive(doc.paper?.height) });

function boundsCollector(fallback:Bounds){
  let count=0,minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  return {
    add([x,y]:Point){count++;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);},
    result(){
      if(!count)return fallback;
      const span=(min:number,max:number)=>Math.max(1,Math.min(Number.MAX_VALUE,max-min));
      return {x:minX,y:minY,width:span(minX,maxX),height:span(minY,maxY)};
    },
    get count(){return count;},
  };
}

/** Actual boundary origin is preserved, including all-negative drawings. */
export function getPaperBounds(doc: Doc): Bounds {
  const boundary=boundsCollector(fallbackBounds(doc));
  for(const segment of doc.segments)if(segment.assignment==='B'){if(finitePoint(segment.a))boundary.add(segment.a);if(finitePoint(segment.b))boundary.add(segment.b);}
  if(boundary.count)return boundary.result();
  return getDrawingBounds(doc);
}

/** Extent of every drawable endpoint; zero width/height is expanded to 1 mm. */
export function getDrawingBounds(doc: Doc): Bounds {
  // Accumulate endpoints directly; a million-line drawing must not allocate
  // and then discard two extra million-element arrays merely to fit its view.
  const points=boundsCollector(fallbackBounds(doc));
  for(const segment of doc.segments){if(finitePoint(segment.a))points.add(segment.a);if(finitePoint(segment.b))points.add(segment.b);}
  for (const o of doc.objects ?? []) {
    if (o.kind === 'circle'){points.add([o.center[0]-o.radius,o.center[1]-o.radius]);points.add([o.center[0]+o.radius,o.center[1]+o.radius]);}
    else if (o.kind === 'mark'){points.add(o.a);points.add(o.b);}
    // Conservative text extent for fit/export; text content is never geometry.
    else {const bounds=textBounds(o);points.add([bounds.x,bounds.y]);points.add([bounds.x+bounds.width,bounds.y+bounds.height]);}
  }
  return points.result();
}
