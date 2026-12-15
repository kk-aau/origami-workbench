import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {createDiagramProject,updateDiagramStep,updateDiagramFoldLink} from '../../src/app/diagramProject';
import {diagramCPDocumentVersion} from '../../src/app/diagramCPStroke';
import {commitDiagramEdit} from '../../src/app/diagramWorkspaceCommit';
import {emptyDiagramHistory,moveDiagramHistory} from '../../src/app/diagramWorkspaceHistory';
import {prepareDiagramCPTransfer,receiveDiagramCP,resolveDiagramCPPreview} from '../../src/app/diagramWorkspaceCP';
import type {Segment} from '../../src/core/types';

const stroke:Segment={id:'stroke',assignment:'V',angle:180,a:[50,0],b:[50,100]};
const owner={origin:'fold',generation:3};
function fixture(){
  const base=createDiagramProject(blankDoc('折序',100,100));
  const p=updateDiagramFoldLink(base,base.activeStepId,{enabled:false,layers:'all',selectedFaces:[]});
  const step=p.steps[0],state=p.states[1];
  const {doc,target}=prepareDiagramCPTransfer(owner,step,state,'1',false);
  doc.segments.push(stroke);
  const source={request:'preview-1',stepId:step.id,stateId:state.id,generation:3,revision:state.revision,documentVersion:diagramCPDocumentVersion(state.doc)};
  return {p,step,state,doc,target:target!,source};
}

test('返回只采纳原窗口当前工程的有效源修订，迟到或忙碌请求不能触发失焦提交',()=>{
  const {p,step,state,doc,target}=fixture();
  assert.notEqual(doc,state.doc);
  assert.equal(state.doc.segments.length+1,doc.segments.length);
  let flushes=0;
  const read=()=>{flushes++;return updateDiagramStep(p,step.id,{title:'待提交'});};
  for(const wrong of [{...owner,origin:'other'},{...owner,generation:4}]){
    assert.throws(()=>receiveDiagramCP(wrong,false,read,target,doc),/已切换绘图/);
  }
  assert.throws(()=>receiveDiagramCP(owner,true,read,target,doc),/当前操作/);
  assert.equal(flushes,0);
  const result=receiveDiagramCP(owner,false,read,target,doc);
  assert.equal(result.changed,true);
  assert.equal(result.project.steps[0].title,'待提交');
  assert.ok(result.project.states[1].doc.segments.some(s=>s.assignment==='V'));
  assert.equal(result.project.states[1].revision,state.revision+1);
  assert.throws(()=>receiveDiagramCP(owner,false,()=>result.project,target,doc),/来源 CP 已修改/);
  assert.equal(receiveDiagramCP(owner,false,()=>p,target,state.doc).changed,false);
});

function openedBeforeUndo(){
  const {p,doc,target}=fixture();
  const first=commitDiagramEdit(p,emptyDiagramHistory(),receiveDiagramCP(owner,false,()=>p,target,doc).project)!;
  const state=first.project.states[1];
  const old=prepareDiagramCPTransfer(owner,first.project.steps[0],state,'1',false);
  const added:Segment={id:'parallel',assignment:'M',angle:-180,a:[25,0],b:[25,100]};
  old.doc.segments.push(added);
  const undo=moveDiagramHistory(first.project,first.history,'undo')!;
  return {state,old,added,undo};
}

test('独立编辑器可以在撤销后重做回源 CP 时返回，步骤标题修改保留',()=>{
  const {state,old,undo}=openedBeforeUndo();
  const redo=moveDiagramHistory(undo.project,undo.history,'redo')!;
  const current=updateDiagramStep(redo.project,redo.project.steps[0].id,{title:'重新命名'});
  assert.equal(current.states[1].doc,state.doc);
  const result=receiveDiagramCP(owner,false,()=>current,old.target!,old.doc);
  assert.equal(result.changed,true);
  assert.equal(result.project.steps[0].title,'重新命名');
  assert.deepEqual(result.project.states[1].doc.segments.filter(s=>s.assignment!=='B').map(s=>s.assignment).sort(),['M','V']);
});

test('独立编辑器拒绝撤销后同 CP ID、同修订号的另一分支，原副本可保留',()=>{
  const {state,old,added,undo}=openedBeforeUndo();
  const current=undo.project;
  const fresh=prepareDiagramCPTransfer(owner,current.steps[0],current.states[1],'1',false);
  fresh.doc.segments.push(added);
  const fork=commitDiagramEdit(current,undo.history,receiveDiagramCP(owner,false,()=>current,fresh.target!,fresh.doc).project)!;
  const branch=fork.project.states[1];
  assert.equal(branch.id,state.id);
  assert.equal(branch.revision,state.revision);
  assert.notDeepEqual(branch.doc,state.doc);
  const before=structuredClone({fork,old});
  assert.throws(()=>receiveDiagramCP(owner,false,()=>fork.project,old.target!,old.doc),/来源 CP 已修改/);
  assert.deepEqual({fork,old},before);
});

test('分离视口拒绝同修订不同文档，历史命令必须匹配栈版本及目标 CP',()=>{
  const {p,step,state,source}=fixture(),empty=emptyDiagramHistory();
  const read=()=>undefined;
  const draw={...source,type:'drawLine' as const,stroke};
  const cloned=structuredClone(p);
  assert.throws(()=>resolveDiagramCPPreview(cloned,empty,3,step.id,'after',draw,false,read),/已变化/);
  assert.throws(()=>resolveDiagramCPPreview(p,empty,4,step.id,'after',draw,false,read),/已变化/);
  const decision=resolveDiagramCPPreview(p,empty,3,step.id,'after',draw,false,read);
  assert.equal(decision.kind,'commit');
  const {project,history}=commitDiagramEdit(p,empty,decision.project)!;
  const after=project.states[1];
  assert.ok(after.doc.segments.some(s=>s.assignment==='V'));
  const undo={...source,type:'undo' as const,revision:after.revision,documentVersion:diagramCPDocumentVersion(after.doc),historyVersion:history.version};
  assert.throws(()=>resolveDiagramCPPreview(project,history,3,step.id,'after',{...undo,historyVersion:0},false,read),/历史已变化/);
  const title=commitDiagramEdit(project,history,updateDiagramStep(project,step.id,{title:'单独标题'}))!;
  assert.throws(()=>resolveDiagramCPPreview(title.project,title.history,3,step.id,'after',{...undo,historyVersion:title.history.version},false,read),/历史已变化/);
  const allowed=resolveDiagramCPPreview(project,history,3,step.id,'after',undo,false,read);
  assert.equal(allowed.kind,'history');
  const undone=moveDiagramHistory(project,history,allowed.direction)!;
  assert.deepEqual(undone.project.states[1],state);
  const redo={...source,type:'redo' as const,historyVersion:undone.history.version};
  assert.deepEqual(resolveDiagramCPPreview(undone.project,undone.history,3,step.id,'after',redo,false,read),{kind:'history',direction:'redo'});
});

test('没有可采纳姿态的联动操作后 CP 和变更来源的选面均受保护',()=>{
  const {p,source,doc,step}=fixture();
  const linked=updateDiagramFoldLink(p,step.id,{enabled:true,layers:'all',selectedFaces:[]});
  assert.throws(()=>resolveDiagramCPPreview(linked,emptyDiagramHistory(),3,step.id,'after',{...source,type:'edit',doc},false,()=>undefined),/请先计算操作前 CP/);
  assert.throws(()=>resolveDiagramCPPreview(p,emptyDiagramHistory(),3,step.id,'after',{...source,type:'scope',face:null,sourceRevision:-1},false,()=>undefined),/来源纸面已变化/);
});
