import {test} from 'node:test';
import assert from 'node:assert/strict';
import {SVGCurveError, svgMultiply, svgNumbers, svgPathLines, svgPoint, svgTransform} from '../../src/core/svgStraightLines';

test('SVG 数值列表保留科学计数和小数，拒绝杂字符与残缺分隔', () => {
  assert.deepEqual(svgNumbers(' \t-.5, +1. 2E-2\n3e+2 '), [-0.5,1,0.02,300]);
  assert.deepEqual(svgNumbers(''), []);
  for (const text of ['1,,2','3,',',4','4px','1.2.3','1e','1e999','NaN','0-4']) {
    assert.throws(() => svgNumbers(text));
  }
});

test('SVG 嵌套矩阵按父子顺序作用于点', () => {
  const parent = svgTransform('translate(10 20), scale(2,3)');
  const child = svgTransform('matrix(1 2 3 4 5 6)');
  assert.deepEqual(svgPoint(svgMultiply(parent,child),[1,2]),[34,68]);
  assert.deepEqual(svgPoint(svgTransform('translate(1) scale(-2)'),[1,2]),[-1,-4]);
  const [x,y] = svgPoint(svgTransform('rotate(90 10 20)'),[11,20]);
  assert.ok(Math.hypot(x-10,y-21) < 1e-12);
  const [u,v] = svgPoint(svgTransform('skewX(45) skewY(-45)'),[2,5]);
  assert.ok(Math.hypot(u-5,v-3) < 1e-12);
});

test('SVG 路径支持省略指令、紧邻符号、多子路径及闭合后相对移动', () => {
  assert.deepEqual(svgPathLines('M1e1-2 11-3H15 16v.5.5z m-5+2 3 4l1,1V3h-2L1,1'), [
    [[10,-2],[11,-3]], [[11,-3],[15,-3]], [[15,-3],[16,-3]],
    [[16,-3],[16,-2.5]], [[16,-2.5],[16,-2]], [[16,-2],[10,-2]],
    [[5,0],[8,4]], [[8,4],[9,5]], [[9,5],[9,3]], [[9,3],[7,3]], [[7,3],[1,1]],
  ]);
  assert.deepEqual(svgPathLines('M0,0Z'), []);
});

test('SVG 曲线单独报错，畸形输入和运算溢出被拒绝', () => {
  for (const command of 'CcQqSsTtAa') {
    assert.throws(() => svgPathLines('M0 0 L1 1 ' + command + '2 3 4 5'), SVGCurveError);
  }
  for (const path of ['L1 1','M0','M,0 1','M0 0,','M0 0,Z','M0 0 Z1','M0 0X3','M1e308 0h1e308']) {
    assert.throws(() => svgPathLines(path));
  }
  for (const transform of ['scale(1),','rotate(1 2)','translate(3px)','foo(4)','scale(1e308) scale(2)']) {
    assert.throws(() => svgTransform(transform));
  }
  assert.throws(() => svgPoint(svgTransform('scale(2)'),[1e308,0]));
});
