import React from 'react';
import {createRoot} from 'react-dom/client';
import {setPreferenceService} from '../../src/app/preferenceStorage';
import type {Doc} from '../../src/core/types';
import '../../src/styles.css';
import '../../src/ui/dialog.css';
import '../../src/ui/workbenchFeedback.css';
import '../../src/ui/appearance.css';
import '../../src/ui/workbenchPanels.css';
import '../../src/components/pattern/PatternStudio.css';

const manual=new URLSearchParams(location.search).has('manual');
const output=document.getElementById('result')!;
const checks:string[]=[];
const memory=new Map<string,string>();
const getItem=(key:string)=>memory.get(key)??null;
function setItem(key:string,value:string){memory.set(key,value);}
function compareAndSet(key:string,previous:string|null,value:string){
  if(getItem(key)!==previous)return false;
  setItem(key,value);
  return true;
}
const tick=()=>new Promise<void>(resolve=>setTimeout(resolve,25));
async function until<T>(description:string,test:()=>T):Promise<NonNullable<T>>{
  const deadline=performance.now()+4000;
  do{
    const value=test();
    if(value)return value;
    await tick();
  }while(performance.now()<deadline);
  throw Error('等待超时 · '+description+'\n'+document.body.innerText.slice(-600));
}
function check(value:unknown,message:string){
  if(!value)throw Error(message);
  checks.push(message);
}
const all=(selector:string)=>Array.from(document.querySelectorAll<HTMLButtonElement>(selector));
const button=(text:string)=>all('button').reverse().find(el=>el.textContent?.trim()===text&&el.getClientRects().length&&!el.disabled);
async function click(text:string){
  (await until(text,()=>button(text))).click();
  await tick();
}
const field=(label:string)=>document.querySelector<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>('[aria-label="'+label+'"]');
async function fill(label:string,value:string){
  const el=await until(label,()=>field(label));
  // React tracks values on the element. Dispatch a user-style change through the native setter.
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value')!.set!.call(el,value);
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement?'change':'input',{bubbles:true}));
  await tick();
}
const rows=()=>all('button[data-work-id]');
const row=(name:string)=>rows().find(el=>el.textContent?.includes(name));
async function press(label:string){
  const el=await until(label,()=>document.querySelector<HTMLElement>('[aria-label="'+label+'"]:not(:disabled)'));
  el.click();
  await tick();
}
const verified=()=>until('作品平折通过',()=>document.querySelector('.hy-view [data-surface-status="verified"]'));

async function run(){
  if(window.desktop?.preferences)throw Error('请在独立浏览器中运行测试。');
  setPreferenceService({
    cacheOnly:true,getItem,setItem,compareAndSet,
    getItemAsync:async key=>getItem(key),
    setItemAsync:async(key,value)=>setItem(key,value),
    compareAndSetAsync:async(key,previous,value)=>compareAndSet(key,previous,value),
  });
  const {default:HydrangeaLibraryDialog}=await import('../../src/components/pattern/HydrangeaLibraryDialog');
  const {exampleDoc}=await import('../../src/app/state');
  const {HydrangeaLibrary}=await import('../../src/app/hydrangeaLibrary');
  const {DecisionHost}=await import('../../src/ui/decisions');
  const {installDialogKeyGuard}=await import('../../src/components/AppDialog');
  installDialogKeyGuard(document);
  const library=new HydrangeaLibrary();
  const source=exampleDoc('waterbomb');
  const works=new HydrangeaLibrary(undefined,'work');
  const [unit]=await library.save({name:'独立花心',family:'花心',notes:'单元原稿',depth:2,side:'both',cp:source});
  const unitKey='zhezhi.hydrangea-library.v1',workKey='zhezhi.hydrangea-works.v1';
  const initialUnits=getItem(unitKey);
  const adopted:Doc[]=[];
  const editorCPSources={
    list:async()=>[{id:'editor',title:source.name,preferred:true}],
    read:async(id:string)=>{
      if(id!=='editor')throw Error('未知工程');
      return structuredClone(source);
    },
  };
  const root=createRoot(document.getElementById('root')!);
  function close(){root.render(<button onClick={open}>打开紫阳花作品库</button>);}
  function open(){
    root.render(<><HydrangeaLibraryDialog kind="work" editorCPSources={editorCPSources}
      onAdopt={async doc=>{adopted.push(structuredClone(doc));}} close={close}/><DecisionHost/></>);
  }
  output.hidden=true;
  open();
  if(manual)return;
  const category='完整花簇',name='雨后花簇',copyName='花簇变体';
  async function select(title:string){
    (await until('选择 '+title,()=>row(title))).click();
    await until('作品名称 '+title,()=>field('作品名称')?.value===title);
    await verified();
  }
  async function reopen(){
    close();
    await click('打开紫阳花作品库');
    await select(name);
  }
  await click('新建分类');
  await fill('分类标题',category);
  await click('创建分类');
  await until('创建分类',()=>!field('分类标题'));
  const empty=await works.catalog();
  check(empty.categories.includes(category)&&!empty.entries.length&&!!initialUnits&&getItem(unitKey)===initialUnits,
    '空作品分类独立保存，不改变单元库');
  await click('新建作品');
  await click('粘贴 CP');
  await fill('CP 文本','1 0 0 90 0\n1 90 0 90 90\n1 90 90 0 90\n1 0 90 0 0\n3 30 0 30 90\n3 60 0 60 90');
  await click('载入 CP');
  await until('完整作品载入',()=>!field('CP 文本'));
  await fill('作品名称',name);
  await fill('作者','作者甲');
  await fill('所属分类',category);
  await fill('备注','整张纸');
  await verified();
  await press('选择单元');
  await press('选择 '+unit.name);
  await click('应用选择');
  await until('已关联单元',()=>field('查看 '+unit.name));
  await verified();
  await click('保存作品');
  const firstRow=await until('新增作品',()=>row(name));
  const [first]=await works.list();
  check(first.id===firstRow.dataset.workId&&first.category===category&&first.notes==='整张纸'&&
    first.work?.author==='作者甲'&&first.cp.segments.filter(s=>s.assignment==='V').length===2&&
    first.solutions?.[0].layers.solutionCount===2,'保存整张 CP、实际平折层序及作品资料');
  const linked=first.work?.units[0];
  check(first.work?.units.length===1&&linked?.id===unit.id&&JSON.stringify(linked.cp)===JSON.stringify(unit.cp)&&
    !!getItem(workKey)&&getItem(unitKey)===initialUnits,'作品独立存放关联单元快照，源记录不变');
  await reopen();
  check(field('作者')?.value==='作者甲'&&field('所属分类')?.value===category&&field('备注')?.value==='整张纸'&&
    !!field('查看 '+unit.name),'重开恢复作品资料、平折和关联单元');
  await fill('作者','作者乙');
  await fill('作品名称',copyName);
  await click('另存为新作品');
  await until('另存副本',()=>rows().length===2&&row(copyName));
  const copied=await works.list();
  const copy=copied.find(item=>item.name===copyName)!;
  check(copy.id!==first.id&&copy.work?.author==='作者乙'&&JSON.stringify(copy.solutions)===JSON.stringify(first.solutions)&&
    JSON.stringify(copied.find(item=>item.id===first.id))===JSON.stringify(first),'另存副本保留层序，原作品完全不变');
  await select(copyName);
  await fill('备注','副本独有');
  await press('选择单元');
  const selected=await until('副本已选源单元',()=>field('选择 '+unit.name));
  check(selected instanceof HTMLInputElement&&selected.checked,'副本初始保留原关联');
  await press('选择 '+unit.name);
  await click('应用选择');
  await until('副本取消关联',()=>!field('查看 '+unit.name));
  await click('保存修改');
  await until('副本保存完成',()=>!!button('删除作品'));
  const changed=await works.list();
  const edited=changed.find(item=>item.id===copy.id);
  check(edited?.notes==='副本独有'&&edited.revision===copy.revision+1&&!edited.work?.units.length&&
    JSON.stringify(changed.find(item=>item.id===first.id))===JSON.stringify(first)&&getItem(unitKey)===initialUnits,
    '修改副本并解除关联，原作品和单元库保持不变');
  const archived=getItem(workKey);
  await library.remove(unit);
  const cleared=getItem(unitKey);
  await reopen();
  check(!(await library.list()).length&&getItem(workKey)===archived&&!!field('查看 '+unit.name)&&
    JSON.stringify((await works.list()).find(item=>item.id===first.id)?.work?.units[0])===JSON.stringify(linked),
    '删除源单元后作品仍保有完整快照和查看入口');
  await press('查看 '+unit.name);
  const snapshot=await until('查看已删除源单元的快照',()=>document.querySelector('.hwu-snapshot'));
  check(snapshot.textContent?.includes(unit.notes)&&snapshot.textContent.includes('展开 CP'),
    '源单元删除后仍可在作品内查看原 CP 和备注');
  const dismiss=await until('关闭单元快照',()=>snapshot.closest('dialog')?.querySelector<HTMLButtonElement>('.ui-dialog-close'));
  dismiss.click();
  await until('回到作品',()=>!document.querySelector('.hwu-snapshot'));
  await select(copyName);
  await click('删除作品');
  await click('取消');
  await until('取消删除作品',()=>!button('删除'));
  check(rows().length===2&&getItem(workKey)===archived,'取消删除未改变作品库');
  await click('删除作品');
  await click('删除');
  await until('删除作品副本',()=>rows().length===1&&!row(copyName));
  await reopen();
  const remaining=await works.catalog();
  check(remaining.entries.length===1&&JSON.stringify(remaining.entries[0])===JSON.stringify(first)&&
    remaining.categories.includes(category)&&getItem(unitKey)===cleared,'确认删除只移除副本，原作、分类和独立单元库不变');
  await click('打开折痕副本');
  await until('打开作品折痕',()=>adopted.length);
  check(JSON.stringify(adopted[0].segments)===JSON.stringify(first.cp.segments),'打开的是整件作品的折痕副本');
  root.unmount();
  output.hidden=false;
  output.textContent=JSON.stringify({passed:true,checks},null,2);
}
void run().catch(error=>{
  output.hidden=false;
  output.textContent=JSON.stringify({passed:false,checks,error:error instanceof Error?error.stack:String(error)},null,2);
});
