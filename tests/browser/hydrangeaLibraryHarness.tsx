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
const units=()=>all('button[data-unit-id]');
const unit=(name:string)=>units().find(el=>el.textContent?.includes(name));
const sampleCP='1 0 0 200 0\n1 200 0 200 200\n1 200 200 0 200\n1 0 200 0 0\n2 0 0 200 200';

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
  const original=JSON.stringify(source);
  const adopted:Doc[]=[];
  const editorCPSources={
    list:async()=>[{id:'editor',title:source.name,preferred:true}],
    read:async(id:string)=>{
      if(id!=='editor')throw Error('未知工程');
      return structuredClone(source);
    },
  };
  const root=createRoot(document.getElementById('root')!);
  function close(){root.render(<button onClick={open}>打开紫阳花单元库</button>);}
  function open(){
    root.render(<><HydrangeaLibraryDialog editorCPSources={editorCPSources}
      onAdopt={async doc=>{adopted.push(structuredClone(doc));}} close={close}/><DecisionHost/></>);
  }
  output.hidden=true;
  open();
  if(manual)return;
  await click('粘贴 CP');
  await fill('CP 文本','invalid CP');
  await click('载入 CP');
  await until('粘贴报错',()=>document.querySelector('[role="alert"]'));
  check(field('CP 文本')?.value==='invalid CP'&&!(await library.list()).length,'错误输入保留且不写库');
  await fill('CP 文本',sampleCP);
  await click('载入 CP');
  await until('载入完成',()=>!field('CP 文本'));
  await fill('单元名称','对角线');
  await fill('系列','基础');
  await fill('层数','2');
  await fill('备注','正面');
  await click('保存单元');
  await until('新增记录',()=>unit('对角线'));
  const [first]=await library.list();
  check(first.family==='基础'&&first.depth===2&&first.notes==='正面'&&first.cp.segments.some(s=>s.assignment==='M'),'修正 CP 后保存折痕与属性');
  await fill('单元名称','对角山折');
  await click('保存修改');
  await until('名称更新',()=>unit('对角山折'));
  const updated=await library.list();
  check(updated.length===1&&updated[0].id===first.id&&updated[0].revision===first.revision+1,'更新原记录并增加版本');
  await click('新建单元');
  await click('从编辑区获取');
  await click('采用');
  await until('完成复制',()=>!button('采用'));
  await fill('单元名称','水雷样本');
  await click('保存单元');
  await until('第二条记录',()=>units().length===2&&unit('水雷样本'));
  await click('打开折痕副本');
  await until('打开副本',()=>adopted.length);
  check(JSON.stringify(adopted[0].segments)===JSON.stringify(source.segments)&&JSON.stringify(source)===original,'副本折痕与编辑区一致且原作未改动');
  if(!unit('水雷样本'))await click('打开紫阳花单元库');
  (await until('选中第二条',()=>unit('水雷样本'))).click();
  await tick();
  check(field('单元名称')?.value==='水雷样本'&&document.body.innerText.includes('展开 CP')&&
    document.body.innerText.includes('平折结果')&&!field('对照单元'),'当前水雷样本同屏显示展开 CP 和平折结果');
  await click('删除单元');
  await click('取消');
  await until('取消删除',()=>!button('删除'));
  check(units().length===2&&(await library.list()).length===2,'取消删除保留两条记录');
  await click('删除单元');
  await click('删除');
  await until('删除当前单元',()=>units().length===1&&!unit('水雷样本'));
  close();
  await click('打开紫阳花单元库');
  await until('重开读取',()=>unit('对角山折'));
  check(units().length===1&&(await library.list()).length===1&&unit('对角山折')?.dataset.unitId===first.id,'重开后只保留更新后的首条记录');
  async function selectUnit(name:string){
    (await until('选择 '+name,()=>unit(name))).click();
    await until('显示 '+name,()=>field('单元名称')?.value===name);
  }
  const branch=(name:string)=>unit(name)?.closest<HTMLElement>('.hy-branch')?.dataset;
  async function addChild(parentId:string,name:string,depth:number,relation:'shape'|'expand'){
    await click('添加下级');
    await toggle(relation==='shape'?'局部整形':'结构扩充');
    check(field('上级单元')?.value===parentId&&field('与上级的关系')?.value===relation&&
      field('层数')?.value===String(depth)&&!button('保存单元')&&!field('层序方案')&&!document.querySelector('.hy-view'),
      name+' 按关系预填上级和层数，未沿用上级 CP 或层序');
    await click('粘贴 CP');
    await fill('CP 文本',sampleCP);
    await click('载入 CP');
    await until('子级载入完成',()=>!field('CP 文本'));
    await fill('单元名称',name);
    await until('子级平折完成',()=>document.querySelector('.hy-view [data-surface-status="verified"]'));
    await click('保存单元');
    const row=await until('新增 '+name,()=>unit(name));
    const child=(await library.list()).find(item=>item.id===row.dataset.unitId);
    check(child?.parentId===parentId&&child.depth===depth&&child.relation===relation&&child.solutions?.length,
      name+' 保存后保留上级、关系、层数和自己的平折解');
    return row.dataset.unitId!;
  }
  async function toggle(label:string){
    (await until(label,()=>document.querySelector<HTMLButtonElement>('button[aria-label="'+label+'"]'))).click();
    await tick();
  }
  await selectUnit('对角山折');
  await click('添加下级');
  check(!!document.querySelector('dialog[open] button[aria-label="局部整形"]')&&
    !!document.querySelector('dialog[open] button[aria-label="结构扩充"]')&&field('单元名称')?.value==='对角山折',
    '选择关系前保留当前单元');
  await click('取消');
  check(field('单元名称')?.value==='对角山折'&&!!button('添加下级'),'取消选择关系不生成下级草稿');
  const childId=await addChild(first.id,'花瓣分枝',2,'shape');
  await selectUnit('花瓣分枝');
  const leafId=await addChild(childId,'末端花心',3,'expand');
  const visibleIds=()=>units().map(row=>row.dataset.unitId).join(',');
  const path=[first.id,childId,leafId].join(',');
  check(visibleIds()===path,'三级目录按祖先到后代排列');
  check(branch('对角山折')?.indent==='0'&&branch('花瓣分枝')?.level==='1'&&branch('花瓣分枝')?.indent==='0'&&
    branch('花瓣分枝')?.relation==='shape'&&branch('末端花心')?.level==='2'&&branch('末端花心')?.indent==='1'&&
    branch('末端花心')?.relation==='expand','整形与上级同列，扩充缩进一级，实际父子深度独立保留');
  await selectUnit('对角山折');
  check(!button('删除单元'),'有下级时不能删除上级单元');
  await toggle('收起 对角山折');
  check(visibleIds()===first.id,'收起根节点隐藏全部后代');
  await fill('搜索单元','末端花心');
  await until('搜索显示整条路径',()=>visibleIds()===path);
  check(visibleIds()===path,'搜索显示折叠中的后代及所有祖先');
  await fill('搜索单元','局部整形');
  await until('整形搜索保留祖先',()=>visibleIds()===[first.id,childId].join(','));
  await fill('搜索单元','结构扩充');
  await until('扩充搜索保留祖先',()=>visibleIds()===path);
  check(visibleIds()===path,'按两类关系搜索均能找回折叠中的匹配项和祖先');
  await fill('搜索单元','');
  await until('恢复原折叠状态',()=>visibleIds()===first.id);
  await toggle('展开 对角山折');
  check(visibleIds()===path,'清空搜索后恢复折叠，展开时保持子树状态');
  const category=(name:string)=>document.querySelector('[data-hy-category="'+name+'"]');
  const categoryIds=(name:string)=>Array.from(category(name)?.querySelectorAll<HTMLButtonElement>('button[data-unit-id]')??[],
    row=>row.dataset.unitId).join(',');
  const title='递归花簇',renamed='重瓣花簇';
  await selectUnit('花瓣分枝');
  await click('新建分类');
  await fill('分类标题',title);
  await click('创建分类');
  await until('空分类创建',()=>category(title));
  check(categoryIds(title)===''&&field('单元名称')?.value==='花瓣分枝'&&(await library.list()).length===3,
    '创建空分类无需 CP，不创建单元或改变当前选择');
  await selectUnit('对角山折');
  await until('根单元平折完成',()=>document.querySelector('.hy-view [data-surface-status="verified"]'));
  await fill('所属分类',title);
  await click('保存修改');
  await until('三级目录移入分类',()=>categoryIds(title)===path);
  const branchSnapshot=async()=>{
    const items=await library.list();
    return JSON.stringify(items.map(({id,parentId,relation,depth,cp,solutions})=>({id,parentId,relation,depth,cp,solutions}))
      .sort((a,b)=>a.id.localeCompare(b.id)));
  };
  const beforeDelete=await branchSnapshot();
  check((await library.list()).some(item=>item.solutions?.length),'整条递归分支归类，包含实际保存的层序');
  await selectUnit('末端花心');
  const inherited=field('所属分类');
  check(!inherited||inherited.disabled,'下级不能单独改变所属分类');
  await toggle('收起分类 '+title);
  check(!units().length&&!!category(title),'收起分类时隐藏整条分支并保留标题');
  await fill('搜索单元',title);
  await until('命中分类标题显示整组',()=>categoryIds(title)===path);
  await fill('搜索单元','');
  await until('清空查询恢复分类折叠',()=>!!category(title)&&!units().length);
  await toggle('展开分类 '+title);
  check(categoryIds(title)===path,'搜索分类标题显示整组，清空后恢复折叠，再展开保留三级结构');
  await toggle('管理分类 '+title);
  await fill('分类标题',renamed);
  await click('保存标题');
  await until('重命名分类',()=>categoryIds(renamed)===path);
  check(!category(title),'修改标题后整组迁移且旧标题消失');
  await toggle('管理分类 '+renamed);
  await click('删除分类');
  await click('仅删除分类');
  await until('整组回到未分类',()=>!category(renamed)&&categoryIds('')===path);
  check(await branchSnapshot()===beforeDelete,'仅删除分类保留全部单元、递归关系、CP 和层序');
  const geometry=async()=>JSON.stringify((await library.list()).map(({id,depth,cp,solutions})=>({id,depth,cp,solutions}))
    .sort((a,b)=>a.id.localeCompare(b.id)));
  const beforeRelation=await geometry();
  await selectUnit('花瓣分枝');
  await fill('与上级的关系','expand');
  check(field('层数')?.value==='2','编辑已存关系时不自动改写层数');
  await click('保存修改');
  await until('更新关系和子树缩进',()=>branch('花瓣分枝')?.relation==='expand'&&branch('末端花心')?.indent==='2');
  check(branch('花瓣分枝')?.indent==='1'&&branch('末端花心')?.level==='2'&&
    (await library.list()).find(item=>item.id===childId)?.relation==='expand'&&await geometry()===beforeRelation,
    '切换结构扩充后整条子树增加一级缩进，原层数、CP 和层序不变');
  await selectUnit('末端花心');
  await fill('上级单元',first.id);
  await click('保存修改');
  await until('原上级变为叶节点',()=>!document.querySelector('button[aria-label="收起 花瓣分枝"],button[aria-label="展开 花瓣分枝"]'));
  const moved=await library.list();
  check(moved.length===3&&moved.find(item=>item.id===leafId)?.parentId===first.id,'修改上级后保留单元编号和记录总数');
  await fill('上级单元','');
  await click('保存修改');
  await until('恢复顶层',()=>branch('末端花心')?.level==='0');
  const detached=(await library.list()).find(item=>item.id===leafId);
  check(detached&&!detached.parentId&&!detached.relation&&branch('末端花心')?.indent==='0'&&
    await geometry()===beforeRelation,'移回顶层清除上级与关系，保留层数、CP 和层序');
  await fill('上级单元',first.id);
  await click('取消');
  check(field('上级单元')?.value===''&&!field('与上级的关系'),'取消挂接不会预设类型或改变原目录');
  await fill('上级单元',first.id);
  await toggle('局部整形');
  check(field('上级单元')?.value===first.id&&field('与上级的关系')?.value==='shape'&&
    field('层数')?.value==='3','手工挂接已有单元时可选择类型，沿用作者记录的层数');
  await click('保存修改');
  await until('挂接整形',()=>branch('末端花心')?.relation==='shape');
  check(await geometry()===beforeRelation,'挂接已有单元不改 CP 或层序');
  close();
  await until('关闭目录',()=>button('打开紫阳花单元库'));
  const [legacy]=await library.save({name:'旧版分枝',parentId:first.id,depth:null,cp:first.cp,family:'',notes:'',side:'both'});
  await click('打开紫阳花单元库');
  await selectUnit('旧版分枝');
  check(!legacy.relation&&field('与上级的关系')?.value===''&&field('层数')?.value==='',
    '读取旧下级时不擅自推断关系和层数');
  await click('添加下级');
  await toggle('结构扩充');
  check(field('上级单元')?.value===legacy.id&&field('层数')?.value==='','未知上级层数时结构扩充仍留空');
  await fill('单元名称','未保存的扩充');
  unit('旧版分枝')!.click();
  await click('放弃修改');
  await until('返回旧版分枝',()=>field('单元名称')?.value==='旧版分枝');
  check(!unit('未保存的扩充')&&(await library.list()).length===4,'放弃下级草稿不写入记录');
  const folded=()=>document.querySelector('.hy-view [data-surface-status="verified"]');
  const verified=()=>until('平折通过',folded);
  await click('新建单元');
  await click('粘贴 CP');
  await fill('CP 文本','1 0 0 90 0\n1 90 0 90 90\n1 90 90 0 90\n1 0 90 0 0\n3 30 0 30 90\n3 60 0 60 90');
  await click('载入 CP');
  await fill('单元名称','两种层序');
  await verified();
  await click('保存单元');
  await until('记录第一解',()=>unit('两种层序'));
  await verified();
  const firstSolution=(await library.list())[0].solutions?.[0];
  check(firstSolution?.layers.solutionIndex===0&&firstSolution.layers.solutionCount===2,'已保存第一解和解数');
  await click('调整层序');
  await click('下一解');
  await until('第二解',()=>field('层序解编号')?.value==='2');
  await click('采用层序');
  await verified();
  await click('保存修改');
  await verified();
  const two=(await library.list())[0].solutions;
  check(two?.length===2&&two[0].layers.solutionIndex===1&&two[1].layers.solutionIndex===0&&
    JSON.stringify(two[0].layers.faceOrders)!==JSON.stringify(two[1].layers.faceOrders),'同一单元保存两套不同的实际层序');
  await click('调整层序');
  await fill('上方纸面','0');
  await fill('下方纸面','2');
  await click('应用上下关系');
  await until('应用层序',()=>document.querySelector('[aria-label="已保存的上下关系"]'));
  await click('采用层序');
  await verified();
  await click('保存修改');
  await verified();
  close();
  await click('打开紫阳花单元库');
  await verified();
  await click('调整层序');
  const rule=await until('恢复上下关系',()=>document.querySelector('[aria-label="已保存的上下关系"]'));
  check(rule.textContent?.includes('F1 在 F3 上方')&&(await library.list())[0].solutions?.length===3,'重开后约束与其他层序方案均保留');
  await click('取消');
  const faceStack=(host='.hy-view')=>JSON.stringify(Array.from(document.querySelectorAll(host+' [data-tess-flat-face]'),
    el=>[el.getAttribute('data-tess-flat-face'),el.getAttribute('data-material'),el.getAttribute('points')]));
  const beforeSwap=(await library.list())[0],frontStack=faceStack();
  await click('背面');
  const backStack=faceStack();
  check(frontStack!==backStack&&!button('保存修改'),'临时查看背面只切换相机，不改动单元');
  await click('设为正面');
  check(faceStack()===backStack&&button('正面')?.getAttribute('aria-pressed')==='true','当前背面设为正面，保持实际露出的纸面');
  await click('背面');
  check(faceStack()===frontStack,'重新定义的背面对应原正面的实际纸层和颜色');
  await click('正面');
  await click('保存修改');
  await verified();
  const swapped=(await library.list())[0];
  check(swapped.swapSides===true&&JSON.stringify(swapped.cp)===JSON.stringify(beforeSwap.cp)&&
    JSON.stringify(swapped.solutions)===JSON.stringify(beforeSwap.solutions),'保存对调只改观察定义，不改变 CP、起始面、多个解和约束');
  close();await click('打开紫阳花单元库');await verified();
  check(faceStack()===backStack&&button('正面')?.getAttribute('aria-pressed')==='true','重开单元库使用已指定的正面');
  await click('调整层序');
  await until('侧面对应关系',()=>document.querySelector('.hyd-layers [aria-label="已保存的上下关系"]'));
  check(faceStack('.hyd-layers')===backStack&&document.querySelector('.hyd-layers [aria-label="已保存的上下关系"]')?.textContent?.includes('F3 在 F1 上方'),
    '指定正面后层序预览和相对上下关系使用同一方向');
  await click('背面');
  check(faceStack('.hyd-layers')===frontStack&&document.querySelector('.hyd-layers [aria-label="已保存的上下关系"]')?.textContent?.includes('F1 在 F3 上方'),
    '在调整窗口临时看背面，纸面和关系一起翻回');
  await click('取消');
  await click('对调正反面');
  check(faceStack()===frontStack,'再次对调可恢复原始方向');
  await click('保存修改');await verified();
  await fill('层序方案','1');
  await verified();
  await click('调整层序');
  check(field('层序解编号')?.value==='2'&&!document.querySelector('[aria-label="已保存的上下关系"]'),'切换回第二解并清除其他方案约束');
  await click('上移');
  await until('纸面上移',()=>field('层序解编号')?.value==='1');
  check(!!document.querySelector('.hyd-layers [data-surface-status="verified"]'),'上移会找到经验证的另一有效层序');
  await click('置底');
  await until('纸面置底',()=>field('层序解编号')?.value==='2');
  await fill('上方纸面','0');
  await fill('下方纸面','1');
  await click('应用上下关系');
  await until('矛盾关系拒绝',()=>document.querySelector('.hyd-layers [role="alert"]'));
  check(field('层序解编号')?.value==='2'&&!!document.querySelector('.hyd-layers [data-surface-status="verified"]'),'无解时保留原有合法选择');
  await click('取消');
  await click('粘贴 CP');
  await fill('CP 文本','3 0 0 2 0');
  await click('载入 CP');
  await click('替换 CP');
  check(!folded()&&!field('层序方案')&&document.body.innerText.includes('缺少纸张边界'),'替换为局部 CP 立即撤下旧纸面和旧层序');
  close();
  await until('关闭临时草稿',()=>button('打开紫阳花单元库'));
  const [saved]=await library.list();
  const unnumbered=structuredClone(saved.solutions!.find(s=>s.layers.solutionIndex===1)!);
  delete unnumbered.layers.solutionIndex;
  const [record]=await library.save({...saved,solutions:[unnumbered]},saved);
  await click('打开紫阳花单元库');
  await verified();
  check(document.querySelector('.hyd-fold-caption')?.textContent?.includes('第 2 解'),'无编号记录通过真实重叠面关系找到原解');
  close();
  await until('关闭重算结果',()=>button('打开紫阳花单元库'));
  const mismatch=structuredClone(unnumbered);
  mismatch.layers.solutionIndex=0;
  await library.save({...record,solutions:[mismatch]},record);
  await click('打开紫阳花单元库');
  await until('不匹配的解拒绝显示',()=>document.body.innerText.includes('重算结果与记录的层序不一致'));
  check(!folded(),'重算关系与记录不符时不展示错误纸面');
  await click('新建分类');
  await fill('分类标题','花心');
  await click('创建分类');
  await toggle('在花心中新建单元');
  await click('粘贴 CP');
  await fill('CP 文本',sampleCP);
  await click('载入 CP');
  await fill('单元名称','折瓣草稿');
  await click('新建分类');
  await fill('分类标题','叶片');
  await click('创建分类');
  check(field('所属分类')?.value==='花心'&&field('单元名称')?.value==='折瓣草稿'&&!!button('保存单元'),
    '分类加号新建后再建另一个分类，不改动已归类的草稿');
  await click('保存单元');
  await until('保存分类加号下新建的单元',()=>category('花心')?.textContent?.includes('折瓣草稿'));
  check((await library.catalog()).categories.includes('叶片')&&categoryIds('叶片')==='','空分类和带内容分类可以共存');
  root.unmount();
  output.hidden=false;
  output.textContent=JSON.stringify({passed:true,checks},null,2);
}
void run().catch(error=>{
  output.hidden=false;
  output.textContent=JSON.stringify({passed:false,checks,error:error instanceof Error?error.stack:String(error)},null,2);
});
