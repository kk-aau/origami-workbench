import type {Doc,Point} from '../core/types';
import {reliefPaths} from './reliefFold';
import {reliefPaperSVG} from './reliefExport';
import {letterPattern,letterRatioRange} from './reliefLetterPattern';
import {closeLetterBase} from './reliefLetterBase';
import {letterLayers} from './reliefLetterDepth';
import {verifyLetterSurface} from './reliefLetterSurface';
import type {ReliefLetterDesign,ReliefDrawingDesign,ReliefTextDesign} from './reliefLetterDesign';
import {blankRows} from './hanziGrid';
import {latinGlyph} from './reliefAlphabet';
import {wordDrawing} from './reliefLetterPattern/wordDrawing';
import {checkLetterOrder} from './reliefLetterPattern/order';
import {letterText} from './reliefLetterDesign';
import {drawingPattern} from './reliefDrawing';

export type ReliefLetterInput=Pick<ReliefTextDesign,'kind'|'text'|'rise'|'paperWidth'|'heightRatio'>|
  Pick<ReliefDrawingDesign,'kind'|'text'|'size'|'shape'|'rise'|'paperWidth'|'heightRatio'>;
type Vec=[number,number,number];

function preset({text,rise,heightRatio}:ReliefLetterInput){
  if(text!=='爱'){
    if(text.length>1)return wordDrawing(text,rise,heightRatio);
    const regions=latinGlyph(text);
    const glyph=drawingPattern({text,shape:{rows:blankRows(24),regions},size:12,rise,heightRatio});
    glyph.doc.name='浮雕字母 · '+text;
    return {...glyph,method:text+' · '+glyph.method};
  }
  const p=letterPattern(rise,heightRatio);
  return {...closeLetterBase(p),wall:p.h,ratioRange:letterRatioRange,method:'爱 · 连续斜笔'};
}

/** Build and verify the folds at their design scale. A change in paper width
 * is a similarity of the entire sheet, including the tuck depth and skirt. */
export function generateReliefLetter(input:ReliefLetterInput){
  if((input.kind!=='drawing'&&(input.kind!=='letter'||!input.text||letterText(input.text)!==input.text))||!['low','high'].includes(input.rise))
    throw Error('不支持的浮雕字或凸高方案。');
  const width=input.paperWidth;
  if(!Number.isFinite(width)||width<1||width>5000)throw Error('纸宽应在 1 到 5000 毫米之间。');
  const base=input.kind==='drawing'?drawingPattern(input):preset(input);
  const {g}=base;
  const {roof,roofArea,walls}=verifyLetterSurface(base.vertices,g.faces,base.outline,base.footprint,base.wall);
  const order=checkLetterOrder(base.vertices,g.graph);
  const counts=letterLayers(base.vertices,g.faces,g);
  const scale=width/base.doc.paper.width;
  const point=([x,y]:Point):Point=>[x*scale,y*scale];
  const space=([x,y,z]:Vec):Vec=>[x*scale,y*scale,z*scale];
  const cp=g.cp.map(point);
  const graph={...g.graph,vertices_coords:cp};
  const layers={...counts,area21Plus:counts.area21Plus*scale*scale,
    hotSpot:counts.hotSpot?space(counts.hotSpot):undefined};
  const wall=base.wall*scale;
  if(input.heightRatio!==undefined&&!(Math.abs(wall-input.heightRatio*width)<1e-6))
    throw Error('未能准确达到指定凸高，请修改高度后重试。');
  const heightRange:[number,number]=[base.ratioRange[0]*width,base.ratioRange[1]*width];
  const doc:Doc={schemaVersion:2,name:base.doc.name,paper:{width,height:base.doc.paper.height*scale},
    segments:graph.edges_vertices.map(([a,b],i)=>({
      id:'letter-'+i,a:cp[a],b:cp[b],angle:graph.edges_foldAngle[i],assignment:graph.edges_assignment[i],
    }))};
  const verified={graph,vertices:base.vertices.map(space),faces:g.faces,unit:wall,maxError:g.maxError*scale};
  return {doc,verified,order,heightRange,paths:reliefPaths(doc),layers,peak:layers.peak,method:base.method,
    creaseCount:graph.edges_assignment.filter(a=>a!=='B').length,wall,
    footprint:{width:base.footprint.width*scale,height:base.footprint.height*scale},
    outline:base.outline.map(p=>p.map(point)),roof:roof.map(f=>f.map(i=>cp[i])),
    roofArea:roofArea*scale*scale,walls};
}
export type ReliefLetterFold=ReturnType<typeof generateReliefLetter>;

export function letterSVG(fold:ReliefLetterFold,design:ReliefLetterDesign,format:'print'|'simulator'|'view'){
  const color=design.tint?design.color:null;
  if(format!=='view')return reliefPaperSVG(fold.doc,fold.roof,{extended:design.extended,color,simulator:format==='simulator'});
  if(color&&!/^#[0-9a-f]{6}$/i.test(color))throw Error('顶面颜色无效。');
  const {width,height}=fold.footprint;
  const paths=fold.outline.map(p=>'<polygon points="'+p.join(' ')+'"/>').join('\n');
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'mm" height="'+height+
    'mm" viewBox="0 0 '+width+' '+height+'"><rect width="100%" height="100%" fill="white"/>'+
    '<g fill="'+(color||'#164f44')+'">'+paths+'</g></svg>';
}
