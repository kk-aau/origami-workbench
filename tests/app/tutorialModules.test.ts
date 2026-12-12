import test from 'node:test';
import assert from 'node:assert/strict';
import {coreModules} from '../../src/tutorial/modules';
import {loadTutorial} from '../../src/tutorial/schema';
import {exampleTutorial} from '../../src/tutorial/examples';
import {ResourceScope} from '../../src/tutorial/resources';
import type {EventEnvelope,Fields,ModuleContext,TargetRef} from '../../src/tutorial/contracts';
import {screenShapes,shapeAnchor,placeText} from '../../src/tutorial/overlayGeometry';
import {inside,cpTargets,reference} from '../../src/tutorial/targets/cp';
import {cpAdapter} from '../../src/tutorial/targets/adapter';
import {materialDoc} from '../fixtures/materialModel';
import {materialCanonical} from '../../src/core/materialFaceCommon';
import {blankDoc} from '../../src/app/state';
import type {Point} from '../../src/core/types';

const {registry,definitions}=coreModules(),doc=blankDoc('双目标',100,100);
doc.segments.push({id:'crease',assignment:'F',angle:0,a:[50,0],b:[50,100]});
const scope={documentRef:'file',viewportId:'compare-after',revision:'1',phase:'after' as const};
const index=cpTargets(doc,'1'),refs=index.rows.filter(r=>r.kind==='cp-region').map((r,i)=>reference(r,scope,'r'+i));
const adapter=cpAdapter(doc,scope,'owner',()=>[1,0,0,1,0,0]);
const ticket={sessionId:'s',owner:'owner',windowId:'owner',stepEntryId:'1',workspaceId:'diagram',documentRef:'file',viewportId:'compare-after',generation:1,revision:'1'};
function detector(name:string,config:Fields,targets:TargetRef[]=refs){
  const d=registry.get('core.'+name),scope=new ResourceScope(e=>{throw e;});
  const resolve=()=>targets.map(t=>adapter.resolveTarget(t,[]));
  const ctx:ModuleContext={stepId:'step',moduleId:'m',mode:'debug',scope,ticket,targets:resolve,sessionSignal:scope.signal,show:()=>()=>{},read:()=>undefined,execute:async()=>null};
  const c={...d.defaults?.(),...config};d.validate(c);const instance=d.create(ctx,c);instance.activate();
  const ids=resolve().map(r=>r.status==='resolved'?r.identity:'');
  return {ids,emit(type:string,payload:Fields){const event:EventEnvelope={...ticket,eventId:crypto.randomUUID(),type,payload,timestamp:0,source:'learner'};return instance.event?.(event);}};
}
test('P3-19 十二个生产模块均有可序列化默认值和属性描述；拒绝未知字段及非法值',()=>{
  assert.equal(definitions.length,12);
  for(const d of definitions){const config=d.defaults!();d.validate(JSON.parse(JSON.stringify(config)));assert.deepEqual(Object.keys(config),Object.keys(d.properties!));
    for(const [k,p] of Object.entries(d.properties!)){assert.equal(config[k]?.toString(),p.default?.toString());assert.ok(p.label);}
    assert.throws(()=>d.validate({...config,script:'bad'}));}
  for(const patch of [{frequency:2.1},{frequency:NaN},{color:'url(file:///x)'},{opacity:-1},{loops:.5},{animation:'fast'}]){
    const def=registry.get('core.highlight');assert.throws(()=>def.validate({...def.defaults!(),...patch} as Fields));}
  const source=exampleTutorial(refs);assert.equal(loadTutorial(JSON.parse(JSON.stringify(source)),registry).steps.length,3);
  for(const change of [(d:any)=>d.steps[0].modules[0].version++, (d:any)=>d.steps[0].modules[0].targetIds=[],(d:any)=>d.steps[0].modules[0].type='other',
    (d:any)=>d.steps[1].completion.condition.moduleId='missing',(d:any)=>d.targets.push({...d.targets[0],id:'g',kind:'collection',members:['g']}),
    (d:any)=>d.steps[1].modules.at(-2).after='click',(d:any)=>d.steps[0].modules[0].type='core.selectionCheck']){
    const clone=structuredClone(source);change(clone);assert.throws(()=>loadTutorial(clone,registry));}
  const line=reference(index.rows.find(r=>r.kind==='edge'&&r.locator.grain==='source')!,scope);
  const withModule=(type:string,config:Fields)=>({...source,targets:[line],steps:[{id:'step',name:'绑定校验',workspaceId:'diagram',documentRef:'file',viewportId:'compare-after',modules:[{id:'m',version:1,type:'core.'+type,config,targetIds:[line.id]}]}]});
  assert.throws(()=>loadTutorial(withModule('selectionCheck',{}),registry),/粒度/);
  assert.throws(()=>loadTutorial(withModule('clickCheck',{count:2,repeat:false}),registry),/冲突/);
  assert.throws(()=>loadTutorial(withModule('mouseGuide',{gesture:'drag'}),registry),/终点/);
  assert.throws(()=>loadTutorial(withModule('feedback',{sourceModule:'missing'}),registry),/检测模块/);
});
test('P3-10 任意、全部、有序、重复、错误重置及保留前缀',()=>{
  const run=(cfg:Fields,indices:number[])=>{const h=detector('clickCheck',cfg);return indices.map(i=>!!h.emit('pointer.click',{button:'primary',identities:i<0?[]:[h.ids[i]]}));};
  assert.deepEqual(run({count:2,repeat:false},[0,0,1]),[false,false,true]);
  assert.deepEqual(run({count:2,repeat:true},[0,0]),[false,true]);
  assert.deepEqual(run({strategy:'all'},[1,1,0]),[false,false,true]);
  assert.deepEqual(run({strategy:'sequence'},[1,0,-1,1]),[false,false,false,true]);
  assert.deepEqual(run({strategy:'sequence',onError:'reset'},[0,-1,1,0,1]),[false,false,false,false,true]);
  const h=detector('clickCheck',{});assert.ok(!h.emit('selection.changed',{identities:h.ids}));assert.ok(!h.emit('pointer.click',{button:'secondary',identities:h.ids}));
});
test('P3-11 根据真实新增身份累积顺序，批量无序选择、预选和额外对象区分',()=>{
  for(const [match,ordered,withExtra,success] of [['exact',false,true,false],['contains',false,true,true],['exact',true,false,true]] as const){
    const h=detector('selectionCheck',{match,ordered,quantity:withExtra?3:2},index.rows.filter(r=>r.kind==='point').slice(0,2).map(r=>reference(r,scope)));
    const [a,b]=h.ids,ids=withExtra?[a,b,'other']:[a,b];
    assert.ok(!h.emit('pointer.click',{identities:ids}));if(ordered)assert.ok(!h.emit('selection.changed',{identities:ids,added:[a,b],ordered:false}));
    assert.ok(!h.emit('selection.changed',{identities:[a],added:[a],ordered:true}));
    assert.equal(h.emit('selection.changed',{identities:ids,added:[b],ordered:true}),success);
  }
});
test('P3-04/06 F 闭环保留孔洞，凹面文字锚点及避让处于视口内',()=>{
  const d=blankDoc('环',100,100),ring:Point[]=[[20,20],[80,20],[80,80],[20,80]];
  ring.forEach((a,i)=>d.segments.push({id:'r'+i,assignment:'F',angle:0,a,b:ring[(i+1)%4]}));
  const adapter=cpAdapter(d,scope,'owner',()=>[0,2,-1,0,150,0]),outer=cpTargets(d,'1').hit([5,5],'cp-region')[0];
  const [shape]=screenShapes([adapter.resolveTarget(reference(outer,scope),[])],true);
  assert.equal(shape.length,2);assert.ok(!inside([100,100],shape));assert.ok(inside(shapeAnchor(shape),shape));
  const view={x:0,y:0,width:290,height:180},target={x:10,y:5,width:50,height:40};
  const card=placeText(view,target,{width:105,height:50},'bubble','left',5,[{x:180,y:5,width:100,height:100}]);
  assert.ok(card.x>=60||card.y>=45);assert.ok(card.x+card.width<=290&&card.y+card.height<=180);
});
test('P3-04 非相邻区域与几何重合的独立材料均保留显示分量',()=>{
  const d=blankDoc('三分',100,100);
  for(const x of [30,70])d.segments.push({id:'s'+x,a:[x,0],b:[x,100],angle:0,assignment:'F'});
  const grid=cpTargets(d,'1'),adapter=cpAdapter(d,scope,'owner',()=>[1,0,0,1,0,0]);
  const selected=[10,80].map(x=>adapter.resolveTarget(reference(grid.hit([x,50],'cp-region')[0],scope),[]));
  assert.equal(screenShapes(selected,true).length,2);
  const square:Point[]=[[0,0],[100,0],[100,100],[0,100]],vertices=[...square,...square],edges=[0,4].flatMap(start=>square.map((_,i)=>[start+i,start+(i+1)%4] as [number,number])),faces=[[0,1,2,3],[4,5,6,7]];
  const material=materialDoc(materialCanonical(vertices,edges,edges.map(()=>'B'),edges.map(()=>0),faces,faces),vertices);
  const overlapping=cpTargets(material,'1').hit([20,20],'material-face'),port=cpAdapter(material,scope,'owner',()=>[1,0,0,1,0,0]);
  assert.equal(overlapping.length,2);assert.notEqual(overlapping[0].identity,overlapping[1].identity);
  assert.equal(screenShapes(overlapping.map(r=>port.resolveTarget(reference(r,scope),[])),true).length,2);
});
