import test from 'node:test';
import assert from 'node:assert/strict';
import {workUnitSnapshot,encodeCatalog,decodeCatalog,makeHydrangeaSolution,sameHydrangeaSolution,HydrangeaLibrary,unitCP,encodeUnits,decodeUnits,type UnitInput} from '../../src/app/hydrangeaLibrary';

function input(name='花瓣'):UnitInput {
  return {name,family:'花',notes:'示例',side:'both',depth:0,cp:{
    name:'工程',paper:{width:100,height:100},metadata:{other:true},
    segments:[
      {id:'1',a:[0,0],b:[1,1],angle:-80,assignment:'M'},
      {id:'2',a:[1,0],b:[0,1],angle:null,assignment:'A',displayColor:'#123abc'}
    ]
  }};
}
function memory(){
  return {
    raw:null as string|null,
    async getItemAsync(){return this.raw;},
    async compareAndSetAsync(key:string,expected:string|null,value:string){
      assert.equal(key,'zhezhi.hydrangea-library.v1');
      if(this.raw!==expected)return false;
      this.raw=value;
      return true;
    }
  };
}

test('允许没有纸边的局部折线，保留折角和辅助线，独立于原工程',()=>{
  const {cp}=input();
  const copy=unitCP(cp,'单元');
  assert.deepEqual(copy,{name:'单元',paper:cp.paper,segments:cp.segments});
  cp.segments[0].a[0]=3;
  cp.paper.width=4;
  assert.equal(copy.segments[0].a[0],0);
  assert.equal(copy.paper.width,100);
});
test('拒绝材料拓扑、空白、退化和折角冲突',()=>{
  const {cp}=input();
  assert.throws(()=>unitCP({...cp,metadata:{materialTopology:null}}));
  assert.throws(()=>unitCP({...cp,segments:cp.segments.slice(1)}));
  cp.segments[0].angle=10;
  assert.throws(()=>unitCP(cp));
  cp.segments[0].angle=null;
  cp.segments[0].a=[1,1];
  assert.throws(()=>unitCP(cp));
});
test('多窗口同时创建保留各自修改，旧版本不能覆盖或删除',async()=>{
  const store=memory(),a=new HydrangeaLibrary(store),b=new HydrangeaLibrary(store);
  await Promise.all([a.save(input('甲')),b.save(input('乙'))]);
  const units=await a.list();
  assert.equal(units.length,2);
  const old=units[1];
  const [saved]=await b.save(input('丙'),old);
  assert.equal(saved.id,old.id);
  assert.equal(saved.revision,2);
  await assert.rejects(a.save(input(),old));
  await assert.rejects(a.remove(old));
  assert.deepEqual(await a.remove(saved),[units[0]]);
});
test('备份往返、重复跳过、冲突整批拒绝，损坏存储拒写',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const units=await lib.save(input());
  const [first]=decodeUnits(encodeUnits(units));
  assert.deepEqual(await lib.merge([first]),units);
  const second={...first,id:'new'};
  await assert.rejects(lib.merge([second,{...first,notes:'修改'}]));
  assert.deepEqual(await lib.list(),units);
  assert.deepEqual(await lib.merge([second]),[second,first]);
  assert.throws(()=>encodeUnits([first,first]));
  store.raw='{';
  await assert.rejects(lib.save(input()));
  await assert.rejects(lib.merge(units));
  assert.equal(store.raw,'{');
});
test('旧版根单元兼容，允许同名与独立深度，移动时保留下级',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [root]=await lib.save(input());
  assert.equal(store.raw?.includes('parentId'),false);
  const [child]=await lib.save({...input(),parentId:root.id});
  const [leaf]=await lib.save({...input(),parentId:child.id});
  const before=store.raw;
  await assert.rejects(lib.remove(root),/请先移走下级单元/);
  await assert.rejects(lib.save({...root,parentId:leaf.id},root),/下级/);
  await assert.rejects(lib.save({...child,parentId:child.id},child),/自己/);
  await assert.rejects(lib.save({...input(),parentId:'missing'}),/不存在/);
  assert.equal(store.raw,before);
  const [moved]=await lib.save(input(),child);
  assert.equal('parentId' in moved,false);
  assert.deepEqual(await lib.remove(root),[moved,leaf]);
  await assert.rejects(lib.remove(child));
  assert.deepEqual(await lib.remove(leaf),[moved]);
});
test('完整树备份重复导入，损坏层级拒写',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [root]=await lib.save(input());
  const child={...root,id:'child',parentId:root.id};
  const tree=decodeUnits(encodeUnits([child,root]));
  assert.deepEqual(await lib.merge(tree),tree);
  assert.deepEqual(await lib.merge(tree),tree);
  const before=store.raw;
  await assert.rejects(lib.merge([{...root,id:'new',parentId:'missing'}]));
  await assert.rejects(lib.merge([{...root,id:'a',parentId:'b'},{...root,id:'b',parentId:'a'}]));
  assert.equal(store.raw,before);
  const bad=JSON.parse(before!);
  bad.entries[1].parentId='child';
  store.raw=JSON.stringify(bad);
  await assert.rejects(lib.save(input()),/下级/);
  assert.equal(store.raw,JSON.stringify(bad));
});
test('逆序深链不依赖调用栈',async()=>{
  const [root]=await new HydrangeaLibrary(memory()).save(input());
  const chain=Array.from({length:12000},(_,i)=>({...root,id:String(i),parentId:i?String(i-1):undefined})).reverse();
  assert.equal(decodeUnits(encodeUnits(chain)).length,chain.length);
});

function solved():import('../../src/core/types').FlatFoldResult {
  return {warnings:[],geometry:{status:'ready',message:'',startingFace:1,vertices:[[0,0],[1,0],[0,1]],faces:[[0,1,2],[0,1,2],[0,1,2]]},
    layers:{status:'solved',message:'内部信息',faceOrders:[[1,0,1],[2,0,1],[2,1,1]],faceOrder:[0,1,2],
      solutionCountExact:'9007199254740993',solutionIndex:2,calibratedContactPairs:3,
      constraints:[{face:2,side:'white'}],relativeConstraints:[{above:2,below:1}]}};
}
test('多个解与调整设置往返，首项为活动解，跳过计算缓存',async()=>{
  const result=solved(),first=makeHydrangeaSolution('甲',result);
  result.layers.constraints=[];
  const second=makeHydrangeaSolution('乙',result);
  const lib=new HydrangeaLibrary(memory());
  const units=await lib.save({...input(),solutions:[second,first]});
  assert.deepEqual(decodeUnits(encodeUnits(units))[0].solutions,[second,first]);
  assert.equal(first.startingFace,1);
  assert.equal(first.layers.solutionCountExact,'9007199254740993');
  assert.equal(first.layers.calibratedContactPairs,undefined);
  assert.equal(encodeUnits(units).includes('内部信息'),false);
  assert.equal(sameHydrangeaSolution(first,second),false);
  const other=structuredClone(first);
  other.layers.faceOrders!.reverse();
  other.name='甲副本';
  other.layers.solutionIndex=0;
  assert.equal(sameHydrangeaSolution(first,other),true);
  other.layers.faceOrders![0]=[1,2,-1];
  assert.equal(sameHydrangeaSolution(first,other),false);
});
test('无总数候选可保存，损坏的层序和约束不能覆盖原库',async()=>{
  const result=solved();
  delete result.layers.solutionCountExact;
  delete result.layers.solutionIndex;
  const good=makeHydrangeaSolution('甲',result);
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [unit]=await lib.save({...input(),solutions:[good]});
  const before=store.raw;
  for(const patch of [{status:'unknown'},{faceOrder:[0,0,1]},{faceOrders:[[0,1,1],[1,0,-1]]},
      {relativeConstraints:[{above:4,below:2}]},{constraints:[{face:1,side:'bad'}]},{solutionIndex:1,solutionCountExact:'1'}]){
    const bad={...good,layers:{...good.layers,...patch}} as typeof good;
    await assert.rejects(lib.save({...unit,solutions:[bad]},unit));
    assert.equal(store.raw,before);
  }
});

test('v1 读取不落盘，仅按顶层系列迁移，首次写入 v2',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [root]=await lib.save(input());
  const child={...root,id:'child',parentId:root.id,family:'子系列'};
  const another={...root,id:'another',family:'未分类'};
  const legacy=JSON.stringify({format:'zhezhi.hydrangea-library',version:1,entries:[child,root,another]});
  store.raw=legacy;
  const catalog=await lib.catalog();
  assert.deepEqual(catalog,{entries:[child,{...root,category:'花'},another],categories:['花']});
  assert.equal(store.raw,legacy);
  const changed=await lib.createCategory(' 空目录 ');
  assert.equal(JSON.parse(store.raw!).version,2);
  assert.deepEqual(changed.categories,['花','空目录']);
  assert.deepEqual(decodeCatalog(encodeCatalog(changed)),changed);
});
test('分类改名和撤销不改系列、层序、后代，拒绝过期修改',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store),other=new HydrangeaLibrary(store);
  await lib.createCategory('大类');
  const [root]=await lib.save({...input(),category:'大类',solutions:[makeHydrangeaSolution('甲',solved())]});
  const [child]=await lib.save({...input(),parentId:root.id});
  const [leaf]=await lib.save({...input(),parentId:child.id});
  const renamed=await other.renameCategory('大类','新类');
  const changed=renamed.entries.find(e=>e.id===root.id)!;
  assert.deepEqual(changed,{...root,category:'新类',updated:changed.updated,revision:2});
  await assert.rejects(lib.save(root,root));
  await assert.rejects(lib.save({...input(),category:'大类'}));
  await assert.rejects(lib.save({...input(),parentId:child.id,category:'新类'}));
  const removed=await lib.removeCategory('新类');
  const moved=removed.entries.find(e=>e.id===root.id)!;
  const {category,...unchanged}=root;
  assert.deepEqual(moved,{...unchanged,revision:3,updated:moved.updated});
  assert.deepEqual(removed.entries.filter(e=>e.parentId),[leaf,child]);
  assert.deepEqual(removed.categories,[]);
  await assert.rejects(lib.removeUnit(changed));
  assert.deepEqual((await lib.removeUnit(leaf)).entries,[child,moved]);
});
test('分类标题及损坏存储校验，失败不覆盖',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  await lib.createCategory('甲');
  await lib.createCategory('乙');
  const before=store.raw;
  for(const name of ['','   ','a\nb','\t甲',' 甲 ',' 未分类 ','文'.repeat(81)]) await assert.rejects(lib.createCategory(name));
  await assert.rejects(lib.renameCategory('乙','甲'));
  assert.equal(store.raw,before);
  for(const categories of [['甲',' 甲 '],null,['未分类']]){
    const bad=JSON.stringify({...JSON.parse(before!),categories});
    store.raw=bad;
    await assert.rejects(lib.createCategory('丙'));
    assert.equal(store.raw,bad);
  }
});
test('合并分类保留空分类、同名去重，冲突原子拒绝',async()=>{
  const lib=new HydrangeaLibrary(memory());
  await lib.createCategory('本地');
  const current=await lib.saveUnit({...input(),category:'本地'});
  const backup={...current,categories:['本地','空分类']};
  assert.deepEqual(await lib.mergeCatalog(backup),backup);
  assert.deepEqual(await lib.mergeCatalog(backup),backup);
  await assert.rejects(lib.mergeCatalog({categories:['本地','其他'],entries:[{...current.entries[0],notes:'冲突'}]}));
  await assert.rejects(lib.mergeCatalog({categories:[],entries:current.entries}));
  assert.deepEqual(await lib.catalog(),backup);
});

test('带层序的旧单元在首次修改前可重复导入，随后直接保存或删除',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [root]=await lib.save({...input(),solutions:[makeHydrangeaSolution('原解',solved())]});
  const v1=JSON.stringify({format:'zhezhi.hydrangea-library',version:1,entries:[root]});
  store.raw=v1;
  const catalog=await lib.catalog();
  assert.deepEqual(await lib.mergeCatalog(decodeCatalog(v1)),catalog);
  assert.equal(store.raw,v1);
  const [previous]=catalog.entries;
  const edited=await lib.saveUnit({...previous,notes:'已实折'},previous);
  assert.equal(edited.entries[0].category,'花');
  assert.deepEqual(edited.entries[0].solutions,root.solutions);
  store.raw=v1;
  assert.deepEqual(await lib.removeUnit(previous),{entries:[],categories:['花']});
});

test('分类确认期间另一个窗口已替换同名分组，旧确认不能改写新分组',async()=>{
  const store=memory(),a=new HydrangeaLibrary(store),b=new HydrangeaLibrary(store);
  await a.createCategory('分枝');
  const opened=await a.saveUnit({...input(),category:'分枝'});
  await b.renameCategory('分枝','原分枝');
  await b.createCategory('分枝');
  const current=await b.saveUnit({...input('新单元'),category:'分枝'});
  await assert.rejects(a.removeCategory('分枝',opened),/刷新/);
  await assert.rejects(a.renameCategory('分枝','错误覆盖',opened),/刷新/);
  await assert.rejects(a.createCategory('旧窗口',opened),/刷新/);
  assert.deepEqual(await a.catalog(),current);
});

test('用户自定正反面只作用于当前单元，原纸和全套层序在备份重开后不变',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [parent]=await lib.save({...input(),side:'both',solutions:[makeHydrangeaSolution('层序一',solved())]});
  const [child]=await lib.save({...input('第二轮'),parentId:parent.id,side:'back',solutions:parent.solutions});
  const [swapped]=await lib.save({...child,swapSides:true},child);
  assert.equal(swapped.swapSides,true);
  assert.equal(swapped.side,'back');
  assert.deepEqual(swapped.cp,child.cp);
  assert.deepEqual(swapped.solutions,child.solutions);
  const fresh=new HydrangeaLibrary(memory());
  const backup=decodeCatalog(encodeCatalog(await new HydrangeaLibrary(store).catalog()));
  const {entries}=await fresh.mergeCatalog(backup);
  assert.deepEqual(entries,[swapped,parent]);
  assert.equal(entries[1].swapSides,undefined);
  const [restored]=await fresh.save({...swapped,swapSides:false},swapped);
  assert.equal('swapSides' in restored,false);
  assert.deepEqual(restored.solutions,child.solutions);
});

test('旧库保持原有方向，非法正反标记不能覆盖存档',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [unit]=await lib.save(input());
  store.raw=JSON.stringify({format:'zhezhi.hydrangea-library',version:1,entries:[unit]});
  const [older]=await lib.list();
  assert.equal(older.swapSides,undefined);
  const original=store.raw;
  for(const bad of [null,'true',0,{}]){
    await assert.rejects(lib.save({...older,swapSides:bad as boolean},older),/正反面/);
    assert.equal(store.raw,original);
  }
  const [changed]=await lib.save({...older,swapSides:true},older);
  assert.equal(changed.swapSides,true);
  assert.equal(changed.category,unit.family);
});

test('整形与扩充只标注父子关系，独立保留层数、CP、正反面与层序',async()=>{
  const lib=new HydrangeaLibrary(memory());
  await lib.createCategory('分类');
  const [root]=await lib.save({...input(),category:'分类'});
  const [child]=await lib.save({...input('整形'),depth:7,parentId:root.id,relation:'shape',swapSides:true,
    solutions:[makeHydrangeaSolution('候选',solved())]});
  const [leaf]=await lib.save({...input('扩充'),depth:0,parentId:child.id,relation:'expand'});
  await lib.renameCategory('分类','新标题');
  const catalog=await lib.removeCategory('新标题');
  assert.deepEqual(catalog.entries.slice(0,2),[leaf,child]);
  const fresh=new HydrangeaLibrary(memory());
  assert.deepEqual(await fresh.mergeCatalog(decodeCatalog(encodeCatalog(catalog))),catalog);
  const [changed]=await fresh.save({...child,relation:'expand'},child);
  assert.deepEqual(changed,{...child,relation:'expand',revision:2,updated:changed.updated});
  await assert.rejects(fresh.save(child,child));
  assert.equal((await fresh.save({...changed,parentId:undefined,relation:undefined},changed))[0].relation,undefined);
});

test('旧 v1 和 v2 下级保持未标注，非法关系拒绝读写和导入',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [root]=await lib.save(input());
  const [child]=await lib.save({...input(),parentId:root.id,depth:10});
  for(const version of [1,2]){
    const raw=JSON.stringify({format:'zhezhi.hydrangea-library',version,entries:[child,root],...(version===2?{categories:[]}:{})});
    store.raw=raw;
    const catalog=await lib.catalog();
    assert.equal(encodeCatalog(catalog).includes('"relation"'),false);
    await assert.rejects(lib.save({...root,relation:'shape'}),/顶层/);
    for(const relation of ['other','',null,0,false,{}]){
      const bad={...child,relation:relation as UnitInput['relation']};
      await assert.rejects(lib.save(bad,child),/下级关系/);
      await assert.rejects(lib.mergeCatalog({...catalog,entries:[bad,catalog.entries[1]]}),/下级关系/);
      assert.throws(()=>decodeCatalog(JSON.stringify({...JSON.parse(raw),entries:[bad,root]})),/下级关系/);
    }
    assert.equal(store.raw,raw);
  }
});

test('分类确认时即使版本号未变，也能识别不同的父子关系',async()=>{
  const lib=new HydrangeaLibrary(memory());
  const [root]=await lib.save(input());
  const opened=await lib.saveUnit({...input(),parentId:root.id,relation:'shape'});
  const stale=structuredClone(opened);
  stale.entries[0].relation='expand';
  await assert.rejects(lib.createCategory('分类',stale),/刷新/);
  assert.deepEqual(await lib.catalog(),opened);
});

function separateLibraries(){
  const data=new Map<string,string>();
  const storage={
    async getItemAsync(key:string){return data.get(key)??null;},
    async compareAndSetAsync(key:string,expected:string|null,value:string){
      if((data.get(key)??null)!==expected)return false;
      data.set(key,value);
      return true;
    }
  };
  return {data,units:new HydrangeaLibrary(storage),works:new HydrangeaLibrary(storage,'work')};
}
const workInput=():UnitInput=>({...input('盛放'),work:{author:'',units:[]}});
const workKey='zhezhi.hydrangea-works.v1',unitKey='zhezhi.hydrangea-library.v1';

test('作品库独立保存，删除来源后关联快照仍保留多套层序、分类与分支信息',async()=>{
  const {data,units,works}=separateLibraries();
  await units.createCategory('原分类');
  const [root]=await units.save({...input(),category:'原分类'});
  const result=solved(),first=makeHydrangeaSolution('原解',result);
  result.layers.constraints=[];
  const [child]=await units.save({...input(),parentId:root.id,relation:'expand',swapSides:true,
    solutions:[first,makeHydrangeaSolution('调整',result)]});
  const [leaf]=await units.save({...input(),parentId:child.id,relation:'shape'});
  const original=data.get(unitKey);
  const catalog=await works.saveUnit({...workInput(),solutions:child.solutions,work:{author:'作者',units:[root,leaf,child]}});
  assert.equal(data.get(unitKey),original);
  assert.equal(JSON.parse(data.get(workKey)!).format,'zhezhi.hydrangea-works');
  assert.equal(JSON.parse(data.get(workKey)!).version,1);
  await units.remove(leaf);
  await units.remove(child);
  await units.remove(root);
  await units.removeCategory('原分类');
  child.cp.segments[0].a[0]=77;
  child.solutions![0].name='修改';
  const saved=await works.catalog();
  assert.deepEqual(saved,catalog);
  assert.equal(saved.entries[0].work!.units[2].solutions![0].name,'原解');
  assert.equal(saved.entries[0].work!.units[2].cp.segments[0].a[0],0);
  const backup=decodeCatalog(encodeCatalog(saved,'work'),'work');
  const fresh=separateLibraries();
  assert.deepEqual(await fresh.works.mergeCatalog(backup),catalog);
  assert.deepEqual(await fresh.works.mergeCatalog(backup),catalog);
  assert.equal(fresh.data.has(unitKey),false);
});

test('作品允许单独选择下级快照，拒绝重复、自指、成环、嵌套作品和无效作者',async()=>{
  const {works,units,data}=separateLibraries();
  const [root]=await units.save(input());
  const [child]=await units.save({...input(),parentId:root.id,relation:'shape'});
  const [work]=await works.save({...workInput(),work:{author:'',units:[child]}});
  assert.deepEqual(work.work!.units,[child]);
  const before=data.get(workKey);
  for(const snapshots of [[root,root],[{...root,parentId:root.id}],[{...root,parentId:child.id},child],[work]]){
    await assert.rejects(works.save({...work,work:{author:'',units:snapshots}},work));
  }
  await assert.rejects(works.save({...work,work:{author:'字'.repeat(121),units:[]}},work),/作者/);
  await assert.rejects(works.save({...work,parentId:root.id},work),/作品/);
  await assert.rejects(works.save({...work,relation:'expand'},work),/作品/);
  assert.equal(data.get(workKey),before);
});

test('单元与作品备份、记录不可混用，损坏的作品库拒写',async()=>{
  const {works,units,data}=separateLibraries();
  const wc=await works.saveUnit(workInput()),uc=await units.saveUnit(input());
  const before=new Map(data);
  assert.throws(()=>decodeCatalog(data.get(workKey)!),/作品库备份/);
  assert.throws(()=>decodeCatalog(data.get(unitKey)!,'work'),/单元库备份/);
  assert.throws(()=>encodeCatalog(wc),/作品/);
  assert.throws(()=>encodeCatalog(uc,'work'),/作品/);
  await assert.rejects(works.mergeCatalog(uc));
  await assert.rejects(units.mergeCatalog(wc));
  await assert.rejects(works.save(input()));
  await assert.rejects(units.save(workInput()));
  assert.deepEqual(data,before);
  const bad=JSON.parse(data.get(workKey)!);
  bad.entries[0].work.units=[null];
  data.set(workKey,JSON.stringify(bad));
  await assert.rejects(works.createCategory('新分类'),/作品库读取失败/);
  assert.equal(data.get(workKey),JSON.stringify(bad));
  assert.deepEqual(await units.catalog(),uc);
});

test('作品分类改名、撤销和并发更新保护不影响关联单元分类',async()=>{
  const {units,works}=separateLibraries();
  await units.createCategory('初稿');
  const [linked]=await units.save({...input(),category:'初稿'});
  await works.createCategory('初稿');
  const [work]=await works.save({...workInput(),category:'初稿',work:{author:'作者',units:[linked]}});
  const renamed=await works.renameCategory('初稿','成品');
  assert.equal(renamed.entries[0].category,'成品');
  await assert.rejects(works.removeUnit(work),/作品已更新/);
  await assert.rejects(works.saveUnit(work,work),/作品已更新/);
  const {entries:[current]}=await works.removeCategory('成品');
  assert.equal(current.category,undefined);
  assert.deepEqual(current.work,work.work);
  assert.equal(current.revision,3);
  await assert.rejects(works.merge([{...current,notes:'不同内容'}]),/作品编号/);
  assert.deepEqual(await works.removeUnit(current),{entries:[],categories:[]});
  assert.deepEqual(await units.list(),[linked]);
});

test('同一作品允许跨时点父子反转，但拒绝版本一致的环',async()=>{
  const {units,works}=separateLibraries();
  const [a]=await units.save(input('甲'));
  const [b]=await units.save({...input('乙'),parentId:a.id});
  const oldB={...b,source:{parentName:a.name,parentRevision:a.revision}};
  const [work]=await works.save({...workInput(),work:{author:'',units:[oldB]}});
  const [moved]=await units.save({...b,parentId:undefined},b);
  const [newA]=await units.save({...a,parentId:moved.id},a);
  const latest={...newA,source:{parentName:moved.name,parentRevision:moved.revision}};
  const [updated]=await works.save({...work,work:{author:'',units:[...work.work!.units,latest]}},work);
  assert.deepEqual(updated.work!.units,[oldB,latest]);
  const cycle=[{...oldB,source:{parentName:newA.name,parentRevision:newA.revision}},
    {...latest,source:{parentName:b.name,parentRevision:b.revision}}];
  await assert.rejects(works.save({...updated,work:{author:'',units:cycle}},updated),/下级/);
  assert.deepEqual(await works.list(),[updated]);
});

test('作品中单独保存的下级冻结原分类、上级名称和版本，支持无分类和旧版快照',async()=>{
  const {units,works}=separateLibraries();
  await units.createCategory('旧类');
  const [a]=await units.save({...input('甲'),category:'旧类'});
  const [b]=await units.save({...input('乙'),parentId:a.id});
  const [c]=await units.save({...input('丙'),parentId:b.id});
  const saved=workUnitSnapshot(c,b,'旧类');
  await works.save({...workInput(),work:{author:'',units:[saved]}});
  await units.renameCategory('旧类','新类');
  await units.save({...b,name:'新乙'},b);
  assert.deepEqual(saved.source,{parentName:'乙',parentRevision:b.revision,category:'旧类'});
  const backup=decodeCatalog(encodeCatalog(await works.catalog(),'work'),'work');
  assert.deepEqual(backup.entries[0].work!.units,[saved]);
  assert.equal(workUnitSnapshot(c,b,'').source?.category,undefined);
  assert.deepEqual(workUnitSnapshot(c),c);
  assert.throws(()=>workUnitSnapshot(c,a),/不匹配/);
  for(const source of [null,{parentName:'',parentRevision:1},{parentName:'甲',parentRevision:0},
    {parentName:'甲',parentRevision:1,category:'未分类'}]){
    const bad={...saved,source} as typeof saved;
    await assert.rejects(works.save({...workInput(),work:{author:'',units:[bad]}}));
  }
  await assert.rejects(works.save({...workInput(),work:{author:'',units:[{...a,source:saved.source}]}}));
  await assert.rejects(works.save({...workInput(),work:{author:'',units:[{...saved,parentId:c.id}]}}));
});
