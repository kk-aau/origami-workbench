import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newRelief,reliefDesignFile,reliefView} from '../../src/app/reliefDesign';
import {reliefSample} from '../../src/app/reliefGrid';
import {generationFileTool} from '../../src/app/generationTools';
import {isLetterDesign,isLetterText,newLetterDesign,readReliefFile,writeReliefFile} from '../../src/app/reliefLetterDesign';

test('爱和纯英文可进入连续轮廓，数字和混合内容仍交给原文字工具',()=>{
  for(const s of ['爱',' 爱\n','　爱　'])assert.equal(isLetterText(s),true);
  for(const s of ['','愛','爱爱','6.849','爱♡','爱 A','ß','A\nB','A/../B'])assert.equal(isLetterText(s),false);
  const before={...newRelief(),grid:reliefSample('overhang'),strategy:'side' as const,paperWidth:268.5};
  const copy=structuredClone(before),letter=newLetterDesign(before);
  assert.deepEqual(before,copy);assert(isLetterDesign(letter));
  assert.equal(letter.paperWidth,268.5);assert.equal(letter.rise,'low');assert.equal(letter.text,'爱');
  assert(!('grid' in letter));assert(!('strategy' in letter));
  const view={yaw:-18,pitch:67};
  for(const rise of ['low','high'] as const){
    const design={...letter,rise},file=writeReliefFile(design,view);
    assert.equal(generationFileTool(file),'relief');
    const parsed=readReliefFile('\uFEFF'+file);
    assert.deepEqual(parsed,{view,design});
    assert.equal(writeReliefFile(parsed.design,parsed.view),file);
  }
});
test('v1 and v2 keep their wire representation including unsupported voxels below an overhang',()=>{
  for(const design of [newRelief(),{...newRelief(),grid:reliefSample('overhang'),strategy:'side' as const}]){
    const view=reliefView(),old=reliefDesignFile(design,view);
    assert.equal(writeReliefFile(design,view),old);
    const parsed=readReliefFile(old);
    assert.deepEqual(parsed,{design,view});
    assert(!isLetterDesign(parsed.design));
  }
});
test('reject mixed geometry, unknown variants and invalid view values',()=>{
  const raw=JSON.parse(writeReliefFile(newLetterDesign(newRelief()),reliefView()));
  for(const changes of [{kind:'other'},{version:4},{text:'文'},{rise:'other'},{strategy:'side'},{cells:[[1]]},
    {gaps:[]},{forceTerrain:true},{paperWidth:0},{paperWidth:5001},{view:{yaw:-2,pitch:99}},{color:'red'},{tint:3},{extended:1}]){
    assert.throws(()=>readReliefFile(JSON.stringify({...raw,...changes})));
  }
  for(const invalid of ['null','0','{','{}'])assert.throws(()=>readReliefFile(invalid));
});

test('连续英文字形在文件中区分于旧 3 × 5 字格，内部空格不丢失',()=>{
  for(const raw of ['LOVE','LoVe',' Ｌｏｖｅ ']){
    assert(isLetterText(raw));
    const design=newLetterDesign(newRelief(),raw);
    assert.equal(design.text,'LOVE');
    const file=writeReliefFile(design,reliefView());
    assert.deepEqual(readReliefFile(file).design,design);
  }
  assert.equal(newLetterDesign(newRelief(),' a  b ').text,'A  B');
  assert.throws(()=>newLetterDesign(newRelief(),'a#b'));
});
