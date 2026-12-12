import assert from 'node:assert/strict';
import test from 'node:test';
import {createLocalCP,applyLocalCP} from '../../src/app/localCP';
import {blankDoc,line} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import type {Point} from '../../src/core/types';

const ring=(vertices:Point[])=>vertices.map((p,i)=>line(p,vertices[(i+1)%vertices.length],'B'));
function sheetWithRemoteBranch(){
 const doc=blankDoc('多张纸图',100,100);
 doc.segments.push(line([0,50],[100,50],'V'));
 doc.segments.push(...ring([[200,0],[250,0],[300,0],[300,100],[200,100]]),line([250,0],[250,50],'B'));
 return doc;
}

test('a remote branched boundary leaves the selected sheet foldable and is preserved on apply',()=>{
 const doc=sheetWithRemoteBranch(),snapshot=structuredClone(doc);
 const selection=createLocalCP(doc,[20,20],[80,80]);
 assert.deepEqual(selection.doc.paper,{width:60,height:60});
 const folded=computeFlatFold(selection.doc);
 assert.equal(folded.geometry.faces.length,2);
 const edited=structuredClone(selection.doc);
 edited.segments=edited.segments.filter(s=>s.assignment!=='V');
 const updated=applyLocalCP(doc,selection,edited);
 assert.deepEqual(updated.segments.filter(s=>s.assignment==='B'),snapshot.segments.filter(s=>s.assignment==='B'));
 assert.deepEqual(doc,snapshot);
 // Even a frame inside the faulty sheet (not touching its edges) must consider its contour.
 assert.throws(()=>createLocalCP(doc,[210,20],[225,45]),/闭合|分叉/);
 assert.throws(()=>createLocalCP(doc,[-1,-1],[305,105]),/闭合|分叉/);
});

test('a frame enclosed by a hole sees both surrounding contours even with another faulty drawing nearby',()=>{
 const doc=sheetWithRemoteBranch();
 doc.segments.push(...ring([[25,25],[75,25],[75,75],[25,75]]));
 assert.throws(()=>createLocalCP(doc,[40,40],[60,60]),/没有纸面/);
 const acrossHole=createLocalCP(doc,[10,10],[90,90]);
 assert.ok(acrossHole.doc.segments.some(s=>s.assignment==='B'&&s.a[1]===25&&s.b[1]===25));
 assert.equal(acrossHole.doc.segments.filter(s=>s.assignment==='V').length,2);
});
