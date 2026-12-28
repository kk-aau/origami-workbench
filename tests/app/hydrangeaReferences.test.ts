import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HydrangeaLibrary,decodeCatalog,encodeCatalog} from '../../src/app/hydrangeaLibrary';
import {categoryKey,categoryPaths} from '../../src/app/hydrangeaCategories';
import {encodeUnitBackup,publicReference,publicReferences,referencePath,linkedUnits,referenceNotes,referenceCategories,missingReferenceCategories} from '../../src/app/hydrangeaReferences';
import {blankDoc,line} from '../../src/app/state';

function memory(){
  let raw:string|null=null;
  return new HydrangeaLibrary({
    async getItemAsync(){return raw;},
    async compareAndSetAsync(_key,before,value){if(raw!==before)return false;raw=value;return true;}
  });
}

test('图录的 28 个名称可独立归档，待补条目不参与插入或平折',async()=>{
  const catalog=referenceCategories(),groups=new Map<string,number>();
  assert.equal(publicReferences.length,28);
  for(const item of publicReferences){
    groups.set(item.group,(groups.get(item.group)??0)+1);
    assert.equal(publicReference(item.id),item);
    assert.ok(referenceNotes(item).includes('https://'));
    const slot=catalog.referenceSlots?.find(slot=>slot.referenceId===item.id);
    assert.equal(slot?.category,categoryKey(referencePath(item)));
  }
  assert.deepEqual([...groups.values()],[7,7,1,9,4]);
  const backup=encodeUnitBackup(catalog);
  const json=JSON.parse(backup);
  assert.equal(json.referenceDirectory.entries.length,28);
  assert.deepEqual(json.referenceDirectory.categoryPaths,catalog.categoryPaths);
  assert.equal(json.referenceSlots.length,28);
  assert(!json.referenceDirectory.entries.some((e:any)=>e.cp));
  const target=memory();
  await target.mergeCatalog(decodeCatalog(backup));
  assert.deepEqual(await target.list(),[]);
  assert.deepEqual(encodeUnitBackup(await target.catalog()),backup);
});

test('单独归类和批量收录可叠加，保留改过的路径和同名异分支',async()=>{
  const library=memory(),item=publicReference('cfw-7')!;
  await library.mergeCatalog(referenceCategories([item]));
  const changed=await library.renameCategory('公开图录','笔记');
  const filled=await library.mergeCatalog(missingReferenceCategories(changed));
  assert.equal(filled.referenceSlots?.length,28);
  assert.equal(filled.referenceSlots?.find(s=>s.referenceId===item.id)?.category,'笔记 › 基本形及变体 › 基本形 C');
  assert(filled.categories.includes('公开图录 › 基本形及变体 › 基本形 C'));
  assert.deepEqual(await library.mergeCatalog(missingReferenceCategories(filled)),filled);
  assert.deepEqual(decodeCatalog(encodeUnitBackup(filled)),filled);
});

test('关联仅增加图录编号，撤销关联恢复待补，导入后空分类仍在',async()=>{
  const store=memory(),unit=blankDoc('原单元');
  unit.segments.push(line([0,0],[100,100],'M'));
  await store.ensureCategoryPath(['我的','空分类']);
  const initial=await store.saveUnit({name:'原单元',category:'我的',cp:unit,notes:'原备注',family:'叶',depth:2,side:'back',swapSides:true});
  const source=initial.entries[0];
  await store.mergeCatalog(referenceCategories());
  const bound=await store.saveUnit({...source,referenceId:'cfw-7'},source);
  const latest=bound.entries[0];
  assert.deepEqual({...latest,updated:source.updated,revision:source.revision},{...source,referenceId:'cfw-7'});
  const target=memory(),backup=encodeUnitBackup(bound);
  await target.mergeCatalog(decodeCatalog(backup));
  const restored=await target.catalog();
  assert.deepEqual(restored,bound);
  assert.deepEqual(linkedUnits(restored.entries).get('cfw-7'),[latest]);
  assert.equal(categoryPaths(restored).some(parts=>parts.join('/')==='我的/空分类'),true);
  const cleared=await target.saveUnit({...latest,referenceId:undefined},latest);
  assert.equal(linkedUnits(cleared.entries).size,0);
  assert.equal(cleared.referenceSlots?.length,28);
  assert.deepEqual(decodeCatalog(encodeCatalog(cleared)),cleared);
});
