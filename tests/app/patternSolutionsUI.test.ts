import {strict as assert} from 'node:assert';
import {registerHooks} from 'node:module';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {blankPattern} from '../../src/app/pattern/model';
import type {PatternSolutionInput} from '../../src/app/pattern/solutions';

const css=registerHooks({load(url,context,next){
  return url.endsWith('.css')?{format:'module',source:'export default {};',shortCircuit:true}:next(url,context);
}});
const {SolutionPreview,sameMesh}=await import('../../src/components/pattern/PatternSolutions');
css.deregister();

const item:PatternSolutionInput={
  format:'zhezhi-pattern-solution',version:1,id:'bbd3ce9a-0e71-4826-987e-61970a90ab0a',name:'分段折痕',
  source:blankPattern(),
  mesh:{vertices:[[0,0],[2,0],[2,1],[0,1]],faces:[[0,1,2,3]]},
  cp:{schemaVersion:2,name:'分段折痕',paper:{width:6,height:3},segments:[
    {id:'1',a:[0,0],b:[6,0],assignment:'B',angle:null},
    {id:'2',a:[6,0],b:[6,3],assignment:'B',angle:null},
    {id:'3',a:[6,3],b:[0,3],assignment:'B',angle:null},
    {id:'4',a:[0,3],b:[0,0],assignment:'B',angle:null},
    {id:'5',a:[1.125,0],b:[1.125,3],assignment:'M',angle:-180},
    {id:'6',a:[3.375,0],b:[3.375,3],assignment:'V',angle:180},
  ]},
  front:[[[-1.125,0],[1.5,0]],[[1.5,0],[1.5,3]]],
};

test('方案缩略图按存档分别绘制母面、纸边、山谷与正面轮廓，保留端点精度',()=>{
  const original=structuredClone(item);
  const html=renderToStaticMarkup(createElement(SolutionPreview,{item}));
  assert.match(html,/M0,0L2,0M2,0L2,1M2,1L0,1M0,1L0,0/);
  assert.match(html,/data-line="B"[^>]+d="M0,0L6,0M6,0L6,3M6,3L0,3M0,3L0,0"/);
  assert.match(html,/data-line="M"[^>]+d="M1.125,0L1.125,3"/);
  assert.match(html,/data-line="V"[^>]+d="M3.375,0L3.375,3"/);
  assert.match(html,/M-1.125,0L1.5,0M1.5,0L1.5,3/);
  assert.deepEqual(item,original);
});
test('仅存 CP 时保留母网与折痕，不以母网或其他结果代替正面',()=>{
  const html=renderToStaticMarkup(createElement(SolutionPreview,{item:{...item,front:[]}}));
  assert.equal(html.match(/<svg /g)?.length,2);
  assert.match(html,/本方案未存折后轮廓/);
  assert.doesNotMatch(html,/折后正面轮廓|Infinity|NaN/);
});
test('对照要求实际母网相同，即使候选的面数一致也逐点和逐面核对',()=>{
  const a=item.mesh,b=structuredClone(a);
  assert.equal(sameMesh(a,b),true);
  b.vertices[1][0]+=1e-10;
  assert.equal(sameMesh(a,b),false);
  assert.equal(sameMesh(a,{...a,faces:[[0,1,3]]}),false);
  assert.equal(sameMesh(a,{...a,faces:[[0,1,3,2]]}),false);
});
