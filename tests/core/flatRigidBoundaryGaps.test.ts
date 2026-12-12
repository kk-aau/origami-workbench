import assert from 'node:assert/strict';
import test from 'node:test';
import {acceptsRigidBoundaryGaps} from '../../src/core/flatRigidBoundaryGaps';
import {buildFold} from '../../src/core/geometry';
import {blankDoc,line} from '../../src/app/state';
import type {Point} from '../../src/core/types';

function offCentreSheet(gap:number) {
  const doc=blankDoc('共享折痕外沿',100,100);
  const end:Point[]=[[0,50],[50+8e-8,0],[100,50],[50,100]];
  end.forEach((p,i)=>doc.segments.push(line([50,50],p,i===2?'M':'V')));
  const graph=buildFold(doc).graph;
  for(const p of graph.vertices_coords)if(p[0]===100)p[0]+=gap;
  const a=graph.vertices_coords.findIndex(([x,y])=>x===0&&y===100);
  const b=graph.vertices_coords.findIndex(([x,y])=>x>=100&&y===100);
  assert.ok(a!==-1&&b!==-1);
  return {graph,a,b};
}

test('a remote noisy crease cannot close a paper-edge gap directly measured across one hinge',()=>{
  const gap=1e-7,{graph,a,b}=offCentreSheet(gap);
  const placed=structuredClone(graph.vertices_coords);
  placed[b]=[-gap,100];
  assert.equal(acceptsRigidBoundaryGaps(graph,placed,1e-6),true);
  placed[b]=placed[a];
  assert.equal(acceptsRigidBoundaryGaps(graph,placed,1e-6),false);
});

test('a directly measured paper-edge contact survives rotations and reflections',()=>{
  const {graph,a,b}=offCentreSheet(0);
  const transform=([x,y]:Point):Point=>[30+x*Math.cos(.5)+y*Math.sin(.5),15+x*Math.sin(.5)-y*Math.cos(.5)];
  graph.vertices_coords=graph.vertices_coords.map(transform);
  const placed=structuredClone(graph.vertices_coords);
  placed[b]=placed[a];
  assert.equal(acceptsRigidBoundaryGaps(graph,placed,1e-6),true);
});

test('straight boundary subdivisions do not establish a gap between paper corners',()=>{
  const doc=blankDoc('直纸边分段',100,100);
  const rim:Point[]=[[0,0],[100,0],[100,100],[80,100],[20,100],[0,100]];
  doc.segments=rim.map((p,i)=>line(p,rim[(i+1)%rim.length],'B'));
  doc.segments.push(line([50+8e-8,0],[50,100],'V'));
  const graph=buildFold(doc).graph,points=graph.vertices_coords;
  const a=points.findIndex(([x,y])=>x===20&&y===100),b=points.findIndex(([x,y])=>x===80&&y===100);
  assert.ok(a>=0&&b>=0);
  const placed=structuredClone(points);
  placed[b]=placed[a];
  assert.equal(acceptsRigidBoundaryGaps(graph,placed,1e-6),true);
});
