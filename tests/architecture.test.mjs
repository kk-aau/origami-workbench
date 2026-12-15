import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {inspectArchitecture} from '../scripts/check-architecture.mjs';

function check(t,sources){
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'workbench-module-check-'));
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}));
  for(const [name,source] of Object.entries(sources)){
    const file=path.join(root,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,source);
  }
  return inspectArchitecture(root);
}

test('import type、纯类型使用、异步入口和 Worker 不会产生同步循环',t=>{
  const result=check(t,{
    'app/command.ts':"import type {Row} from './view'; export const load=()=>import('./view'); export function edit(a:Row){return a};new Worker(new URL('../workers/check.ts',import.meta.url));",
    'app/view.tsx':"export {edit} from './command';export type Row={n:number};",
    'workers/check.ts':"import {edit} from '../app/command'; export type Fn=typeof edit;"
  });
  assert.equal(result.ok,true);
  assert.equal(result.staticEdges,1);
  assert.equal(result.dynamicEdges,1);
  assert.equal(result.workerSites,1);
});
test('能检测自依赖、重导出、索引文件和 JS 后缀引用组成的独立循环',t=>{
  const result=check(t,{
    'a.ts':"import './b.js';import './b';",
    'b.tsx':"export * from './nested';",
    'nested/index.ts':"export * from '../a';",
    'c.mjs':"import './c.mjs';",
    'solo.ts':"import './a';"
  });
  assert.equal(result.ok,false);
  assert.equal(result.staticEdges,5);
  assert.deepEqual(result.cycles,[['a.ts','b.tsx','nested/index.ts'],['c.mjs']]);
  assert.equal(result.cycleFiles,4);
});
test('检查内部缺失文件，拒绝从纯计算到工作区、从教学或业务到界面组件的运行依赖',t=>{
  const result=check(t,{
    'core/solver.ts':"export const load=()=>import('../app/store');",
    'app/store.ts':"import '../components/View';import './missing';",
    'tutorial/target.ts':"export * from '../components/View';",
    'components/View.tsx':"export const name='view';"
  });
  assert.equal(result.ok,false);
  assert.deepEqual(result.reverseDependencies,[
    'app/store.ts → components/View.tsx','core/solver.ts → app/store.ts','tutorial/target.ts → components/View.tsx'
  ]);
  assert.equal(result.issues.length,1);
  assert.match(result.issues[0],/missing/);
});

test('普通查询参数和源码根路径仍检查实际依赖，仅资源视图和独立 Worker 例外',t=>{
  const report=check(t,{
    'a.ts':"import '/src/b.ts?v=2#tag';import './inline?raw';import './text?url';import './calc?worker&inline';",
    'b.ts':"import './a#cache';new SharedWorker(new URL('./calc.ts',import.meta.url));",
    'inline.ts':"import './a';",
    'text.ts':"export * from './a';",
    'calc.ts':"import './a';"
  });
  assert.deepEqual(report.issues,[]);
  assert.equal(report.workerSites,2);
  assert.equal(report.staticEdges,5);
  assert.deepEqual(report.cycles,[['a.ts','b.ts']]);
});
