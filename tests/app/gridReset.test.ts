import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc,line,historyReducer,type History} from '../../src/app/state';
import type {Point} from '../../src/core/types';
import {upgradeProject} from '../../src/core/project';
import {clearPaperGridReference,getGridReferenceBounds,resetPaperGridReference,paperOutline} from '../../src/app/paper';
import {createPaperShape,preparePaperShapeChange} from '../../src/app/paperShapes';
import {paperGridGeometry} from '../../src/app/gridGeometry';
import {creasePatternSVG} from '../../src/app/creasePatternSVG';
import {defaultCreaseDisplay} from '../../src/app/creaseDisplay';

function sheet(points:Point[]){
  return {...blankDoc(),metadata:{note:'keep'},segments:[
    ...points.map((p,i)=>line(p,points[(i+1)%points.length],'B')),
    line([-10000,9000],[9000,-9000],'A'),line([100,70],[130,100],'M'),
  ]};
}
const square=()=>sheet([[40,20],[220,20],[220,200],[40,200]]);
test('reset on an already aligned default sheet does not create an edit',()=>{
  const doc=blankDoc();
  assert.equal(resetPaperGridReference(doc),doc);
});
test('explicit reset fits the redrawn paper without changing the project geometry, undo and reload preserve the reference',()=>{
  const doc=square(),before=structuredClone(doc),next=resetPaperGridReference(doc);
  assert.deepEqual(doc,before);assert.deepEqual(clearPaperGridReference(next),before);
  assert.equal(next.segments,doc.segments);assert.equal(next.paper,doc.paper);
  assert.equal(resetPaperGridReference(next),next);
  const history:History=historyReducer({past:[],present:doc,future:[]},{type:'commit',doc:next});
  const undone=historyReducer(history,{type:'undo'});
  assert.deepEqual(getGridReferenceBounds(undone.present,'square'),{x:0,y:0,width:300,height:300});
  for(const stage of [next,historyReducer(undone,{type:'redo'}).present,upgradeProject(JSON.parse(JSON.stringify(next))),{...next,segments:[]}]){
    const bounds=getGridReferenceBounds(stage,'square');
    assert.deepEqual(bounds,{x:40,y:20,width:180,height:180});
    const grid=paperGridGeometry(bounds,54,{pattern:'square'});
    assert.deepEqual(grid.snap([220.01,199.99]),[220,200]);
    assert.match(creasePatternSVG(stage,defaultCreaseDisplay(),undefined,undefined,undefined,{pattern:'square',divisions:54,diagonal:true}),/patternTransform="translate\(40 20\)"/);
  }
  assert.equal(getGridReferenceBounds({...next,paper:{width:400,height:400}},'square').width,400);
  const changed=preparePaperShapeChange(next,createPaperShape('rectangle',[2,1])).doc;
  assert.equal(changed.metadata?.creaseGridReference,undefined);
  assert.equal(changed.metadata?.note,'keep');
});
test('open, crossing or multiple loops cannot reset the reference',()=>{
  const doc=square();
  for(const invalid of [{...doc,segments:doc.segments.slice(1)},sheet([[0,0],[80,80],[80,0],[0,80]]),
    {...doc,segments:[...doc.segments,...blankDoc().segments]}]){
    const before=structuredClone(invalid);
    assert.throws(()=>resetPaperGridReference(invalid),/闭合/);assert.deepEqual(invalid,before);
  }
});
test('a concave paper uses its actual bounding box',()=>{
  const doc=sheet([[10,40],[80,40],[80,90],[60,70],[10,90]]);
  for(const pattern of ['square','triangular'] as const){
    assert.deepEqual(getGridReferenceBounds(resetPaperGridReference(doc),pattern),{x:10,y:40,width:70,height:50});
  }
});
test('rotated rectangular paper uses its sides in either winding, including split edges',()=>{
  const points:Point[]=[[20,10],[60,40],[100,70],[70,110],[-10,50]];
  for(const ring of [points,[...points].reverse()]){
    const next=resetPaperGridReference(sheet(ring)),bounds=getGridReferenceBounds(next,'square');
    const grid=paperGridGeometry(bounds,54,{pattern:'square'});
    assert.ok(Math.abs(grid.stepX-100/54)<1e-10);
    assert.ok(Math.hypot(grid.origin[0]-20,grid.origin[1]-10)<1e-10);
    for(const [x,y] of ring){
      const [a,b]=grid.snap([x,y]);assert.ok(Math.hypot(x-a,y-b)<1e-9);
    }
  }
});
test('equilateral and regular hexagonal paper retain their own triangular lattice',()=>{
  for(const shape of [createPaperShape('triangle'),createPaperShape('regular',[1,1],6)]){
    const doc=preparePaperShapeChange(blankDoc(),shape).doc,next=resetPaperGridReference(doc);
    const lattice=(d:typeof doc)=>paperGridGeometry(getGridReferenceBounds(d,'triangular'),27,{pattern:'triangular'},paperOutline(d).ring);
    const a=lattice(doc),b=lattice(next);assert.deepEqual(a.origin,b.origin);assert.equal(a.rotation,b.rotation);assert.equal(a.stepX,b.stepX);
  }
});
