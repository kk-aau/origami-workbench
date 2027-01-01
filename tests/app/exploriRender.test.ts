import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bounds22,creaseLines22,fit22,frame22,paths22,pick22,square22,tileLines22,treeShape22,zoom22,
} from '../../src/app/explori/render';

test('候选折痕保留原始线序，未定铰线与展平线分开绘制',()=>{
  const lines=creaseLines22([[0,.2,0,.2,.6],[1,0,0,1,0],[2,0,0,1,1],[3,0,1,1,0],[4,.21,0,.21,.6]]);
  assert.deepEqual([...paths22(lines).keys()],['U','B','M','V','F']);
  assert.equal(pick22(lines,.206,.4,.05),4);
  assert.equal(pick22(lines,.201,.4,.05),0);
  assert.equal(pick22(lines,.2,.9,.05),-1);
  const tiles=tileLines22([[0,0,0,.5],[0,0,1,1],[0,1,.25,1]]);
  assert.deepEqual(tiles.map(t=>t.stroke),['B','tile','B']);
});

test('折后投影在非正方形视口按实际包围盒适配，缩放保留指针下的点',()=>{
  const bounds=bounds22([[-125,80],[-25,80],[-25,130]]);
  assert.deepEqual(bounds,{x:-75,y:105,w:100,h:50});
  const base=frame22(bounds,432,300,fit22);
  assert.equal(base.scale,4);
  assert.equal(base.x-125*base.scale,16);
  assert.equal(base.y+105*base.scale,150);
  const camera=zoom22({x:10,y:-8,zoom:1},2,40,60);
  const next=frame22(bounds,432,300,camera);
  assert.equal((216+40-next.x)/next.scale,(216+40-base.x-10)/base.scale);
  assert.equal((150+60-next.y)/next.scale,(150+60-base.y+8)/base.scale);
  assert.equal(frame22(square22,320,212,fit22).scale,180);
});

test('非连续节点编号的直线骨架能定位末端、内点及原始树枝',()=>{
  const tree=treeShape22({nodes:[{id:3,x:2,y:0},{id:6,x:2,y:1},{id:9,x:2,y:2}],
    edges:[{u:6,v:3},{u:6,v:9}],nextId:10});
  assert.deepEqual(tree.nodes.map(n=>n.degree),[1,2,1]);
  assert.deepEqual(tree.lines[0].line,[2,1,2,0]);
  assert.equal(frame22(tree.bounds,220,300,fit22).scale,134);
});
