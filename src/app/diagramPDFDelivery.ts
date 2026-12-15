import type {DiagramProject,DiagramStep} from './diagramProject';
import {diagramPanelNumber,resolveDiagramPanel,type DiagramPDFOptions,type DiagramPDFPlan} from './diagramPDFLayout';
import {readAdaptiveLineStyle} from './adaptiveLineStyle';

export function diagramExportAdaptiveLines(project:DiagramProject){
  return project.basicSettings?.adaptiveLines??readAdaptiveLineStyle();
}

export function diagramPDFPlaceholder(step:DiagramStep){
  return !step.pose&&!step.annotations?.length&&!step.images?.length&&step.paperVisible!==false;
}

/** Count actual output cells. Different routes can share a step index. */
export function diagramDeliverySummary(project:DiagramProject,options:Pick<DiagramPDFOptions,'scope'|'paper'|'orientation'>,plan:DiagramPDFPlan,format:'pdf'|'images'){
  let steps=0,figures=0,first='',last='',pending=0,firstPending='';
  for(const [i,page] of plan.pages.entries())for(const cell of page.cells){
    if(cell.figureIndex===undefined){
      steps++;
      last=diagramPanelNumber(cell);
      first||=last;
    }else figures++;
    if(format==='pdf'&&diagramPDFPlaceholder(resolveDiagramPanel(project,cell).step)){
      pending++;
      firstPending||=`第 ${i+1} 页 · 步骤 ${diagramPanelNumber(cell)}`;
    }
  }
  const scope=options.scope==='all'?(project.branchSteps?.length?'全部分支':'全部步骤')
    :options.scope==='current'?`当前步骤 ${first}`
    :options.scope==='route'?'当前路线'
    :`当前路线 ${first}${last===first?'':'–'+last}`;
  const content=`${steps} 步${figures?'、'+figures+' 张过程图':''}`;
  const output=format==='pdf'?`${options.paper} ${options.orientation==='portrait'?'纵向':'横向'} · 导出全部 ${plan.pages.length} 页`
    :`${steps+figures} 张 PNG · 300 DPI`;
  return {text:[scope,content,output].join(' · '),
    warning:pending?`${pending} 处将显示“待计算折图”，请检查${firstPending}` :''};
}

/** Rendering the next sheet can fail while the current one is converting. */
export class DiagramPDFPageError extends Error {
  constructor(readonly index:number,readonly phase:'绘制'|'转换'|'合并',cause:unknown){
    super(cause instanceof Error?cause.message:String(cause),{cause});
  }
  get detail(){return `第 ${this.index+1} 页${this.phase}失败。${this.message}`;}
}

export async function diagramPDFPageTask<T>(index:number,phase:DiagramPDFPageError['phase'],task:()=>Promise<T>):Promise<T>{
  try{return await task();}
  catch(error){
    if(error instanceof Error&&error.name==='AbortError')throw error;
    throw new DiagramPDFPageError(index,phase,error);
  }
}
