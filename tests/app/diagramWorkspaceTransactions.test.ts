import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {adoptDiagramPose,createDiagramProject,updateDiagramFoldLink,updateDiagramStep,updateDiagramPoseViewport,exportDiagramProject,importDiagramProject} from '../../src/app/diagramProject';
import {beginDiagramInsertion,cancelDiagramInsertion,finishDiagramInsertion} from '../../src/app/diagramInsertion';
import {sameDiagramProjectContent} from '../../src/app/diagramProjectContent';
import {commitDiagramEdit,prepareDiagramAnnotations} from '../../src/app/diagramWorkspaceCommit';
import {emptyDiagramHistory,moveDiagramHistory} from '../../src/app/diagramWorkspaceHistory';

function fixture(){
  const doc=blankDoc('事务',100,100);
  let i=0;
  const base=createDiagramProject(doc,()=>`transaction-${++i}`);
  const posed=adoptDiagramPose(base,base.activeStepId,base.steps[0].beforeId,computeFlatFold(doc));
  return updateDiagramFoldLink(posed,posed.activeStepId,{enabled:true,layers:'all',selectedFaces:[]});
}

test('单笔折线对应一项历史，样式更改保留 CP、对象身份和保存重开的物理折线',()=>{
  const project=fixture(),stepId=project.activeStepId,history=emptyDiagramHistory();
  const line={kind:'line',id:'stroke',a:[50,0],b:[50,100],style:'valley',color:'#111111',width:1} as const;
  const edit=prepareDiagramAnnotations(project,stepId,[],[{...line,a:[50,0],b:[50,100]}],{selectedLineFaces:{},paperPulled:false});
  const drawn=commitDiagramEdit(project,history,edit.project,{ink:{stepId,units:1.5}})!;
  assert.equal(drawn.history.past.length,1);
  assert.equal(drawn.history.past[0],project);
  assert.equal(history.past.length,0);
  assert.equal(drawn.project.steps[0].canvas?.inkUnits,1.5);
  assert.ok(drawn.project.states[1].doc.segments.some(s=>s.assignment==='V'));
  const annotations=drawn.project.steps[0].annotations!;
  assert.ok(annotations.some(a=>a.id===line.id));
  const changed=prepareDiagramAnnotations(drawn.project,stepId,annotations,annotations.map(a=>a.id===line.id?{...a,color:'#445566'}:a),{selectedLineFaces:{},paperPulled:false});
  const styled=commitDiagramEdit(drawn.project,drawn.history,changed.project)!;
  assert.deepEqual(styled.project.states,drawn.project.states);
  assert.equal(styled.history.past.length,2);
  const reverted=moveDiagramHistory(styled.project,styled.history,'undo')!;
  assert.deepEqual(reverted.project.steps[0].annotations,annotations);
  const redone=moveDiagramHistory(reverted.project,reverted.history,'redo')!;
  assert.equal(redone.history.version,4);
  const reopened=importDiagramProject(exportDiagramProject(redone.project));
  assert.deepEqual(reopened.states,styled.project.states);
  assert.equal(reopened.steps[0].annotations?.find(a=>a.id===line.id)?.color,'#445566');
});

test('无更改和空历史不产生事务，视口更新不入栈，撤销与重做保留相机，栈上限为 24',()=>{
  const start=fixture(),empty=emptyDiagramHistory(8);
  assert.equal(commitDiagramEdit(start,empty,start),null);
  assert.equal(moveDiagramHistory(start,empty,'undo'),null);
  let current={project:start,history:empty};
  for(let i=0;i<26;i++)current=commitDiagramEdit(current.project,current.history,updateDiagramStep(current.project,start.activeStepId,{title:'标题'+i}))!;
  assert.equal(current.history.past.length,24);
  assert.equal(current.history.past[0].steps[0].title,'标题1');
  const cameras={'front-solid':{rotation:0,x:10,y:20,width:30,height:40}};
  const moved=commitDiagramEdit(current.project,current.history,updateDiagramPoseViewport(current.project,start.activeStepId,cameras),{history:false})!;
  assert.equal(moved.history,current.history);
  assert.ok(sameDiagramProjectContent(moved.project,current.project));
  const undone=moveDiagramHistory(moved.project,moved.history,'undo')!;
  assert.deepEqual(undone.project.steps[0].pose?.view?.cameras,cameras);
  assert.equal(undone.project.steps[0].title,'标题24');
  assert.equal(undone.history.version,35);
  assert.equal(current.history.future.length,0);
  assert.equal(moveDiagramHistory(undone.project,undone.history,'redo')!.project.steps[0].title,'标题25');
});

test('插入草稿单独撤销，取消还原外层重做，接回后一次撤销，重开草稿无外层栈也可恢复',()=>{
  const start=fixture(),id=start.activeStepId;
  const first=commitDiagramEdit(start,emptyDiagramHistory(),updateDiagramStep(start,id,{title:'甲'}))!;
  const second=commitDiagramEdit(first.project,first.history,updateDiagramStep(first.project,id,{title:'乙'}))!;
  const outer=moveDiagramHistory(second.project,second.history,'undo')!;
  const draft=commitDiagramEdit(outer.project,outer.history,beginDiagramInsertion(outer.project,id))!;
  assert.equal(draft.history.past.length,0);
  assert.equal(draft.history.future.length,0);
  const drawn=commitDiagramEdit(draft.project,draft.history,updateDiagramStep(draft.project,draft.project.activeStepId,{title:'插入'}))!;
  assert.equal(drawn.project.insertion?.continuationId,undefined);
  const undone=moveDiagramHistory(drawn.project,drawn.history,'undo')!;
  assert.equal(undone.project.insertion?.continuationId,draft.project.activeStepId);
  const cancelled=commitDiagramEdit(drawn.project,drawn.history,cancelDiagramInsertion(drawn.project),{settle:'cancel'})!;
  assert.equal(cancelled.history.future,outer.history.future);
  assert.equal(cancelled.history.past,outer.history.past);
  assert.equal(moveDiagramHistory(cancelled.project,cancelled.history,'redo')!.project.steps[0].title,'乙');
  for(const [project,history] of [[drawn.project,drawn.history],[importDiagramProject(exportDiagramProject(drawn.project)),emptyDiagramHistory()]] as const){
    const applied=commitDiagramEdit(project,history,finishDiagramInsertion(project),{settle:'apply'})!;
    assert.equal(applied.project.steps.length,2);
    assert.equal(applied.history.future.length,0);
    const restored=moveDiagramHistory(applied.project,applied.history,'undo')!;
    assert.equal(restored.project.steps.length,1);
    assert.equal(restored.project.steps[0].title,'甲');
    assert.equal(restored.project.activeStepId,id);
    assert.equal(restored.project.insertion,undefined);
    assert.equal(moveDiagramHistory(restored.project,restored.history,'redo')!.project.steps[0].title,'插入');
  }
});
