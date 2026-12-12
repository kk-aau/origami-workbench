import test from 'node:test';
import assert from 'node:assert/strict';
import {coreModules} from '../../src/tutorial/modules';
import type {EventEnvelope,Fields,Json,ModuleContext,Resolution} from '../../src/tutorial/contracts';

const {registry}=coreModules();
const event=(type:string,payload:Fields={}):EventEnvelope=>({type,payload} as EventEnvelope);
const point=(id:string,x:number,y:number):Resolution=>({status:'resolved',kind:'point',identity:id,revision:'1',geometry:{rings:[[[x,y]]]}});
function drawingContext(targets:Resolution[]){
  const state:Record<string,Json>={};
  return {state,ctx:{targets:()=>targets,read:(key:string)=>state[key]} as ModuleContext};
}

test('折序起笔只接受当前学习步骤内的真实起笔通知，并在取消后失效',()=>{
  const {state,ctx}=drawingContext([point('左上',0,0)]);
  const def=registry.get('core.diagramLineStart'),det=def.create(ctx,def.defaults!());
  det.activate();
  state['drawing.start']=[0,0];
  assert.equal(det.current!(),false);
  assert.equal(det.event!(event('pointer.click')),undefined);
  state['drawing.start']=[0,200];
  assert.equal(det.event!(event('diagram.lineStarted')),false);
  state['drawing.start']=[0,0];
  assert.equal(det.event!(event('diagram.lineStarted')),true);
  state['drawing.start']=null;
  assert.equal(det.current!(),false);
});

test('折序成线核对业务提交对象、两个目标的顺序和线型，撤销或移动目标时重新核对',()=>{
  const targets=[point('左上',0,0),point('右下',200,200)];
  const {state,ctx}=drawingContext(targets);
  const def=registry.get('core.diagramLine'),det=def.create(ctx,def.defaults!());
  const submit=(id:string)=>det.event!(event('diagram.lineCommitted',{id}));
  det.activate();
  const good={a:[0,0],b:[200,200],style:'valley'};
  state['drawing.line/old']=good;
  assert.equal(det.current!(),false);
  assert.equal(det.event!(event('pointer.click')),undefined);
  assert.equal(submit('missing'),false);
  state['drawing.line/new']={...good,style:'mountain'};
  assert.equal(submit('new'),false);
  state['drawing.line/new']={...good,a:good.b,b:good.a};
  assert.equal(submit('new'),false);
  state['drawing.line/new']=good;
  assert.equal(submit('new'),true);
  targets[1]=point('右下',170,198);
  assert.equal(det.current!(),false);
  targets[1]=point('右下',200,200);
  state['drawing.line/new']=null;
  assert.equal(det.current!(),false);
});

