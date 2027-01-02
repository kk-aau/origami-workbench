import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createElement,useState} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {families,useNumberOrigamiTool} from '../../src/components/useNumberOrigamiTool';
import {numberDivisionChoices,numberDivisionFactors,numberDivisionMenu,numberSheetSide} from '../../src/app/numberOrigamiDivisions';
import {generateNumberOrigami} from '../../src/app/numberOrigami';

const props={onSave:async()=>'',onAdopt:async()=>false};
type Tool=ReturnType<typeof useNumberOrigamiTool>;
function probe(initialText:string,steps:((tool:Tool)=>void)[]){
  const visited:number[]=[];
  function Test(){
    const [i,advance]=useState(0);
    const t=useNumberOrigamiTool({...props,initialText});
    steps[i](t);visited.push(i);
    if(i<steps.length-1)advance(i+1);
    return null;
  }
  renderToStaticMarkup(createElement(Test));
  assert.equal(visited.length,steps.length);
}

test('全部数字的普通和整格菜单仅列有结果的选择，每个可见倍数都有实际纸幅',()=>{
  for(let i=0;i<10000;i++){
    const text=String(i).padStart(4,'0');
    for(const integral of [false,true]){
      const expected=numberDivisionChoices(text,integral);
      const full=numberDivisionMenu(text,integral);
      assert.deepEqual(full.options,expected.verified,text);
      assert.ok(full.options.every(n=>expected.depths[n]>0&&expected.depths[n]<=20),text);
      if(integral)assert.equal(full.automatic,expected.recommended);
      else assert.equal(full.automatic,undefined);
      for(const f of numberDivisionFactors){
        const options=expected.verified.filter(n=>numberSheetSide(n)%f===0);
        assert.equal(full.factors.includes(f),options.length>0,text+' / '+f);
        const filtered=numberDivisionMenu(text,integral,f);
        if(!options.length){
          assert.equal(filtered.factor,0);
          assert.deepEqual(filtered.options,expected.verified);
          continue;
        }
        assert.equal(filtered.factor,f);
        assert.deepEqual(filtered.options,options);
        if(integral&&options.every(n=>numberSheetSide(n)!==n)){
          assert.equal(filtered.automatic,undefined);
          assert.ok(options.includes(filtered.localSuggestion!));
        }else{
          assert.ok(options.includes(filtered.automatic!),text+' / '+f);
          assert.equal(filtered.localSuggestion,undefined);
        }
      }
    }
  }
});

test('过期的候选或已被筛掉的选项不能转成后台搜索请求',()=>{
  probe('1234',[
    t=>{assert.ok(t.choices!.options.includes(22));t.chooseDivision('22');},
    t=>{assert.equal(t.selection,'');t.changeFactor(7);},
    t=>{assert.equal(t.factor,0);t.changeFactor(5);},
    t=>{assert.equal(t.automatic,25);t.chooseDivision('angle-24');},
    t=>{assert.equal(t.selection,'');assert.equal(t.divisions,25);},
  ]);
});

test('常规菜单只含已验证的等分及有结果的倍数，换数字时清除失效的手选项和筛选',()=>{
  probe('2026',[
    t=>{assert.ok(!t.options.includes(21));t.chooseDivision('22');},
    t=>{assert.equal(t.divisions,22);t.changeFactor(11);},
    t=>{assert.equal(t.factor,11);t.edit('12');},
    t=>{assert.ok(!t.valid);t.edit('１２３４');},
    t=>{
      assert.deepEqual(t.options,[24,25,32]);assert.deepEqual(t.factors,[2,3,5]);
      assert.equal(t.factor,0);assert.equal(t.selection,'');assert.equal(t.gridError,'');
      assert.equal(t.planned,24);assert.equal(t.divisions,undefined);
      assert.deepEqual(t.angleOptions.map(a=>a.side),[24]);t.changeFactor(5);
    },
    t=>{assert.deepEqual(t.options,[25]);assert.equal(t.planned,25);t.changeFactor(0);},
    t=>{t.chooseDivision('24');},
    t=>{t.edit('0007');},
    t=>{assert.equal(t.valid?.text,'0007');assert.equal(t.divisions,24);},
  ]);
});

test('保留角平分线、独立折法、局部确认和历史文件的实际纸边',()=>{
  probe('2027',[
    t=>{assert.equal(t.selection,'');assert.equal(t.divisions,24);assert.equal(t.planned,24);assert.equal(t.variant?.id,'2027-back');t.chooseDivision('angle-24');},
    t=>{t.edit('2026');},
    t=>{assert.equal(t.selection,'angle-24');t.edit('2027');},
    t=>{t.chooseDivision('2027-six');},
    t=>{assert.equal(t.selection,'2027-six');t.changeIntegerOnly(true);},
    t=>{assert.equal(t.sameSide,40);assert.ok(t.gridError);t.chooseDivision('2027-six');},
    t=>{assert.equal(t.divisions,40);assert.equal(t.planned,20);t.edit('0284');},
    t=>{t.changeFactor(9);},
    t=>{assert.equal(t.automatic,undefined);assert.equal(t.localSuggestion,54);assert.ok(t.gridError);t.chooseDivision('54');},
    t=>{assert.equal(t.planned,27);assert.equal(t.gridError,'');t.changeFactor(0);},
    t=>{assert.equal(t.planned,27);t.changeIntegerOnly(false);},
    t=>{assert.equal(t.planned,27);assert.equal(t.selection,27);},
  ]);
});

test('已保存的其他等分可以原样恢复，但不会重新进入待选目录',()=>{
  const old=generateNumberOrigami('1234',undefined,undefined,22);
  old.doc.name='保留旧文件的名称';
  function Test(){
    const t=useNumberOrigamiTool({...props,initialDesign:old.doc});
    assert.equal(t.isRestored,true);
    assert.equal(t.ready?.doc.name,old.doc.name);
    assert.equal(t.planned,22);assert.equal(t.gridError,'');
    assert.ok(!t.options.includes(22));
    assert.match(t.optionLabel(22),/当前设计/);
    return null;
  }
  renderToStaticMarkup(createElement(Test));
});

test('对半尚未确认时进入同图换字，返回原网格自动方案不会沿用六格心标识',()=>{
  probe('2027',[
    t=>t.chooseDivision('2027-six'),
    t=>t.changeIntegerOnly(true),
    t=>{assert.equal(t.sameSide,40);t.chooseFamily(families[0]);},
    t=>{assert.ok(t.family);assert.equal(t.variant,undefined);t.chooseFamily();},
    t=>{
      assert.equal(t.selection,'');assert.equal(t.variant,undefined);
      assert.equal(t.gridError,'');assert.ok(t.integerOnly);
      assert.ok(t.divisions&&t.divisions<=32);
    },
  ]);
});

test('从工具首页首次打开损坏工程，不用默认示例盖掉错误',()=>{
  probe('2026',[
    t=>t.setError('无法恢复原折痕。'),
    t=>{assert.equal(t.waiting,false);assert.equal(t.error,'无法恢复原折痕。');t.edit('2027');},
    t=>{assert.equal(t.error,'');assert.equal(t.waiting,true);},
  ]);
});
