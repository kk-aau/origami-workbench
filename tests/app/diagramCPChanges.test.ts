import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {diagramCPChanges} from '../../src/app/diagramCPPresentation';
import type {Segment} from '../../src/core/types';
const line=(id:string,a=0,b=100,assignment:Segment['assignment']='V',angle:number|null=180):Segment=>({id,a:[a,50],b:[b,50],assignment,angle});
const doc=(...segments:Segment[])=>({...blankDoc('changes',100,100),segments});
test('IDs, direction and splitting alone do not highlight changes',()=>{
  assert.deepEqual(diagramCPChanges(doc(line('a')),doc(line('b',50,0),line('c',100,50))),[]);
});
test('only the modified material interval is highlighted, including angle-only changes',()=>{
  const before=doc(line('old')),after=doc(line('joined',0,100,'M',-180));
  assert.equal(diagramCPChanges(before,after).length,1);
  const result=diagramCPChanges(before,doc(line('same',0,40),line('angle',40,100,'V',90)));
  assert.equal(result.length,1);assert.deepEqual(result[0].segment.a,[40,50]);assert.equal(result[0].kind,'changed');
});
test('partial deletion and movement preserve only changed intervals and do not mutate documents',()=>{
  const before=doc(line('old')),after=doc(line('short',0,40));const copy=structuredClone({before,after});
  const changes=diagramCPChanges(before,after);assert.equal(changes.length,1);assert.equal(changes[0].kind,'removed');assert.deepEqual(changes[0].segment.a,[40,50]);
  assert.deepEqual({before,after},copy);
  const moved={...line('old'),a:[0,60],b:[100,60]} as Segment;
  assert.deepEqual(diagramCPChanges(before,doc(moved)).map(c=>c.kind),['changed','removed']);
});
test('new edges and unknown-angle changes are included; unchanged CP is empty',()=>{
  assert.equal(diagramCPChanges(doc(),doc(line('new')))[0].kind,'changed');
  assert.equal(diagramCPChanges(doc(line('a',0,100,'V',null)),doc(line('b'))).length,1);
  assert.deepEqual(diagramCPChanges(doc(line('a')),doc(line('a'))),[]);
});
