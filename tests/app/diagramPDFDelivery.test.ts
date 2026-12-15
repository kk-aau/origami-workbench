import test from 'node:test';
import assert from 'node:assert/strict';
import {XMLValidator} from 'fast-xml-parser';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {addDiagramBranch,adoptDiagramPose,appendDiagramStep,createDiagramProject,createDiagramProcessFigure,selectDiagramBranchStep,updateDiagramStep,upsertDiagramProcessFigure} from '../../src/app/diagramProject';
import {setDiagramBranchLabels} from '../../src/app/diagramBranches';
import {defaultDiagramBasicSettings} from '../../src/app/diagramBasicSettings';
import {readAdaptiveLineStyle} from '../../src/app/adaptiveLineStyle';
import {defaultDiagramLineDefaults} from '../../src/app/diagramLineStyles';
import {diagramStepImagePanels} from '../../src/app/diagramImageExport';
import {diagramExportTransitions} from '../../src/app/diagramExportPanel';
import {defaultDiagramPDFOptions,diagramPDFRibbonCaptionRects,planDiagramPDF,diagramPanelNumber} from '../../src/app/diagramPDFLayout';
import {diagramPDFStepSVG} from '../../src/app/diagramPDFArtwork';
import {diagramPDFPreviewBodySVG,renderDiagramPDFPage} from '../../src/app/diagramPDFPage';
import {diagramPDFBackgroundSVG,diagramPDFBranchContinuations,diagramPDFRibbonSVG} from '../../src/app/diagramPDFDecoration';
import {diagramDeliverySummary,diagramExportAdaptiveLines,diagramPDFPageTask,DiagramPDFPageError} from '../../src/app/diagramPDFDelivery';

function branches(){
 let project=createDiagramProject(blankDoc('折序',100,100));const root=project.activeStepId;
 project=appendDiagramStep(project);const left=project.activeStepId;
 project=updateDiagramStep(project,left,{title:'左边折起'});
 project=upsertDiagramProcessFigure(project,left,createDiagramProcessFigure(project,left,'copy'));
 project=addDiagramBranch(project,root);const right=project.activeStepId;
 project=updateDiagramStep(project,right,{title:'右边折起'});
 return selectDiagramBranchStep(setDiagramBranchLabels(project,root,'custom',{[left]:'A&B "特别款"',[right]:'常规'}),left);
}

test('全部分支、当前路线与范围的预检使用实际页格，步骤与过程图分开计数',()=>{
 const project=branches();
 for(const [scope,count,figures] of [['all',3,1],['route',2,1],['current',1,1],['range',1,0]] as const){
  const options={...defaultDiagramPDFOptions(project),cover:'minimal' as const,layout:'1x1' as const,scope,rangeStart:1,rangeEnd:1};
  const plan=planDiagramPDF(project,options),pdf=diagramDeliverySummary(project,options,plan,'pdf'),zip=diagramDeliverySummary(project,options,plan,'images');
  assert.ok(pdf.text.includes(count+' 步')&&pdf.text.includes('全部 '+plan.pages.length+' 页'));
  assert.equal(pdf.text.includes('1 张过程图'),figures===1);
  assert.match(pdf.warning,/待计算折图.*第 2 页/);
  if(scope==='current')assert.ok(pdf.text.includes('当前步骤 2A&B "特别款"'));
  assert.ok(zip.text.includes(diagramStepImagePanels(project,options,plan).length+' 张 PNG'));
  assert.equal(zip.warning,'');
 }
});

test('逐页核对分支标题、阅读次序和预览图层，印刷专用标记不影响图面',async()=>{
 const project=branches(),palette=defaultDiagramLineDefaults();
 for(const scope of ['all','route'] as const)for(const readingOrder of ['snake','rows'] as const){
  const options={...defaultDiagramPDFOptions(project),cover:'none' as const,scope,readingOrder,...(scope==='route'?{ribbon:undefined}:{})};
  const plan=planDiagramPDF(project,options),labels:string[]=[],pages:string[]=[];
  for(const [i,page] of plan.pages.entries()){
   const args=[project,options,plan,i,palette,true] as const;
   const press=await renderDiagramPDFPage(undefined,...args),body=diagramPDFPreviewBodySVG(...args);
   assert.equal(XMLValidator.validate(press),true);
   const under=diagramPDFBackgroundSVG(options,plan,i)+diagramPDFRibbonSVG(options,plan,page,i,diagramPDFRibbonCaptionRects(project,options,plan,page));
   const over=diagramPDFBranchContinuations(options,plan,page),end=body.lastIndexOf('</svg>');
   assert.equal(body.slice(0,end).replace(/^(<svg[^>]*>)/,s=>s+under)+over+body.slice(end),press.replaceAll(' data-pdf-artwork="true"',''));
   labels.push(...page.cells.map(diagramPanelNumber));pages.push(press);
  }
  const output=pages.join('');
  assert.equal(labels.length,scope==='all'?4:3);assert.equal(new Set(labels).size,labels.length);
  assert.ok(output.includes('左边折起'));assert.equal(output.includes('右边折起'),scope==='all');
  assert.ok(output.includes('data-pdf-step="2A&amp;B &quot;特别款&quot;"'));
  if(scope==='route'&&readingOrder==='snake')assert.match(output,/data-pdf-reading-guide="1-2"/);
 }
});

test('当前路线的缩放标记只替换所在间隙的阅读箭头，删除标记后恢复箭头',async()=>{
 const project=branches(),palette=defaultDiagramLineDefaults();
 const base={...defaultDiagramPDFOptions(project),scope:'route' as const,cover:'none' as const,readingOrder:'snake' as const,ribbon:undefined,scaleIndicators:false};
 const plan=planDiagramPDF(project,base),[toBranch,toFigure]=diagramExportTransitions(project,plan);
 const render=async(overrides:Record<string,'zoom'|'zoomOut'|'none'>,arrows:string[],markers:string[])=>{
  const options={...base,scaleMarkerOverrides:overrides};
  const preview=diagramPDFPreviewBodySVG(project,options,plan,0,palette,true);
  const press=await renderDiagramPDFPage(undefined,project,options,plan,0,palette,true);
  for(const svg of [preview,press]){
   assert.deepEqual(Array.from(svg.matchAll(/data-pdf-reading-guide="([^"]+)"/g),m=>m[1]),arrows);
   assert.deepEqual(Array.from(svg.matchAll(/data-diagram-scale-marker="([^"]+)"/g),m=>m[1]),markers);
   assert.ok(svg.includes('data-pdf-step="2A&amp;B &quot;特别款&quot;"'));
  }
 };
 await render({[toBranch.key]:'zoom'},['2-2-1'],['zoom']);
 await render({[toFigure.key]:'zoomOut'},['1-2'],['zoomOut']);
 await render({[toBranch.key]:'zoom',[toFigure.key]:'zoomOut'},[],['zoom','zoomOut']);
 await render({[toBranch.key]:'none',[toFigure.key]:'none'},['1-2','2-2-1'],[]);
});

test('旋转后画笔宽度跟随已保存的作者画布，保留项目线型开关及旧文档回退',()=>{
 const doc=blankDoc('旋转折图',160,100);let project=createDiagramProject(doc);
 project=adoptDiagramPose(project,project.activeStepId,project.steps[0].beforeId,computeFlatFold(doc));
 assert.equal(diagramExportAdaptiveLines(project),readAdaptiveLineStyle());
 project.basicSettings={...defaultDiagramBasicSettings(),adaptiveLines:false};
 assert.equal(diagramExportAdaptiveLines(project),false);
 const step=project.steps[0],views:number[][]=[];
 step.annotations=[{id:'ink',kind:'line',a:[120,10],b:[150,35],style:'valley',color:'#a12436',width:.65}];
 const widths:number[]=[];
 for(const drawingRotation of [0,37,90]){
  step.canvas={...step.canvas!,drawingRotation,inkUnits:.4};
  const size=drawingRotation===90?{width:58,height:27}:{width:27,height:58};
  const svg=diagramPDFStepSVG(project,step,size,defaultDiagramLineDefaults(),true);
  assert.equal(XMLValidator.validate(svg),true);
  views.push(svg.match(/viewBox="([^"]+)"/)![1].split(' ').map(Number));
  const line=svg.match(/<line [^>]*stroke="#a12436"[^>]*>/)?.[0];assert.ok(line);
  widths.push(Number(line.match(/stroke-width="([^"]+)"/)![1]));
  if(drawingRotation)assert.ok(svg.includes('data-diagram-drawing-rotation="'+drawingRotation+'"'));
 }
 assert.ok(widths[0]>0);assert.equal(new Set(widths).size,1);
 assert.ok(Math.abs(views[0][2]-views[2][3])<1e-8&&Math.abs(views[0][3]-views[2][2])<1e-8);
});

test('并发绘制与转换按实际出错页定位，保留原错误及取消语义',async()=>{
 const cause=Error('无法读取图面');
 await assert.rejects(Promise.all([diagramPDFPageTask(1,'转换',async()=>1),diagramPDFPageTask(2,'绘制',async()=>{throw cause;})]),
  e=>e instanceof DiagramPDFPageError&&e.index===2&&e.cause===cause&&e.message===cause.message&&e.detail.includes('第 3 页绘制失败'));
 const cancelled=new DOMException('取消','AbortError');
 await assert.rejects(diagramPDFPageTask(0,'合并',async()=>{throw cancelled;}),e=>e===cancelled);
});
