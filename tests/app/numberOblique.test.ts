import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateAngleNumber,generateNumberBase,generateNumberOrigami} from '../../src/app/numberOrigami';
import {numberDivisionChoices,recommendNumberSide} from '../../src/app/numberOrigamiDivisions';
import {numberFoldPositions,numberLayerDistribution} from '../../src/app/numberOrigamiDisplay';
import {readNumberDesign} from '../../src/app/numberOrigamiPaper';
import {openNumberDesign} from '../../src/app/numberOrigamiWorkspace';
import {analyzeNumberOrigami} from '../../src/app/numberOrigamiAnalysis';
import {generateObliqueNumber} from '../../src/app/numberOblique';
import {obliqueParts} from '../../src/app/numberObliqueParts';
import {exportDocument,importDocument} from '../../src/core/formats';
import {solveConcaveLayerCandidate} from '../../src/core/concaveLayerCandidate';
import {flatExactProof} from '../../src/core/flatExactProof';
import {walkExactCoverage} from '../../src/core/modelExactTopology';
import type {NumberNet} from '../../src/app/numberObliqueNet';

test('原七段转向仍可复算，2027 的 20、21、22 等分均不超过 12 层',()=>{
  const {recommended,verified,depths}=numberDivisionChoices('２０２７');
  assert.equal(recommended,20);
  for(const side of [20,21,22]){
    assert.ok(verified.includes(side));
    const m=generateNumberOrigami('2027',undefined,undefined,side);
    assert.equal(m.divisions,side);
    assert.equal(m.maxDepth,depths[side]);
    assert.ok(m.maxDepth<=12);
    const {lines}=numberFoldPositions(generateNumberBase('2027',side));
    assert.equal(lines.length,7);
    const slopes=lines.map(({a,b})=>{
      assert.ok([...a,...b].every(v=>Number.isInteger(v/10)));
      return Math.abs((b[1]-a[1])/(b[0]-a[0]));
    });
    assert.deepEqual(new Set(slopes),new Set([.5,2,1/3,3]));
    const layers=numberLayerDistribution(m);
    assert.ok(Math.abs(layers.mean-side*side/75)<1e-8);
    assert.equal(layers.over20,0);
  }
  assert.equal(recommendNumberSide([21,27],depths),21);
  assert.equal(recommendNumberSide([23],depths),undefined);
});

test('共用斜折接口能生成不同的前后数字，不能把同一套纸面标成任意输入',()=>{
  for(const text of ['2026','2027','2028','8888']){
    const m=generateNumberOrigami(text,undefined,undefined,24);
    assert.equal(m.maxDepth,numberDivisionChoices(text).depths[24]);
    assert.ok(m.maxDepth<=14);
    assert.equal(m.oblique?.count,7);
    assert.equal(openNumberDesign(m.doc).text,text);
  }
  const [net]=obliqueParts('2027',20);
  assert.equal(generateObliqueNumber('8888',net),undefined);
  const source=generateNumberOrigami('2027');
  const next=generateNumberOrigami('2077',undefined,source.doc,20);
  assert.ok(next.reuse?.kept);
  assert.equal(next.text,'2077');
  assert.equal(next.divisions,20);
});

for(const [text,side,count,legacy] of [['0284',27,8,false],['0287',24,1,true],['0287',24,2,false]] as const){
  test((legacy?'旧版 ':'')+text+' 的角平分线保持原坐标、完整显色及折后覆盖',()=>{
    const m=legacy?generateNumberBase(text,side):text==='0287'?generateAngleNumber(text,side):generateNumberOrigami(text,undefined,undefined,side);
    const {lines,other}=numberFoldPositions(m);
    const turns=lines.filter(l=>l.bisector);
    assert.equal(turns.length,count);
    assert.ok(other>0);
    for(const {a,b,hint} of turns){
      const x=Math.abs(a[0]-b[0]),y=Math.abs(a[1]-b[1]);
      assert.ok(Math.abs(Math.min(x,y)/Math.max(x,y)-(Math.SQRT2-1))<1e-10);
      assert.match(hint,/角平分线/);
    }
    const cp=importDocument(exportDocument(m.doc,'cp',{cpCoordinates:'original'}).text,'cp').doc;
    assert.equal(analyzeNumberOrigami({doc:cp}),undefined);
    const saved=importDocument(exportDocument(m.doc,'json').text,'json').doc;
    const doc={...saved,segments:cp.segments};
    assert.deepEqual(openNumberDesign(doc).oblique,m.oblique);
    const result=analyzeNumberOrigami({doc});
    assert.ok(result?.geometry.graph&&result.layers.faceOrders);
    const proof=flatExactProof(result);
    assert.ok(proof);
    const {topology,certificate}=proof;
    assert.equal(Math.max(...certificate.depth),m.maxDepth);
    const check=solveConcaveLayerCandidate(result.geometry.graph,1e-6,{
      coverage:{faceCount:topology.faceCount,cellCount:topology.cellCount,walk:v=>walkExactCoverage(topology,v)},
      fixedOrders:result.layers.faceOrders,
    });
    assert.deepEqual(check?.coverageCertificate?.top,certificate.top);
    const corrupt=structuredClone(doc);
    const record=corrupt.metadata!.numberOrigami as NumberNet;
    assert.ok(record.turns?.length);
    record.turns[0][1][0][1]++;
    assert.equal(readNumberDesign(corrupt),undefined);
    assert.equal(analyzeNumberOrigami({doc:corrupt}),undefined);
  });
}

test('异常斜折记录不会绕过类型和坐标检查，也不会阻止普通平折回退',()=>{
  const m=generateNumberOrigami('2027');
  for(const bad of [null,'0',false,{toString:{}}]){
    const doc=structuredClone(m.doc);
    const r=doc.metadata!.numberOrigami as NumberNet;
    r.points[0][0]=bad as number;
    assert.equal(readNumberDesign(doc),undefined);
    r.side=bad as number;
    assert.equal(analyzeNumberOrigami({doc}),undefined);
  }
})
