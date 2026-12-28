import assert from 'node:assert/strict';
import test from 'node:test';
import {changeMethod} from '../../src/app/pattern/methods';
import {createUnit} from '../../src/app/pattern/operations';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {decodePattern,encodePattern,readPattern} from '../../src/app/pattern/document';
import {editPort,patternGraph,removeVariable,renameVariable} from '../../src/app/pattern/nodeCommands';

test('切换独立生成方法不会改变原胞与格阵，保存后逐种恢复',()=>{
  const d=createUnit(4);
  Object.assign(d.array,{kind:'grid',rows:3,columns:4});
  d.fold.angle=32;d.fold.width=.36;d.fold.scale=.15;
  const mesh=evaluatePattern(d).mesh!;
  assert.equal(mesh.faces.length,12);
  const woven=changeMethod(d,'woven');
  assert.equal(woven.array.rows,2);
  woven.array.columns=5;woven.fold.width=.23;
  assert.deepEqual(evaluatePattern(woven).mesh,mesh);
  assert.deepEqual(evaluatePattern(woven).params,{family:'woven',width:.23,columns:5,rows:2,weave:'plain',phase:0});
  const pleat=changeMethod(woven,'pleat');
  pleat.fold.width=95;pleat.fold.angle=44;pleat.array.rows=10;
  assert.equal(evaluatePattern(pleat).params?.family,'rigid-quad');
  const flagstone=changeMethod(pleat,'flagstone');
  flagstone.fold.width=.39;
  const dual=changeMethod(flagstone,'dual');
  assert.equal(dual.fold.scale,.3);dual.fold.scale=.56;
  dual.fold.angle=28;
  const saved=decodePattern(encodePattern(dual));
  const original=changeMethod(saved,'uniform');
  assert.equal(original.fold.angle,32);
  assert.equal(original.fold.scale,.15);
  assert.equal(original.fold.width,.36);
  assert.deepEqual(original.array,d.array);
  assert.deepEqual(evaluatePattern(original).params,evaluatePattern(d).params);
  for(const prior of [woven,pleat,flagstone,dual]){
    const restored=changeMethod(original,prior.fold.method);
    assert.deepEqual(evaluatePattern(restored).params,evaluatePattern(prior).params);
    assert.deepEqual(evaluatePattern(restored).mesh,mesh);
  }
});

test('休眠公式参与节点改名和删除保护，重新启用仍由原变量驱动',()=>{
  const d=createUnit(4);
  d.variables=[{name:'角度',value:27}];d.fold.angle='角度';
  const other=changeMethod(d,'pleat');
  assert.equal(other.fold.angle,36);
  assert.equal(other.fold.remembered?.['uniform.angle'],'角度');
  assert.throws(()=>removeVariable(other,'角度'),/断开/);
  const next=renameVariable(other,'角度','统一角');
  assert.deepEqual(patternGraph(next).links,[{source:'统一角',target:'fold',port:'remembered:uniform.angle'}]);
  const edited=editPort(next,'fold','angle',45);
  const restored=changeMethod(decodePattern(encodePattern(edited)),'uniform');
  assert.equal(restored.fold.angle,'统一角');
  assert.equal(changeMethod(restored,'pleat').fold.angle,45);
  assert.equal(restored.fold.remembered?.['uniform.angle'],undefined);
});

test('拒绝重复占用当前参数、虚构字段、错误引用及非法对象',()=>{
  const doc=createUnit(3);
  for(const remembered of [{'grid.columns':5},{'uniform.angle':1},{'woven.angle':12},{'dual.angle':'missing'},{'pleat.rows':true},null]){
    assert.throws(()=>readPattern({...doc,fold:{...doc.fold,remembered}}));
  }
  assert.deepEqual(readPattern(doc),doc);
});
