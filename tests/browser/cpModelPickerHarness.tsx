import React from 'react';
import {createRoot} from 'react-dom/client';
import {setPreferenceService} from '../../src/app/preferenceStorage';
import {defaultDisplayLayers} from '../../src/app/displayLayers';
import {blankDoc} from '../../src/app/state';
import {buildFold} from '../../src/core/geometry';
import {CPComponentLibrary} from '../../src/app/cpComponentLibrary';
import type {CPInsertChoice,CPModelContext} from '../../src/app/cpModelCatalog';
import type {Doc} from '../../src/core/types';
import '../../src/styles.css';
import '../../src/ui/appearance.css';
import '../../src/ui/dialog.css';

const output=document.getElementById('result')!;
const checks:string[]=[];
const frame=()=>new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()));
const by=<T extends Element=HTMLElement>(selector:string)=>document.querySelector<T>(selector);
const text=(s:string)=>by(s)?.textContent??'';
const click=(label:string)=>Array.from(document.querySelectorAll('dialog[open] button'))
  .find(b=>b.textContent?.trim()===label) as HTMLButtonElement;
function check(ok:unknown,label:string){
  if(!ok)throw Error(label);
  checks.push(label);
}
async function waitFor(label:string,read:()=>unknown){
  const deadline=performance.now()+4500;
  do{await frame();if(read())return;}while(performance.now()<deadline);
  throw Error('等待超时 · '+label+' · '+document.body.innerText.slice(-400));
}
async function run(){
  if(window.desktop?.preferences)throw Error('请通过独立浏览器运行。');
  const store=new Map<string,string>();
  const getItem=(k:string)=>store.get(k)??null;
  const setItem=(k:string,v:string)=>{store.set(k,v);};
  setPreferenceService({getItem,setItem,getItemAsync:async k=>getItem(k),async compareAndSetAsync(k,previous,v){
    if(getItem(k)!==previous)return false;
    setItem(k,v);return true;
  }});
  const {default:Picker}=await import('../../src/components/CPModelPicker');
  const doc=blankDoc('画布',300,300);
  doc.segments.push({id:'line',a:[0,150],b:[300,150],assignment:'V',angle:110});
  const saved=blankDoc('原图',100,100);
  saved.segments.push({id:'m',a:[0,50],b:[100,50],assignment:'M',angle:-90});
  const initial=JSON.stringify([doc,saved]);
  const library=new CPComponentLibrary();
  await library.save({name:'很长的元件名称'.repeat(10),category:'分类'.repeat(38),doc:saved});
  await library.save({name:'方形芯',category:'花心',doc:saved});
  let resolve!:(value:Doc)=>void;
  const slow=new Promise<Doc>(done=>{resolve=done;});
  const models=[{name:'模型正面',id:'first',source:{doc:saved,graph:buildFold(saved).graph}}];
  const context:CPModelContext={doc,models,layers:defaultDisplayLayers(),selection:{segments:new Set(['line']),circles:new Set()},
    grid:{pattern:'square',divisions:4},editors:{
      async list(){return [{id:'delayed',title:'尚未读完的工程'},{id:'missing',title:'已关闭的工程'}];},
      async read(id){if(id==='missing')throw Error('工程已关闭。');return slow;}
    }};
  const choices:CPInsertChoice[]=[];
  const root=createRoot(document.getElementById('root')!);
  const show=()=>root.render(<Picker context={{...context}} onClose={()=>root.unmount()} onBegin={choice=>choices.push(choice)}/>);
  show();
  await waitFor('已选折痕预览',()=>by('.cp-model-preview'));
  if(new URLSearchParams(location.search).has('manual'))return;
  check(text('.cp-picker-head').includes('当前选区')&&text('.cp-picker-head').includes('1 条线'),'有选区时直接提取可见折痕');
  click('已打开的折痕').click();
  await waitFor('远端目录',()=>by('[data-cp-item="open/delayed"]'));
  by('[data-cp-item="open/delayed"]')!.click();await frame();
  check(click('预放到画布').disabled,'读取期间禁止插入上一次的图样');
  click('平折模型').click();await waitFor('模型原图',()=>by('.cp-model-preview'));
  resolve(doc);await frame();await frame();
  check(text('.cp-picker-head').includes('模型正面')&&text('.cp-picker-head').includes('100 × 100'),'迟到的跨窗口结果不覆盖新选择');
  click('已打开的折痕').click();await waitFor('远端目录',()=>by('[data-cp-item="open/missing"]'));
  by('[data-cp-item="open/missing"]')!.click();await waitFor('错误提示',()=>by('.cp-picker-detail [role=alert]'));
  check(click('预放到画布').disabled&&text('.cp-picker-detail').includes('工程已关闭'),'读失败时展示原因，不残留上一张 CP');
  click('我的元件').click();await waitFor('元件目录',()=>by('.cp-model-preview'));
  const layout=by('.cp-picker-list')!;
  check(layout.scrollWidth<=layout.clientWidth+1,'长名称和分类不产生横向滚动');
  const select=by<HTMLSelectElement>('select[aria-label="筛选分类"]')!;
  select.value=Array.from(select.options).find(o=>o.textContent==='花心')!.value;
  select.dispatchEvent(new Event('change',{bubbles:true}));await frame();
  by('[data-cp-item]')!.click();await waitFor('选择花心',()=>text('.cp-picker-head').includes('方形芯'));
  check(!by('.cp-picker-detail input[type=number]')&&!['一格','+90°','单点放置','两点对齐','山谷互换'].some(click)
    &&text('.cp-picker-options').includes('确认后才写入'),'选图时仅预览来源，画布确认后才写入');
  const aux=by<HTMLInputElement>('.cp-picker-options input[type=checkbox]')!;
  const expectedAux=!aux.checked;
  aux.click();await frame();show();await frame();
  check(aux.checked===expectedAux&&text('.cp-picker-head').includes('方形芯'),'父窗口重渲染保持来源及辅助对象选择');
  const enter=()=>by('input[type=search]')!.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true}));
  enter();await frame();
  const {source,pose,autoFit,gridStep}=choices[0];
  check(choices.length===1&&autoFit&&gridStep===75&&pose.rotation===0&&pose.scale===1&&!pose.swap
    &&pose.boundary==='omit'&&pose.includeAuxiliary===expectedAux&&source.doc.name==='方形芯'
    &&pose.anchor.every((v,i)=>v===source.center[i])&&pose.at.every(v=>v===150),'回车将原始元件交给画布自动适配，默认基点及预放位置均居中');
  by('[data-cp-item]')!.dispatchEvent(new MouseEvent('dblclick',{bubbles:true}));
  check(choices.length===2&&choices[1].autoFit,'双击同样进入画布预放');
  click('编辑元件').click();await frame();
  by<HTMLInputElement>('.cp-component-replace input')!.click();await frame();click('保存修改').click();
  await waitFor('元件替换',()=>!by('.cp-component-body')&&text('.cp-picker-head').includes('1 条线'));
  const items=await library.list(),updated=items.find(i=>i.name==='方形芯')!;
  check(updated.revision===2&&updated.doc.segments[0].id==='line'&&items.length===2,'显式替换元件只更新该图样');
  check(initial===JSON.stringify([doc,saved]),'画布与原模型始终不被修改');
  root.unmount();
  output.textContent=JSON.stringify({passed:true,checks});output.hidden=false;
}
run().catch(error=>{
  output.textContent=JSON.stringify({passed:false,checks,error:error instanceof Error?error.stack:String(error)});
  output.hidden=false;
});
