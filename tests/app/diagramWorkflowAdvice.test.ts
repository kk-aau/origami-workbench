import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold,recomputeFlatLayers,solveEditorFlatRequest} from '../../src/core/flatFold';
import {changedDiagramSources,diagramWorkflowAdvice} from '../../src/app/diagramWorkflowAdvice';
import {diagramLayerFailure} from '../../src/app/diagramLayerAnalysis';
import {createDiagramProject,advanceDiagramStep,adoptDiagramPose,updateDiagramCP} from '../../src/app/diagramProject';

function cross(){
  const doc=blankDoc('四谷交点',100,100);
  doc.segments.push({id:'h',a:[0,50],b:[100,50],assignment:'V',angle:180},{id:'v',a:[50,0],b:[50,100],assignment:'V',angle:180});
  const input=computeFlatFold(doc,undefined,{flatCreases:'marks'});
  assert.equal(input.geometry.status,'ready');
  assert.equal(input.layers.status,'no-solution');
  return {doc,input};
}

test('真实交点冲突在同步和工作线程入口重算后依旧可以定位，且输入只读',async()=>{
  const {doc,input}=cross(),initial=structuredClone({input,doc});
  const results=[recomputeFlatLayers(input,{},doc),await solveEditorFlatRequest({kind:'layers',result:input,sourceDoc:doc},()=>undefined)];
  for(const result of results){
    assert.equal(result.layers.status,'no-solution');
    const conflict=result.layers.conflicts?.[0];
    assert.equal(conflict?.kind,'maekawa');
    assert.match(conflict.message,/山折 0、谷折 4/);
    assert.deepEqual([...conflict.faces].sort(),[0,1,2,3]);
    const advice=diagramWorkflowAdvice({result,stale:false,running:false});
    assert.match(advice!.help,/山折/);
    assert.deepEqual(advice!.conflicts,[conflict]);
  }
  assert.deepEqual({input,doc},initial);
});

test('不从旧缓存猜测冲突，来源不同、已拖角或面号不匹配时禁用具体定位',()=>{
  const {doc,input}=cross();
  const stale=diagramWorkflowAdvice({result:input,stale:true,running:false});
  assert.equal(stale?.kind,'source');assert.equal(stale?.conflicts,undefined);
  assert.equal(diagramWorkflowAdvice({result:input,stale:false,running:true})?.kind,'running');
  const other=structuredClone(doc);
  other.segments.at(-1)!.assignment='M';other.segments.at(-1)!.angle=-180;
  for(const result of [recomputeFlatLayers(input,{},other),recomputeFlatLayers(input),recomputeFlatLayers({...input,geometry:{...input.geometry,modified:true}}, {},doc)])
    assert.equal(result.layers.conflicts?.some(c=>c.kind==='maekawa')??false,false);
  const different=computeFlatFold(blankDoc());
  assert.equal(diagramLayerFailure(different,input)?.conflicts,undefined);
  assert.equal(diagramLayerFailure(input,different),undefined);
  const failure=diagramLayerFailure(input,input);
  assert.equal(failure?.conflicts?.[0].faces.length,4);
  assert.ok(!('faceOrders' in failure!)&&!('faceOrder' in failure!));
});

test('未确认、自检失败、显示失败、停止均不冒充求解成功，无错误的结果不占用提示条',()=>{
  const result=computeFlatFold(blankDoc());
  const common={result,stale:false,running:false};
  assert.equal(diagramWorkflowAdvice(common),undefined);
  for(const status of ['unknown','timeout','cancelled','error','unsupported'] as const){
    const info=diagramWorkflowAdvice({...common,failure:{status,message:'本次没有发布新纸面'}});
    assert.equal(info?.kind,'layers');assert.equal(info?.conflicts,undefined);assert.doesNotMatch(info!.title,/完成|已确认|无解/);
  }
  const conflict=diagramWorkflowAdvice({...common,failure:{status:'error',selfDiagnosis:{status:'conflict',stage:'遗漏关系补全',missingPairs:186},message:'保留原有几何'}});
  assert.match(conflict!.title,/自检未通过/);assert.match(conflict!.help,/186/);
  assert.equal(diagramWorkflowAdvice({...common,surfaceIssue:'覆盖不全'})?.kind,'surface');
  assert.equal(diagramWorkflowAdvice({...common,geometryFailure:'折痕交点不合法'})?.kind,'geometry');
});

test('邻步共享 CP 编辑只提示实际来源变更，保留未涉及步骤和旧折图',()=>{
  const doc=blankDoc('共享 CP',100,100),result=computeFlatFold(doc);
  let project=createDiagramProject(doc);
  for(let index=0;index<3;index++){
    if(index>0)project=advanceDiagramStep(project);
    const step=project.steps[index];
    project=adoptDiagramPose(project,step.id,step.beforeId,result);
  }
  assert.deepEqual(changedDiagramSources(project),[]);
  const newDoc=structuredClone(doc);
  newDoc.segments.push({id:'middle',a:[0,50],b:[100,50],assignment:'V',angle:180});
  const next=updateDiagramCP(project,project.steps[0].afterId,newDoc);
  assert.deepEqual(changedDiagramSources(next),[project.steps[1].id]);
  assert.deepEqual(next.steps[1].pose,project.steps[1].pose);
  const corrected=adoptDiagramPose(next,next.steps[1].id,next.steps[1].beforeId,computeFlatFold(newDoc));
  assert.deepEqual(changedDiagramSources(corrected),[]);
});
