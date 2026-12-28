import assert from 'node:assert/strict';
import test from 'node:test';
import {describeSaveContext,routeContext,saveRoute} from '../../src/app/saveContext';

test('创作工具独立保存生成结果，无结果时不回退到绑定作品或隐藏的折痕工程',()=>{
  for(const binding of ['archive','json',undefined] as const){
    for(const home of ['sim','tess',null] as const){
      const route=saveRoute('generate',binding,home);
      assert.deepEqual(route,{kind:'generate'});
      assert.equal(routeContext(route),undefined);
      assert.equal(routeContext(route,'library'),undefined);
      assert.equal(routeContext(route,'file'),'generate-file');
    }
  }
  const hint=describeSaveContext('generate-file');
  assert.match(hint.label,/选择位置/);
  assert.match(hint.detail,/纸层顺序/);
  assert.match(hint.detail,/汉字网格可导出 SVG/);
  assert.match(hint.detail,/CP 仅保留折痕/);
});

test('旧完整作品保存和另存沿用原格式，独立预折优先于作品绑定',()=>{
  for(const format of ['archive','json'] as const){
    for(const mode of ['edit','design','diagram','sim','tess'] as const){
      const route=saveRoute(mode,format,'sim');
      assert.deepEqual(route,{kind:'artwork',format});
      assert.equal(routeContext(route,'library'),format==='archive'?'artwork-file':'artwork-json');
      assert.equal(routeContext(route,'practice'),'practice');
    }
    assert.deepEqual(saveRoute('precrease',format,'sim'),{kind:'precrease'});
  }
});

test('单独文档、构造、三维和从文档库恢复的作品沿用原有保存范围',()=>{
  for(const mode of ['sim','tess'] as const){
    const artwork={kind:'collection',workspace:mode};
    assert.deepEqual(saveRoute('edit',undefined,mode),artwork);
    assert.deepEqual(saveRoute(mode,undefined,null),artwork);
    assert.equal(routeContext(saveRoute(mode,undefined,null)),'artwork-library');
    for(const standalone of ['diagram','design','precrease'] as const)
      assert.deepEqual(saveRoute(standalone,undefined,mode),{kind:standalone});
  }
  for(const mode of ['edit','diagram','design','precrease'] as const){
    const route=saveRoute(mode,undefined,null),kind=mode==='edit'?'crease':mode;
    assert.deepEqual(route,{kind});
    assert.equal(routeContext(route),undefined);
    for(const destination of ['file','library'] as const){
      const value=routeContext(route,destination);
      assert.equal(value,kind+'-'+destination);
      assert.ok(describeSaveContext(value).label);
    }
  }
});

test('空文档、路径和未知标识没有可用范围，预折选择位置与原文件写回含义不同',()=>{
  for(const value of [undefined,'','toString','__proto__','C:/private/project.json','unknown']){
    assert.equal(describeSaveContext(value).label,'');
    assert.equal(describeSaveContext(value).detail,'保存当前工程（Ctrl+S）');
  }
  assert.match(describeSaveContext('precrease-library').detail,/选择位置/);
  assert.match(describeSaveContext('precrease-file').detail,/写回/);
  assert.match(describeSaveContext('practice').detail,/退出/);
});
