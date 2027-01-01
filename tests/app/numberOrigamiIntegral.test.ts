import assert from 'node:assert/strict';
import {test} from 'node:test';
import {exportDocument,importDocument} from '../../src/core/formats';
import {numberDivisionChoices,numberDivisionFactors,numberSheetSide,recommendIntegralSide} from '../../src/app/numberOrigamiDivisions';
import {generateIntegralNumber,markNumberGrid} from '../../src/app/numberOrigamiIntegral';
import {generateAngleNumber,generateNumberOrigami} from '../../src/app/numberOrigami';
import {allNumberPointsIntegral,numberMarkingGuide,numberSubdivisionGuides} from '../../src/app/numberOrigamiMarking';
import {numberOrigamiSheet} from '../../src/app/numberOrigamiSheet';
import {openNumberDesign} from '../../src/app/numberOrigamiWorkspace';
import {assembleNumberLoad,prepareNumberLoad} from '../../src/app/numberOrigamiLoad';
import localCounts from '../../src/app/numberOrigamiLocalCounts.json';

test('一万组数字各有单张 25 等分整格版和保留原 24 等分的局部版，倍数按原纸筛选',()=>{
  for(let i=0;i<10000;i++){
    const t=String(i).padStart(4,'0');
    const {verified,depths,recommended}=numberDivisionChoices(t,true);
    assert.ok(verified.includes(25)&&depths[25]<=18,t);
    assert.ok(verified.includes(48)&&numberSheetSide(48)===24,t);
    assert.ok(recommended<=32&&verified.includes(recommended),t);
    assert.equal(new Set(verified).size,verified.length);
    assert.deepEqual(localCounts[i].map(([side])=>2*side),verified.filter(k=>numberSheetSide(k)!==k));
    assert.ok(localCounts[i].every(([side,count])=>Number.isInteger(count)&&count>0&&count<=side*side));
    for(const key of verified){
      assert.ok(depths[key]>0&&depths[key]<=20,t);
      assert.ok(Number.isInteger(numberSheetSide(key))&&numberSheetSide(key)<=32,t);
    }
    for(const f of numberDivisionFactors){
      const options=verified.filter(k=>numberSheetSide(k)%f===0);
      const best=recommendIntegralSide(options,depths);
      if(!options.length)assert.equal(best,undefined);
      else{
        assert.ok(best&&options.includes(best)&&numberSheetSide(best)%f===0,t);
        if(options.some(k=>k<=32))assert.ok(best<=32,t);
      }
    }
  }
  for(const text of ['3597','7597']){
    const {verified}=numberDivisionChoices(text,true);
    assert.ok(verified.includes(22)&&!verified.includes(44));
  }
});

test('原生整格布局的每一个山谷端点和纸边都在原格点，重排及保存后保持相同 CP',()=>{
  for(const [t,n,peak]of [['2027',21,12],['2026',24,16],['4411',25,14],['4446',25,15],['0284',25,18]] as const){
    const model=generateIntegralNumber(t,n);
    assert.equal(model.text,t);
    assert.equal(model.divisions,n);
    assert.equal(model.markingDivisions,n);
    assert.equal(model.maxDepth,peak);
    assert.equal(model.doc.paper.height,model.doc.paper.width);
    const step=model.doc.paper.width/n;
    for(const s of model.doc.segments)assert.ok([...s.a,...s.b].every(c=>Number.isInteger(c/step)));
    assert.ok(allNumberPointsIntegral(model));
    assert.deepEqual(numberMarkingGuide(model).points,[]);
    assert.deepEqual(numberSubdivisionGuides(model),[]);
    const load=prepareNumberLoad(model);
    const same=assembleNumberLoad(load,load.orders);
    assert.equal(same.markingDivisions,n);
    assert.deepEqual(same.doc,model.doc);
    const reopened=openNumberDesign(importDocument(exportDocument(model.doc,'json').text,'json').doc);
    assert.equal(reopened.markingDivisions,n);
    assert.deepEqual(reopened.doc.segments,model.doc.segments);
    assert.doesNotMatch(numberOrigamiSheet(model),/subdivisions|对半/);
  }
});

test('局部对半仅落在需要定位的格子，2027 的 20 格与 0287 的 24 格不改变纸幅和折痕',()=>{
  for(const [text,n,count] of [['2027',20,7],['0287',24,5]] as const){
    const basic=generateNumberOrigami(text,undefined,undefined,n);
    const model=generateIntegralNumber(text,2*n);
    const guide=numberMarkingGuide(model),lines=numberSubdivisionGuides(model);
    assert.equal(model.divisions,n);
    assert.equal(model.markingDivisions,2*n);
    assert.deepEqual(model.doc.paper,basic.doc.paper);
    assert.deepEqual(model.rows,basic.rows);
    assert.equal(model.maxDepth,basic.maxDepth);
    assert.equal(guide.subdividedCells,count);
    assert.equal(localCounts[Number(text)].find(([side])=>side===n)?.[1],count);
    assert.equal(guide.points.filter(q=>!q.straight).length,count);
    assert.equal(lines.length,2*count);
    for(const [x,y,u,v]of lines){
      assert.equal(Math.abs(x-u)+Math.abs(y-v),1);
      assert.ok(guide.points.some(p=>p.point[0]===(x+u)/2&&p.point[1]===(y+v)/2&&!p.straight));
    }
    const sheet=numberOrigamiSheet(model);
    assert.ok(sheet.includes('每边 '+n+' 等分')&&sheet.includes('仅标记处对半（'+count+' 格）'));
    const table=sheet.split('id="local-cells"')[1];
    assert.ok(table?.includes('格子左上角坐标'));
    for(const c of guide.cells)assert.ok(table.includes('>('+c.x+','+c.y+')</text>'));
    assert.ok(!sheet.includes(2*n+' 等分'));
    assert.ok(model.doc.segments.every(s=>s.assignment!=='A'));
    const stored=exportDocument(model.doc,'json').text;
    const restored=openNumberDesign(importDocument(stored,'json').doc);
    assert.equal(restored.markingDivisions,2*n);
    assert.deepEqual(guide,numberMarkingGuide(restored));
    const load=prepareNumberLoad(restored);
    assert.deepEqual(assembleNumberLoad(load,load.orders).doc,model.doc);
    if(text==='0287')assert.match(numberMarkingGuide(basic).summary,/需取 5 个非整格点.*直线中途 207 个免取/);
  }
});

test('共享同一格子的定位点只计一格，单向中线不加垂直的第二条线',()=>{
  for(const [text,marks,cells,lines,oneDirection]of [['1089',14,13,26,0],['0573',12,11,21,1]] as const){
    const model=generateIntegralNumber(text,44);
    const g=numberMarkingGuide(model);
    assert.equal(g.points.filter(p=>!p.straight).length,marks);
    assert.equal(g.subdividedCells,cells);
    assert.equal(numberSubdivisionGuides(model).length,lines);
    assert.equal(g.cells.filter(c=>!c.horizontal||!c.vertical).length,oneDirection);
    assert.equal(localCounts[Number(text)].find(([side])=>side===22)?.[1],cells);
    assert.ok(g.cells.some(c=>c.ids.length>1));
  }
});

test('真实根式点不可冒充局部对半，错误的标尺和不可选等分均明确拒绝',()=>{
  const angle=generateAngleNumber('2027',20);
  assert.throws(()=>markNumberGrid(angle,40),/网格/);
  assert.throws(()=>markNumberGrid(angle,24),/精度/);
  assert.throws(()=>generateIntegralNumber('2027',20),/等分/);
  const local=generateIntegralNumber('2027',40),doc=structuredClone(local.doc);
  for(const precision of [20,41,48]){
    doc.metadata!.numberMarking={version:1,precision};
    assert.throws(()=>openNumberDesign(doc),/等分|网格/);
  }
  const old=generateNumberOrigami('2026');
  assert.equal(openNumberDesign(old.doc).markingDivisions,undefined);
  assert.equal(old.doc.metadata?.numberMarking,undefined);
});
