import test from 'node:test';
import assert from 'node:assert/strict';
import {chooseHit,nextCandidate} from '../../src/tutorial/targets/pickCandidates';
import {drawRegion,regionPoints,previewRegion,regionPrompt,type DrawnRegion} from '../../src/tutorial/targets/regionDraft';
import type {UIHit} from '../../src/tutorial/targets/ui';
import type {Point} from '../../src/core/types';

const row=(label:string):UIHit=>({node:{} as HTMLElement,label,mount:Symbol(label),ref:{id:label,kind:'ui',workspaceId:'diagram',viewportId:'diagram-window',documentRef:'sheet',locator:{}}});
test('candidate cycling is pinned to a specific mount and preserves prior selections',()=>{
  const button=row('谷线'),parameter=row('当前线型'),panel=row('绘图工具栏'),other=row('谷线');
  const first=chooseHit({chosen:[]},[panel],0,false);
  const second=chooseHit(first,[button,panel,parameter],0,true);
  assert.deepEqual(nextCandidate(second).chosen,[panel,parameter]);
  assert.deepEqual(nextCandidate(nextCandidate(second)).chosen,[panel,button]);
  assert.deepEqual(second.chosen,[panel,button]);
  assert.equal(chooseHit(second,[],0,false),second);
  const removed=chooseHit(second,[button],0,true);
  assert.deepEqual(nextCandidate(removed).chosen,[panel]);
  assert.deepEqual(chooseHit(second,[other],0,true).chosen,[panel,button,other]);
});
const empty:DrawnRegion={points:[],closed:false};
const matrix=[0,4,-4,0,320,100] as const;
test('rectangle and circle preserve model coordinates for click-click or a single drag',()=>{
  const a:Point=[52,6],b:Point=[24,35];
  for(const shape of ['rectangle','circle']){
    const first=drawRegion(shape,empty,a,a,false,matrix);
    assert.match(regionPrompt(shape,first),/对角|圆周/);
    const drag=drawRegion(shape,empty,a,b,true,matrix);
    assert.deepEqual(drag.points,[a,b]);
    assert.deepEqual(drawRegion(shape,first,b,b,false,matrix),drag);
    assert.equal(previewRegion(shape,drag)[0].length,shape==='circle'?128:4);
    assert.deepEqual(previewRegion(shape,drawRegion(shape,empty,a,a,true,matrix)),[]);
  }
  assert.deepEqual(drawRegion('guide-point',empty,a,b,true,matrix).points,[b]);
  assert.deepEqual(regionPoints('[[1,null]]'),[]);
  assert.deepEqual(regionPoints('[[1,2],[3,4]]'),[[1,2],[3,4]]);
});
test('polygon closes at the first vertex in screen tolerance and rejects a crossing',()=>{
  const point=(draft:DrawnRegion,p:Point)=>drawRegion('polygon',draft,p,p,false,matrix);
  let draft=point(point(point(empty,[0,0]),[10,0]),[10,10]);
  assert.equal(point(draft,[10,10]),draft);
  assert.equal(point(draft,[2,0]).closed,false);
  const closed=point(draft,[1.7,0]);
  assert.equal(closed.closed,true);assert.deepEqual(closed.points,draft.points);
  assert.equal(previewRegion('polygon',closed)[0].length,3);
  assert.deepEqual(point(closed,[12,10]),{points:[[12,10]],closed:false});
  assert.deepEqual(previewRegion('polygon',{points:[[0,0],[10,10],[10,0],[0,10]],closed:true}),[]);
});
