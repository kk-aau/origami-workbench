import test from 'node:test';
import assert from 'node:assert/strict';
import {activateLayoutDocument,arrangeDocumentWindow,createDocumentWindowLayout,documentGroups,documentViewBounds,layoutDocumentIds,moveLayoutDocument,reconcileDocumentWindowLayout,setDocumentSplitRatio,splitLayoutDocument,tabInsertionIndex,type DocumentWindowLayout} from '../../src/app/documentWindowLayout';
const factory=()=>{let n=0;return()=>`layout-${++n}`;};
test('captured pointer coordinates reorder scrolled tabs and tear off onto a native editor or the desktop',()=>{
 const strip={left:4,right:500,top:46,bottom:74},tabs=[{left:-90,right:34},{left:36,right:160},{left:162,right:286}];
 assert.equal(tabInsertionIndex(4,46,strip,tabs),1);
 assert.equal(tabInsertionIndex(150,73.5,strip,tabs),2);
 assert.equal(tabInsertionIndex(475,60,strip,tabs),3);
 for(const [x,y] of [[160,74],[160,250],[160,40],[-100,55],[680,55]])assert.equal(tabInsertionIndex(x,y,strip,tabs),null);
});
test('native document bounds follow the visible slot during resizing',()=>{
 const viewport={width:800,height:600};
 assert.deepEqual(documentViewBounds('doc',{left:0,top:74,right:800,bottom:578},viewport),{id:'doc',x:0,y:74,width:800,height:504,visible:true});
 assert.deepEqual(documentViewBounds('doc',{left:-.5,top:74.25,right:801.5,bottom:650},viewport),{id:'doc',x:0,y:74.25,width:800,height:525.75,visible:true});
 for(const slot of [undefined,{left:900,top:0,right:950,bottom:50},{left:0,top:599.75,right:800,bottom:610}]){
  assert.deepEqual(documentViewBounds('doc',slot,viewport),{id:'doc',x:0,y:0,width:0,height:0,visible:false});
 }
});
function intact(layout:DocumentWindowLayout,expected:string[]){assert.deepEqual([...layoutDocumentIds(layout)].sort(),[...expected].sort());assert.equal(new Set(layoutDocumentIds(layout)).size,expected.length);for(const g of documentGroups(layout.root))assert(g.selectedId===null&&!g.documentIds.length||g.selectedId&&g.documentIds.includes(g.selectedId));}
test('registry metadata refresh retains exact layout identity; new and closed ownership reconcile without loss',()=>{const initial=createDocumentWindowLayout(['a','b'],'b');assert.equal(reconcileDocumentWindowLayout(initial,['a','b'],'b'),initial);const add=reconcileDocumentWindowLayout(initial,['a','b','c'],'c');intact(add,['a','b','c']);assert.equal(add.activeId,'c');const remove=reconcileDocumentWindowLayout(add,['a','b']);intact(remove,['a','b']);assert.equal(remove.activeId,'a');assert.deepEqual(initial.root.kind==='group'&&initial.root.documentIds,['a','b']);});
test('tab reorder preserves pre-removal slot semantics and never duplicates a document',()=>{const layout=createDocumentWindowLayout(['a','b','c'],'a');const beforeSelf=moveLayoutDocument(layout,'a','group-main',0);assert.equal(beforeSelf,layout);const after=moveLayoutDocument(layout,'a','group-main',3);assert.deepEqual(layoutDocumentIds(after),['b','c','a']);assert.equal(after.activeId,'a');intact(after,['a','b','c']);assert.equal(moveLayoutDocument(after,'missing','group-main'),after);});
test('all four split directions retain every document and choose the new active pane',()=>{for(const edge of ['left','right','top','bottom'] as const){const initial=createDocumentWindowLayout(['a','b','c'],'b');const split=splitLayoutDocument(initial,'b','group-main',edge,factory());intact(split,['a','b','c']);assert.equal(split.root.kind,'split');if(split.root.kind!=='split')throw Error();assert.equal(split.root.axis,edge==='left'||edge==='right'?'horizontal':'vertical');assert.equal(split.activeId,'b');const first=documentGroups(split.root.first).flatMap(g=>g.documentIds);assert.equal(first.includes('b'),edge==='left'||edge==='top');}});
test('moving the last tab out of a group collapses that split and keeps target selection',()=>{const split=splitLayoutDocument(createDocumentWindowLayout(['a','b']),'b','group-main','right',factory());const target=documentGroups(split.root).find(g=>g.documentIds.includes('a'))!;const merged=moveLayoutDocument(split,'b',target.id);assert.equal(merged.root.kind,'group');intact(merged,['a','b']);assert.equal(merged.activeId,'b');const empty=reconcileDocumentWindowLayout(merged,[]);assert.equal(empty.root.kind,'group');assert.equal(empty.activeId,null);intact(empty,[]);});
test('activating a background tab selects its pane without changing other pane selections',()=>{const split=splitLayoutDocument(createDocumentWindowLayout(['a','b','c']),'c','group-main','right',factory());const active=activateLayoutDocument(split,'b');assert.equal(active.activeId,'b');assert.deepEqual(documentGroups(active.root).map(g=>g.selectedId),['b','c']);assert.equal(activateLayoutDocument(active,'unknown'),active);});
test('arrangement and resizing have no document quota and reject non-finite split ratios',()=>{const ids=Array.from({length:37},(_,i)=>'doc-'+i);for(const mode of ['tabs','horizontal','vertical','grid'] as const){const arranged=arrangeDocumentWindow(createDocumentWindowLayout(ids,ids[21]),mode,factory());intact(arranged,ids);assert.equal(arranged.activeId,ids[21]);if(arranged.root.kind==='split'){assert.equal(setDocumentSplitRatio(arranged,arranged.root.id,NaN),arranged);const resized=setDocumentSplitRatio(arranged,arranged.root.id,12);assert.equal(resized.root.kind==='split'&&resized.root.ratio,.9);intact(resized,ids);}}});
test('a lone document cannot be split into two copies and stale drop targets do not remove it',()=>{const one=createDocumentWindowLayout(['a']);assert.equal(splitLayoutDocument(one,'a','group-main','right',factory()),one);assert.equal(splitLayoutDocument(one,'a','stale','bottom',factory()),one);assert.equal(moveLayoutDocument(one,'a','stale'),one);});
test('a newly activated document joins the previously active group without replacing another group selection',()=>{
 const split=splitLayoutDocument(createDocumentWindowLayout(['a','b','c','d'],'c'),'d','group-main','right',factory());
 const groups=documentGroups(split.root),left=groups.find(group=>group.documentIds.includes('c'))!,right=groups.find(group=>group.documentIds.includes('d'))!;
 const next=reconcileDocumentWindowLayout(split,['a','b','c','d','new'],'new');
 assert.equal(documentGroups(next.root).find(group=>group.id===left.id)?.selectedId,'c');
 assert.deepEqual(documentGroups(next.root).find(group=>group.id===right.id)?.documentIds,['d','new']);
 assert.equal(next.activeId,'new');intact(next,['a','b','c','d','new']);
});
