import React from 'react';
import {createRoot} from 'react-dom/client';
import {setPreferenceService} from '../../src/app/preferenceStorage';
import type {HydrangeaLibraryKind} from '../../src/app/hydrangeaLibrary';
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
const folder=(key:string)=>document.querySelector<HTMLElement>('[data-hy-category="'+key+'"]');
async function action(label:string){
  (await until(label,()=>all('button').find(el=>el.getAttribute('aria-label')===label&&!el.disabled))).click();
  await tick();
}
async function submitFolder(){
  (await until('提交分类',()=>all('button[form="hy-category-form"][type="submit"]').find(el=>!el.disabled))).click();
  await until('关闭分类表单',()=>!document.getElementById('hy-category-form'));
}
async function add(title:string,parent=''){
  if(parent)await action('在'+parent+'下新建子分类');
  else await click('新建分类');
  await fill('分类标题',title);
  await submitFolder();
  const key=parent?parent+' › '+title:title;
  await until('创建 '+key,()=>folder(key));
  return key;
}

async function run(){
  if(window.desktop?.preferences)throw Error('请在独立浏览器中运行测试。');
  setPreferenceService({
    cacheOnly:true,getItem,setItem,compareAndSet,
    getItemAsync:async key=>getItem(key),
    setItemAsync:async(key,value)=>setItem(key,value),
    compareAndSetAsync:async(key,previous,value)=>compareAndSet(key,previous,value),
  });
  const {default:Dialog}=await import('../../src/components/pattern/HydrangeaLibraryDialog');
  const {HydrangeaLibrary,encodeCatalog,decodeCatalog}=await import('../../src/app/hydrangeaLibrary');
  const {DecisionHost}=await import('../../src/ui/decisions');
  const {installDialogKeyGuard}=await import('../../src/components/AppDialog');
  installDialogKeyGuard(document);
  const root=createRoot(document.getElementById('root')!);
  function open(kind:HydrangeaLibraryKind){
    const close=()=>root.render(<><button onClick={()=>open('unit')}>单元库</button><button onClick={()=>open('work')}>作品库</button></>);
    root.render(<><Dialog key={kind} kind={kind} close={close} onAdopt={async()=>{}}/><DecisionHost/></>);
  }
  output.hidden=true;
  if(manual)return open(new URLSearchParams(location.search).has('work')?'work':'unit');
  for(const kind of ['unit','work'] as const){
    const noun=kind==='unit'?'单元':'作品';
    const name='初夏花穗'+noun;
    const library=new HydrangeaLibrary(undefined,kind);
    const verify=(value:unknown,message:string)=>check(value,noun+'库 · '+message);
    open(kind);
    await until(noun+'库',()=>document.querySelector('[data-hydrangea-library="'+kind+'"]'));
    verify(!(await library.catalog()).categories.length,'初始目录独立为空');
    const top=await add('春季');
    const mid=await add('原稿',top);
    const leaf=await add('花瓣',mid);
    await add('留白',mid);
    const target=await add('夏季');
    const other=await add('花瓣',target);
    verify(folder(top)?.contains(folder(mid))&&folder(mid)?.contains(folder(leaf))&&folder(other)&&
      !(await library.list()).length,'三级嵌套和不同父目录下的同名空分类');
    await action('在'+leaf+'中新建'+noun);
    await click('粘贴 CP');
    await fill('CP 文本','2 0 0 200 200');
    await click('载入 CP');
    await until('载入完成',()=>!field('CP 文本'));
    await fill(noun+'名称',name);
    await click('保存'+noun);
    const item=(key:string)=>folder(key)?.querySelector('button[data-'+kind+'-id]')?.textContent?.includes(name);
    await until('保存到叶分类',()=>item(leaf));
    const [original]=await library.list();
    verify(original.category===leaf&&!item(other),'分类加号保存到完整路径');
    await action('收起分类 '+top);
    await until('收起目录',()=>!folder(mid));
    await fill('搜索'+noun,name);
    await until('显示祖先',()=>item(leaf));
    verify(folder(top)?.contains(folder(mid))&&folder(mid)?.contains(folder(leaf))&&!folder(other),'搜索展开祖先并排除同名分支');
    await fill('搜索'+noun,'');
    await until('恢复收起',()=>folder(top)&&!folder(mid));
    await action('展开分类 '+top);
    await action('管理分类 '+mid);
    await fill('分类标题','定稿');
    await fill('上级分类',target);
    await submitFolder();
    const moved='夏季 › 定稿';
    await until('整支移动',()=>item(moved+' › 花瓣'));
    verify(!folder(mid)&&folder(moved+' › 留白')&&folder(other)&&
      (await library.list())[0].category===moved+' › 花瓣','整支改名移动保留空分类与同名旁支');
    await action('管理分类 '+moved);
    await fill('上级分类',top);
    await submitFolder();
    await until('移回原根目录',()=>item('春季 › 定稿 › 花瓣'));
    await action('管理分类 春季 › 定稿');
    await click('删除分类');
    await click('仅删除分类');
    await until('提升子分类',()=>item('春季 › 花瓣'));
    const catalog=await library.catalog();
    const [entry]=catalog.entries;
    verify(!folder('春季 › 定稿')&&folder('春季 › 留白')&&folder(other)&&catalog.entries.length===1&&
      entry.category==='春季 › 花瓣'&&entry.id===original.id&&JSON.stringify(entry.cp)===JSON.stringify(original.cp),
      '删除中间分类提升全部子目录，保留记录与折痕');
    const backup=encodeCatalog(catalog,kind);
    let raw:string|null=null;
    const restored=new HydrangeaLibrary({
      getItemAsync:async()=>raw,
      compareAndSetAsync:async(_,previous,value)=>{
        if(previous!==raw)return false;
        raw=value;
        return true;
      },
    },kind);
    await restored.mergeCatalog(decodeCatalog(backup,kind));
    verify(JSON.stringify(await restored.catalog())===JSON.stringify(catalog),'独立空库恢复完整路径、空分类和记录');
  }
  root.unmount();
  output.hidden=false;
  output.textContent=JSON.stringify({passed:true,checks,error:null},null,2);
}
void run().catch(error=>{
  output.hidden=false;
  output.textContent=JSON.stringify({passed:false,checks,error:error instanceof Error?error.stack:String(error)},null,2);
});

