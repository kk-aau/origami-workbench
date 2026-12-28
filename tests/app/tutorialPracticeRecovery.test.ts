import test from 'node:test';
import assert from 'node:assert/strict';
import type {Step} from '../../src/tutorial/contracts';
import type {WorkFrame} from '../../src/tutorial/workFrames';
import {practiceRecovery} from '../../src/components/tutorialAuthor/practiceRecovery';

const frame:WorkFrame={workspace:'diagram',project:'second-step',controls:'line-controls',style:'valley',tool:'line',viewportId:'diagram-main',stepIndex:1};
const step=(type:string)=>({modules:[{type}],work:{before:frame,after:frame}} as Step);

test('学员新建折序后，即使两个录制帧相等，也用目标步的操作前工程及工具',()=>{
  const next=step('core.clickCheck'),draw=step('core.diagramLine');
  assert.equal(practiceRecovery(draw,next,'completed',true,false),'before');
  assert.equal(practiceRecovery(draw,undefined,undefined,true,false),'keep');
  for(const arrival of ['back','replay','retry','skipped','debug-skipped'] as const){
    assert.equal(practiceRecovery(draw,next,arrival,true,false),'before');
  }
});

test('保留连续起笔手势，手动重播和不同工程仍重新开始',()=>{
  const start=step('core.diagramLineStart'),draw=step('core.diagramLine');
  assert.equal(practiceRecovery(draw,start,'completed',true,true),'keep');
  assert.equal(practiceRecovery(draw,start,'replay',true,true),'before');
  draw.work!.before={...frame,project:'different'};
  assert.equal(practiceRecovery(draw,start,'completed',true,false),'before');
});

test('未绑定教程、图动态引用和跨区 CP 不重建工程',()=>{
  const last=step('core.clickCheck'),draw=step('core.diagramLine');
  assert.equal(practiceRecovery({...draw,work:undefined},last,'back',true,false),'keep');
  assert.equal(practiceRecovery(draw,last,'replay',false,false),'keep');
  draw.work!.before={...frame,controls:'changed'};
  assert.equal(practiceRecovery(draw,last,'completed',false,false),'controls');
  assert.equal(practiceRecovery({...draw,navigation:'learner'},last,'completed',false,false),'keep');
});

test('同一折序步骤继续时保留学员绘图，不替学员设置固定面',()=>{
  const draw=step('core.diagramLine'),next=step('core.clickCheck');
  next.work!.before={...frame,project:'author-fixed-face'};
  assert.equal(practiceRecovery(next,draw,'completed',true,true),'controls');
});
