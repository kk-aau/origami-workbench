import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dependencies, evaluateScalar, evaluateVariables, substituteVariable, validateName, validateVariables,
} from '../../src/app/pattern/expressions';
import type {Scalar, Variable} from '../../src/app/pattern/model';

const calc = (source: Scalar) => evaluateScalar(source, {});

test('运算优先级、右结合乘方、带符号指数与科学计数法', () => {
  assert.equal(calc('-2^2 + (-2)^2'), 0);
  assert.equal(calc('2^3^2'), 512);
  assert.equal(calc('2^-2'), .25);
  assert.equal(calc(' 8 / 2 / 2 - 3 + .5 * 2e+0 + 1.E-2 '), .01);
  assert.equal(calc('max(-4, 3, min(5, 8)) + sqrt(9) + abs(-1)'), 9);
  assert.equal(calc('log(e) + cos(360) + sin(-270)'), 3);
});

test('三角函数按度数运算，正交轴上精确取值，反函数也返回度数', () => {
  assert.equal(calc('cos(-270)'), 0);
  assert.equal(calc('sin(180)'), 0);
  assert.equal(calc('tan(-180)'), 0);
  assert.equal(calc('atan2(1, -1)'), 135);
  assert.equal(calc('asin(.5) + acos(.5) + atan(1)'), 135);
  assert.equal(calc('4*sin(30)'), 2);
  assert.equal(calc('4*cos(60)'), 2);
  assert.equal(calc('2*tan(45)'), 2);
  assert.ok(calc('tan(45 + 1e-10)') > 1);
  assert.ok(calc('tan(90 - 1e-8)') > 1e9);
  assert.ok(calc('tan(90 + 1e-8)') < -1e9);
});

test('节点按首次引用排序，名称与数值、常量、函数不混淆', () => {
  assert.deepEqual(dependencies(42), []);
  assert.deepEqual(dependencies('sin(θ) + cos(θ) + 间距_2 * PI + π + e + 1e-3 * r1'), ['θ', '间距_2', 'r1']);
  assert.deepEqual(dependencies('sqrt(x - 1) / x'), ['x']);
  assert.equal(evaluateScalar('边长2 + _x', {边长2: 3, _x: 4}), 7);
});

test('重接引用保留乘方优先级、科学计数、相似名称和无关文本', () => {
  assert.equal(substituteVariable(12, '边', -2), 12);
  assert.equal(substituteVariable(' 边 ', '边', -2), -2);
  assert.equal(substituteVariable('边长 + 边^2 + 边 * 1e2', '边', '宽'), '边长 + 宽^2 + 宽 * 1e2');
  assert.equal(calc(substituteVariable('边^2', '边', -2)), 4);
  assert.equal(calc(substituteVariable('10 / 长度', '长度', '3 + 2')), 2);
  assert.throws(() => substituteVariable('边^2', '边', 'x()'), /函数/);
  assert.throws(() => substituteVariable('边+'.repeat(100) + '1', '边', '长边变量'.repeat(8)), /最多/);
});

test('前向引用与共享依赖可重算，派生值和输入值采用闭区间，原稿不变', () => {
  const variables: Variable[] = [
    {name: '宽度', value: '右 - 左', min: 2, max: 4},
    {name: '左', value: '-半径'}, {name: '右', value: '半径'},
    {name: '半径', value: 1, min: 1},
  ];
  const before = structuredClone(variables);
  assert.deepEqual(evaluateVariables(variables), {半径: 1, 左: -1, 右: 1, 宽度: 2});
  assert.deepEqual(variables, before);
  variables[3].value = 2;
  assert.equal(evaluateVariables(variables).宽度, 4);
  variables[3].value = 3;
  assert.throws(() => evaluateVariables(variables), /宽度.*4/);
  variables[3].value = 0;
  assert.throws(() => evaluateVariables(variables), /半径.*1/);
});

test('拒绝重复名称、逆区间、非有限上下界和损坏输入', () => {
  const x = {name: 'x', value: 1};
  assert.throws(() => evaluateVariables([x, x]), /重复/);
  for (const bounds of [{min: 2, max: 1}, {min: NaN}, {max: Infinity}, {min: null}]) {
    assert.throws(() => evaluateVariables([{...x, ...bounds} as Variable]), /区间|上界|下界/);
  }
  for (const invalid of [NaN, Infinity, -Infinity, null, {}, true]) {
    assert.throws(() => calc(invalid as Scalar), /有限|数值|公式/);
  }
});

test('依赖错误指出缺失变量及完整循环路径', () => {
  assert.throws(() => evaluateVariables([{name: '边长', value: '半径 * 2'}]), /边长.*未定义.*半径/);
  assert.throws(() => evaluateVariables([{name: 'a', value: 'a'}]), /循环.*a.*a/);
  assert.throws(() => evaluateVariables([
    {name: 'a', value: 'b'}, {name: 'b', value: 'c'}, {name: 'c', value: 'd'}, {name: 'd', value: 'b'},
  ]), /循环.*b.*c.*d.*b/);
});

test('草稿可独立检查声明及依赖，计算时再检查取值和定义域', () => {
  const draft = [{name: '长度', value: 'sqrt(-1)'}, {name: '角度', value: 100, max: 90}];
  assert.doesNotThrow(() => validateVariables(draft));
  assert.throws(() => evaluateVariables(draft), /长度.*sqrt/);
  assert.throws(() => validateVariables([{name: '长度', value: '高度'}]), /未定义.*高度/);
  assert.throws(() => validateVariables([{name: '长度', value: '长度'}]), /循环/);
  assert.throws(() => validateVariables([{name: '角度', value: '1+', max: 90}]), /公式/);
  assert.throws(() => validateVariables([{name: '宽', value: 3, min: 9, max: 1}]), /区间/);
});

test('拒绝非实数、极点、未定义运算以及中间溢出', () => {
  for (const source of ['1 / 0', '1 / cos(90)', 'tan(-90)', 'tan(450)', 'atan2(0,0)', 'sqrt(-1)',
    'log(0)', 'acos(1.1)', 'asin(-2)', '0^0', 'pow(0,-1)', '(-1)^.5', '1e999', 'min(2,1e250*1e250)']) {
    assert.throws(() => calc(source), /[\u4e00-\u9fff]/, source);
  }
  assert.throws(() => evaluateScalar('min(1, x)', {x: Infinity}), /有限/);
  assert.throws(() => calc('pow(-10, 999)'), /有限/);
});

test('名称和语法拒绝保留名、任意调用、属性访问、赋值及不完整输入', () => {
  for (const name of ['a.b', '2x', ' x', 'x\n', '', 'a'.repeat(65), 'constructor', '__proto__',
    'prototype', 'toString', 'eval', 'Function', 'window', 'globalThis', 'Infinity', 'NaN', 'sin', 'pi']) {
    assert.throws(() => validateName(name), /[\u4e00-\u9fff]/, name);
  }
  for (const source of ['', '   ', 'x=1', '1;2', 'a.b', 'a[0]', 'constructor', 'Math.sin(1)', 'x()',
    'sin', 'cos(1,2)', 'abs()', 'min(,)', 'min(1,)', '1 2', '2(3)', '(1', '3)', '1e+', '.', '1..2', '3+']) {
    assert.throws(() => dependencies(source), /[\u4e00-\u9fff]/, source);
  }
  assert.throws(() => evaluateScalar('x', Object.create({x: 2})), /未定义/);
});

test('长度、词元、递归深度及变量数量有上限，合法长依赖链仍可计算', () => {
  for (const source of [' '.repeat(1024) + '1', '1+'.repeat(256) + '1',
    '('.repeat(65) + '2' + ')'.repeat(65), '-'.repeat(65) + '1', '1^'.repeat(65) + '1']) {
    assert.throws(() => calc(source), /超|最多/);
  }
  const chain = Array.from({length: 256}, (_, i) => ({name: 'x' + i, value: i < 255 ? 'x' + (i + 1) + '+1' : 0}));
  assert.equal(evaluateVariables(chain).x0, 255);
  assert.throws(() => evaluateVariables([...chain, {name: 'extra', value: 1}]), /超|最多/);
});
