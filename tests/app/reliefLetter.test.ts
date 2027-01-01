import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateReliefLetter,letterSVG} from '../../src/app/reliefLetter';
import {newLetterDesign} from '../../src/app/reliefLetterDesign';
import {reliefFoldFile,reliefOBJ} from '../../src/app/reliefExport';
import {newRelief} from '../../src/app/reliefDesign';
import {reconstruct} from '../../src/app/reliefVerification';
import {verifyLetterSurface} from '../../src/app/reliefLetterSurface';
import {importDocument} from '../../src/core/formats';

const close=(a:number,b:number,t=1e-6)=>assert(Math.abs(a-b)<t,`${a} vs ${b}`);
const base={...newLetterDesign(newRelief()),paperWidth:286};

for(const rise of ['low','high'] as const)test('爱 · '+rise+' 的首撇、中撇与交叉笔画从单张 CP 读回',()=>{
  const spec={...base,rise},r=generateReliefLetter(spec);
  assert(r.walls>=50);
  assert.equal(r.doc.segments.length,r.verified.graph.edges_vertices.length);
  assert.equal(r.verified.faces.length+r.verified.vertices.length-r.doc.segments.length,1);
  assert(r.verified.maxError<1e-7);
  assert(r.peak>=r.layers.roofPeak&&r.layers.roofPeak>0);
  if(r.peak>20)assert(r.layers.area21Plus>0&&r.layers.hotSpot);
  const {outline,wall}=r;
  const p=outline.flat(),atTop=Math.min(...p.map(v=>v[1]));
  const top=outline.find(poly=>poly.some(v=>v[1]===atTop))!;
  // The long first stroke has no staircase, from upper right to lower left.
  assert.equal(top.length,4);
  const run=top[1][0]-top[0][0],drop=top[0][1]-top[1][1];
  assert(run>100&&drop>10);close(run/drop,9);
  const mid=outline.find(q=>q.length===4&&q[2][0]<q[1][0]&&q[0][1]===q[1][1]);
  assert(mid);assert(mid[0][0]>mid[3][0]&&mid[0][1]<mid[3][1]);
  // The slanted flank starts along the same horizontal edge as the bar.
  const long=outline.find(q=>Math.abs(q[1][0]-q[0][0])>110&&Math.abs(q[1][0]-q[0][0])<120)!;
  close(mid[2][1],long[0][1]);
  const descending=outline.filter(q=>q.length===5);
  assert.equal(descending.length,2);
  close(descending[0][0][1],long[2][1]);
  const hook=outline.find(q=>q.length===4&&q[1][0]-q[0][0]>45&&q[1][0]-q[0][0]<49)!;
  close(descending[1][0][1],hook[2][1]);
  for(const fragment of descending){
    assert(fragment[1][0]-fragment[0][0]>2);
    assert(fragment[3][1]-fragment[2][1]>35);
    close(fragment[3][1]-fragment[2][1],fragment[2][0]-fragment[3][0]);
  }
  const text=reliefFoldFile(r.doc,r.verified.graph);
  const restored=importDocument(text,'fold').doc;
  const g=reconstruct(restored);
  assert.equal(g.faces.length,r.verified.faces.length);assert(g.maxError<1e-7);
  const height=r.verified.vertices.map(p=>p[2]);
  close(Math.min(...height),0);close(Math.max(...height),wall);
  assert(verifyLetterSurface(r.verified.vertices,r.verified.faces,outline,r.footprint,wall).walls>0);
  assert.throws(()=>verifyLetterSurface(r.verified.vertices,r.verified.faces,outline.slice(1),r.footprint,wall),/顶面/);
  assert.equal(reliefOBJ(r.verified).match(/^f /gm)?.length,g.faces.length);
  assert.equal(letterSVG(r,spec,'print').match(/<line /g)?.length,r.doc.segments.length);
  assert.equal(letterSVG(r,spec,'print').match(/<polygon /g)?.length,r.roof.length);
  assert.match(letterSVG(r,spec,'view'),/<polygon /);
  assert(!letterSVG(r,spec,'simulator').includes('<polygon '));
});

test('爱 · 调整原纸尺寸后折角不变，厚区面积和笔画尺寸随之缩放',()=>{
  const a=generateReliefLetter(base),b=generateReliefLetter({...base,paperWidth:429});
  close(b.doc.paper.width,429);
  close(b.doc.paper.height,a.doc.paper.height*1.5);
  close(b.wall,a.wall*1.5);close(b.roofArea,a.roofArea*2.25);
  assert.deepEqual(a.verified.graph.edges_foldAngle,b.verified.graph.edges_foldAngle);
  assert.equal(a.layers.peak,b.layers.peak);
  close(a.layers.area21Plus*2.25,b.layers.area21Plus);
  const pose=reconstruct(b.doc);assert(pose.maxError<1e-6);
  assert.equal(pose.faces.length,b.verified.faces.length);
  assert.throws(()=>generateReliefLetter({...base,paperWidth:NaN}),/纸宽/);
});
