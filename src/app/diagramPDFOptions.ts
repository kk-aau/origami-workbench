import {validDiagramPDFSeamHeights,type DiagramPDFSeamHeights} from './diagramPDFSeams';
import {validateGalleryViews,type DiagramGalleryView} from './diagramGallerySettings';
import {defaultDiagramPDFRibbon,validateDiagramPDFDecoration,type DiagramPDFPaint,type DiagramPDFRibbon} from './diagramPDFDecoration';
import type {Doc} from '../core/types';
import type {DiagramProject} from './diagramProject';
import {validateDiagramPDFFurniture,type PDFPageFurniture} from './diagramPDFFurniture';

/** OriTools' 02-Page+Grid palette names columns first, then rows. */
export const DIAGRAM_PDF_LAYOUTS=[
  {id:'2x3',label:'2 列 × 3 行',columns:2,rows:3,source:'OriTools'},
  {id:'2x2',label:'2 列 × 2 行',columns:2,rows:2,source:'OriTools'},
  {id:'2x4',label:'2 列 × 4 行',columns:2,rows:4,source:'OriTools'},
  {id:'3x2',label:'3 列 × 2 行',columns:3,rows:2,source:'OriTools'},
  {id:'3x3',label:'3 列 × 3 行',columns:3,rows:3,source:'OriTools'},
  {id:'3x4',label:'3 列 × 4 行',columns:3,rows:4,source:'OriTools'},
  {id:'4x3',label:'4 列 × 3 行',columns:4,rows:3,source:'OriTools'},
  {id:'4x4',label:'4 列 × 4 行',columns:4,rows:4,source:'OriTools'},
  {id:'1x1',label:'单步大图',columns:1,rows:1,source:'workbench'},
  {id:'1x2',label:'单列阅读',columns:1,rows:2,source:'workbench'},
] as const;
export type DiagramPDFLayout=typeof DIAGRAM_PDF_LAYOUTS[number]['id'];
export type DiagramPDFSnakeDirection='horizontal'|'vertical';
export interface DiagramPDFPageLayout {
  columns?:number;rows?:number;count?:number;snakeDirection?:DiagramPDFSnakeDirection;
}
export interface DiagramPDFOptions {
  /** Target resolution of the exported PDF artwork, in pixels per inch. */
  rasterDpi?:number;
  gallery?:DiagramGalleryView[];
  branchPagination?:'lanes'|Partial<Record<'grid'|'free','lanes'>>;
  layoutMode?:'grid'|'free';freeSpacing?:'compact'|'airy';
  /** Physical PDF page index; affects pagination, never the project's steps. */
  pageLayouts?:Record<string,DiagramPDFPageLayout>;
  panelPlacements?:Record<string,{x:number;y:number;scale:number;farSideStart?:true;spreadRoute?:true;entrySlot?:[number,number];branchPageSpan?:[string,string]}>;
  ribbonSeamHeights?:DiagramPDFSeamHeights;
  pageBackground?:DiagramPDFPaint;pageTextColor?:string;ribbon?:DiagramPDFRibbon;
  paper:'A4'|'A3';orientation:'portrait'|'landscape';layout:DiagramPDFLayout;
  /** Omitted in older settings: each row reads left to right. */
  readingOrder?:'rows'|'snake';
  /** Endpoint of the user-selected primary route; omitted keeps longest first. */
  sequentialMainStepId?:string;
  snakeDirection?:DiagramPDFSnakeDirection;
  scope:'all'|'route'|'current'|'range';rangeStart:number;rangeEnd:number;
  cover:'diagram'|'standard'|'minimal'|'none';coverImage:'last'|'current'|'none';
  /** The diagram first page has its own grid, independent of later pages. */
  introLayout?:DiagramPDFLayout;
  titleAlignment?:'left'|'center'|'right';
  stepAlignment?:'left'|'center'|'right';
  stepNumberPosition?:'left'|'above';
  coverArrangement?:'parallel'|'overlap';
  coverImageOffset?:{x:number;y:number};
  coverCPOffset?:{x:number;y:number};
  coverForeground?:'image'|'cp';
  coverGapMm?:number;
  coverOverlapPercent?:number;
  title:string;author:string;paperInfo:string;coverCP:boolean;coverCPDoc?:Doc;coverCPLabel?:string;
  designer?:string;designDate?:string;diagramDate?:string;headerNote?:string;
  runningTitle?:boolean;runningAuthor?:boolean;runningDesigner?:boolean;runningText?:string;
  pageFurniture?:PDFPageFurniture;
  descriptions:boolean;pageNumbers:boolean;
  scaleIndicators?:boolean;
  scaleMarkerOverrides?:Record<string,'zoom'|'zoomOut'|'none'>;
  scaleChangePercent?:number;
}
export const DEFAULT_DIAGRAM_SCALE_CHANGE_PERCENT=10;
export const DEFAULT_DIAGRAM_PDF_RASTER_DPI=300;
export function resolveDiagramPDFRasterDpi(value:number=DEFAULT_DIAGRAM_PDF_RASTER_DPI):number {
  if(!Number.isFinite(value)||value<1)throw Error('PDF 分辨率须为至少 1 DPI 的有效数字。');
  return value;
}
export const PDF_PT_PER_MM=72/25.4;
export function diagramPDFSnakeDirection(options:DiagramPDFOptions,pageIndex:number):DiagramPDFSnakeDirection {
  return options.pageLayouts?.[pageIndex]?.snakeDirection??options.snakeDirection??'horizontal';
}
export function defaultDiagramPDFOptions(project?:DiagramProject):DiagramPDFOptions {
  const doc=project?.states[0]?.doc;
  return {paper:'A4',orientation:'portrait',layout:'3x4',introLayout:'3x3',readingOrder:'rows',...(project?.branchSteps?.length?{readingOrder:'snake' as const,ribbon:defaultDiagramPDFRibbon()}:{}),snakeDirection:'horizontal',scope:'all',rangeStart:1,rangeEnd:project?.steps.length??1,
    cover:'diagram',coverImage:'last',titleAlignment:'left',stepAlignment:'center',stepNumberPosition:'left',coverArrangement:'parallel',coverGapMm:4,coverOverlapPercent:20,coverForeground:'image',title:project?.name??'',author:'',designer:'',designDate:'',diagramDate:'',headerNote:'',paperInfo:doc?`${doc.paper.width} × ${doc.paper.height} mm`:'',coverCP:true,descriptions:true,pageNumbers:true,scaleIndicators:false,scaleChangePercent:DEFAULT_DIAGRAM_SCALE_CHANGE_PERCENT};
}

/** File settings and preview share the same schema. Step limits depend on the current export. */
export function validateDiagramPDFOptions(options:DiagramPDFOptions) {
  resolveDiagramPDFRasterDpi(options.rasterDpi);
  validateGalleryViews(options.gallery);
  validateDiagramPDFDecoration(options);
  validateDiagramPDFFurniture(options.pageFurniture);
  for(const key of ['runningTitle','runningAuthor','runningDesigner'] as const)if(options[key]!==undefined&&typeof options[key]!=='boolean')throw Error('页眉选项须为布尔值。');
  if(options.runningText!==undefined&&(typeof options.runningText!=='string'||options.runningText.length>160))throw Error('页眉自定义文字最多 160 字。');
  if(options.layoutMode!==undefined&&!['grid','free'].includes(options.layoutMode))throw Error('步骤排版模式无效。');
  if(options.freeSpacing!==undefined&&!['compact','airy'].includes(options.freeSpacing))throw Error('自由排版间距无效。');
  if(options.pageLayouts!==undefined){
    if(!options.pageLayouts||typeof options.pageLayouts!=='object'||Array.isArray(options.pageLayouts))throw Error('分页设置无效。');
    for(const [key,value] of Object.entries(options.pageLayouts)){
      if(!/^\d+$/.test(key)||!value||typeof value!=='object'||Array.isArray(value)||![value.columns,value.rows].every(n=>n===undefined||Number.isInteger(n)&&n>=1&&n<=8)||value.count!==undefined&&(!Number.isInteger(value.count)||value.count<1||value.count>64))throw Error('每页行列数应为 1 至 8，步骤数量应为 1 至 64。');
      if(value.snakeDirection!==undefined&&!['horizontal','vertical'].includes(value.snakeDirection))throw Error('单页蛇形走向无效。');
    }
  }
  if(options.panelPlacements!==undefined){
    if(!options.panelPlacements||typeof options.panelPlacements!=='object'||Array.isArray(options.panelPlacements))throw Error('步骤位置设置无效。');
    for(const value of Object.values(options.panelPlacements)){
      if(!value||![value.x,value.y,value.scale].every(Number.isFinite)||Math.abs(value.x)>1||Math.abs(value.y)>1||value.scale<.3||value.scale>2)throw Error('步骤位置或缩放设置无效。');
      if(value.farSideStart!==undefined&&value.farSideStart!==true)throw Error('分支步骤的进页侧设置无效。');
      if(value.spreadRoute!==undefined&&value.spreadRoute!==true)throw Error('步骤的跨页排布设置无效。');
      if(value.entrySlot!==undefined&&(!Array.isArray(value.entrySlot)||value.entrySlot.length!==2||
        !value.entrySlot.every(n=>Number.isInteger(n)&&n>=0&&n<64)))throw Error('分支步骤的行列位置无效。');
      if(value.branchPageSpan!==undefined&&(!Array.isArray(value.branchPageSpan)||value.branchPageSpan.length!==2||
        !value.branchPageSpan.every(id=>typeof id==='string'&&id.length>0)))throw Error('分支步骤的位置记录无效。');
    }
  }
  const branchPagination=options.branchPagination;
  if(branchPagination!==undefined&&branchPagination!=='lanes'&&(!branchPagination||typeof branchPagination!=='object'||
    Array.isArray(branchPagination)||Object.entries(branchPagination).some(([mode,value])=>
      (mode!=='grid'&&mode!=='free')||value!=='lanes')))throw Error('分支跨页排布设置无效。');
  if(options.stepNumberPosition!==undefined&&!['left','above'].includes(options.stepNumberPosition))throw Error('步骤标号位置无效。');
  for(const key of ['titleAlignment','stepAlignment'] as const)if(options[key]!==undefined&&!['left','center','right'].includes(options[key]!))throw Error('文字对齐选项无效。');
  for(const key of ['coverImageOffset','coverCPOffset'] as const){
    const offset=options[key];
    if(offset!==undefined&&(!offset||typeof offset!=='object'||!Number.isFinite(offset.x)||!Number.isFinite(offset.y)||Math.abs(offset.x)>1000||Math.abs(offset.y)>1000))throw Error('封面图片偏移应为 -1000 至 1000 mm 的有限数值。');
  }
  if(options.coverForeground!==undefined&&!['image','cp'].includes(options.coverForeground))throw Error('封面图片前后顺序无效。');
  if(options.coverArrangement!==undefined&&!['parallel','overlap'].includes(options.coverArrangement))throw Error('封面图文排布无效。');
  if(options.coverGapMm!==undefined&&(!Number.isFinite(options.coverGapMm)||options.coverGapMm<0||options.coverGapMm>50))throw Error('封面图间距应为 0 至 50 mm。');
  if(options.coverOverlapPercent!==undefined&&(!Number.isFinite(options.coverOverlapPercent)||options.coverOverlapPercent<0||options.coverOverlapPercent>100))throw Error('封面重叠比例应为 0 至 100%。');
  if(options.readingOrder!==undefined&&!['rows','snake'].includes(options.readingOrder))throw new Error('PDF 阅读顺序无效。');
  if(options.sequentialMainStepId!==undefined&&(typeof options.sequentialMainStepId!=='string'||!options.sequentialMainStepId.trim()||options.sequentialMainStepId.length>512))throw Error('顺序阅读主线设置无效。');
  if(options.snakeDirection!==undefined&&!['horizontal','vertical'].includes(options.snakeDirection))throw Error('蛇形走向无效。');
  if(!['A4','A3'].includes(options.paper)||!['portrait','landscape'].includes(options.orientation)||!['diagram','standard','minimal','none'].includes(options.cover)||!['last','current','none'].includes(options.coverImage))throw new Error('PDF 纸张或封面选项无效。');
  for(const key of ['title','author','paperInfo'] as const)if(typeof options[key]!=='string'||options[key].length>(key==='paperInfo'?160:120))throw new Error('标题和作者最多 120 字，纸张信息最多 160 字。');
  for(const key of ['designer','designDate','diagramDate','headerNote'] as const)if(options[key]!==undefined&&(typeof options[key]!=='string'||options[key]!.length>(key==='headerNote'?160:key.endsWith('Date')?40:120)))throw new Error('设计者最多 120 字，日期最多 40 字，首页小字最多 160 字。');
  const seamHeights=options.ribbonSeamHeights;
  if(seamHeights!==undefined&&!validDiagramPDFSeamHeights(seamHeights))throw Error('跨页彩带节点必须位于页边上。');
  if(options.scaleMarkerOverrides!==undefined&&(!options.scaleMarkerOverrides||typeof options.scaleMarkerOverrides!=='object'||Array.isArray(options.scaleMarkerOverrides)||Object.values(options.scaleMarkerOverrides).some(value=>!['zoom','zoomOut','none'].includes(value))))throw Error('步骤间缩放标记设置无效。');
  if(options.scaleIndicators!==undefined&&typeof options.scaleIndicators!=='boolean')throw new Error('PDF 缩放标记选项无效。');
  if(options.scaleChangePercent!==undefined&&(!Number.isFinite(options.scaleChangePercent)||options.scaleChangePercent<0))throw new Error('缩放标记阈值须为大于或等于 0 的有限百分数。');
  for(const key of ['coverCP','descriptions','pageNumbers'] as const)if(typeof options[key]!=='boolean')throw new Error('PDF 显示选项无效。');
  const layout=DIAGRAM_PDF_LAYOUTS.find(item=>item.id===options.layout);if(!layout)throw new Error('PDF 排版无效。');
  const introLayout=DIAGRAM_PDF_LAYOUTS.find(item=>item.id===(options.introLayout??'3x3'));if(!introLayout)throw new Error('PDF 首页步骤排版无效。');
  if(!['all','route','current','range'].includes(options.scope)||![options.rangeStart,options.rangeEnd].every(Number.isFinite))throw Error('导出步骤范围无效。');
  if(options.coverCPLabel!==undefined&&typeof options.coverCPLabel!=='string')throw Error('封面 CP 名称无效。');
  return {layout,introLayout};
}
