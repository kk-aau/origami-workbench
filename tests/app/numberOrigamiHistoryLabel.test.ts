import test from 'node:test';
import assert from 'node:assert/strict';
import {createElement,useState} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {chooseObliqueNumber} from '../../src/app/numberObliqueChoice';
import {generateNumberOrigami} from '../../src/app/numberOrigami';
import {unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {assembleNumberOrigami} from '../../src/app/numberOrigamiPaper';
import {findNumberLayout} from '../../src/app/numberOrigamiSearch';
import {useNumberOrigamiTool} from '../../src/components/useNumberOrigamiTool';

test('打开与恢复历史用设计本身的层厚，同字同格甚至同峰值也不冒用生成库标签',()=>{
  const old=chooseObliqueNumber('2027',20)!;
  const fresh=generateNumberOrigami('2027',undefined,undefined,20);
  const current=generateNumberOrigami('2027',undefined,undefined,26);
  const grid=findNumberLayout(current.rows,unpackNumberLayout('2027',26))!;
  const alternate=assembleNumberOrigami('2027',grid);
  assert.equal(alternate.maxDepth,current.maxDepth);
  assert.notEqual(alternate.doc.segments.length,current.doc.segments.length);
  const records=[fresh,old,alternate,current];
  const labels:string[]=[];
  function Probe(){
    const [step,setStep]=useState(0);
    const tool=useNumberOrigamiTool({initialDesign:old.doc,onSave:async()=>'',onAdopt:async()=>false});
    if(tool.ready){
      labels.push(tool.optionLabel(tool.selected!));
      if(step<records.length)tool.restore(records[step]);
      else tool.clearResult();
      setStep(step+1);
    }else{
      assert.equal(tool.optionLabel(20),'20 · 已优化 · 12 层');
      assert.equal(tool.optionLabel(26),'26 · 已验证 · 16 层');
    }
    return null;
  }
  renderToStaticMarkup(createElement(Probe));
  assert.deepEqual(labels,['20 · 当前设计 · 14 层','20 · 当前设计 · 12 层','20 · 当前设计 · 14 层',
    '26 · 当前设计 · 16 层','26 · 当前设计 · 16 层']);
});
