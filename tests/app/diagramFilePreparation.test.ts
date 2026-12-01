import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createDiagramFilePreparation} from '../../src/app/diagramFilePreparation';
import {createDiagramProject} from '../../src/app/diagramProject';
import {blankDoc} from '../../src/app/state';

test('one current preparation is shared by background and save; later edits cancel obsolete work',async()=>{
  const requests:{signal:AbortSignal;resolve:(blob:Blob)=>void}[]=[];
  const client=createDiagramFilePreparation((_project,signal)=>new Promise(resolve=>requests.push({signal,resolve})));
  const a=createDiagramProject(blankDoc()),b={...a,name:'新标题'},blob=new Blob(['current']);
  const old=client.prepare(a);await Promise.resolve();
  const next=client.prepare(b),save=client.prepare(b);await Promise.resolve();
  assert.equal(requests.length,2);assert.equal(requests[0].signal.aborted,true);
  const rejected=assert.rejects(old,{name:'AbortError'});requests[0].resolve(new Blob(['obsolete']));await rejected;
  requests[1].resolve(blob);assert.equal(await next,blob);assert.equal(await save,blob);
  assert.equal(await client.prepare(b),blob);assert.equal(requests.length,2);
  client.dispose();const fresh=client.prepare(b);await Promise.resolve();
  assert.equal(requests.length,3);requests[2].resolve(blob);assert.equal(await fresh,blob);client.dispose();
});

test('failed preparation is retried and never returned as a completed save',async()=>{
  let attempts=0;const result=new Blob(['retry']);
  const client=createDiagramFilePreparation(async()=>{if(++attempts===1)throw Error('invalid geometry');return result;});
  const project=createDiagramProject(blankDoc());
  await assert.rejects(client.prepare(project),/invalid geometry/);
  assert.equal(await client.prepare(project),result);assert.equal(attempts,2);client.dispose();
});
