import test from 'node:test';
import assert from 'node:assert/strict';
import {applyLocalCP,createLocalCP,localCPHasChanges} from '../../src/app/localCP';
import {blankDoc,line} from '../../src/app/state';
import type {Doc,Point} from '../../src/core/types';
import {paperPath} from '../../src/app/paper';
import {splitEditableSegments} from '../../src/app/planarize';
import {prepareEditorCommit} from '../../src/app/editorCommit';
import {upgradeProject} from '../../src/core/project';
import {computeFlatFold} from '../../src/core/flatFold';

const square=()=>blankDoc('原稿',100,100);
const box=(doc:Doc)=>createLocalCP(doc,[75,75],[25,25]);
test('local return tracks editable folds and annotations against the open snapshot',()=>{
 const source=square();
 source.segments.push(line([0,50],[100,50],'V',90));
 source.objects=[{kind:'text',id:'label',text:'谷折',position:[50,50],fontSize:4,color:'#444444'}];
 const base=box(source).doc,edited=structuredClone(base);
 edited.name='浏览中的副本';
 edited.segments.reverse();
 assert.equal(localCPHasChanges(base,edited),false);
 const fold=edited.segments.find(s=>s.assignment==='V')!;
 fold.angle=45;
 assert.equal(localCPHasChanges(base,edited),true);
 fold.angle=90;
 assert.equal(localCPHasChanges(base,edited),false);
 const note=edited.objects![0];
 assert(note.kind==='text');note.text='预折';
 assert.equal(localCPHasChanges(base,edited),true);
 note.text='谷折';
 assert.equal(localCPHasChanges(base,edited),false);
 edited.segments=edited.segments.filter(s=>s!==fold);
 assert.equal(localCPHasChanges(base,edited),true);
 edited.segments.push(fold);
 assert.equal(localCPHasChanges(base,edited),false);
 edited.segments.push(line([30,35],[65,35],'A'));
 assert.equal(localCPHasChanges(base,edited),true);
});
test('a local CP clips crossings and returns the exact source when unchanged',()=>{
 const d=square(),crease=line([0,50],[100,50],'V',90);d.segments.push(crease);
 const s=box(d);
 assert.deepEqual(s.doc.paper,{width:50,height:50});
 assert(s.doc.segments.filter(o=>o.assignment==='B').length===6&&paperPath(s.doc));
 assert.deepEqual(s.doc.segments.at(-1),{...crease,a:[25,50],b:[75,50]});
 assert.equal(applyLocalCP(d,s,splitEditableSegments(upgradeProject(s.doc))),d);
 const local=structuredClone(s.doc);local.segments.at(-1)!.angle=22;
 const updated=applyLocalCP(d,s,local),parts=updated.segments.filter(o=>o.assignment==='V');
 assert.deepEqual(parts.map(l=>[l.a,l.b,l.angle]),[[[0,50],[25,50],90],[[75,50],[100,50],90],[[25,50],[75,50],22]]);
 assert.equal(parts[2].id,crease.id);
 assert.deepEqual(updated.segments.filter(s=>s.assignment==='B'),d.segments.slice(0,4));
 assert.equal(d.segments.at(-1),crease);
});
test('reassigning a clipped crease restores the frame cut on its source without moving a hand-edited tip',()=>{
 const source=square(),fold=line([4,10+2**-42],[94,40],'V'),guide=line([1,10],[2,10],'F');
 source.segments.push(fold,guide);
 const crop=createLocalCP(source,[0,10],[64,60]),edited=structuredClone(crop.doc);
 const local=edited.segments.find(s=>s.id===fold.id)!;
 assert.deepEqual(local.b,[64,30]);local.assignment='M';local.angle=-180;
 const join:Point=[64,fold.a[1]+(fold.b[1]-fold.a[1])*((64-fold.a[0])/(fold.b[0]-fold.a[0]))];
 const result=applyLocalCP(source,crop,edited),changed=result.segments.find(s=>s.id===fold.id)!,outside=result.segments.find(s=>s.id.startsWith(fold.id+':outside'))!;
 assert.deepEqual([changed.a,changed.b,outside.a,outside.b],[fold.a,join,join,fold.b]);
 assert.equal(result.segments.find(s=>s.id===guide.id),guide);
 local.b=[60,31];
 const moved=applyLocalCP(source,crop,edited);
 assert.deepEqual(moved.segments.find(s=>s.id===fold.id)!.b,local.b);
 assert.deepEqual(moved.segments.find(s=>s.id.startsWith(fold.id+':outside'))!.a,join);
});
test('deleting a crossing piece preserves its two outside fragments and untouched IDs',()=>{
 const d=square(),a=line([0,0],[100,100],'M'),b=line([0,30],[100,70],'A');d.segments.push(a,b);
 const s=box(d),local=structuredClone(s.doc);local.segments=local.segments.filter(e=>e.assignment!=='M');
 const next=applyLocalCP(d,s,local);
 assert.equal(next.segments.find(e=>e.id===b.id),b);
 assert.deepEqual(next.segments.filter(e=>e.assignment==='M').map(e=>[e.a,e.b]),[[[0,0],[25,25]],[[75,75],[100,100]]]);
});
test('a near-parallel crop frame cannot bend a material crease or its real junction when both editors commit',()=>{
 for(const sign of [1,-1])for(const transpose of [false,true]){
  const point=(x:number,y:number):Point=>transpose?[y,50+sign*(x-50)]:[50+sign*(x-50),y];
  const source=square(),fold=line(point(50,0),point(50,100),'V'),diagonal=line(point(45,20),point(51,55),'F');
  source.segments.push(fold,diagonal);
  const parent=prepareEditorCommit(square(),source).doc,original=parent.segments.find(s=>s.id===fold.id)!;
  const crop=createLocalCP(parent,point(49.9999997,10),point(60,90));
  const opened=splitEditableSegments(upgradeProject(JSON.parse(JSON.stringify(crop.doc))));
  const nested=createLocalCP(opened,[0,0],[100,100]).doc;
  assert(nested.segments.some(s=>s.localCPFrame));
  assert.deepEqual(nested.segments.filter(s=>s.assignment==='V'),opened.segments.filter(s=>s.assignment==='V'));
  const edit=structuredClone(opened),piece=edit.segments.find(s=>s.id===fold.id)!;
  piece.assignment='M';piece.angle=-33;
  const applied=applyLocalCP(parent,crop,prepareEditorCommit(opened,edit).doc);
  const committed=prepareEditorCommit(parent,applied).doc;
  const changed=committed.segments.filter(s=>s.assignment==='M');
  assert.deepEqual(changed.map(s=>[s.a,s.b,s.angle]),[[point(50,10),original.b,-33]]);
  assert.deepEqual(committed.segments.filter(s=>s.assignment==='V').map(s=>[s.a,s.b]),[
   [point(50,0),point(50,10)],[original.b,point(50,100)]
  ]);
  assert.deepEqual(committed.segments.filter(s=>s.assignment==='F'||s.assignment==='B'),parent.segments.filter(s=>s.assignment==='F'||s.assignment==='B'));
  piece.b=point(54,40);
  const moved=prepareEditorCommit(parent,applyLocalCP(parent,crop,prepareEditorCommit(opened,edit).doc)).doc;
  assert.deepEqual(moved.segments.find(s=>s.id===fold.id)!.b,piece.b);
 }
});
test('a partial triangle keeps the true diagonal edge; an outside or tangent box contains no paper',()=>{
 const ring:Point[]=[[0,0],[100,0],[0,100]];
 const d=square();d.segments=ring.map((p,i)=>line(p,ring[(i+1)%3],'B'));
 const s=createLocalCP(d,[25,-50],[125,120]);assert.deepEqual(s.doc.paper,{width:75,height:75});
 assert.equal(s.doc.segments.length,3);assert(paperPath(s.doc));
 assert(s.doc.segments.some(e=>e.a[0]===100&&e.a[1]===0&&e.b[0]===25&&e.b[1]===75));
 assert.throws(()=>createLocalCP(d,[100,0],[170,60]),/没有纸面/);
 assert.throws(()=>createLocalCP(d,[51,51],[95,95]),/没有纸面/);
});
test('frame coincident with outer contour remains a single closed border',()=>{
 const d=square();const s=createLocalCP(d,[0,0],[100,100]);
 assert.equal(s.doc.segments.length,4);assert(paperPath(s.doc));
 assert(s.doc.segments.every(edge=>!edge.localCPFrame));
 const partial=createLocalCP(d,[0,25],[50,75]);
 assert(partial.doc.segments.every(edge=>!!edge.localCPFrame===(edge.a[0]!==0||edge.b[0]!==0)));
 assert.throws(()=>createLocalCP(d,[0,-50],[100,0]),/没有纸面/);
});
test('holes and disconnected pieces survive clipping and local flat-fold shape rendering',()=>{
 const d=square(),hole:Point[]=[[40,40],[60,40],[60,60],[40,60]];
 hole.forEach((p,i)=>d.segments.push(line(p,hole[(i+1)%4],'B')));
 assert.throws(()=>createLocalCP(d,[43,43],[55,55]),/没有纸面/);
 const s=box(d);assert.equal(s.doc.segments.length,8);assert.equal(paperPath(s.doc).match(/Z/g)?.length,2);
 const strip=createLocalCP(d,[45,30],[55,70]);assert.equal(paperPath(strip.doc).match(/Z/g)?.length,2);
});
test('artificial boundaries can be subdivided; a destroyed outline fails before commit',()=>{
 const d=square(),s=box(d),copy=structuredClone(s.doc),border=copy.segments.pop()!;
 assert.throws(()=>applyLocalCP(d,s,copy),/边界/);
 const mid:Point=[(border.a[0]+border.b[0])/2,(border.a[1]+border.b[1])/2];
 copy.segments.push(line(border.a,mid,'B'),line(mid,border.b,'B'));
 assert.equal(applyLocalCP(d,s,copy),d);
 copy.segments.push(line([20,20],[50,40],'M'));assert.throws(()=>applyLocalCP(d,s,copy),/超出/);
});
test('annotations keep identity, circle and text; crossing marks split without modifying outside',()=>{
 const d=square();d.objects=[{id:'m',kind:'mark',a:[0,50],b:[100,50],color:'#112233'},
  {id:'c',kind:'circle',center:[45,45],radius:5,color:'#112233'},
  {id:'t',kind:'text',position:[50,55],text:'初稿',fontSize:5,color:'#112233'},
  {id:'out',kind:'text',position:[0,0],text:'外面',fontSize:5,color:'#112233'}];
 const s=box(d),edited=structuredClone(s.doc);assert.equal(edited.objects?.length,3);
 edited.objects=edited.objects!.filter(o=>o.kind!=='mark');
 const t=edited.objects!.find(o=>o.kind==='text')!;t.text='改动';
 const result=applyLocalCP(d,s,edited);
 assert.deepEqual(result.objects?.filter(o=>o.kind==='mark').map(o=>[o.a,o.b]),[[[0,50],[25,50]],[[75,50],[100,50]]]);
 assert.equal(result.objects?.find(o=>o.id==='c'),d.objects[1]);
 assert.equal(result.objects?.find(o=>o.id==='out'),d.objects[3]);
 assert.equal(result.objects?.find(o=>o.kind==='text'&&o.id==='t')?.text,'改动');
 d.objects.push({kind:'circle',id:'cross',center:[25,25],radius:20,color:'#112233'});
 assert.throws(()=>box(d),/截断了辅助圆/);
});
test('exterior IDs are reserved when pasted from another document',()=>{
 const d=square(),outside=line([0,0],[10,10],'A');d.segments.push(outside);const s=box(d),local=structuredClone(s.doc);
 local.segments.push({...line([30,40],[58,60],'A'),id:outside.id});
 const y=applyLocalCP(d,s,local);assert.equal(y.segments.length,d.segments.length+1);
 assert.equal(y.segments.find(l=>l.id===outside.id),outside);
});
test('an implicit rectangular paper still bounds the crop',()=>{
 const d=square();d.segments=[];
 assert.throws(()=>createLocalCP(d,[130,30],[170,50]),/没有纸面/);
 const s=createLocalCP(d,[-40,-40],[40,30]);assert.deepEqual(s.doc.paper,{width:40,height:30});
 assert.equal(applyLocalCP(d,s,s.doc),d);
});
test('a crease crossing a hole retains all portions outside the actual selected paper',()=>{
 const d=square(),hole:Point[]=[[40,40],[60,40],[60,60],[40,60]];
 hole.forEach((p,i)=>d.segments.push(line(p,hole[(i+1)%4],'B')));
 const fold=line([0,50],[100,50],'M');d.segments.push(fold);
 const s=box(d);
 assert.equal(applyLocalCP(d,s,splitEditableSegments(upgradeProject(s.doc))),d);
 const edit=structuredClone(s.doc);
 assert.deepEqual(edit.segments.filter(s=>s.assignment==='M').map(s=>[s.a[0],s.b[0]]),[[25,40],[60,75]]);
 edit.segments=edit.segments.filter(o=>o.assignment!=='M');
 const result=applyLocalCP(d,s,edit);
 assert.deepEqual(result.segments.filter(s=>s.assignment==='M').map(s=>[s.a[0],s.b[0]]),[[0,25],[40,60],[75,100]]);
 edit.segments.push(line([30,55],[70,55],'M'));assert.throws(()=>applyLocalCP(d,s,edit),/超出/);
 edit.segments.pop();edit.objects!.push({id:'text',kind:'text',position:[50,50],text:'孔内',fontSize:4,color:'#ff2222'});
 assert.throws(()=>applyLocalCP(d,s,edit),/超出/);
});
test('sloping paper boundaries still compare equal when the editor subdivides them at a new endpoint',()=>{
 const d=square(),p:Point[]=[[.12,.14],[100.84,.16],[60.39,100.17]];
 d.segments=p.map((a,i)=>line(a,p[(i+1)%3],'B'));
 const s=createLocalCP(d,[0,0],[150,150]),e=structuredClone(s.doc);
 const t=.375,tip:Point=[p[0][0]+t*(p[1][0]-p[0][0]),p[0][1]+t*(p[1][1]-p[0][1])];
 e.segments.push(line(tip,[50,30],'M',-40));
 const changed=applyLocalCP(d,s,splitEditableSegments(e));
 assert.deepEqual(changed.segments.slice(0,3),d.segments);
 assert.equal(changed.segments.length,4);
});
test('selection refuses unrepresentable indexed papers and distinguishes entirely enclosed circles from crossing circles',()=>{
 const d=square();d.metadata={materialCurveModel:{}};
 assert.throws(()=>box(d),/材料拓扑|参数构造/);delete d.metadata;
 const c={id:'outer',kind:'circle' as const,center:[50,50] as Point,radius:47,color:'#112233'};d.objects=[c];
 assert.equal(box(d).doc.objects!.length,0);
 c.radius=25;assert.equal(box(d).doc.objects!.length,1);
 c.radius=28;assert.throws(()=>box(d),/截断了辅助圆/);
});

test('an imported split paper side differing by roundoff allows local edits without rewriting the source boundary',()=>{
 const d=square(),delta=2.842170943040401e-14;
 const p:Point[]=[[-200,-200],[-delta,-200],[200,-200],[200,200],[-200,200]];
 d.segments=p.map((a,i)=>line(a,p[(i+1)%p.length],'B'));
 d.segments[1].a=[delta,-200];
 const original=structuredClone(d.segments);
 d.segments.push(line([-200,10],[200,10],'V',120));
 for(const corner of [[-80,-82],[-240,-250]] as Point[]){
  const crop=createLocalCP(d,corner,[90,120]),opened=splitEditableSegments(upgradeProject(crop.doc));
  assert.equal(applyLocalCP(d,crop,opened),d);
  const removed={...opened,segments:opened.segments.filter(s=>s.assignment!=='V')};
  const applied=applyLocalCP(d,crop,removed);
  assert.deepEqual(applied.segments.filter(s=>s.assignment==='B'),original);
  assert.deepEqual(applied.segments.filter(s=>s.assignment==='V').at(-1)?.b,[200,10]);
 }
 d.segments[1].a=[.01,-200];
 assert.throws(()=>box(d),/纸形边界/);
});

test('a small paper far from the origin derives its size from the calibrated clipping copy',()=>{
 const d=square(),x=800000,y=500000;
 const ring:Point[]=[[x,y],[x+1,y],[x+1,y+1],[x,y+1]];
 d.segments=ring.map((a,i)=>line(a,ring[(i+1)%ring.length],'B'));
 d.segments.at(-1)!.b=[x-2**-33,y];
 const s=createLocalCP(d,[x-1,y-1],[x+2,y+2]);
 assert.deepEqual(s.doc.paper,{width:1,height:1});
 assert.equal(applyLocalCP(d,s,s.doc),d);
 assert.equal(d.segments.at(-1)!.b[0],x-2**-33);
});

test('frame against a nearly coincident imported paper edge still closes at the corner',()=>{
 const right=199.99999999999997;
 const ring:Point[]=[[100,-200],[right,-200],[right,-150.0000000000001],[199.99999999999994,-75],[100,-75]];
 const d=square();d.segments=ring.map((a,i)=>line(a,ring[(i+1)%ring.length],'B'));
 const outside=line([102,-154],[198,-154],'V',120);d.segments.push(outside);
 const s=createLocalCP(d,[125,-158.33333333333337],[right,-150]);
 assert.deepEqual(s.doc.paper,{width:right-125,height:158.33333333333337-150});
 const edit=structuredClone(s.doc),fold=edit.segments.find(s=>s.assignment==='V')!;
 assert.deepEqual(fold.a,[125,-154]);fold.angle=25;
 const next=applyLocalCP(d,s,edit);
 assert.equal(next.segments.find(s=>s.id===outside.id)?.angle,25);
 assert.deepEqual(next.segments.filter(s=>s.assignment==='B'),d.segments.slice(0,5));
});

test('a clipped intersection rounding to the original endpoint stays exactly on the frame',()=>{
 const d=square(),ring:Point[]=[[-150,-150],[150,-150],[150,150],[-150,150]];
 const crease=line([16.666666666666657,-25.00000000000003],[25,-8.333333333333343],'V',120);
 d.segments=[...ring.map((a,i)=>line(a,ring[(i+1)%4],'B')),crease];
 const frameY=-8.333333333333345;
 const s=createLocalCP(d,[-12.49999999999997,-75],[108.33333333333333,frameY]);
 const inner=s.doc.segments.find(o=>o.id===crease.id)!;
 assert.equal(inner.b[1],frameY);
 assert.deepEqual(inner.a,crease.a);
 assert.equal(applyLocalCP(d,s,s.doc),d);
});

test('adjusting the angle of a tiny clipped tip keeps its existing geometry',()=>{
 const d=square(),ring:Point[]=[[-200,-200],[200,-200],[200,200],[-200,200]];
 const crease=line([-150,91.66666666666666],[-158.33333333333334,83.33333333333329],'V',180);
 d.segments=[...ring.map((a,i)=>line(a,ring[(i+1)%4],'B')),crease];
 const s=createLocalCP(d,[-195.83333333333331,-58.333333333333435],[-8.333333333333343,83.33333333333333]);
 const edited=structuredClone(s.doc),tip=edited.segments.find(o=>o.id===crease.id)!;
 tip.angle=30;
 const applied=applyLocalCP(d,s,edited);
 assert.deepEqual(applied.segments.find(o=>o.id===tip.id),tip);
 assert.deepEqual(applied.segments.find(o=>o.angle===180)?.a,crease.a);
});

test('a fold passing through an imported reentrant paper corner keeps the full fold and folds locally',()=>{
 const ring:Point[]=[[0,0],[10,0],[10,10],[5,10],[5,8],[7,7],[4,4],[4,10],[0,10]];
 const d=blankDoc('凹口',10,10),join:Point=[4-2**-49,4+2**-48],fold=line(join,[10,4],'V');
 d.segments=[...ring.map((p,i)=>line(p,ring[(i+1)%ring.length],'B')),line([0,4],join,'V'),fold];
 const s=createLocalCP(d,[1,2],[9,11]),local=s.doc.segments.filter(e=>s.sourceIds.get(e.id)===fold.id);
 assert.equal(local.length,1);
 assert(Math.abs(local[0].a[0]-4)<1e-13&&local[0].b[0]===9);
 const result=computeFlatFold(s.doc);
 assert.equal(result.geometry.status,'ready');assert.equal(result.layers.status,'solved');
 assert.equal(applyLocalCP(d,s,s.doc),d);
 const edited=structuredClone(s.doc);edited.segments.find(e=>e.id===local[0].id)!.angle=45;
 const updated=applyLocalCP(d,s,edited);
 const cut:Point=[9,join[1]+(fold.b[1]-join[1])*((9-join[0])/(fold.b[0]-join[0]))];
 assert.deepEqual(updated.segments.filter(e=>e.id.startsWith(fold.id+':outside')).map(e=>[e.a,e.b]),[[cut,fold.b]]);
 assert.deepEqual([updated.segments.find(e=>e.id===fold.id)!.a,updated.segments.find(e=>e.id===fold.id)!.b],[join,cut]);
 assert.deepEqual(updated.segments.filter(e=>e.assignment==='B'),d.segments.filter(e=>e.assignment==='B'));
});

test('a frame a few ulps from an existing fold clips at the supported junctions without removing separate short folds',()=>{
 const d=blankDoc('接点',10,10);
 const tip=line([2,5],[5,5],'M'),vertical=line([5,0],[5,10],'V'),inside=line([5,5],[10,5],'M');
 d.segments.push(tip,vertical,inside);
 const x=5-2**-48;
 const crop=createLocalCP(d,[x,1],[9,9]);
 assert.deepEqual(crop.doc.segments.filter(e=>e.assignment!=='B').map(e=>e.id),[inside.id]);
 const result=computeFlatFold(crop.doc);
 assert.equal(result.geometry.status,'ready');assert.equal(result.layers.status,'solved');
 const bad=line([6,6],[6+2**-49,6],'M');d.segments.push(bad);
 const withBad=createLocalCP(d,[x,1],[9,9]);
 assert(withBad.doc.segments.some(e=>e.id===bad.id));
 assert.equal(computeFlatFold(withBad.doc).geometry.status,'invalid');
});

test('a fold between two distinct, very close frame sides remains inside the crop',()=>{
 const d=blankDoc('窄框',10,10),crease=line([5,0],[5,10],'V');
 d.segments.push(crease);
 const crop=createLocalCP(d,[5-2**-50,2],[5+2**-50,8]),fold=crop.doc.segments.find(s=>s.id===crease.id);
 assert.deepEqual([fold?.a,fold?.b],[[5,2],[5,8]]);
 assert.equal(crop.doc.paper.width,2**-49);
});
