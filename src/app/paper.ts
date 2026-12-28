import type { Doc, Point } from '../core/types';
import {getPaperBounds,positive,finitePoint,type Bounds} from '../core/drawingBounds';
import {hasMaterialTopology,inspectMaterialTopology} from '../core/materialTopology';
import {overlappingSegmentPairs} from '../core/segmentPairs';
import {DEFAULT_PAPER_SIZE} from './paperDefaults';
import {pointBounds} from '../core/pointBounds';
import type {GridPattern} from './gridGeometry';

export {getPaperBounds,getDrawingBounds,type Bounds} from '../core/drawingBounds';

/** A single validated rectangle can establish the position of an imported
 * sheet. Edited outlines of other sizes must not redefine the construction grid. */
function rectangleReference(ring:readonly Point[],width:number,height:number):Bounds|undefined{
  let x=Infinity,y=Infinity,right=-Infinity,bottom=-Infinity;
  for(const [u,v] of ring){
    x=Math.min(x,u);y=Math.min(y,v);right=Math.max(right,u);bottom=Math.max(bottom,v);
  }
  const epsilon=Math.min(width,height)*1e-8;
  if(Math.abs(right-x-width)>epsilon||Math.abs(bottom-y-height)>epsilon)return;
  const onSide=(a:number,b:number,side:number)=>Math.abs(a-side)<=epsilon&&Math.abs(b-side)<=epsilon;
  for(let i=0;i<ring.length;i++){
    const [u,v]=ring[i],[s,t]=ring[(i+1)%ring.length];
    if(!onSide(u,s,x)&&!onSide(u,s,right)&&!onSide(v,t,y)&&!onSide(v,t,bottom))return;
  }
  return {x,y,width,height};
}

type GridReference=Bounds&{baseRotation?:number};
type SavedGridReference=GridReference&{paperWidth:number;paperHeight:number};

function frame(points:readonly Point[]):Bounds{
  const {minX:x,minY:y,maxX,maxY}=pointBounds(points);
  return {x,y,width:maxX-x,height:maxY-y};
}

/** Try the longest segment's direction, then validate every segment against
 * the candidate rectangle. Keep the local horizontal edge within [-45,45). */
function currentGridFrame(ring:readonly Point[]):GridReference{
  const bounds=frame(ring);
  let length=0,angle=0;
  for(let i=0;i<ring.length;i++){
    const [x,y]=ring[i],[u,v]=ring[(i+1)%ring.length],size=Math.hypot(u-x,v-y);
    if(size>length){length=size;angle=Math.atan2(v-y,u-x)*180/Math.PI;}
  }
  const baseRotation=angle-90*Math.floor((angle+45)/90);
  if(Math.abs(baseRotation)<1e-10)return bounds;
  const radians=baseRotation*Math.PI/180,c=Math.cos(radians),s=Math.sin(radians);
  const cx=bounds.x+bounds.width/2,cy=bounds.y+bounds.height/2;
  const local=ring.map(([x,y]):Point=>[(x-cx)*c+(y-cy)*s,(y-cy)*c-(x-cx)*s]);
  const {width,height}=frame(local);
  if(!rectangleReference(local,width,height))return bounds;
  // Geometry rotates this unrotated box around the physical paper centre.
  return {x:cx-width/2,y:cy-height/2,width,height,baseRotation};
}

function savedGridReference(doc:Doc):GridReference|undefined{
  const ref=doc.metadata?.creaseGridReference as SavedGridReference|undefined;
  if(!ref||ref.paperWidth!==doc.paper.width||ref.paperHeight!==doc.paper.height)return;
  const {x,y,width,height,baseRotation=0}=ref;
  if(![x,y,width,height,baseRotation].every(Number.isFinite)||width<=0||height<=0||Math.abs(baseRotation)>45||
    !Number.isFinite(x+width)||!Number.isFinite(y+height)||x+width===x||y+height===y)return;
  return {x,y,width,height,...(baseRotation?{baseRotation}:{})};
}

export function resetPaperGridReference(doc:Doc):Doc{
  const {ring}=paperOutline(doc);
  if(!ring)throw new Error('请先绘制一条完整闭合、不相交的纸张轮廓。多个轮廓无法确定网格基准。');
  const ref=currentGridFrame(ring),saved=savedGridReference(doc);
  if(saved&&saved.x===ref.x&&saved.y===ref.y&&saved.width===ref.width&&saved.height===ref.height&&saved.baseRotation===ref.baseRotation)return doc;
  // A default sheet already has this reference, even if a boundary is
  // temporarily deleted. Don't dirty it or consume an undo step on reset.
  if(!saved&&!ref.baseRotation&&ref.x===0&&ref.y===0&&ref.width===doc.paper.width&&
    ref.height===doc.paper.height&&!doc.metadata?.triangularGridReference)return doc;
  const creaseGridReference:SavedGridReference={...ref,paperWidth:doc.paper.width,paperHeight:doc.paper.height};
  return {...doc,metadata:{...doc.metadata,creaseGridReference}};
}

export function clearPaperGridReference(doc:Doc):Doc{
  if(!doc.metadata||!Object.hasOwn(doc.metadata,'creaseGridReference'))return doc;
  const metadata={...doc.metadata};
  delete metadata.creaseGridReference;
  const next:Doc={...doc,metadata};
  if(Object.keys(metadata).length===0)delete next.metadata;
  return next;
}

export function getGridReferenceBounds(doc:Doc,pattern?:GridPattern,validatedRing?:readonly Point[]|null):GridReference{
  const savedReference=pattern&&savedGridReference(doc);
  if(savedReference)return savedReference;
  const dimension=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&value>0&&value<=1_000_000?value:DEFAULT_PAPER_SIZE;
  const width=dimension(doc.paper?.width),height=dimension(doc.paper?.height);
  if(pattern==='square'){
    const ring=validatedRing===undefined?paperOutline(doc).ring:validatedRing;
    const reference=ring&&rectangleReference(ring,width,height);
    if(reference)return reference;
  }
  // Paper shape changes already store the rectangle origin under this legacy
  // name. Keep it stable even when a boundary is temporarily open.
  if(pattern==='triangular'||pattern==='square'){
    const saved=doc.metadata?.triangularGridReference as Partial<Bounds>|undefined;
    if(saved?.width===width&&saved.height===height&&typeof saved.x==='number'&&typeof saved.y==='number'&&Math.abs(saved.x)<=1e6&&Math.abs(saved.y)<=1e6)
      return {x:saved.x,y:saved.y,width,height};
  }
  return {x:0,y:0,width,height};
}

/** Material loops have verified orientations. Nonzero fill preserves the union
 * of separate pieces even when their displayed CP positions overlap. */
export const paperFillRule=(doc:Doc):'nonzero'|'evenodd'=>hasMaterialTopology(doc)?'nonzero':'evenodd';

/**
 * Closed boundary subpaths, suitable for SVG fill-rule="evenodd".
 * Boundary order and segment direction are immaterial. Open, branched,
 * degenerate or self-intersecting boundaries return '', never a fabricated box.
 */
export function paperPath(doc: Doc): string {
  return paperOutline(doc).path;
}

/** Share the validated contour with the grid. Multiple rings still clip the
 * drawing, but none of them alone defines a regular sheet. */
export function paperOutline(doc:Doc):{path:string;ring?:Point[]}{
  if(hasMaterialTopology(doc)){
    const material=inspectMaterialTopology(doc);
    if(!material.ok)return {path:''};
    const loops=material.components.flatMap(c=>c.boundaryLoops);
    const path=loops.map(loop=>loop.map((v,i)=>`${i?'L':'M'} ${material.graph.vertices_coords[v].join(' ')}`).join(' ')+' Z').join(' ');
    return {path,ring:loops.length===1?loops[0].map(v=>material.graph.vertices_coords[v] as Point):undefined};
  }
  const loops=paperBoundaryLoops(doc);
  return {path:loops.map(loop=>loop.map((p,i)=>`${i?'L':'M'}${p[0]},${p[1]}`).join(' ')+' Z').join(' '),ring:loops.length===1?loops[0]:undefined};
}

function paperBoundaryLoops(doc:Doc):Point[][] {
  const boundary = doc.segments.filter(s => s.assignment === 'B');
  if (!boundary.length || boundary.some(s => !finitePoint(s.a) || !finitePoint(s.b))) return [];
  const bounds = getPaperBounds(doc);
  const eps = Math.max(1e-6, Math.min(1e-2, Math.max(bounds.width, bounds.height) * 1e-8));
  const vertices: Point[] = [], buckets = new Map<string, number[]>();
  const id = (point: Point): number => {
    const x = Math.floor(point[0] / eps), y = Math.floor(point[1] / eps);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const n of buckets.get(`${x + dx},${y + dy}`) ?? []) if (Math.hypot(vertices[n][0] - point[0], vertices[n][1] - point[1]) <= eps) return n;
    }
    const n = vertices.length; vertices.push([...point]);
    const key = `${x},${y}`; buckets.set(key, [...(buckets.get(key) ?? []), n]); return n;
  };
  const edges: [number, number][] = boundary.map(s => [id(s.a), id(s.b)]);
  const adjacent = vertices.map(() => [] as number[]);
  for (let e = 0; e < edges.length; e++) {
    const [a, b] = edges[e]; if (a === b) return [];
    adjacent[a].push(e); adjacent[b].push(e);
  }
  if (adjacent.some(list => list.length !== 2)) return [];

  // Reject crossings/T touches between non-adjacent edges, including separate loops.
  // Query canonical endpoints, then retain the exact boundary test below.
  // Subdivided paper edges can number in the thousands on large imported CPs.
  const canonicalEdges=edges.map(([a,b])=>({a:vertices[a],b:vertices[b]}));
  for (const [i,j] of overlappingSegmentPairs(canonicalEdges,eps*2)) {
    if (edges[i].some(v => edges[j].includes(v))) continue;
    const [a, b] = edges[i].map(v => vertices[v]), [c, d] = edges[j].map(v => vertices[v]);
    if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) - eps || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) - eps || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - eps || Math.max(c[1], d[1]) < Math.min(a[1], b[1]) - eps) continue;
    const side = (p: Point, q: Point, r: Point) => {
      const length = Math.hypot(q[0] - p[0], q[1] - p[1]);
      const distance = ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])) / length;
      return Math.abs(distance) <= eps ? 0 : Math.sign(distance);
    };
    if (side(a, b, c) * side(a, b, d) <= 0 && side(c, d, a) * side(c, d, b) <= 0) return [];
  }
  const visited = new Set<number>(), loops:Point[][] = [];
  for (let seed = 0; seed < edges.length; seed++) {
    if (visited.has(seed)) continue;
    const start = edges[seed][0], loop: number[] = [start];
    let vertex = start, edge = seed;
    while (!visited.has(edge)) {
      visited.add(edge);
      const [a, b] = edges[edge]; vertex = a === vertex ? b : a;
      if (vertex === start) break;
      loop.push(vertex); edge = adjacent[vertex].find(e => e !== edge)!;
    }
    if (vertex !== start || loop.length < 3) return [];
    // Translate the area calculation to the first point for precision at distant origins.
    const origin = vertices[loop[0]];
    let area2 = 0;
    for (let i = 0; i < loop.length; i++) {
      const a = vertices[loop[i]], b = vertices[loop[(i + 1) % loop.length]];
      area2 += (a[0] - origin[0]) * (b[1] - origin[1]) - (a[1] - origin[1]) * (b[0] - origin[0]);
    }
    if (!Number.isFinite(area2) || Math.abs(area2) <= eps * eps) return [];
    loops.push(loop.map(v=>vertices[v]));
  }
  return loops;
}

/** Pixel dimensions, minimum 1px, maximum 2000px per side and 4 megapixels. */
export function rasterSize(width: number, height: number, maxSide = 2000): { width: number; height: number } {
  const w = positive(width, 1), h = positive(height, 1);
  const limit = Math.max(1, Math.min(2000, Math.floor(positive(maxSide, 2000))));
  const largest = Math.max(w, h);
  // Divide before multiplying: width*height can overflow, and very thin ratios may underflow safely to 0.
  return { width: Math.max(1, Math.min(limit, Math.round((w / largest) * limit))), height: Math.max(1, Math.min(limit, Math.round((h / largest) * limit))) };
}
