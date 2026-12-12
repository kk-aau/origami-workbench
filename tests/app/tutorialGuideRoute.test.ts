import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {cpAdapter} from '../../src/tutorial/targets/adapter';
import {candidate,reference} from '../../src/tutorial/targets/cp';
import {guideRoute} from '../../src/tutorial/overlayGeometry';
import {AuthorHistory,blank,makeStep,makeModule,compile} from '../../src/tutorial/author/draft';
import {bindGuideStop,accepts} from '../../src/tutorial/author/commands';
import {validateResult} from '../../src/tutorial/author/channel';
import type {Resolution} from '../../src/tutorial/contracts';

const scope={workspaceId:'diagram',documentRef:'demo',viewportId:'compare-before',revision:'v1',phase:'before' as const};
const doc=blankDoc('路径',100,100);
const point=(id:string,x:number,y:number)=>reference(candidate('region',{shape:'guide-point',points:[[x,y]]},[[[x,y]]],''),scope,id);
const end=reference(candidate('region',{shape:'rectangle',points:[[80,80],[90,90]]},[],''),scope,'end');
const start=point('start',2,4),via=point('via',20,30);
test('真实模型目标是落点，旧版单目标路径不越过终点，旋转缩放按当前视口重新计算',()=>{
  const adapter=cpAdapter(doc,scope,'win',()=>[0,2,-2,0,210,4]);
  const dest=adapter.resolveTarget(end,[]);
  assert.deepEqual(guideRoute([dest],[]),[[40,174]]);
  assert.deepEqual(guideRoute([dest],[[2,4],[20,30]]),[[202,8],[150,44],[40,174]]);
  assert.deepEqual(guideRoute([dest],[],[130,80]),[[130,80],[40,174]]);
  const refs=[start,via,end];
  assert.deepEqual(guideRoute(refs.map(r=>adapter.resolveTarget(r,[])),[]),[[202,8],[150,44],[40,174]]);
  const zoom=cpAdapter(doc,scope,'win',()=>[3,0,0,3,1,2]);
  assert.deepEqual(guideRoute(refs.map(r=>zoom.resolveTarget(r,[])),[]),[[7,14],[61,92],[256,257]]);
  assert.deepEqual(guideRoute([dest,adapter.resolveTarget({...via,documentRef:'other'},[])],[]),[]);
});
test('一个组合目标的多个轮廓不产生隐式拖动，控件不会把模型点当成屏幕坐标',()=>{
  const group:Resolution={status:'resolved',kind:'collection',identity:'group',revision:'1',
    geometry:{space:'client-regions',outlines:[[[[5,5]]],[[[55,55]]]]}};
  const ui:Resolution={status:'resolved',kind:'ui',identity:'command',revision:'1',geometry:{space:'client',rect:[60,100,40,30]}};
  assert.deepEqual(guideRoute([group],[]),[[5,5]]);
  assert.deepEqual(guideRoute([ui],[[0,0]]),[[80,115]]);
  assert.deepEqual(guideRoute([group,ui],[]),[[5,5],[80,115]]);
});
test('路径插入和重选只影响引导，共享的高亮与真实检测目标保持不变',()=>{
  const d=blank(),step=makeStep({workspaceId:scope.workspaceId,documentRef:scope.documentRef,viewportId:scope.viewportId});
  const guide=makeModule('core.mouseGuide'),check=makeModule('core.clickCheck'),highlight=makeModule('core.highlight');
  for(const m of [guide,check,highlight]){m.group='g';m.targetIds=[end.id];step.modules.push(m);}
  d.steps=[step];d.targets=[end];d.names[end.id]='终点';
  const h=new AuthorHistory();h.replace(d);
  const add=(ref:typeof end,i?:number)=>h.change(v=>bindGuideStop(v,step.id,guide.id,[{ref,name:ref.id}],ref.id,i));
  add(start);add(via);add(point('replaced',32,17),1);
  const order=()=>h.current.steps[0].modules.map(m=>m.targetIds);
  assert.deepEqual(order(),[['start','replaced','end'],['end'],['end']]);
  h.undo();assert.deepEqual(order()[0],['start','via','end']);h.redo();
  assert.throws(()=>add(start),/已在路径中/);assert.deepEqual(order()[0],['start','replaced','end']);
  assert.doesNotThrow(()=>compile(h.current));
  assert.equal(accepts(check,via),false);
  const invalid=structuredClone(h.current);invalid.steps[0].modules[1].targetIds=['via'];
  assert.throws(()=>compile(invalid),/鼠标路径点|目标/);
});
test('作者窗口只接收本次视口的单个有效路径点回执',()=>{
  const input={intent:'guide-point',protocol:'semantic-v2',surfaceRevision:scope.revision,key:JSON.stringify([scope.workspaceId,scope.documentRef,scope.viewportId])};
  const verify=(ref:typeof end)=>validateResult('pick',{id:ref.id,rows:[{ref,name:'点'}],protocol:input.protocol,sourceRevision:scope.revision,scope},input);
  assert.doesNotThrow(()=>verify(start));
  assert.throws(()=>verify(end));
  assert.throws(()=>verify({...via,documentRef:'other'}));
  assert.throws(()=>verify({...via,locator:{shape:'guide-point',points:[]}}));
});
