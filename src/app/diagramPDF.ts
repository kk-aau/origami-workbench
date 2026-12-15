import {fitDiagramArtwork,prepareDiagramFigureFrame} from './diagramProcessFigureFrame';
import {decodePaperTextures} from '../engine/simPaperTexture';
import {diagramExportAdaptiveLines,diagramPDFPageTask} from './diagramPDFDelivery';
import type {DiagramProject,DiagramStep} from './diagramProject';
import {diagramStepZoom} from './diagramStepZoom';
import {readDiagramLineDefaults,type DiagramLineDefaults} from './diagramLineStyles';
import {diagramPanelNumber,resolveDiagramPanel,planDiagramPDF,type DiagramPanelRef,type DiagramPDFOptions} from './diagramPDFLayout';
import {diagramPanelRoute} from './diagramPDFBranchPanels';
import {startDiagramLayerDisplayPreparation} from './diagramLayerDisplay';
import {renderDiagramPDFPage,normalizeDiagramPDFStrokes,prepareDiagramPDFPrintPage} from './diagramPDFPage';
import {WEB_APP} from './webRuntime';
import {convertSVGToPDFPage} from './api';
import {galleryRows,gallerySources,prepareGalleryViews} from './diagramPDFGallery';

export * from './diagramPDFArtwork';

export interface DiagramPDFPreparationOptions {
  timeoutMs?:number;
  signal?:AbortSignal;
  onProgress?:(progress:{completed:number;total:number;stepId:string})=>void;
}
const abortError=()=>new DOMException('PDF 导出已取消。','AbortError');
function checkCancelled(signal?:AbortSignal):void {if(signal?.aborted)throw abortError();}

/** Only exported panels and a visible completion illustration need paper certificates. */
function exportPanels(project:DiagramProject,options:DiagramPDFOptions,includeCover:boolean):DiagramPanelRef[] {
  const plan=planDiagramPDF(project,options),panels:DiagramPanelRef[]=plan.pages.flatMap(page=>page.cells);
  if(includeCover){
    const needed=new Set(galleryRows(project,options,'result').map(row=>row.item.stepId));
    if(options.cover!=='none'&&plan.coverStepIndex!==null){
      const cover=galleryRows(project,options,'cover');
      if(cover.length)for(const {item} of cover)needed.add(item.stepId);
      else needed.add(project.steps[plan.coverStepIndex].id);
    }
    for(const panel of panels)if(panel.figureIndex===undefined)needed.delete(resolveDiagramPanel(project,panel).step.id);
    if(needed.size){
      const sources=gallerySources(project);
      for(const id of needed)panels.push(sources.get(id)!.ref);
      panels.sort((a,b)=>a.stepIndex-b.stepIndex);
    }
  }
  return panels;
}
export function diagramPDFPaperStepIds(project:DiagramProject,options:DiagramPDFOptions):string[] {
  return exportPanels(project,options,true).map(panel=>resolveDiagramPanel(project,panel).step).filter(step=>step.pose&&step.paperVisible!==false).map(step=>step.id);
}

/** Each process figure has its own material coordinates, revisions and local
 * step IDs. Prepare it against its own CP chain, just like an ordinary project. */
export async function prepareDiagramExportProject(project:DiagramProject,options:DiagramPDFOptions,preparation:DiagramPDFPreparationOptions,includeCover:boolean):Promise<DiagramProject> {
  checkCancelled(preparation.signal);
  const panels=exportPanels(project,options,includeCover);
  const usesPose=(step:DiagramStep)=>!!step.pose&&step.paperVisible!==false;
  const total=panels.filter(panel=>usesPose(resolveDiagramPanel(project,panel).step)).length;
  let completed=0;
  async function prepareOwner(owner:DiagramProject,refs:DiagramPanelRef[]){
    checkCancelled(preparation.signal);
    const labels=new Map<string,string>();
    let needsTextures=false;
    for(const ref of refs){
      const {step}=resolveDiagramPanel(project,ref);
      if(usesPose(step))labels.set(step.id,`第 ${diagramPanelNumber(ref)} 步${step.title.trim()?`（${step.title.trim()}）`:''}`);
      if(step.simulationSurface)needsTextures=true;
    }
    const task=startDiagramLayerDisplayPreparation(owner,{stepIds:[...labels.keys()],purpose:'export',immutableSource:true,timeoutMs:preparation.timeoutMs,
      onProgress:({stepId})=>preparation.onProgress?.({completed:++completed,total,stepId})});
    const cancel=()=>task.cancel();preparation.signal?.addEventListener('abort',cancel,{once:true});
    try{
      const result=await task.promise;checkCancelled(preparation.signal);
      if(result.cancelled)throw abortError();
      if(result.issues.length){
        const details=result.issues.map(issue=>`${labels.get(issue.stepId)}：${issue.message}`);
        throw new Error(`折图层序尚未就绪，未导出。${details.join('；')} 请重新分析相关步骤后重试。`);
      }
      if(needsTextures&&owner.basicSettings?.paperPatterns){await decodePaperTextures(owner.basicSettings.paperPatterns);checkCancelled(preparation.signal);}
      for(const ref of refs){
        const step=ref.figureIndex===undefined?result.project.steps[ref.stepIndex]:result.project.steps[0];
        if(step.images?.length&&fitDiagramArtwork(step,ref.figureIndex!==undefined)&&!diagramStepZoom(result.project,step.id)){
          await prepareDiagramFigureFrame(step.images,preparation.signal);
        }
      }
      return result.project;
    }finally{preparation.signal?.removeEventListener('abort',cancel);}
  }
  const routes=new Map<DiagramProject,DiagramPanelRef[]>();
  for(const panel of panels){
    if(panel.figureIndex!==undefined)continue;
    const route=diagramPanelRoute(project,panel),refs=routes.get(route);
    if(refs)refs.push(panel);else routes.set(route,[panel]);
  }
  const snapshot=await prepareOwner(project,routes.get(project)??[]);
  const branchUpdates=new Map<string,DiagramStep>();
  for(const [route,refs] of routes){
    if(route===project)continue;
    const prepared=await prepareOwner(route,refs);
    for(const ref of refs){
      const step=prepared.steps[ref.stepIndex];
      branchUpdates.set(step.id,step);
    }
  }
  const updatedFigures=new Map<string,DiagramProject[]>();
  for(const panel of panels){
    if(panel.figureIndex===undefined)continue;
    const host=diagramPanelRoute(project,panel).steps[panel.stepIndex];
    const figure=resolveDiagramPanel(project,panel).project;
    let updated=updatedFigures.get(host.id);
    if(!updated){updated=[...host.processFigures!];updatedFigures.set(host.id,updated);}
    updated[panel.figureIndex]=await prepareOwner(figure,[panel]);
  }
  const withFigures=(step:DiagramStep)=>{
    const processFigures=updatedFigures.get(step.id);
    return processFigures?{...step,processFigures}:step;
  };
  if(updatedFigures.size)snapshot.steps=snapshot.steps.map(withFigures);
  if(snapshot.branchSteps)snapshot.branchSteps=snapshot.branchSteps.map(branch=>{
    const step=withFigures(branchUpdates.get(branch.step.id)??branch.step);
    return step===branch.step?branch:{...branch,step};
  });
  if(includeCover&&options.gallery?.length)await prepareGalleryViews(snapshot,options,preparation.signal);
  return snapshot;
}
export function prepareDiagramPDFProject(project:DiagramProject,options:DiagramPDFOptions,preparation:DiagramPDFPreparationOptions={}):Promise<DiagramProject> {
  return prepareDiagramExportProject(project,options,preparation,true);
}

interface PDFPage {}
interface PDFDocument {
  addPage(page:PDFPage):PDFPage;
  copyPages(source:PDFDocument,indices:number[]):Promise<PDFPage[]>;
  setTitle(title:string):void;setAuthor(author:string):void;setCreator(creator:string):void;setSubject(subject:string):void;
  save():Promise<Uint8Array>;
}
interface PDFRuntime {PDFDocument:{create():Promise<PDFDocument>;load(data:Uint8Array):Promise<PDFDocument>}}
declare global {interface Window {PDFLib?:PDFRuntime}}
let runtimePromise:Promise<PDFRuntime>|undefined;
export function loadPDFRuntime():Promise<PDFRuntime> {
  if(window.PDFLib)return Promise.resolve(window.PDFLib);
  if(runtimePromise)return runtimePromise;
  runtimePromise=new Promise((resolve,reject)=>{
    const script=document.createElement('script');script.src=`${import.meta.env.BASE_URL}vendor/pdf-lib/pdf-lib-1.17.1.min.js`;script.async=true;
    const timeout=setTimeout(()=>{script.remove();runtimePromise=undefined;reject(new Error('PDF 导出组件加载超时，请刷新后重试。'));},15000);
    script.onload=()=>{clearTimeout(timeout);if(window.PDFLib)resolve(window.PDFLib);else{runtimePromise=undefined;reject(new Error('PDF 导出组件未就绪，请刷新后重试。'));}};
    script.onerror=()=>{clearTimeout(timeout);script.remove();runtimePromise=undefined;reject(new Error('PDF 导出组件加载失败，请刷新后重试。'));};document.head.append(script);
  });return runtimePromise;
}

/** Place high-resolution step images with the original desktop page typography. */
export async function exportDiagramPDF(project:DiagramProject,options:DiagramPDFOptions,onProgress?:(completed:number,total:number)=>void,palette:DiagramLineDefaults=project.basicSettings?.lineDefaults??readDiagramLineDefaults(),preparation:DiagramPDFPreparationOptions={}):Promise<Blob> {
  checkCancelled(preparation.signal);
  const savedOptions=structuredClone(options),linePalette=structuredClone(palette);
  const snapshot=await prepareDiagramPDFProject(project,savedOptions,preparation);
  return exportPreparedDiagramPDF(snapshot,savedOptions,onProgress,linePalette,preparation);
}

/** The export dialog already owns an isolated, prepared snapshot for its preview. */
export async function exportPreparedDiagramPDF(snapshot:DiagramProject,options:DiagramPDFOptions,onProgress?:(completed:number,total:number)=>void,palette:DiagramLineDefaults=snapshot.basicSettings?.lineDefaults??readDiagramLineDefaults(),preparation:DiagramPDFPreparationOptions={}):Promise<Blob> {
  checkCancelled(preparation.signal);
  options=structuredClone(options);
  const adaptiveLines=diagramExportAdaptiveLines(snapshot),linePalette=structuredClone(palette);
  const plan=planDiagramPDF(snapshot,options),runtime=await loadPDFRuntime();
  checkCancelled(preparation.signal);
  if(document.fonts?.ready)await document.fonts.ready;
  checkCancelled(preparation.signal);
  const pdf=await runtime.PDFDocument.create();pdf.setTitle((options.title??snapshot.name).trim());pdf.setAuthor(options.author.trim());pdf.setCreator('折纸工坊');pdf.setSubject('折序图解');
  const scales=new Map<string,number|null>();
  const work=new AbortController();
  const signal=preparation.signal?AbortSignal.any([preparation.signal,work.signal]):work.signal;
  const drawPage=(index:number)=>diagramPDFPageTask(index,'绘制',async()=>{
    const page=await renderDiagramPDFPage(signal,snapshot,options,plan,index,linePalette,adaptiveLines,scales);
    checkCancelled(signal);
    return WEB_APP?normalizeDiagramPDFStrokes(page):prepareDiagramPDFPrintPage(page,signal,options.rasterDpi);
  });
  let svg=plan.pages.length?await drawPage(0):'';
  for(let i=0;i<plan.pages.length;i++) {
    checkCancelled(preparation.signal);
    // While the native converter writes this page, measure the next one.
    // Only one conversion and one page of lookahead can be in flight.
    const [data,next]=await Promise.all([
      diagramPDFPageTask(i,'转换',()=>convertSVGToPDFPage(svg,signal,'diagram',options.rasterDpi)),
      i+1<plan.pages.length?drawPage(i+1):'',
    ]).catch(error=>{work.abort();throw error;});
    checkCancelled(preparation.signal);
    svg=next;
    await diagramPDFPageTask(i,'合并',async()=>{
      const source=await runtime.PDFDocument.load(data),[page]=await pdf.copyPages(source,[0]);
      checkCancelled(preparation.signal);pdf.addPage(page);
    });
    onProgress?.(i+1,plan.pages.length);
    await new Promise<void>(resolve=>setTimeout(resolve,0));
  }
  checkCancelled(preparation.signal);const data=await pdf.save();checkCancelled(preparation.signal);return new Blob([new Uint8Array(data).buffer],{type:'application/pdf'});
}
