import {diagramPDFDirectionGlyph,diagramPDFDirectionAngle,type DiagramPDFDirection} from './diagramPDFDirection';
import {fitDiagramArtwork} from './diagramProcessFigureFrame';
import {readAdaptiveLineStyle} from './adaptiveLineStyle';
import {getDrawingBounds} from './paper';
import type {DiagramCPState,DiagramProject,DiagramStep} from './diagramProject';
import {diagramFoldPreviewAttributes,diagramDrawingFrame,diagramDrawingSVGFrame,diagramZoomArtwork,drawingSVG} from './diagramDrawing';
import {diagramStepZoom} from './diagramStepZoom';
import type {DiagramZoomRegion} from './diagramZoomGeometry';
import {diagramAnnotationMarkup,resolveDiagramSymbolInk} from './diagramAnnotationSVG';
import {diagramPDFDrawingLayout} from './diagramPDFDrawing';
import {diagramOpeningDrawing,projectDiagramStepCP} from './diagramFoldTransactions';
import {completeCPBounds} from './creasePatternExport';
import {creasePatternSVG} from './creasePatternSVG';
import type {Doc} from '../core/types';
import {defaultCreaseDisplay} from './creaseDisplay';
import {defaultModelColors} from './modelColors';
import {applyDiagramLineAppearance,readDiagramLineDefaults,type DiagramLineDefaults} from './diagramLineStyles';
import {diagramCalloutCPMarkup} from './diagramCalloutSVG';
import {type DiagramPDFRect} from './diagramPDFLayout';
import {diagramDrawingRotationFrame,rotateDiagramDrawingSVG} from './diagramDrawingRotation';
import {resolveDiagramSymbolGeometry,type DiagramSymbolStyles} from './diagramSymbolStyles';
import type {DiagramExportObstacleOptions} from './diagramExportObstacles';
import type {PDFArtworkReader} from './diagramPDFArtworkCache';

export type ArtworkFrameObserver=(frame:DiagramPDFRect,geometry:DiagramExportObstacleOptions)=>void;

/** Uses the same source/layer projection as the drawing canvas, not an unrelated
 * recalculation. This preserves pulled poses, symbols and hidden face settings. */
export function normalizeDiagramPDFSVG(svg:string,inkScale=1,authorUnits?:number):string {
  const dimensions=/\bviewBox="[^"\s]+\s+[^"\s]+\s+([^"\s]+)\s+([^"\s]+)"/.exec(svg);
  if(!dimensions)return svg;
  const width=Number(dimensions[1]),height=Number(dimensions[2]);if(!(width>0&&height>0)||!Number.isFinite(width)||!Number.isFinite(height))return svg;
  if(inkScale<1&&svg.includes('vector-effect="non-scaling-stroke"')){
    // These primitives explicitly opt out of the viewport transform. Scale
    // their screen pen once, alongside the paper-space pens defined below.
    svg=svg.replace(/<(?:path|line|polyline|polygon|rect|circle|ellipse)\b[^>]*>/g,tag=>{
      if(!tag.includes('vector-effect="non-scaling-stroke"'))return tag;
      const fill=/\sfill="([^"]+)"/.exec(tag)?.[1];
      if(tag.startsWith('<polygon ')&&fill&&fill!=='none'&&tag.includes(` stroke="${fill}"`))return tag; // Anti-alias seams between filled regions.
      return tag.replace(/\s(stroke-width|stroke-dasharray|stroke-dashoffset)="([^"]+)"/g,(attr,key:string,value:string)=>{
        const lengths=value.trim().split(/[\s,]+/).map(Number);
        return lengths.every(Number.isFinite)?` ${key}="${lengths.map(n=>n*inkScale).join(' ')}"`:attr;
      });
    });
  }
  const reference=authorUnits===undefined?'':` data-diagram-ink-units="${authorUnits}"`;
  return svg.replace(/<svg\b([^>]*)>/,(_,attributes:string)=>`<svg${attributes.replace(/\s(?:width|height)="[^"]*"/g,'')}${reference} width="${width}" height="${height}">`);
}
type ArtworkSize=Pick<DiagramPDFRect,'width'|'height'>;
function pdfOutputUnits(frame:ArtworkSize,size:ArtworkSize){
  return Math.max(frame.width/(size.width*96/72),frame.height/(size.height*96/72));
}
function pdfDrawingInk(frame:ArtworkSize,size?:ArtworkSize,naturalSize:ArtworkSize=frame){
  // The drawing renderer's reference view is 512 × 384 CSS pixels. Once a
  // panel prints smaller, scale its pens, dash floors and offsets with it.
  const reference=Math.max(naturalSize.width/512,naturalSize.height/384);
  const output=size?pdfOutputUnits(frame,size):reference;
  return {units:Math.min(output,reference),outputUnits:output,scale:Math.min(1,reference/output)};
}
export function pdfCPArtwork(doc:Doc,zoom:DiagramZoomRegion|null|undefined,rotation:number,size:Pick<DiagramPDFRect,'width'|'height'>|undefined,enabled:boolean,id:string,onFrame?:ArtworkFrameObserver){
  const display=defaultCreaseDisplay(),bounds=zoom?diagramDrawingFrame(null,[],undefined,[],true,[],zoom):getDrawingBounds(doc);
  const unitsFor=(frame:typeof bounds)=>size?pdfOutputUnits(diagramDrawingRotationFrame(frame,rotation),size):undefined;
  const frame=zoom?bounds:completeCPBounds(bounds,display,unitsFor(bounds));
  onFrame?.(frame,{zoom,cpBounds:bounds});
  const svg=creasePatternSVG(doc,display,frame,undefined,{enabled,units:unitsFor(frame)});
  return zoom?svg.replace(/^(<svg\b[^>]*>)([\s\S]*)(<\/svg>)$/,(_,open:string,body:string,close:string)=>open+diagramZoomArtwork(body,zoom,id)+close):svg;
}
export function diagramPDFStepSVG(project:DiagramProject,step:DiagramStep,size?:Pick<DiagramPDFRect,'width'|'height'>,palette:DiagramLineDefaults=project.basicSettings?.lineDefaults??readDiagramLineDefaults(),adaptiveLines=project.basicSettings?.adaptiveLines??readAdaptiveLineStyle(),processFigure=false):string {
  const zoom=diagramStepZoom(project,step.id)?.region;
  return diagramPDFStepArtwork(step,project.states,size,palette,adaptiveLines,zoom,project.basicSettings?.paperPatterns,processFigure,project.basicSettings?.symbolStyles);
}

/** The PDF panel and cached step image use one artwork renderer. Callers that
 * already replayed the step chain supply its crop without scanning it again;
 * size remains the PDF panel size in points, not the thumbnail pixel size. */
export function diagramPDFStepArtwork(step:DiagramStep,states:readonly DiagramCPState[],size?:Pick<DiagramPDFRect,'width'|'height'>,palette:DiagramLineDefaults=readDiagramLineDefaults(),adaptiveLines=readAdaptiveLineStyle(),zoom?:DiagramZoomRegion|null,patterns?:import('./paperPatterns').PaperPatterns,processFigure=false,symbolStyles?:DiagramSymbolStyles,onFrame?:ArtworkFrameObserver,readingDirection?:DiagramPDFDirection,readCreases?:PDFArtworkReader['creases']):string {
  const before=states.find(state=>state.id===step.beforeId),after=states.find(state=>state.id===step.afterId);
  if(!before||!after)throw new Error('步骤的 CP 状态缺失，无法导出。');
  const drawingRotation=step.canvas?.drawingRotation??0,finish=(svg:string,inkScale=1,authorUnits?:number)=>normalizeDiagramPDFSVG(rotateDiagramDrawingSVG(svg,drawingRotation),inkScale,authorUnits);
  if(step.paperVisible!==false&&!step.pose&&!step.simulationSurface&&!step.annotations?.length&&!step.images?.length&&!step.callouts?.length)return finish(pdfCPArtwork(before.doc,zoom,drawingRotation,size,adaptiveLines,'pdf-cp',onFrame));
  // Canvas projection is optional feedback. Calculating the after-CP or retaining
  // an older snapshot is valid drawing work; a failed link must not hide it or
  // force an unrelated recalculation during export.
  const projectCreases=()=>{
    if(step.paperVisible!==false&&step.foldLink?.enabled&&step.pose?.sourceStateId===before.id&&step.pose.sourceRevision===before.revision&&JSON.stringify(step.pose.sourceDoc)===JSON.stringify(before.doc)) {
      try{return projectDiagramStepCP(step.pose,before.doc,after.doc,before,step.foldLink.precreases,diagramOpeningDrawing(step)).preview;}catch{/* Preserve exactly the independent drawing shown by the canvas. */}
    }
  };
  const preview=readCreases?readCreases(step,before,after,projectCreases):projectCreases();
  const annotations=(step.annotations??[]).map(annotation=>annotation.kind==='line'?applyDiagramLineAppearance(annotation,palette):annotation);
  const styles={M:'mountain',V:'valley',F:'crease',U:'auxiliary'} as const;
  const extra=(preview??[]).map((line,index)=>{
    const paint=diagramFoldPreviewAttributes(line,step.annotations??[],step.pose?.view?.colors?.line??defaultModelColors().line,palette);
    return {id:`pdf-preview-${index}`,kind:'line' as const,a:line.a,b:line.b,style:line.style??styles[line.assignment],color:paint.color,width:paint.width};
  });
  const cpMarkup=(stateId:string,sourceUnits?:number,hideExistingCreases?:boolean)=>{const state=[before,after].find(item=>item.id===stateId);return state?diagramCalloutCPMarkup(state.doc,defaultCreaseDisplay(),{enabled:adaptiveLines,units:sourceUnits,hideExistingCreases}):'';};
  // A quarter turn swaps the panel's axes. Fit margin symbols in the original
  // artwork coordinates, then rotate the complete result, including those slots.
  const quarterTurn=Math.abs(drawingRotation)%180===90,layoutSize=size&&quarterTurn?{width:size.height,height:size.width}:size;
  const fitArtwork=fitDiagramArtwork(step,processFigure);
  const direction=readingDirection?(['right','bottom','left','top'] as const)[Math.round((diagramPDFDirectionAngle(readingDirection)-drawingRotation+720)%360/90)%4]:undefined;
  const layout=step.pose&&step.paperVisible!==false&&(!fitArtwork||!step.simulationSurface)
    ?diagramPDFDrawingLayout(step.pose,annotations,extra,layoutSize,step.images,step.callouts,zoom,symbolStyles,direction,fitArtwork):null;
  const sourceFrame=layout?.frame??diagramDrawingSVGFrame(diagramDrawingFrame(step.pose,annotations,undefined,step.images,step.paperVisible,step.callouts,zoom,step.simulationSurface,fitArtwork,symbolStyles),false);
  const outputFrame=diagramDrawingRotationFrame(sourceFrame,drawingRotation);
  const naturalSize=layout?.naturalSize??sourceFrame;
  const ink=pdfDrawingInk(outputFrame,size,naturalSize);
  const hasPaper=step.paperVisible!==false&&!!(step.pose||step.simulationSurface)||!!step.images?.some(image=>image.artwork);
  const authorUnits=step.canvas?.inkUnits;
  const units=authorUnits??(hasPaper?ink.units:ink.outputUnits),inkScale=authorUnits===undefined&&hasPaper?ink.scale:1;
  onFrame?.(sourceFrame,{layout,zoom,units,symbolStyles,fitArtwork});
  const lineDisplay={enabled:adaptiveLines,units,outputUnits:authorUnits??ink.outputUnits,fitArtwork,symbolStyles};
  if(!layout)return finish(drawingSVG(step.pose,annotations,'','',preview,step.images,step.paperVisible,palette,step.callouts,cpMarkup,lineDisplay,zoom,0,step.simulationSurface,patterns),inkScale,authorUnits);
  const drawing=drawingSVG(step.pose,layout.main,'','',preview,step.images,step.paperVisible,palette,step.callouts,cpMarkup,lineDisplay,zoom,0,step.simulationSurface,patterns),body=drawing.slice(drawing.indexOf('>')+1,drawing.lastIndexOf('</svg>'));
  // Shrinking a distant, oversized glyph must not shrink its pen width too.
  const symbols=layout.symbols.map(({annotation,scale,maxPenWidth,x,y,source,direction})=>{
    const ink=resolveDiagramSymbolInk(annotation,{symbolStyles,units});
    const fitted={...resolveDiagramSymbolGeometry(annotation,symbolStyles),color:ink.color,width:Math.min(ink.width,maxPenWidth)/scale};
    const fills=ink.fill?{[annotation.symbol]:{fill:ink.fill}}:undefined;
    const glyph=diagramAnnotationMarkup(fitted,{enabled:false,units:1,symbolStyles:fills});
    return `<g data-pdf-direction-symbol="${annotation.symbol}" transform="translate(${x} ${y}) scale(${scale}) ${direction?diagramPDFDirectionGlyph(annotation.symbol,direction):''} translate(${-source.x-source.width/2} ${-source.y-source.height/2})">${glyph}</g>`;
  }).join('');
  const {frame}=layout;
  return finish(`<svg xmlns="http://www.w3.org/2000/svg" width="${frame.width}" height="${frame.height}" viewBox="${frame.x} ${frame.y} ${frame.width} ${frame.height}"><g data-pdf-main-artwork="">${body}</g>${symbols}</svg>`,inkScale,authorUnits);
}

/** The completion illustration uses only the saved paper pose. Instruction
 * arrows and the next action's projected creases belong to the step panels,
 * never to the finished-model overview. Export never calculates a new pose. */
function coverSourceFrame(step:DiagramStep,zoom?:DiagramZoomRegion|null,project?:DiagramProject){
  const cp=!step.pose&&!step.simulationSurface&&!step.images?.length&&step.paperVisible!==false&&!zoom
    ?project?.states.find(state=>state.id===step.afterId)?.doc:undefined;
  const frame=cp?completeCPBounds(getDrawingBounds(cp),defaultCreaseDisplay())
    :diagramDrawingFrame(step.pose,[],undefined,step.images,step.paperVisible,[],zoom,step.simulationSurface,fitDiagramArtwork(step)&&'tight');
  return diagramDrawingSVGFrame(frame,false);
}
export function diagramPDFCoverFrame(step:DiagramStep,zoom?:DiagramZoomRegion|null,project?:DiagramProject){
  return diagramDrawingRotationFrame(coverSourceFrame(step,zoom,project),step.canvas?.drawingRotation??0);
}
export function diagramPDFCoverSVG(project:DiagramProject,step?:DiagramStep|null,palette:DiagramLineDefaults=project.basicSettings?.lineDefaults??readDiagramLineDefaults(),adaptiveLines=project.basicSettings?.adaptiveLines??readAdaptiveLineStyle(),size?:Pick<DiagramPDFRect,'width'|'height'>,wholeModel=false):string {
  const zoom=step&&!wholeModel?diagramStepZoom(project,step.id)?.region:undefined;
  const drawingRotation=step?.canvas?.drawingRotation??0,finish=(svg:string,inkScale=1,authorUnits?:number)=>normalizeDiagramPDFSVG(rotateDiagramDrawingSVG(svg,drawingRotation),inkScale,authorUnits);
  if(step&&(step.pose||step.simulationSurface||step.images?.length||step.paperVisible===false)){
    const fitArtwork=fitDiagramArtwork(step)&&'tight';
    const source=coverSourceFrame(step,zoom);
    const ink=size?pdfDrawingInk(diagramDrawingRotationFrame(source,drawingRotation),size,source):undefined;
    const authorUnits=step.canvas?.inkUnits;
    return finish(drawingSVG(step.pose,[],'','',undefined,step.images,step.paperVisible,palette,[],undefined,{enabled:adaptiveLines,units:authorUnits??ink?.units,outputUnits:authorUnits??ink?.outputUnits,fitArtwork},zoom,0,step.simulationSurface,project.basicSettings?.paperPatterns),authorUnits===undefined?ink?.scale:1,authorUnits);
  }
  const state=step?project.states.find(value=>value.id===step.afterId):project.states.at(-1);
  if(!state)throw new Error('完成效果图的 CP 状态缺失，无法导出。');
  return finish(pdfCPArtwork(state.doc,zoom,drawingRotation,size,adaptiveLines,'pdf-cover-cp'));
}
