import test from 'node:test';
import assert from 'node:assert/strict';
import {catalogFromPaths,categoryKey,categoryAncestors,categoryPaths,categorySubset} from '../../src/app/hydrangeaCategories';
import {HydrangeaLibrary,decodeCatalog,encodeCatalog,workUnitSnapshot,type UnitInput} from '../../src/app/hydrangeaLibrary';

function memory(){
  return {
    raw:null as string|null,
    async getItemAsync(){return this.raw;},
    async compareAndSetAsync(_key:string,expected:string|null,value:string){
      if(this.raw!==expected) return false;
      this.raw=value;
      return true;
    }
  };
}
const input:UnitInput={name:'花',family:'',depth:null,notes:'',side:'both',cp:{
  name:'花',paper:{width:1,height:1},segments:[{id:'a',a:[0,0],b:[1,1],assignment:'V',angle:90}]
}};

test('跨级调整联动顶层单元，删除分类时条目与子分类均提升',async()=>{
  const lib=new HydrangeaLibrary(memory());
  const path=['甲','花','叶'],category=categoryKey(path);
  const saved=await lib.saveUnit({...input,category,referenceId:'petal-1'},undefined,path);
  assert.deepEqual(categoryAncestors(saved,category),['甲','甲 › 花',category]);
  const [child]=await lib.save({...input,parentId:saved.entries[0].id});
  await lib.save({...input,category:'甲 › 花'});
  await lib.createCategory('乙');
  await lib.createCategory('花',undefined,'乙');
  await assert.rejects(lib.moveCategory('甲 › 花','乙'),/重复/);
  await assert.rejects(lib.moveCategory('甲',category),/自身/);
  await assert.rejects(lib.removeCategory('甲',saved),/刷新/);
  await lib.renameCategory('甲 › 花','枝');
  const moved=await lib.moveCategory('甲 › 枝','乙');
  assert.deepEqual(moved.entries.map(e=>e.category),['乙 › 枝',undefined,'乙 › 枝 › 叶']);
  const result=await lib.removeCategory('乙 › 枝',moved);
  assert.deepEqual(result.entries.map(e=>e.category),['乙',undefined,'乙 › 叶']);
  assert.deepEqual(result.entries[1],child);
  assert.equal(result.entries[2].revision,4);
  assert.equal(result.entries[2].referenceId,'petal-1');
  assert.deepEqual(await lib.catalog(),result);
  await lib.moveCategory('乙 › 叶',undefined,result);
  await lib.removeCategory('乙 › 花');
  assert.equal((await lib.catalog()).categoryPaths,undefined);
});

test('旧平级标题不拆分，碰撞、删除提升冲突、孤儿和损坏路径均原子拒绝',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const flat=await lib.createCategory('甲 › 花');
  assert.deepEqual(categoryPaths(flat),[['甲 › 花']]);
  const tree=await new HydrangeaLibrary(memory()).ensureCategoryPath(['甲','花']);
  const before=store.raw;
  await assert.rejects(lib.mergeCatalog(tree));
  await assert.rejects(lib.ensureCategoryPath(['甲','花']));
  assert.equal(store.raw,before);
  const backup=JSON.parse(encodeCatalog(tree));
  assert.equal(backup.version,3);
  for(const invalid of [{version:2},{categoryPaths:null},{categories:['甲 › 花'],categoryPaths:[['甲','花']]},
    {categoryPaths:[['甲'],['乙','花']]},{categories:['甲','甲'],categoryPaths:[['甲'],['甲']]}])
    assert.throws(()=>decodeCatalog(JSON.stringify({...backup,...invalid})));
  await lib.ensureCategoryPath(['甲','枝','叶']);
  const current=await lib.createCategory('叶',undefined,'甲');
  await assert.rejects(lib.removeCategory('甲 › 枝'));
  assert.deepEqual(await lib.catalog(),current);
});

test('图录单元随作品快照独立保存，完整备份保留空分类，单件备份保留祖先',async()=>{
  const units=new HydrangeaLibrary(memory()),works=new HydrangeaLibrary(memory(),'work');
  const path=['甲'.repeat(80),'乙'],category=categoryKey(path);
  await assert.rejects(units.saveUnit({...input,category:'甲'},undefined,path));
  await assert.rejects(units.saveUnit({...input,category,referenceId:'?'},undefined,path));
  assert.deepEqual((await units.catalog()).categories,[]);
  const {entries:[root]}=await units.saveUnit({...input,category,referenceId:'flower'},undefined,path);
  const work={author:'',units:[workUnitSnapshot(root)]};
  await assert.rejects(works.saveUnit({...input,referenceId:'flower',work}));
  await works.saveUnit({...input,work,category:'作品 › 一'},undefined,['作品','一']);
  const all=await works.ensureCategoryPath(['作品','空']);
  const backup=encodeCatalog(all,'work');
  assert.equal(JSON.parse(backup).version,2);
  const target=new HydrangeaLibrary(memory(),'work');
  await target.mergeCatalog(decodeCatalog(backup,'work'));
  assert.deepEqual(await target.catalog(),all);
  const subset=categorySubset(all,all.entries);
  assert.deepEqual(subset.categoryPaths,[['作品'],['作品','一']]);
  await target.renameCategory('作品','归档');
  const [copy]=(await target.catalog()).entries[0].work!.units;
  assert.equal(copy.category,category);
  assert.equal(copy.referenceId,'flower');
});

test('同时改名与移动只写一次，两个中间位置都重名也可提交',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  await lib.ensureCategoryPath(['甲','枝']);
  await lib.ensureCategoryPath(['乙','花']);
  const before=await lib.saveUnit({...input,category:'甲 › 花'},undefined,['甲','花']);
  await assert.rejects(lib.relocateCategory('甲 › 花','枝','甲 › 花',before));
  await assert.rejects(lib.relocateCategory('甲 › 花','花','乙',before));
  const result=await lib.relocateCategory('甲 › 花','枝','乙',before);
  assert.equal(result.entries[0].revision,2);
  assert.equal(result.entries[0].category,'乙 › 枝');
  assert.deepEqual(result,await lib.catalog());
});

test('待补图录跟随分类变化，保存和删除 CP 均保留图录归属',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const initial=await lib.ensureCategoryPath(['花','瓣']);
  const assigned=await lib.assignReference('petal','花 › 瓣',initial);
  assert.deepEqual(assigned.entries,[]);
  await assert.rejects(lib.assignReference('petal','',initial),/刷新/);
  await lib.createCategory('乙');
  await lib.ensureCategoryPath(['丙','叶']);
  const moved=await lib.relocateCategory('花','新','乙');
  assert.equal(moved.referenceSlots![0].category,'乙 › 新 › 瓣');
  const saved=await lib.saveUnit({...input,referenceId:'petal',category:'乙 › 新 › 瓣'});
  await lib.removeUnit(saved.entries[0]);
  await lib.removeCategory('乙 › 新');
  await lib.removeCategory('乙 › 瓣');
  assert.equal((await lib.catalog()).referenceSlots![0].category,'乙');
  await lib.removeCategory('乙');
  await lib.removeCategory('丙');
  const flat=await lib.catalog();
  assert.deepEqual(flat.referenceSlots,[{referenceId:'petal',category:''}]);
  assert.equal(flat.categoryPaths,undefined);
  assert.equal(JSON.parse(store.raw!).version,3);
  assert.deepEqual(decodeCatalog(store.raw!),flat);
  const reassigned=await lib.assignReference('petal','叶',flat);
  assert.deepEqual(reassigned.referenceSlots,[{referenceId:'petal',category:'叶'}]);
});

test('图录分类合并幂等，拒绝旧版、作品、重复、孤儿及跨库分类冲突',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store),works=new HydrangeaLibrary(memory(),'work');
  const slot={referenceId:'petal',category:'甲'},backup=catalogFromPaths([],[['甲']],[slot]);
  await lib.mergeCatalog(backup);
  const before=store.raw;
  assert.deepEqual(await lib.mergeCatalog(backup),backup);
  await assert.rejects(lib.mergeCatalog(catalogFromPaths([],[['乙']],[{...slot,category:'乙'}])),/分类与本地不同/);
  await assert.rejects(works.mergeCatalog(backup));
  await assert.rejects(works.assignReference('petal',''));
  await assert.rejects(lib.assignReference('bad!',''));
  await assert.rejects(lib.assignReference('petal','孤儿'));
  for(const invalid of [{version:1},{version:2},{referenceSlots:[slot,slot]},{referenceSlots:null},
    {referenceSlots:[{...slot,category:'孤儿'}]},{referenceSlots:[{...slot,referenceId:'BAD'}]}])
    assert.throws(()=>decodeCatalog(JSON.stringify({...JSON.parse(before!),...invalid})));
  assert.equal(store.raw,before);
  const next=await lib.mergeCatalog(catalogFromPaths([],[['乙']],[{referenceId:'leaf',category:'乙'}]));
  assert.deepEqual(next.referenceSlots,[slot,{referenceId:'leaf',category:'乙'}]);
  assert.equal(JSON.parse(encodeCatalog(catalogFromPaths([],[],[]))).version,2);
});
