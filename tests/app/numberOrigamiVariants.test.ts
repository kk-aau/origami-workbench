import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement,useState} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {createHash} from 'node:crypto';
import {generateAngleNumber,generateNumberOrigami,generateNumberVariant} from '../../src/app/numberOrigami';
import {generateIntegralNumber} from '../../src/app/numberOrigamiIntegral';
import {numberVariantOf,numberPositionSuffix} from '../../src/app/numberOrigamiVariants';
import {numberFoldPositions} from '../../src/app/numberOrigamiDisplay';
import {numberMarkingGuide,numberSubdivisionGuides} from '../../src/app/numberOrigamiMarking';
import {numberOrigamiSheet} from '../../src/app/numberOrigamiSheet';
import {addNumberEntry,openNumberDesign} from '../../src/app/numberOrigamiWorkspace';
import {exportDocument,importDocument} from '../../src/core/formats';
import {useNumberOrigamiTool} from '../../src/components/useNumberOrigamiTool';
import {replayNumberDesign} from '../../scripts/number-proof/replay';

const cp=(m:ReturnType<typeof generateNumberOrigami>)=>exportDocument(m.doc,'cp',{cpCoordinates:'original'}).text;
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');

test('2027 六格心版保留原稿全部折线与原纸方向，局部模式只增加 12 条定位短线',()=>{
  const six=generateNumberVariant('２０２７','2027-six',20),local=generateNumberVariant('2027','2027-six',40,true);
  const pos=numberFoldPositions(six);
  assert.deepEqual([pos.whole,pos.half,pos.other,six.oblique?.count,six.divisions,six.maxDepth],[116,6,0,9,20,11]);
  assert.deepEqual(local.doc.segments,six.doc.segments);
  assert.deepEqual(six.doc.flatFold,local.doc.flatFold);
  assert.deepEqual(['M','V','B'].map(a=>six.doc.segments.filter(s=>s.assignment===a).length),[100,87,49]);
  assert.equal(six.markingDivisions,undefined);
  assert.equal(local.markingDivisions,40);
  assert.deepEqual(numberMarkingGuide(local).cells.map(c=>[c.x,c.y]),[[3,0],[0,1],[16,1],[9,3],[19,4],[9,17]]);
  assert.equal(numberSubdivisionGuides(local).length,12);
  assert.doesNotMatch(numberOrigamiSheet(six),/id="subdivisions"/);
  assert.match(numberOrigamiSheet(local),/仅标记处对半（6 格）/);
  assert.equal(cp(local),cp(six));
  // Exact order selected for opening this CP by itself in the flat-fold editor.
  assert.equal(sha(cp(six)),'5d2827ef3c54e486f2f07b499df44f8e3bd470f453f94fe5daa16ecf51add8d6');
  for(const m of [six,local]){
    const json=exportDocument(m.doc,'json').text;
    const reopened=openNumberDesign(importDocument(json,'json').doc);
    assert.equal(numberVariantOf(reopened)?.id,'2027-six');
    assert.equal(reopened.markingDivisions,m.markingDivisions);
    const p=replayNumberDesign(Buffer.from(json));
    assert.deepEqual([p.target,p.faces,p.pairs,p.peak,p.non45,p.bisectors],['2027',111,862,11,9,0]);
    assert.deepEqual(p.exactPeakArea,['7','0','6']);
  }
});

test('同字同等分的不同折法不会互相认错，选择不相符的数字、纸幅或定位方式会被拒绝',()=>{
  const six=generateNumberVariant('2027','2027-six',20),other=generateNumberOrigami('2027',undefined,undefined,20);
  const local=generateIntegralNumber('2027',40);
  assert.deepEqual(generateNumberOrigami('2027').doc,generateAngleNumber('2027',20).doc);
  assert.deepEqual([numberMarkingGuide(local).subdividedCells,numberVariantOf(local),numberVariantOf(other)],[7,undefined,undefined]);
  assert.equal(numberPositionSuffix(six),'-6格心');
  assert.notEqual(numberPositionSuffix(six),numberPositionSuffix(other));
  const history=addNumberEntry([{model:six,saved:false,owner:'a'}],{model:other,saved:false,owner:'b'});
  assert.equal(history.length,2);
  const changed=structuredClone(six);
  changed.doc.segments.reverse();
  assert.equal(numberVariantOf(changed)?.id,'2027-six');
  const edge=changed.doc.segments.find(s=>s.assignment==='V')!;
  edge.assignment='M';
  assert.equal(numberVariantOf(changed),undefined);
  assert.throws(()=>openNumberDesign(changed.doc));
  assert.throws(()=>generateNumberVariant('2026','2027-six',20));
  assert.throws(()=>generateNumberVariant('2027','2027-six',20,true));
  assert.throws(()=>generateNumberVariant('2027','2027-six',40));
  assert.throws(()=>generateNumberVariant('2027','2027-six',24));
  assert.throws(()=>generateNumberVariant('2027','2027-six',undefined));
});

test('普通和局部两种菜单可选六格心，筛选、切字、恢复和自动推荐相互独立',()=>{
  const six=generateNumberVariant('2027','2027-six',20);
  const local=generateNumberVariant('2027','2027-six',40,true);
  const basic=generateIntegralNumber('2027',40);
  const visited:number[]=[];
  function Probe(){
    const [i,advance]=useState(0);
    const t=useNumberOrigamiTool({initialDesign:six.doc,onSave:async()=>'',onAdopt:async()=>false});
    visited.push(i);
    switch(i){
      case 0:
        assert.equal(t.selection,'2027-six');assert.equal(t.divisions,20);
        assert.doesNotMatch(t.optionLabel(20),/当前设计/);
        t.changeIntegerOnly(true);break;
      case 1:
        assert.equal(t.sameSide,40);assert.ok(t.gridError);t.chooseDivision('2027-six');break;
      case 2:
        assert.equal(t.selection,'2027-six');assert.equal(t.divisions,40);assert.equal(t.gridError,'');t.changeIntegerOnly(false);break;
      case 3:
        assert.equal(t.selection,'2027-six');assert.equal(t.divisions,20);t.changeFactor(3);break;
      case 4:
        assert.deepEqual(t.variants.map(v=>v.id),['2027-back']);assert.equal(t.variant?.id,'2027-back');t.restore(local);break;
      case 5:
        assert.ok(t.integerOnly);assert.equal(t.selection,'2027-six');assert.match(t.optionLabel(40),/7 格对半/);t.restore(basic);break;
      case 6:
        assert.equal(t.selection,40);assert.equal(t.variant,undefined);t.chooseDivision('2027-six');break;
      case 7:
        assert.equal(t.variant?.id,'2027-six');t.edit('2026');break;
      case 8:
        assert.equal(t.variants.length,0);assert.equal(t.variant,undefined);t.restore(six);break;
      case 9:
        t.chooseDivision('angle-20');break;
      case 10:
        assert.equal(t.selection,'angle-20');assert.equal(t.variant,undefined);t.chooseDivision('');break;
      default:
        assert.equal(t.selection,'');assert.equal(t.divisions,24);assert.equal(t.variant?.id,'2027-back');
        assert.deepEqual(t.variants,[{id:'2027-six',side:20,key:20,centers:6,slants:9,peak:11},
          {id:'2027-back',side:24,key:24,centers:7,slants:0,peak:12}]);
        assert.ok(t.options.includes(20));
        assert.ok(t.angleOptions.some(a=>a.side===20));
        return null;
    }
    advance(i+1);return null;
  }
  renderToStaticMarkup(createElement(Probe));
  assert.equal(visited.length,12);
});
