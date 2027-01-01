import {gridShapeRegions} from './hanziGridPaint';
import {hanziGridSizes} from './hanziGrid';
import type {GridRegions} from './hanziGridShape';
import type {ReliefDrawingDesign} from './reliefLetterDesign';
import {bevelDrawing,canBevel} from './reliefLetterPattern/bevelDrawing';
import {recessDrawing} from './reliefLetterPattern/recessDrawing';
import {doubleNotchDrawing} from './reliefLetterPattern/doubleNotchDrawing';
import {mixedDrawing} from './reliefLetterPattern/mixedDrawing';
import {forkDrawing} from './reliefLetterPattern/forkDrawing';
import {mwDrawing} from './reliefLetterPattern/mwDrawing';
import {notchDrawing} from './reliefLetterPattern/notchDrawing';
import {rectilinear} from './reliefLetterPattern/rectilinear';
import {rotatedDrawing} from './reliefLetterPattern/rotatedDrawing';
import {convexDrawing} from './reliefLetterPattern/convexDrawing';
import {decomposeInk,stripDrawing} from './reliefLetterPattern/stripDrawing';
import {dot,det,sub} from './reliefLetterPattern/geometry';

function convexRegion([p,...holes]:GridRegions[number]){
  return !holes.length&&p.every((q,i)=>det(sub(q,p[(i+p.length-1)%p.length]),sub(p[(i+1)%p.length],q))>0);
}
function directions(regions:GridRegions){
  const [a,b]=regions[0][0],first=sub(b,a);
  let square=true,orthogonal=true;
  for(const ring of regions.flat())for(let i=0;i<ring.length;i++){
    const e=sub(ring[(i+1)%ring.length],ring[i]);
    if(Math.min(Math.abs(e[0]),Math.abs(e[1]))>1e-10)square=false;
    if(Math.min(Math.abs(dot(first,e)),Math.abs(det(first,e)))>1e-10*Math.hypot(...first)*Math.hypot(...e))orthogonal=false;
  }
  return {square,orthogonal};
}

export function drawingPattern({shape,size,rise,text,heightRatio}:Pick<ReliefDrawingDesign,'shape'|'size'|'rise'|'text'|'heightRatio'>){
  if(!hanziGridSizes.includes(size)||shape.rows.length!==2*size||shape.rows.some(r=>r.length!==size*2||!/^[0-9a-f]+$/.test(r)))
    throw Error('网格和画板尺寸不匹配。');
  if(!shape.regions?.length&&!shape.rows.some(r=>/[1-9a-f]/.test(r)))throw Error('请先在网格中画出笔画。');
  const ink=gridShapeRegions(shape);
  if(!ink.length)throw Error('请先在网格中画出笔画。');
  const {square,orthogonal}=directions(ink);
  const build=()=>{
    if(square)return rectilinear(ink,size,rise,heightRatio,'separate');
    if(orthogonal)return rotatedDrawing(ink,size,rise,heightRatio);
    const shaped=notchDrawing(ink,size,rise,heightRatio)??forkDrawing(ink,size,rise,heightRatio)??
      doubleNotchDrawing(ink,size,rise,heightRatio)??mwDrawing(ink,size,rise,heightRatio);
    if(shaped)return shaped;
    if(canBevel(ink))return bevelDrawing(ink,size,rise,heightRatio);
    const recessed=recessDrawing(ink,size,rise,heightRatio)??mixedDrawing(ink,size,rise,heightRatio);
    if(recessed)return recessed;
    const parts=decomposeInk(ink);
    // A compact composition is preferable for isolated strokes. A shared
    // seam can prevent that construction. The strip keeps all original edges.
    if(ink.every(convexRegion)||parts.length<=3){
      try{return convexDrawing(parts.map(p=>[p]),size,rise,heightRatio);}
      catch(error){
        if(parts.length===1||error instanceof Error&&'ratioRange' in error)throw error;
      }
    }
    try{return stripDrawing(parts,size,rise,heightRatio);}
    catch(e){
      if(e instanceof Error&&'ratioRange' in e)throw e;
      const message=e instanceof Error?e.message:'无法闭合转角。';
      throw Error(message+' 可调整凹角、间距或凸起高度。');
    }
  };
  const folded=build();
  folded.doc.name='浮雕字 · '+text;
  return folded;
}
