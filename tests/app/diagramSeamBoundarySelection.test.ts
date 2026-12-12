import assert from 'node:assert/strict';
import test from 'node:test';
import type {SeamBank} from '../../src/app/diagramSeamAssembly';
import {bankId,pairSeamBoundaries,pickSeamBoundary,seamJoinTargets} from '../../src/components/diagramSeamBoundarySelection';

function bank(edge:number,face:number,reverse=false):SeamBank{
  return {edge,face,a:[reverse?1:0,0,0],b:[reverse?0:1,0,0],materialSide:1};
}

test('joining the two material banks of one cut preserves vertex identity and constrains a common stacked follower once',()=>{
  const first=bank(0,0),second=bank(0,1,true),common=bank(1,2,true),other=bank(2,3);
  const pair=pairSeamBoundaries(pickSeamBoundary(first,[first,common]),pickSeamBoundary(second,[second,common,other]));
  assert.equal(pair.reverse,false);
  const targets=seamJoinTargets([pair]).map(({a,b,reverse})=>[bankId(a),bankId(b),reverse]);
  assert.deepEqual(targets,[['0/0','0/1',false],['1/2','0/1',true],['0/0','2/3',true]]);
});

test('two picks in one merged boundary cannot join to themselves, and independent banks allow endpoint swapping',()=>{
  const a=bank(1,0),b=bank(2,1),c=bank(3,2,true);
  const first=pickSeamBoundary(a,[a,b]);
  assert.throws(()=>pairSeamBoundaries(first,first));
  assert.throws(()=>pairSeamBoundaries(first,pickSeamBoundary(b,[b,a])));
  const pair=pairSeamBoundaries(first,pickSeamBoundary(c,[c]));
  assert.equal(pair.reverse,true);
  assert.deepEqual(seamJoinTargets([pair]).map(j=>j.reverse),[true,true]);
  assert.deepEqual(seamJoinTargets([{...pair,reverse:false}]).map(j=>j.reverse),[false,false]);
});
