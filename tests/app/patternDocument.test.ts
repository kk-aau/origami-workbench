import assert from 'node:assert/strict';
import test from 'node:test';
import {decodePattern, encodePattern, readPattern, semanticKey} from '../../src/app/pattern/document';
import {blankPattern, type PatternDocument} from '../../src/app/pattern/model';

function sketch(): PatternDocument {
  const d = blankPattern();
  d.name = '斜网 · 试折';
  d.variables = [{name:'高', value:'边 / 2'}, {name:'边', value:2, min:1, max:4}];
  d.points = [
    {id:'A', x:0, y:0, locked:true}, {id:'B', x:'边', y:0},
    {id:'C', x:'边 + .25', y:'高'}, {id:'D', x:.25, y:'高'},
  ];
  d.edges = [{id:'AB', kind:'segment', a:'A', b:'B'}, {id:'AC', kind:'line', a:'A', b:'C'}];
  d.circles = [{id:'圆', center:'B', through:'D'}];
  d.faces = [{id:'面:1', points:['A','B','C','D']}];
  d.constraints = [
    {id:'长度', kind:'distance', points:['A','B'], value:'边'},
    {id:'夹角', kind:'angle', points:['D','A','B'], value:60},
    {id:'垂直', kind:'perpendicular', points:['A','B','B','C']},
  ];
  d.array = {...d.array, kind:'grid', ux:'边', vx:.25, vy:'高'};
  d.fold.paper = {shape:'regular', sides:6, fit:'inscribed', margin:.1};
  d.fold.method = 'tile';
  for (const key of ['面:1','面:1@grid:1:0','面:1@radial:0','面:1@spiral:3','spiral-0-1-outer','spiral-cap']) {
    d.fold.overrides[key] = {assignment:'M', width:'.2 * 高', tilt:0, offset:1};
  }
  d.layout = {
    'v:高':[10,20], 'point:D':[-5,0], 'constraint:长度':[1,2], 'tile:面:1@grid:1:0':[3,4],
    fold:[10,0], spiral:[0,20], array:[30,50],
  };
  return d;
}

test('版本 1 只保存设计数据，独立文件、内嵌源与历史副本相互隔离', () => {
  for (const d of [blankPattern(), sketch()]) {
    const before = structuredClone(d);
    const json = encodePattern(d);
    assert.deepEqual(JSON.parse(json), before);
    assert.deepEqual(decodePattern('\uFEFF' + json), before);
    const copy = readPattern(d);
    assert.deepEqual(copy, before);
    if (copy.faces.length) {
      copy.faces[0].points.pop();
      copy.fold.overrides['面:1'].width = 0;
      copy.layout.fold[0] = 5;
      copy.fold.paper!.margin = .25;
      copy.variables[1].max = 5;
    }
    copy.array.turn = 10;
    assert.deepEqual(d, before);
    assert.equal(encodePattern(decodePattern(json)), json);
  }
});

test('图布局、工程名与对象键顺序不影响计算，变量、几何、覆盖和纸边会改变计算', () => {
  const d = sketch(), key = semanticKey(d);
  const other = structuredClone(d);
  other.name = '重新排版';
  other.layout = {'point:A':[2,4]};
  other.fold.overrides = Object.fromEntries(Object.entries(other.fold.overrides).reverse());
  other.fold.paper = {fit:'inscribed', margin:.1, shape:'regular', sides:6};
  assert.equal(semanticKey(other), key);
  assert.notEqual(encodePattern(other), encodePattern(d));
  for (const change of [
    (p: PatternDocument) => p.points[0].locked = false,
    (p: PatternDocument) => p.variables[0].value = 2,
    (p: PatternDocument) => p.fold.overrides['面:1'].tilt = 3,
    (p: PatternDocument) => p.fold.paper!.fit = 'extend',
    (p: PatternDocument) => p.constraints[0].value = 4,
    (p: PatternDocument) => p.array.mirror = true,
    (p: PatternDocument) => p.source = 'spiral',
  ]) {
    const next = structuredClone(d);
    change(next);
    assert.notEqual(semanticKey(next), key);
  }
});

test('未闭合、约束矛盾、超出生成能力和删除后的节点布局仍可保存', () => {
  const d = sketch();
  d.faces = [];
  d.constraints[0].value = -1;
  d.array.rows = 999;
  d.points.push(...Array.from({length:100}, (_, i) => ({id:'p'+i,x:i,y:i})));
  d.layout['point:已删除'] = [0,0];
  d.layout['v:旧宽度'] = [8,9];
  const loaded = decodePattern(encodePattern(d));
  delete d.layout['point:已删除'];
  delete d.layout['v:旧宽度'];
  assert.deepEqual(loaded, d);
});

test('损坏的协议、非数据字段、隐藏状态或无效枚举被整体拒绝', () => {
  const d = sketch();
  for (const value of [
    null, [], 'zhezhi-pattern', {format:d.format, version:1},
    {...d, format:'zhezhi-diagram'}, {...d, version:2}, {...d, version:'1'},
    {...d, name:' '}, {...d, name:'a\nb'}, {...d, source:'preset'}, {...d, result:{ready:true}},
    {...d, array:{...d.array, mirror:1}}, {...d, spiral:{...d.spiral, align:'false'}},
    {...d, fold:{...d.fold, method:'other'}}, {...d, fold:{...d.fold, paper:{shape:'square',margin:0}}},
    {...d, points:[{id:'A',x:0,y:1,locked:null}]}, {...d, edges:[{...d.edges[0],kind:'ray'}]},
    {...d, fold:{...d.fold, overrides:{key:{...d.fold.overrides['面:1'],assignment:'F'}}}},
    {...d, layout:{unknown:[1,2]}}, {...d, layout:{fold:[1]}}, {...d, layout:{array:[Infinity,2]}},
    {...d, variables:[{name:'边', value:1, path:'x'}]}, {...d, points:new Array(3)},
    {...d, fold:{...d.fold, overrides:JSON.parse('{"__proto__":{}}')}},
    {...d, layout:JSON.parse('{"constructor":[0,0]}')}, Object.create(d),
  ]) assert.throws(() => readPattern(value), /[\u4e00-\u9fff]/);
  assert.throws(() => decodePattern('{"format":'), /JSON/);
  assert.throws(() => decodePattern(' '.repeat(8*1024*1024) + encodePattern(d)), /超/);
  assert.throws(() => readPattern({...d,points:Array(4097).fill(d.points[0])}), /4096/);
  assert.throws(() => encodePattern({...d,fold:{...d.fold,width:NaN}}), /有限/);
  let executed = false;
  Object.defineProperty(d.points[0], 'x', {get() { executed = true; return 0; }});
  assert.throws(() => encodePattern(d));
  assert.equal(executed, false);
});

test('标识全局唯一，引用只指向点，面环不重复起点，关系元数和值严格一致', () => {
  const d = sketch();
  for (const patch of [
    {edges:[{...d.edges[0],id:'A'}]}, {circles:[{...d.circles[0],id:'__proto__'}]},
    {edges:[{...d.edges[0],a:'AB'}]}, {circles:[{...d.circles[0],through:'X'}]},
    {faces:[{id:'f',points:['A','B']}]}, {faces:[{id:'f',points:['A','B','C','A']}]},
    {faces:[{id:'f',points:['A','B','X']}]}, {constraints:[{...d.constraints[0],kind:'constructor'}]},
    {constraints:[{...d.constraints[1],points:['A','B']}]}, {constraints:[{...d.constraints[0],value:undefined}]},
    {constraints:[{...d.constraints[2],value:0}]}, {constraints:[{...d.constraints[0],points:['A','X']}]},
  ]) assert.throws(() => readPattern({...d,...patch}), /[\u4e00-\u9fff]/);
});

test('检查全部公式，包括当前未启用的排列、覆盖和递推字段', () => {
  const d = sketch();
  for (const patch of [
    {variables:[{name:'高',value:'边'},{name:'边',value:'高'}]},
    {variables:[...d.variables,{name:'边',value:2}]},
    {variables:[...d.variables,{name:'a',value:1,min:4,max:2}]},
    {points:[{id:'A',x:'求值()',y:2},...d.points.slice(1)]},
    {constraints:[{...d.constraints[0],value:'未定义'}]},
    {array:{...d.array,turn:'window.x'}}, {spiral:{...d.spiral,turn:'__proto__'}},
    {fold:{...d.fold,angle:'1e999'}}, {fold:{...d.fold,width:'1;2'}},
    {fold:{...d.fold,overrides:{'面:1':{...d.fold.overrides['面:1'],offset:'缺失'}}}},
  ]) assert.throws(() => readPattern({...d,...patch}), /[\u4e00-\u9fff]/);
});

test('休眠的实例覆盖保留，拒绝无法对应实例的标识与损坏的布局键', () => {
  const d = sketch();
  d.array.kind = 'single';
  d.fold.method = 'uniform';
  d.variables[0].value = 'sqrt(-1)';
  d.fold.overrides['面:1@grid:73:25'] = {assignment:'auto', width:'.2', tilt:0, offset:0};
  assert.deepEqual(decodePattern(encodePattern(d)), d);
  for (const key of ['@grid:1:2','a@grid:1','a@grid:1:-2','a@grid:1:2@spiral:1','a@radial:2:0',
    'a@spiral:1.5','a@spiral:01','a@other:1','constructor','a@radial:9007199254740992']) {
    const overrides = {[key]:d.fold.overrides['面:1']};
    assert.throws(() => readPattern({...d, fold:{...d.fold, overrides}}), /[\u4e00-\u9fff]/);
  }
  for (const key of ['pointx','point:','tile:面:1@grid:x:1','v:constructor','array:0']) {
    assert.throws(() => readPattern({...d, layout:{[key]:[1,2]}}), /[\u4e00-\u9fff]/);
  }
});

test('遵守源稿持久化容量边界，字节数按 UTF-8 核算', () => {
  const d = blankPattern();
  d.name = '折'.repeat(256);
  d.variables = Array.from({length:256}, (_, i) => ({name:'v'+i, value:1}));
  d.points = Array.from({length:4096}, (_, i) => ({id:'p'+i, x:i, y:0}));
  d.faces = Array.from({length:128}, (_, i) => ({id:'f'+i, points:d.points.slice(0,256).map(p => p.id)}));
  const json = encodePattern(d);
  assert.deepEqual(decodePattern(json), d);
  assert.throws(() => readPattern({...d, name:d.name+'纸'}), /256/);
  assert.throws(() => readPattern({...d, variables:[...d.variables,{name:'w',value:1}]}), /256/);
  assert.throws(() => readPattern({...d, faces:[{id:'f',points:[...d.faces[0].points,'p256']}]}), /256/);
  assert.throws(() => readPattern({...d, faces:[...d.faces,{id:'f',points:['p1','p2','p3']}]}), /32768/);
  const padded = ' '.repeat(8*1024*1024 - Buffer.byteLength(json)) + json;
  assert.equal(decodePattern(padded).name, d.name);
  assert.throws(() => decodePattern(' ' + padded), /8 MiB/);
});
