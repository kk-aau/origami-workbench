import {blankRows,hanziGridSizes,isGridChar,readHanziGrid,type GridSize} from './hanziGrid';
import {copyShape,type GridShape} from './hanziGridShape';
import {readReliefDesign,reliefDesignFile,type ReliefDesign} from './reliefDesign';
import type {ReliefView} from './reliefProjection';

interface Appearance {
  /** Manual height as a fraction of the source width. Omitted for presets. */
  heightRatio?:number;
  rise:'low'|'high';
  paperWidth:number;
  extended:boolean;
  tint:boolean;
  color:string;
}
export interface ReliefDrawingDesign extends Appearance {
  kind:'drawing';
  text:string;
  size:GridSize;
  shape:GridShape;
}
export interface ReliefTextDesign extends Appearance {kind:'letter';text:string}
export type ReliefLetterDesign=ReliefTextDesign|ReliefDrawingDesign;
export type ReliefDocument=ReliefDesign|ReliefLetterDesign;
export function isLetterDesign(d:ReliefDocument):d is ReliefLetterDesign{
  return 'kind' in d&&(d.kind==='letter'||d.kind==='drawing');
}
/** Do not reinterpret punctuation, numbers or unrelated Unicode ligatures as letters. */
export function letterText(raw:string):string|undefined{
  if(typeof raw!=='string')return;
  const text=raw.trim().replace(/[Ａ-Ｚａ-ｚ]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0)).replace(/　/g,' ');
  if(text==='爱')return text;
  return /^[a-zA-Z]+(?: +[a-zA-Z]+)*$/.test(text)?text.toUpperCase():undefined;
}
export function isLetterText(raw:string){return !!letterText(raw);}
export function newLetterDesign({paperWidth,extended,tint,color}:ReliefDocument,raw='爱'):ReliefTextDesign{
  const text=letterText(raw);
  if(!text)throw Error('请输入英文字母、英文词或单字「爱」。');
  return {kind:'letter',text,rise:'low',paperWidth,extended,tint,color};
}

export function newDrawingDesign(current:ReliefDocument,size:GridSize=12,shape?:GridShape,text='自绘'):ReliefDrawingDesign{
  const {paperWidth,extended,tint,color}=current;
  const rise=isLetterDesign(current)?current.rise:'low';
  return {kind:'drawing',text,size,shape:shape?copyShape(shape):{rows:blankRows(size*2)},rise,paperWidth,extended,tint,color};
}

// Reuse the original grid reader, including non-grid intersections left by
// boolean edits. The independent copy never joins the Hanzi library session.
function readDrawing(size:GridSize,shape:GridShape,text:string){
  if(!hanziGridSizes.includes(size)||(text!=='自绘'&&!isGridChar(text)))throw Error('自绘网格尺寸或名称无效。');
  const doc=readHanziGrid(JSON.stringify({format:'hanzi-grid',version:shape?.regions===undefined?2:3,size,
    glyphs:[{char:'字',source:'manual',rows:shape?.rows,regions:shape?.regions}]}));
  return copyShape(doc.glyphs[0]);
}

function validate(d:ReliefLetterDesign,v:ReliefView){
  if(!['low','high'].includes(d.rise)||(d.kind==='letter'?(!d.text||letterText(d.text)!==d.text):d.kind!=='drawing'))
    throw Error('无法识别这个浮雕字或凸高方案。');
  if(d.heightRatio!==undefined&&(!Number.isFinite(d.heightRatio)||d.heightRatio<=0||d.heightRatio>=1))
    throw Error('凸起高度必须大于零且小于原纸宽度。');
  if(!Number.isFinite(d.paperWidth)||d.paperWidth<1||d.paperWidth>5000)throw Error('纸宽应在 1 到 5000 毫米之间。');
  if(typeof d.extended!=='boolean'||typeof d.tint!=='boolean'||typeof d.color!=='string'||!/^#[0-9a-f]{6}$/i.test(d.color))
    throw Error('浮雕字配色设置无效。');
  if(!Number.isFinite(v?.pitch)||Math.abs(v.pitch)>90||!Number.isFinite(v?.yaw)||Math.abs(v.yaw)>360)
    throw Error('观察角度无效。');
}
export function writeReliefFile(design:ReliefDocument,view:ReliefView){
  if(!isLetterDesign(design))return reliefDesignFile(design,view);
  validate(design,view);
  const {kind,text,rise,paperWidth,heightRatio,extended,tint,color}=design;
  const drawing=kind==='drawing'?{size:design.size,shape:readDrawing(design.size,design.shape,text)}:{};
  return JSON.stringify({format:'origami-relief',version:kind==='drawing'?4:3,kind,text,...drawing,rise,paperWidth,heightRatio,extended,tint,color,
    view:{yaw:view.yaw,pitch:view.pitch}},null,kind==='drawing'?undefined:2);
}
export function readReliefFile(text:string):{design:ReliefDocument;view:ReliefView}{
  let data;
  try{data=JSON.parse(text.replace(/^\uFEFF/,''));}
  catch{throw Error('设计文件不是有效的 JSON。');}
  if(data?.version!==3&&data?.version!==4){
    if(data?.kind==='letter'||data?.kind==='drawing')throw Error('浮雕字设计文件版本无效。');
    return readReliefDesign(text);
  }
  if(data.format!=='origami-relief'||['grid','cells','gaps','strategy','forceTerrain'].some(key=>Object.hasOwn(data,key)))
    throw Error('浮雕字设计不能混用方块数据。');
  const {kind,text:character,rise,paperWidth,extended,tint,color,view,size,shape}=data;
  const settings={rise,paperWidth,extended,tint,color,...(data.heightRatio===undefined?{}:{heightRatio:data.heightRatio})};
  let design:ReliefLetterDesign;
  if(data.version===4&&kind==='drawing'){
    design={kind,text:character,size,shape:readDrawing(size,shape,character),...settings};
  }else if(data.version===3&&kind==='letter'&&size===undefined&&shape===undefined){
    design={kind,text:character,...settings};
  }else throw Error('浮雕字版本与轮廓数据不匹配。');
  validate(design,view);
  return {design,view:{yaw:view.yaw,pitch:view.pitch}};
}
