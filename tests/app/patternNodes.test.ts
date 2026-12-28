import test from 'node:test';
import assert from 'node:assert/strict';
import {blankPattern,type PatternDocument} from '../../src/app/pattern/model';
import {evaluateScalar,evaluateVariables} from '../../src/app/pattern/expressions';
import {decodePattern,encodePattern,semanticKey} from '../../src/app/pattern/document';
import {commitHistory,openHistory,travelHistory} from '../../src/app/pattern/history';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {
  createVariable,removeVariable,renameVariable,operationFormula,patternGraph,
  connectPort,disconnectPort,editPort,reconnectPort,moveNodes,changeOperation,unbindPort
} from '../../src/app/pattern/nodeCommands';

function design(){
  const d=blankPattern();
  d.points.push({id:'p-1',x:0,y:1},{id:'p-2',x:2,y:1});
  d.constraints.push({id:'c',kind:'distance',points:['p-1','p-2'],value:2});
  d.array.kind='grid';
  d.fold.overrides['面:1']={width:.1,tilt:45,offset:0,assignment:'auto'};
  d.variables=[{name:'角度',value:30},{name:'倍数',value:2,min:1,max:10}];
  return d;
}
const wire=(source:string,target:string,port:string)=>({source,target,port});

test('拖线形成运算，驱动坐标、约束、折法和排列，反序求值，重开后无独立图数据',()=>{
  const initial=design();
  let d=createVariable(initial,{name:'乘积',value:operationFormula('*')});
  d=connectPort(d,wire('角度','v:乘积','a'));
  d=connectPort(d,wire('倍数','v:乘积','b'));
  for(const [target,port] of [['fold','angle'],['point:p-1','x'],['constraint:c','value'],['array','ux'],['tile:面:1','tilt']]){
    d=connectPort(d,wire('乘积',target,port));
  }
  d.variables.reverse();
  const loaded:PatternDocument=JSON.parse(JSON.stringify(d));
  assert.equal(patternGraph(loaded).links.length,7);
  const updated=editPort(loaded,'v:倍数','value',3);
  const v=evaluateVariables(updated.variables);
  for(const value of [updated.points[0].x,updated.fold.angle,updated.constraints[0].value!,updated.array.ux,updated.fold.overrides['面:1'].tilt]){
    assert.equal(evaluateScalar(value,v),90);
  }
  assert.deepEqual(initial,design());
  assert.equal(evaluateVariables(loaded.variables).乘积,60);
});

test('不丢失原公式，拒绝非法连线、重复连接、未知端口、区间错误和循环',()=>{
  const d=editPort(design(),'v:角度','value','倍数*15');
  assert.throws(()=>connectPort(d,wire('角度','v:倍数','value')),/循环/);
  assert.throws(()=>connectPort(d,wire('倍数','v:倍数','value')),/循环/);
  assert.throws(()=>connectPort(d,wire('倍数','v:角度','value')),/断开/);
  assert.throws(()=>connectPort(d,wire('不存在','fold','scale')));
  assert.throws(()=>connectPort(d,wire('倍数','array','mirror')));
  assert.throws(()=>connectPort(d,wire('倍数','point:p-2','locked')));
  assert.throws(()=>connectPort(d,wire('倍数','v:角度','__proto__')));
  assert.throws(()=>editPort(d,'v:倍数','value',11));
  assert.throws(()=>editPort(d,'v:倍数','value','NaN'));
  assert.throws(()=>removeVariable(d,'倍数'));
  assert.equal(d.variables[0].value,'倍数*15');
});

test('换线和断线只影响所选依赖，解绑后保留数值，重接失败不会半途断开',()=>{
  let d=editPort(design(),'fold','scale','sin(角度)*倍数');
  d=createVariable(d,{name:'替代',value:90});
  const before=wire('角度','fold','scale');
  d=reconnectPort(d,before,wire('替代','fold','scale'));
  assert.equal(d.fold.scale,'sin(替代)*倍数');
  d=disconnectPort(d,wire('替代','fold','scale'));
  assert.equal(d.fold.scale,'sin(90)*倍数');
  const after=wire('倍数','fold','scale');
  assert.throws(()=>reconnectPort(d,after,wire('倍数','v:倍数','value')));
  assert.equal(d.fold.scale,'sin(90)*倍数');
  d=reconnectPort(d,after,wire('倍数','array','columns'));
  assert.equal(evaluateScalar(d.fold.scale,{}),2);
  assert.equal(d.array.columns,'倍数');
  assert.equal(disconnectPort(d,wire('倍数','array','columns')).array.columns,2);
});

test('变量改名跨视图更新所有引用和布局，保留较长同前缀标识符，未引用节点可删',()=>{
  const d=design();
  d.variables.push({name:'角度2',value:'角度+1'});
  d.points[0].y='角度2+角度';
  d.spiral.turn=d.fold.angle=d.array.turn=d.fold.overrides['面:1'].tilt='角度';
  const placed=moveNodes(d,{'v:角度':[4,5],'point:p-1':[20,10]});
  assert.deepEqual({...placed,layout:{}},d);
  assert.throws(()=>renameVariable(placed,'角度','倍数'));
  assert.throws(()=>renameVariable(placed,'角度','sin'));
  const r=renameVariable(placed,'角度','θ');
  assert.equal(r.points[0].y,'角度2+θ');
  assert.equal(r.variables[2].value,'θ+1');
  assert.deepEqual([r.spiral.turn,r.fold.angle,r.array.turn,r.fold.overrides['面:1'].tilt],Array(4).fill('θ'));
  assert.deepEqual(r.layout,{'v:θ':[4,5],'point:p-1':[20,10]});
  assert.equal(removeVariable(r,'倍数').variables.length,2);
  assert.throws(()=>moveNodes(r,{'v:θ':[NaN,0]}));
});

test('运算改型保留每个输入，禁止静默丢弃端口。解除整个公式后不再跟随变量',()=>{
  const d=createVariable(design(),{name:'结果',value:operationFormula('*','角度','倍数')});
  const sum=changeOperation(d,'结果','+');
  assert.equal(evaluateVariables(sum.variables).结果,32);
  assert.equal(evaluateVariables(d.variables).结果,60);
  assert.deepEqual(patternGraph(sum).links,patternGraph(d).links);
  assert.throws(()=>changeOperation(d,'结果','sin'),/输入数量/);
  const detached=unbindPort(editPort(sum,'fold','angle','结果+倍数'),'fold','angle');
  assert.equal(editPort(detached,'v:倍数','value',5).fold.angle,34);
  const locked=structuredClone(d);
  locked.points[0].locked=true;
  assert.throws(()=>connectPort(locked,wire('结果','point:p-1','x')),/解锁/);
  assert.throws(()=>editPort(locked,'point:p-1','y',2),/解锁/);
  locked.source='spiral';locked.spiral.align=true;
  assert.ok(!patternGraph(locked).items.find(i=>i.id==='spiral')!.ports.some(p=>p.key==='turn'));
});

test('节点驱动真实格阵与扭转请求，布局单独进历史，源稿重开后可改值重算',()=>{
  let d=blankPattern();
  d.points=[{id:'A',x:0,y:0},{id:'B',x:1,y:0},{id:'C',x:1,y:1},{id:'D',x:0,y:1}];
  d.faces=[{id:'f',points:['A','B','C','D']}];
  d.array.kind='grid';
  d.variables=[{name:'列',value:2},{name:'角度',value:operationFormula('*',1,10)}];
  d=connectPort(d,wire('列','array','columns'));
  d=connectPort(d,wire('列','v:角度','a'));
  d=connectPort(d,wire('角度','fold','angle'));
  const before=openHistory(d),after=commitHistory(before,moveNodes(d,{'v:列':[5,10],array:[123,-4]}));
  const undone=travelHistory(after,'undo'),redone=travelHistory(undone,'redo');
  assert.deepEqual(undone.present.doc.layout,{});
  const loaded=decodePattern(encodePattern(redone.present.doc));
  assert.deepEqual(loaded.layout,{'v:列':[5,10],array:[123,-4]});
  assert.equal(semanticKey(loaded),semanticKey(before.present.doc));
  assert.deepEqual(patternGraph(loaded).links,patternGraph(d).links);
  for(const count of [2,3]){
    const result=evaluatePattern(editPort(loaded,'v:列','value',count));
    assert.equal(result.stage,'ready',result.error);
    assert.equal(result.mesh?.faces.length,count*2);
    assert.ok(result.params?.family==='custom');
    assert.equal(result.params.angle,count*10);
  }
});
