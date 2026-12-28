import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,makeModule,makeStep,compile,previewPlan} from '../../src/tutorial/author/draft';
import {encodeDraft,decodeDraft} from '../../src/tutorial/author/storage';
import {sourcePlan} from '../../src/tutorial/library/practice';
import {practiceRecovery} from '../../src/components/tutorialAuthor/practiceRecovery';
import {bindWorkFrame} from '../../src/tutorial/author/workEditing';
import type {WorkFrame} from '../../src/tutorial/workFrames';

const view={workspaceId:'diagram',documentRef:'doc',viewportId:'diagram-main'};
const frame:WorkFrame={workspace:'diagram',project:'a'.repeat(64),controls:'b'.repeat(64),style:'valley',tool:'line',viewportId:'diagram-main',stepIndex:1};
function sample(){
  const d=blank(),s=makeStep(view);
  s.practice='isolated';s.resetPractice=true;s.modules.push(makeModule('core.text'));d.steps.push(s);
  return {d,s};
}
test('重置随课快照随草稿和编译保留，只读预览不执行',()=>{
  const {d,s}=sample(),doc=compile(decodeDraft(encodeDraft(d)));
  const step=doc.steps[0];
  assert.equal(step.resetPractice,true);
  assert.equal(previewPlan(d,s)!.steps[0].resetPractice,undefined);
  assert.equal(practiceRecovery(step,undefined,undefined,true,false),'keep');
  for(const arrival of ['completed','replay','back','debug-skipped'] as const)
    assert.equal(practiceRecovery(step,s,arrival,false,true),'snapshot');
  const sources=sourcePlan(doc,{snapshot:frame.project});
  assert.equal(sources[0].hash,frame.project);
  assert.throws(()=>sourcePlan(doc,{sources:[...sources,{workspace:'edit',document:'cp',from:'doc',hash:frame.project,viewports:['edit-canvas']}]}),/派生练习/);
});
test('拒绝无效重置标记、非隔离步骤与操作帧混用',()=>{
  for(const change of [{resetPractice:false},{resetPractice:1},{practice:'read-only'},{practice:'current-document'},{work:{before:frame}}]){
    const {d,s}=sample();Object.assign(s,change);
    assert.throws(()=>compile(d),/重置练习/);
    assert.throws(()=>encodeDraft(d),/重置练习/);
  }
});
test('录制上一步操作结果不会覆盖重置步骤',()=>{
  const {d,s}=sample(),first=makeStep(view);d.steps.unshift(first);
  bindWorkFrame(d,first.id,'before',frame);bindWorkFrame(d,first.id,'after',frame);
  assert.equal(s.work,undefined);assert.throws(()=>bindWorkFrame(d,s.id,'before',frame),/重置练习/);
});
