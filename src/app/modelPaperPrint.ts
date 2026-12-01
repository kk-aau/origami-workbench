import type {Doc,Point} from '../core/types';
import {getPaperBounds,type Bounds} from './paper';
import {isFoldSourceCurrent} from './foldSelection';
import type {FoldedModelEntry} from './foldedModelCollection';
import type {FlatPresentation} from './flatPresentation';
import {paperPrintMatrix} from './diagramPaperPatternSVG';
import {diagramPaperColorPixel} from './diagramPaperColorPixel';
import {readPaperPatterns,type PaperPatterns} from './paperPatterns';
import type {ModelColors} from './modelColors';

export interface ModelPaperPrint {
  patterns:PaperPatterns;
  source:Point[];
  bounds:Bounds;
}

const printCache=new WeakMap<object,PaperPatterns|undefined>();
function modelPatterns(value:unknown){
  if(!value||typeof value!=='object')return;
  if(printCache.has(value))return printCache.get(value);
  const patterns=readPaperPatterns(value);
  printCache.set(value,patterns);
  if(patterns)printCache.set(patterns,patterns);
  return patterns;
}

export function modelSourcePresentation(source:FoldedModelEntry['source'],editor:Doc=source.doc){
  const current=isFoldSourceCurrent(source.doc,editor);
  const owner=current?editor:source.doc;
  const patterns=modelPatterns(owner.metadata?.paperPatterns);
  const paper=patterns?{patterns,source:source.graph.vertices_coords,bounds:getPaperBounds(source.doc)}:undefined;
  return {current,paper};
}

/** SVG paint servers keep the original print aligned with the sheet in both
 * whole-face and clipped local-layer views. Each image is embedded once. */
export function modelPaperFills(paper:ModelPaperPrint|undefined,faces:number[][],view:Pick<FlatPresentation,'vertices'|'frontMaterial'>,colors:ModelColors){
  if(!paper)return;
  const {source,bounds:{x,y,width,height}}=paper;
  const patterns=modelPatterns(paper.patterns);
  if(!patterns||![x,y,width,height].every(Number.isFinite)||width<=0||height<=0)return;
  const id='model-print-'+crypto.randomUUID(),defs:string[]=[];
  const solid={front:diagramPaperColorPixel(patterns.front),back:diagramPaperColorPixel(patterns.back)};
  for(const side of ['front','back'] as const){
    if(!patterns[side]||solid[side])continue;
    const base=side==='front'?colors.front:colors.back;
    defs.push(`<pattern id="${id}-${side}" patternUnits="userSpaceOnUse" width="${width}" height="${height}"><rect width="${width}" height="${height}" fill="${base}"/><image href="${patterns[side]}" width="${width}" height="${height}" preserveAspectRatio="none"/></pattern>`);
  }
  const fills=faces.map((ring,face)=>{
    const side=view.frontMaterial[face]?'front':'back';
    if(!patterns[side]||solid[side])return solid[side]??colors[side];
    if(ring.length<3||ring.some(v=>!source[v]||!view.vertices[v]))return colors[side];
    const a=ring[0],p=source[a];
    const radius=(v:number)=>Math.hypot(source[v][0]-p[0],source[v][1]-p[1]);
    const b=ring.reduce((best,v)=>radius(v)>radius(best)?v:best,a);
    const area=(v:number)=>Math.abs((source[b][0]-p[0])*(source[v][1]-p[1])-(source[b][1]-p[1])*(source[v][0]-p[0]));
    const c=ring.reduce((best,v)=>area(v)>area(best)?v:best,a),corners=[a,b,c];
    const matrix=paperPrintMatrix(corners.map(v=>source[v]),corners.map(v=>view.vertices[v]));
    if(!matrix)return colors[side];
    const placement=side==='front'?`translate(${x} ${y})`:`translate(${x+width} ${y}) scale(-1 1)`;
    defs.push(`<pattern id="${id}-${face}" href="#${id}-${side}" patternTransform="matrix(${matrix.join(' ')}) ${placement}"/>`);
    return `url(#${id}-${face})`;
  });
  return {defs:defs.join(''),fills};
}
