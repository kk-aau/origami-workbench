import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {createElement,useState} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {generateAngleNumber,generateNumberOrigami,generateNumberVariant} from '../../src/app/numberOrigami';
import {generateIntegralNumber} from '../../src/app/numberOrigamiIntegral';
import {hasSolidBackground,numberBackLabel,numberBackSurface} from '../../src/app/numberOrigamiBack';
import {numberMarkingGuide,numberSubdivisionGuides} from '../../src/app/numberOrigamiMarking';
import {numberOrigamiSheet} from '../../src/app/numberOrigamiSheet';
import {numberVariantOf,numberPositionSuffix} from '../../src/app/numberOrigamiVariants';
import {openNumberDesign} from '../../src/app/numberOrigamiWorkspace';
import {prepareNumberLoad,measureNumberLoad,assembleNumberLoad} from '../../src/app/numberOrigamiLoad';
import {importDocument,exportDocument} from '../../src/core/formats';
import {solveEditorFlatRequest} from '../../src/core/flatFold';
import {flatFoldPublication} from '../../src/app/flatFoldPublication';
import {planEditorContactGroups} from '../../src/app/editorContactGroups';
import {useNumberOrigamiTool} from '../../src/components/useNumberOrigamiTool';
import {FoldedSurface} from '../../src/components/NumberOrigamiViews';
import {replayNumberDesign} from '../../scripts/number-proof/replay';

const model=()=>generateNumberVariant('２０２７','2027-back',24);
const cp=(m:ReturnType<typeof model>)=>exportDocument(m.doc,'cp',{cpCoordinates:'original'}).text;

test('整片浅背稿的 300 个区域共用同一张 15 × 5 矩形底片，正读 2027，背面零字色',()=>{
  const current=model(),s=prepareNumberLoad(current);
  const m=measureNumberLoad(s);
  assert.equal(s.version,2);
  assert.deepEqual([m.peak,m.peakArea,m.maxInside,m.nest,m.closePairs],[12,3.5,2,2,0]);
  assert.equal(current.back?.inkArea,0);
  assert.equal(current.back?.area,75);
  assert.deepEqual(current.back?.panel,[4,10,19,15]);
  assert.ok(hasSolidBackground(current.back));
  assert.equal(s.orders.length,300);
  const base=s.orders[0].at(-1)!;
  assert.equal(s.front[base],1);
  assert.deepEqual(current.rows,['###.###.###.###','..#.#.#...#...#','###.#.#.###...#','#...#.#.#.....#','###.###.###...#']);
  let ink=0,total=0;
  for(const [i,pile]of s.orders.entries()){
    const {x,y,area}=s.regions[i];
    assert.equal(pile.at(-1),base);
    assert.equal(!!s.front[pile[0]],current.rows[y][x]==='#');
    assert.equal(current.back!.dark[i],false);
    const {d}=s.layout.mesh.regions[i];
    assert.equal(s.layout.orders[i].at(-1),4*((10+y)*24+4+x)+d);
    ink+=s.front[pile[0]]*area;
    total+=pile.length*area;
  }
  assert.deepEqual([ink,total],[41,576]);
  assert.deepEqual(assembleNumberLoad(s,s.orders).doc,current.doc);
});

test('保存、重开、局部定位以及裸 CP 在当前工坊恢复同一整片底色',async()=>{
  const a=model(),b=generateNumberVariant('2027','2027-back',48,true);
  assert.equal(cp(b),cp(a));
  assert.equal(createHash('sha256').update(cp(a)).digest('hex'),'0ec32828a28ce6d33ce034c7348dec2e79148b7f18d72f077799f0f9d73ef820');
  assert.equal(numberMarkingGuide(b).subdividedCells,7);
  assert.equal(numberSubdivisionGuides(b).length,14);
  assert.match(numberOrigamiSheet(b),/背面为整片底色/);
  assert.match(numberOrigamiSheet(b),/背板 \(4,10\) 至 \(19,15\)/);
  assert.equal(numberPositionSuffix(a),'-整片浅背');
  for(const m of [a,b]){
    const bytes=exportDocument(m.doc,'json').text;
    const restored=openNumberDesign(importDocument(bytes,'json').doc);
    assert.equal(numberVariantOf(restored)?.id,'2027-back');
    assert.deepEqual(restored.back,m.back);
    const proof=replayNumberDesign(Buffer.from(bytes));
    assert.deepEqual([proof.peak,proof.faces,proof.pairs,proof.cells,proof.materialArea],[12,173,1613,195,576]);
  }
  const raw=importDocument(cp(a),'cp').doc;
  assert.ok(!raw.metadata?.numberOrigami&&!raw.flatFold);
  const result=await solveEditorFlatRequest({doc:raw},planEditorContactGroups);
  const {surface}=flatFoldPublication(result);
  assert.equal(surface?.status,'complete');
  assert.equal(surface.exactAnalysis?.maxDepth,12);
  assert.equal(surface.exactAnalysis?.verifiedCells,195);
  assert.equal(surface.opposite?.exact?.faceIds.length,1);
  assert.equal(result.layers.faceOrders?.length,1613);
});

test('背面取最底下的材料反色，区分整片、拼面、混色和旧的字色背面',()=>{
  const legacy=generateAngleNumber('2027',20);
  const seams=generateNumberOrigami('2027',undefined,undefined,27);
  const mixed=generateIntegralNumber('2027',21);
  assert.equal(legacy.back!.visibleFaces,6);
  assert.ok(legacy.back!.dark.every(Boolean));
  assert.match(numberBackLabel(legacy.back!),/字色.*拼合/);
  assert.ok(!hasSolidBackground(seams.back)&&seams.back!.inkArea===0);
  assert.match(numberBackLabel(seams.back!),/底色.*拼合/);
  assert.equal(mixed.back!.inkArea,74.75);
  const render=(m:ReturnType<typeof model>)=>renderToStaticMarkup(createElement(FoldedSurface,{model:m,view:'back'}));
  assert.match(render(legacy),/fill="#1e6550"/);
  assert.match(render(model()),/整片底色/);
  assert.match(render(mixed),/scale\(-1 1\)/);
  assert.match(render(mixed),/双色/);
  assert.throws(()=>numberBackSurface([[]],new Uint8Array([1])));
});

test('不接受重复、越界、反向失配或残缺的折线顺序，不让手工编辑冒用整片底色稿',()=>{
  const source=model();
  for(const replacement of [0,1.5,99999,null,undefined,'1']){
    const doc=structuredClone(source.doc);
    const data=doc.metadata!.numberOrigami as {edgeOrder:unknown[]};
    data.edgeOrder[0]=replacement;
    assert.throws(()=>openNumberDesign(doc));
  }
  for(const change of ['duplicate','reverse','shorter','delete']){
    const doc=structuredClone(source.doc);
    const r=doc.metadata!.numberOrigami as {edgeOrder?:number[]};
    if(change==='duplicate')r.edgeOrder![1]=r.edgeOrder![0];
    if(change==='reverse')r.edgeOrder![0]*=-1;
    if(change==='shorter')r.edgeOrder!.pop();
    if(change==='delete')delete r.edgeOrder;
    assert.throws(()=>openNumberDesign(doc));
  }
  const edge=source.doc.segments.find(e=>e.assignment==='M')!;
  edge.assignment='V';
  assert.equal(numberVariantOf(source),undefined);
  assert.throws(()=>openNumberDesign(source.doc));
  assert.notDeepEqual(model().doc.segments,source.doc.segments);
});

test('2027 的自动推荐和手选方案各自独立，换号、倍数与格点筛选不能错用整片背板',()=>{
  const visited:number[]=[];
  function Probe(){
    const [i,advance]=useState(0);
    const t=useNumberOrigamiTool({initialText:'2027',onSave:async()=>'',onAdopt:async()=>false});
    visited.push(i);
    switch(i){
      case 0:assert.equal(t.variant?.id,'2027-back');assert.equal(t.planned,24);t.chooseDivision('20');break;
      case 1:assert.equal(t.divisions,20);assert.equal(t.variant,undefined);t.chooseDivision('24');break;
      case 2:assert.equal(t.variant,undefined);t.chooseDivision('2027-back');break;
      case 3:assert.equal(t.selection,'2027-back');t.changeIntegerOnly(true);break;
      case 4:assert.equal(t.variant,undefined);assert.equal(t.divisions,24);t.chooseDivision('2027-back');break;
      case 5:assert.equal(t.variant?.id,'2027-back');assert.equal(t.divisions,48);t.changeIntegerOnly(false);break;
      case 6:assert.equal(t.variant?.id,'2027-back');assert.equal(t.divisions,24);t.changeFactor(7);break;
      case 7:assert.equal(t.variant,undefined);assert.equal(t.planned!%7,0);t.restore(model());break;
      case 8:assert.equal(t.selection,'2027-back');assert.equal(t.ready?.back?.inkArea,0);t.edit('2026');break;
      default:assert.equal(t.variant,undefined);assert.equal(t.selection,'');assert.equal(t.planned,22);return null;
    }
    advance(i+1);return null;
  }
  renderToStaticMarkup(createElement(Probe));
  assert.equal(visited.length,10);
});
