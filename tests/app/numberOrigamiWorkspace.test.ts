import test from 'node:test';
import assert from 'node:assert/strict';
import {generateNumberOrigami} from '../../src/app/numberOrigami';
import {unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {findNumberLayout} from '../../src/app/numberOrigamiSearch';
import {assembleNumberOrigami} from '../../src/app/numberOrigamiPaper';
import {addNumberEntry,openNumberDesign,pendingNumberEntries,type NumberEntry} from '../../src/app/numberOrigamiWorkspace';
import {numberPaperGuide} from '../../src/app/numberOrigamiPaperGuide';
import {readPaperPatterns} from '../../src/app/paperPatterns';
import {diagramPaperColorPixel} from '../../src/app/diagramPaperColorPixel';
import {exportDocument,importDocument} from '../../src/core/formats';

const sample=generateNumberOrigami('2026',undefined,undefined,24);
const direct=generateNumberOrigami('2027',undefined,undefined,24);

test('从创作工具保存再打开保留原工程名、作者、标注、起始面和双色纸面',()=>{
  const doc=structuredClone(direct.doc);
  doc.name='课堂原稿';
  doc.metadata!.author='示例';
  doc.objects=[{id:'hint',kind:'text',position:[15,10],text:'上边',color:'#1e6550',fontSize:8}];
  const saved=exportDocument(doc,'json');
  const input=importDocument(saved.text,'json').doc;
  const model=openNumberDesign(input);
  assert.equal(model.text,'2027');
  assert.ok(model.maxDepth<=20);
  assert.equal(model.maxDepth,direct.maxDepth);
  assert.deepEqual(model.oblique,direct.oblique);
  assert.deepEqual(model.doc,input);
  assert.deepEqual(importDocument(exportDocument(model.doc,'json').text,'json').doc,input);
  const patterns=readPaperPatterns(model.doc.metadata?.paperPatterns);
  const styles=patterns?.styles;
  assert.equal(diagramPaperColorPixel(patterns?.front),numberPaperGuide.ink);
  assert.equal(diagramPaperColorPixel(patterns?.back),numberPaperGuide.background);
  assert.equal(styles?.front?.color,numberPaperGuide.ink);
  assert.equal(styles?.back?.color,numberPaperGuide.background);
});

test('起始面可变换轮廓起点或顺序，删除、换面或更改 CP 后不可沿用显色预览',()=>{
  const doc=structuredClone(sample.doc);
  const ring=doc.flatFold!.startingFace;
  ring.reverse();ring.push(ring.shift()!);
  assert.equal(openNumberDesign(doc).text,'2026');
  const stale=structuredClone(doc);
  stale.flatFold!.startingFace[0][0]+=1;
  assert.throws(()=>openNumberDesign(stale),/起始面/);
  assert.throws(()=>openNumberDesign({...doc,flatFold:undefined}),/起始面/);
  doc.segments[0].a[0]+=1;
  assert.throws(()=>openNumberDesign(doc));
});

test('同字同等分的不同 CP 可以分别恢复，同一份设计重复生成只保留一条',()=>{
  // A previously saved v2 grid and a newly generated oblique design can
  // share the same text and grid. Neither may displace the other.
  const legacy=findNumberLayout(direct.rows,unpackNumberLayout(direct.text,direct.divisions));
  assert.ok(legacy);
  const alternate=assembleNumberOrigami(direct.text,legacy);
  assert.deepEqual(openNumberDesign(alternate.doc).rows,direct.rows);
  assert.notEqual(alternate.doc.segments.length,direct.doc.segments.length);
  const item:NumberEntry={owner:'design',model:direct,saved:false};
  let entries=addNumberEntry([],{owner:'archive',model:alternate,saved:true});
  entries=addNumberEntry(entries,item);
  entries=addNumberEntry(entries,{owner:'repeated',model:structuredClone(direct),saved:false});
  assert.deepEqual(entries.map(e=>e.owner),['design','archive']);
  assert.deepEqual(pendingNumberEntries(entries,entries[0].model),{count:1,canSaveOnClose:true});
  entries=addNumberEntry(entries,{owner:'example',model:sample,saved:true});
  assert.deepEqual(pendingNumberEntries(entries,sample),{count:1,canSaveOnClose:false});
  assert.equal(pendingNumberEntries([],null).canSaveOnClose,false);
});

test('超过六份最近记录时不淘汰未保存结果，多份未保存时不能只保存当前一份就关闭',()=>{
  let entries:NumberEntry[]=[{owner:'keep',model:direct,saved:false}];
  for(let i=0;i<8;i++){
    entries=addNumberEntry(entries,{owner:String(i),saved:true,model:{...sample,doc:{...sample.doc,name:'方案 '+i}}});
  }
  assert.equal(entries.length,7);
  assert.equal(entries.at(-1)?.owner,'keep');
  entries=addNumberEntry(entries,{owner:'another',model:sample,saved:false});
  assert.deepEqual(pendingNumberEntries(entries,sample),{count:2,canSaveOnClose:false});
});
