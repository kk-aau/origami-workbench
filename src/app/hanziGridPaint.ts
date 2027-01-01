import * as boolean from 'polyclip-ts';
import {polygonArea} from '../core/polygonArea';
import {blankRows,brushFilled,brushStroke,gridStats,maskAt,type GridPoint,type MaskBrush} from './hanziGrid';
import {mirrorEdit,mirrorRings,type MirrorMode} from './hanziGridTransform';
import {sameVertex,type GridRegions,type GridShape,type GridVertex} from './hanziGridShape';

// Reset the coordinate index for every independent operation. A flip or a
// subtraction can express the same intersection as 3.5 and 3.500000000000001.
function operation(fn:typeof boolean.union){
  return (first:GridRegions,...others:GridRegions[])=>{
    boolean.setPrecision(1e-12);
    try{return fn(first,...others);}finally{boolean.setPrecision();}
  };
}
const clip={union:operation(boolean.union),difference:operation(boolean.difference),intersection:operation(boolean.intersection)};

/** Exact straight edges in logical grid units. Whole runs need only one
 * rectangle. Mixed half-cells retain the four original triangles. */
function maskRegions(rows:string[]):GridRegions{
  const out:GridRegions=[];
  for(let j=0;j<rows.length;j++)for(let i=0;i<rows.length;i++){
    const bits=maskAt(rows,i,j);
    if(!bits)continue;
    const x=i/2,y=j/2;
    if(bits===15){
      while(rows[j][i+1]==='f')i++;
      const end=(i+1)/2;
      out.push([[[x,y],[end,y],[end,y+.5],[x,y+.5]]]);
    }else{
      const corners:GridVertex[]=[[x,y],[x+.5,y],[x+.5,y+.5],[x,y+.5]];
      for(let d=0;d<4;d++)if(bits&(1<<d))out.push([[corners[d],corners[(d+1)%4],[x+.25,y+.25]]]);
    }
  }
  return out;
}

const union=(s:GridShape)=>clip.union(s.regions??[],maskRegions(s.rows));
const area=(regions:GridRegions)=>regions.reduce((sum,p)=>sum+p.reduce((a,r,i)=>a+(i?-1:1)*Math.abs(polygonArea(r)),0),0);
const unclose=(regions:GridRegions)=>regions.map(p=>p.map(r=>sameVertex(r[0],r[r.length-1])?r.slice(0,-1):r));

export function shapeArea(s:GridShape){
  return s.regions?.length?area(union(s)):gridStats(s.rows).ink/16;
}
export function formatArea(value:number){
  const exact=Number(value.toFixed(4));
  return Math.abs(exact-value)<1e-10?exact+' 格':'约 '+Number(value.toFixed(2))+' 格';
}

/** The same exact ink boundary used for erasure and area measurements.
 * Return open rings, including holes, without resampling oblique edges. */
export const gridShapeRegions=(shape:GridShape):GridRegions=>unclose(union(shape));

/** A full 2×2 warning is warranted only if the *whole* box is filled.
 * Reject squares crossed by the boundary, then test one interior point. */
function fullSquare(polygon:GridVertex[][],x:number,y:number){
  let inside=false;
  for(const r of polygon)for(let k=1;k<r.length;k++){
    const [a,b]=r[k-1],[c,d]=r[k];
    if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))inside=!inside;
    // The open square and this segment have three possible separating axes.
    if(Math.max(a,c)<=x-1||Math.min(a,c)>=x+1||Math.max(b,d)<=y-1||Math.min(b,d)>=y+1)continue;
    const u=c-a,v=d-b;
    if(Math.abs(u*(y-b)-v*(x-a))<Math.abs(u)+Math.abs(v)-1e-11)return false;
  }
  return inside;
}
export function shapeStats(s:GridShape){
  if(!s.regions?.length){
    const {ink,thick}=gridStats(s.rows);
    return {area:ink/16,thick};
  }
  const ink=union(s);
  let thick=0;
  for(let x=1;x<=s.rows.length/2-1;x+=.5)for(let y=1;y<=s.rows.length/2-1;y+=.5)
    if(ink.some(p=>fullSquare(p,x,y)))thick++;
  return {area:area(ink),thick};
}

/** Store original vertices, not a triangulated or sampled replacement.
 * The underlying raster and all positive contours form one ink union. */
export function addPolygon(base:GridShape,points:GridVertex[],mirror:MirrorMode,erase=false):GridShape{
  const next=mirrorRings(points,base.rows.length/2,mirror).map(r=>[r]);
  const old=base.regions??[],cells=maskRegions(base.rows);
  if(erase){
    if(!clip.intersection(next,[...old,...cells]).length)return base;
    const kept=unclose(clip.difference([...old,...cells],next));
    const rows=blankRows(base.rows.length);
    return kept.length?{rows,regions:kept}:{rows};
  }
  if(!clip.difference(next,old,cells).length)return base;
  return {rows:base.rows,regions:[...old,...next]};
}

export function shapeFilled(shape:GridShape,p:GridPoint,brush:MaskBrush){
  if(brushFilled(shape.rows,p,brush))return true;
  if(!shape.regions?.length)return false;
  const footprint=brushStroke(blankRows(shape.rows.length),p,p,brush);
  return !clip.difference(maskRegions(footprint),shape.regions,maskRegions(shape.rows)).length;
}

/** The brush footprint must be independent of the old colour. Otherwise
 * an eraser moving over vector-only ink would produce an empty mask. */
export function applyMask(base:GridShape,footprint:string[],remove:boolean,mirror:MirrorMode):GridShape{
  const regions=base.regions;
  const mask=mirror==='none'||!regions?.length?footprint:mirrorEdit(blankRows(footprint.length),footprint,mirror);
  const rows=base.rows.map((row,y)=>Array.from(row,(value,x)=>{
    const before=parseInt(value,16),hit=maskAt(mask,x,y);
    return (remove?before&~hit:before|hit).toString(16);
  }).join(''));
  if(!regions?.length)return {rows:mirror==='none'?rows:mirrorEdit(base.rows,rows,mirror)};
  if(!remove)return {rows,regions};
  const hits=maskRegions(mask);
  if(!clip.intersection(regions,hits).length)return {rows,regions};
  const rest=unclose(clip.difference(regions,hits));
  return rest.length?{rows,regions:rest}:{rows};
}
