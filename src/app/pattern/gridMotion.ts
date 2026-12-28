import type {TessGraph,TessResult} from '../tessellation';
import {tessConstructionKey,type TessParams,type XY} from '../tessellationParameters';
import {fieldResultCurrent} from './fieldWire';
import type {FieldWire} from './fieldTypes';

// Mirror tessellation_field_grid._intervals. Both families must share one
// product, even when the edit only touches a single strip.
function intervals(pitches:number[],widths:number[],product:number){
  const narrow:number[]=[],wide:number[]=[];
  let start=0,left=0;
  for(const [i,width] of widths.entries()){
    const end=start+width;
    narrow.push(start,end);
    if(i===pitches.length){wide.push(left,end);break;}
    const gap=pitches[i]-(width+widths[i+1])/2;
    const reach=(gap+Math.sqrt(gap*gap+4*product))/2,r=product/reach;
    wide.push(left,end+reach);
    start=end+reach+r;
    left=end+r;
  }
  return {narrow,wide};
}

const validWidth=(w:number)=>Number.isFinite(w)&&w>.05&&w<=.9;

/** Display coordinates only. Reuse the certified row-major corner order
 * and crossing phase, never the result's document or adoption identity. */
export function gridMotion(base:TessResult,previous:TessParams,next:TessParams):XY[]|undefined{
  const info=base.source.design;
  if(info?.kind!=='grid'||!info.grid||previous.family!=='custom'||next.family!=='custom'||
    previous.design?.kind!=='grid'||next.design?.kind!=='grid'||
    !fieldResultCurrent(base,tessConstructionKey(previous)))return;
  const d=next.design;
  if(!validWidth(d.width)||!Array.isArray(d.edges)||
    tessConstructionKey({...next,design:{...d,width:previous.design.width,edges:previous.design.edges}})!==tessConstructionKey(previous))return;
  const {rows,columns}=info.grid,stride=2*(columns+1);
  const cp=(base.fold as TessGraph).vertices_coords;
  if(cp.length!==stride*2*(rows+1))return;
  const [x,y]=cp[0],dx=cp[1][0]-x,dy=cp[1][1]-y,length=Math.hypot(dx,dy);
  const c=dx/length,s=dy/length;
  const xs=Array(columns+1).fill(Infinity),ys=Array(rows+1).fill(Infinity);
  const sites:XY[]=[];
  // A vertex face occupies each even/even cell. Recover mother indices
  // from provenance, so sketch numbering and face order are immaterial.
  for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
    const origin=info.origins[2*j*(stride-1)+2*i];
    if(origin[0]!=='vertex')return;
    sites[origin[1]]=[i,j];
    const [u,v]=previous.vertices[origin[1]];
    xs[i]=Math.min(xs[i],(u-x)*c+(v-y)*s);
    ys[j]=Math.min(ys[j],(v-y)*c-(u-x)*s);
  }
  const crossing=info.crossings?.[0];
  if(!crossing)return;
  const [a,b]=sites[crossing.vertex];
  const phase=a+b+Number(crossing.over==='horizontal');
  const steps=[xs,ys].map(lines=>lines.slice(1).map((v,i)=>v-lines[i]));
  const unit=Math.min(...steps.flat());
  if(!(unit>0&&Number.isFinite(unit)))return;

  function points(design:FieldWire){
    const ratios=[xs,ys].map(lines=>lines.map(():number|undefined=>undefined));
    const used=new Set<number>();
    for(const rule of design.edges){
      if(!rule||!validWidth(rule.width))return;
      const {a,b,width}=rule;
      if(!Number.isInteger(a)||!Number.isInteger(b)||!sites[a]||!sites[b])return;
      const id=Math.min(a,b)*sites.length+Math.max(a,b);
      if(used.has(id))return;
      used.add(id);
      const [i,j]=sites[a],[k,l]=sites[b];
      if(Math.abs(i-k)+Math.abs(j-l)!==1)return;
      const family=ratios[i===k?0:1],index=i===k?i:j;
      if(family[index]!==undefined&&family[index]!==width)return;
      family[index]=width;
    }
    const widths=ratios.map(line=>line.map(w=>(w??design.width)*unit));
    let product=Infinity;
    for(const [k,line] of steps.entries())for(const [i,p] of line.entries()){
      const a=widths[k][i],b=widths[k][i+1];
      product=Math.min(product,Math.min(a,b)/2*(p-Math.max(a,b)/2));
    }
    if(!(product>0&&Number.isFinite(product)))return;
    const [X,Y]=steps.map((line,k)=>intervals(line,widths[k],product));
    const result:XY[]=[];
    for(let v=0;v<2*(rows+1);v++)for(let u=0;u<stride;u++){
      const vertical=((u>>1)+(v>>1)+phase)%2===0;
      const r=(vertical?X.narrow:X.wide)[u],t=(vertical?Y.wide:Y.narrow)[v];
      result.push([x+(c*r-s*t),y+(s*r+c*t)]);
    }
    return result;
  }
  const old=points(previous.design);
  if(!old||old.some(([u,v],i)=>Math.hypot(u-cp[i][0],v-cp[i][1])>1e-9*unit+1e-12))return;
  return points(d);
}
