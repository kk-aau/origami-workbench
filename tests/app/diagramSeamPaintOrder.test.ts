import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc,line} from '../../src/app/state';
import {buildFold,polygonArea} from '../../src/core/geometry';
import {createDiagramSpatialPose} from '../../src/app/diagramSpatialPose';
import type {DiagramPose} from '../../src/app/diagramProject';
import {seamCoplanarOrder} from '../../src/app/diagramSeamPaintOrder';

function foldedSheet(){
  const sourceDoc=blankDoc('对折',100,100);
  sourceDoc.segments.push(line([50,0],[50,100],'M',-180));
  const {result,spatial}=createDiagramSpatialPose(sourceDoc);
  assert.equal(result.layers.status,'solved');
  return {sourceDoc,sourceStateId:'cp',sourceRevision:0,result,spatial} satisfies DiagramPose;
}

test('对折纸新增已有痕分片后两侧仍以主图的层序着色；翻面时可见层交换',()=>{
  const pose=foldedSheet(),doc=structuredClone(pose.sourceDoc);
  doc.segments.push(line([0,50],[100,50],'F',0));
  const graph=buildFold(doc).graph;
  const faces=graph.faces_vertices!.map(r=>r.map(i=>graph.vertices_coords[i]));
  const left=faces.findIndex(r=>r.every(([x,y])=>x<=50&&y<=50));
  const right=faces.findIndex(r=>r.every(([x,y])=>x>=50&&y<=50));
  const bottomLeft=faces.findIndex(r=>r.every(([x,y])=>x<=50&&y>=50));
  assert.ok(Math.min(left,right,bottomLeft)>=0&&left!==right);
  const order=seamCoplanarOrder(graph,pose);
  assert.ok(pose.result.layers.faceOrders?.length&&pose.result.layers.faceOrder?.length===2);
  const prior=pose.result.geometry.graph!,source=buildFold(pose.sourceDoc).graph;
  const leftParent=source.faces_vertices!.findIndex(r=>r.every(i=>source.vertices_coords[i][0]<=50));
  const front=prior.faces_vertices!.map(r=>polygonArea(r.map(id=>prior.vertices_coords[id]))>0);
  const frontL=front[leftParent],frontR=front[1-leftParent];
  const expected=pose.result.layers.faceOrder!.at(-1)===leftParent?1:-1;
  assert.equal(order(left,right,frontL,frontR),expected);
  assert.equal(order(right,left,frontR,frontL),-expected);
  assert.equal(order(left,right,!frontL,!frontR),-expected);
  assert.equal(order(left,bottomLeft,frontL,frontL),0);
  const legacy=structuredClone(pose);delete legacy.result.layers.faceOrders;
  assert.equal(seamCoplanarOrder(graph,legacy)(left,right,!frontL,!frontR),-expected);
});

test('新面同时跨过两个旧材料面时不给它套用任一旧面的画序',()=>{
  const pose=foldedSheet(),doc=blankDoc('换向分割',100,100);
  doc.segments.push(line([0,50],[100,50],'F',0));
  const graph=buildFold(doc).graph;
  assert.equal(graph.faces_vertices!.length,2);
  assert.equal(seamCoplanarOrder(graph,pose)(0,1,true,false),0);
});
