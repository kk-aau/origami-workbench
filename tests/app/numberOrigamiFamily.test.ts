import test from 'node:test';
import assert from 'node:assert/strict';
import {numberFamilies,numberFamilyName} from '../../src/app/numberOrigamiFamilyIndex';
import {generateNumberFamily,identifyNumberFamily} from '../../src/app/numberOrigamiFamily';
import {digitTarget} from '../../src/app/numberOrigamiSearch';
import {openNumberDesign} from '../../src/app/numberOrigamiWorkspace';
import {exportDocument,importDocument} from '../../src/core/formats';

test('同图异序目录独立，严格区分组别和前导零',()=>{
  const all=numberFamilies();
  assert.equal(new Set(all.map(f=>f.id)).size,all.length);
  const copy=numberFamilies();
  copy[0].states.length=0;
  copy[0].side=0;
  assert.deepEqual(numberFamilies(),all);
  assert.deepEqual(all.find(f=>f.id==='family-8888')?.states,['8888','6888','8868','6868']);
  assert.equal(generateNumberFamily('family-8376','0376').text,'0376');
  assert.throws(()=>generateNumberFamily('family-8376','376'));
  assert.throws(()=>generateNumberFamily('family-2026','2027'));
  assert.throws(()=>generateNumberFamily('constructor','8888'));
});

test('每个状态从纸层重建并回读，同组原纸、起始面、折线和山谷逐项一致',()=>{
  for(const {id,states,side,peak} of numberFamilies()){
    assert.ok(numberFamilyName(id).includes(states[0]));
    assert.ok(states.length>=2);
    assert.equal(new Set(states).size,states.length);
    const first=generateNumberFamily(id,states[0]).doc;
    for(const text of states){
      const m=generateNumberFamily(id,text);
      assert.deepEqual(m.rows,digitTarget(text).rows);
      assert.equal(m.maxDepth,peak);
      assert.equal(m.divisions,side);
      assert.deepEqual(m.doc.paper,first.paper);
      assert.deepEqual(m.doc.flatFold,first.flatFold);
      assert.deepEqual(m.doc.segments,first.segments);
      const input=importDocument(exportDocument(m.doc,'json').text,'json').doc;
      const recovered=openNumberDesign(input);
      assert.equal(recovered.text,text);
      assert.deepEqual(recovered.rows,m.rows);
      assert.equal(identifyNumberFamily(input),id);
    }
  }
});

test('改动折向、起始面或材料层号后不能冒充原状态，返回对象与内置证书隔离',()=>{
  for(const [id,text] of [['family-2026','2025'],['family-7497','7457']]){
    const {doc}=generateNumberFamily(id,text);
    const edited=structuredClone(doc);
    edited.segments.find(e=>e.assignment==='M')!.assignment='V';
    assert.equal(identifyNumberFamily(edited),undefined);
    assert.equal(identifyNumberFamily({...doc,flatFold:undefined}),undefined);
    const record=doc.metadata!.numberOrigami as {ranks:string|number[];points?:number[][]};
    record.ranks=typeof record.ranks==='string'?'':[];
    assert.equal(identifyNumberFamily(doc),undefined);
    if(record.points)record.points[0][0]=-100;
    assert.equal(identifyNumberFamily(generateNumberFamily(id,text).doc),id);
  }
});
