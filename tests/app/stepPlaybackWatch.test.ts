import {test} from 'node:test';
import assert from 'node:assert/strict';
import {StepPlaybackWatch} from '../../src/components/StepPlaybackWatch';

test('watching from the start permits pause and resume and reports once per dialog',()=>{
  const watch=new StepPlaybackWatch();
  let count=0;
  const complete=()=>count++;
  watch.play(0);
  watch.play(.32);
  assert.equal(count,0);
  watch.finish(complete);
  watch.play(0);
  watch.finish(complete);
  assert.equal(count,1);
});

test('seeking and playing the tail cannot complete a viewing until replay',()=>{
  const watch=new StepPlaybackWatch();
  watch.play(0);
  watch.seek();
  watch.play(.99);
  watch.finish(()=>assert.fail());
  assert.equal(watch.complete,false);
  watch.play(0);
  watch.finish(()=>{});
  assert.equal(watch.complete,true);
});
