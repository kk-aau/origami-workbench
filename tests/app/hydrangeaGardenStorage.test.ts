import test from 'node:test';
import assert from 'node:assert/strict';
import {defaultAngle,type Doc,type Point} from '../../src/core/types';
import {cornerPlanner,cornerTarget,sameCorners,sameCornerSheet,turnCorners,putCorner,sameTarget} from '../../src/app/hydrangeaCorner';
import {categorySubset} from '../../src/app/hydrangeaCategories';
import {assembleCorners} from '../../src/app/hydrangeaCornerGeometry';
import {gardenPlanner} from '../../src/app/hydrangeaGarden';
import {gardenBasis} from '../../src/app/hydrangeaGardenBasis';
import {assembleGarden} from '../../src/app/hydrangeaGardenGeometry';
import {cornerSnapshot,gardenSnapshot} from '../../src/app/hydrangeaGardenStorage';
import type {CornerPlan,GardenPlan} from '../../src/app/hydrangeaGardenTypes';
import {HydrangeaLibrary,decodeCatalog,encodeCatalog,type HydrangeaUnit} from '../../src/app/hydrangeaLibrary';

function library(){
  const storage={
    raw:null as string|null,writes:0,
    async getItemAsync(){return this.raw;},
    async compareAndSetAsync(key:string,expected:string|null,value:string){
      assert.equal(key,'zhezhi.hydrangea-works.v1');
      if(this.raw!==expected)return false;
      this.writes++;
      this.raw=value;
      return true;
    }
  };
  return {storage,works:new HydrangeaLibrary(storage,'work')};
}

function source(rings:number):HydrangeaUnit {
  const cp=gardenBasis(rings);
  return {id:'unit'+rings,revision:1,updated:'2026-12-27T00:00:00.000Z',name:cp.name,cp,
    family:'',side:'both',depth:null,notes:''};
}
const cell=(rings:number)=>({rings,unitId:'unit'+rings});
function design(rings=[[2,0],[3,2]],gapX=1,gapY=2){
  const sources=new Map([...new Set(rings.flat())].map(n=>[n,source(n)]));
  const garden:GardenPlan={version:1,gapX,gapY,cells:rings.map(row=>row.map(cell))};
  const {cp}=assembleGarden(rings.map(row=>row.map(n=>sources.get(n)!.cp)),gapX,gapY);
  return {...source(2),id:'plan',name:'花阵',cp,work:{author:'作者',units:[...sources.values()],garden}};
}

test('花阵单件和整库备份保留布局、来源及另选的参考单元，重复合并不写入，作者可单独修改',async()=>{
  const {works,storage}=library(),entry=design();
  const {work}=entry;
  work.units.push(source(4));
  // 同一来源可以在旧库中有不同的线段端点顺序。
  for(const s of work.units[0].cp.segments)[s.a,s.b]=[s.b,s.a];
  const {entries:[saved]}=await works.saveUnit({...entry,category:'组 › 子'},undefined,['组','子']);
  work.garden.cells[0][0].rings=8;
  work.units[0].cp.segments.length=0;
  const catalog=await works.catalog();
  assert.deepEqual(catalog.entries,[saved]);
  assert.deepEqual(saved.work!.garden,design().work.garden);
  assert.equal(saved.work!.units.length,4);
  assert.equal(JSON.parse(storage.raw!).version,3);
  const [ordinary]=await works.save({...entry,work:{author:'',units:[]}});
  const mixed=await works.catalog(),single=categorySubset(mixed,[saved]);
  const fresh=library();
  for(const data of [single,mixed]){
    const backup=encodeCatalog(data,'work');
    assert.equal(JSON.parse(backup).version,3);
    assert.throws(()=>decodeCatalog(JSON.stringify({...JSON.parse(backup),version:2}),'work'));
    const incoming=decodeCatalog(backup,'work');
    assert.deepEqual(await fresh.works.mergeCatalog(incoming),data);
    const writes=fresh.storage.writes;
    assert.deepEqual(await fresh.works.mergeCatalog(incoming),data);
    assert.equal(fresh.storage.writes,writes);
  }
  const [edited]=await works.save({...saved,work:{...saved.work!,author:'新作者'}},saved);
  assert.deepEqual(edited.work,{...saved.work!,author:'新作者'});
  assert.equal(edited.revision,2);
  const next=design([[1,1]],1,0);
  const [changed]=await works.save({...edited,work:next.work,cp:next.cp},edited);
  assert.deepEqual((await works.list())[0].work,next.work);
  await assert.rejects(works.mergeCatalog(single),/编号/);
  await works.remove(changed);
  assert.equal(JSON.parse(storage.raw!).version,2);
  assert.equal(JSON.parse(encodeCatalog(categorySubset(mixed,[ordinary]),'work')).version,1);
});

test('方瓣 C 可独立密排，十圈花与过渡留白可同排，旧版作品库拒绝混入布局',()=>{
  for(const entry of [design([[1,1]],0,0),design([[0,10]],2,1)]){
    const text=encodeCatalog({entries:[entry],categories:[]},'work');
    assert.deepEqual(decodeCatalog(text,'work').entries[0].work,entry.work);
    for(const version of [1,2])assert.throws(()=>decodeCatalog(JSON.stringify({...JSON.parse(text),version}),'work'));
    const bad=JSON.parse(text);
    delete bad.entries[0].work.garden;
    assert.throws(()=>decodeCatalog(JSON.stringify(bad),'work'));
  }
});

test('保存和导入拒绝无效矩阵、间距、模式、圈数或快照引用，不覆盖已有记录',async()=>{
  const {works,storage}=library(),entry=design();
  const [saved]=await works.save(entry);
  const before=storage.raw;
  const badPlans:unknown[]=[null,{version:2},{gapX:-1},{gapX:0.5},{gapY:3},{gapY:'1'},
    ...[[],[[]],[[cell(2)],[]],[[cell(2)],null],[new Array(1)],[[null]],[[cell(0)]],
      [[cell(1),cell(0)]],[[cell(1),cell(2)]],[[cell(-1)]],[[cell(2.5)]],[[cell(11)]],
      [[{rings:2,unitId:'missing'}]],[[cell(2),{rings:3,unitId:'unit2'}]],
      [[cell(2),{rings:2,unitId:'other'}]]].map(cells=>({cells}))];
  for(const patch of badPlans){
    const data=JSON.parse(before!);
    const item=data.entries[0];
    item.work.units.push(source(1),{...source(2),id:'other'});
    item.work.garden=patch===null?null:{...item.work.garden,...patch as object};
    assert.throws(()=>gardenSnapshot(item.work.garden,item.work.units));
    await assert.rejects(works.save(item,saved));
    await assert.rejects(works.mergeCatalog(data));
    assert.throws(()=>decodeCatalog(JSON.stringify(data),'work'));
    assert.equal(storage.raw,before);
  }
});

test('已校验作品仍会拒绝被替换的来源、错位布局、残缺整图和山谷或折角改变',async()=>{
  const {works,storage}=library(),entry=design();
  await works.save(entry);
  const before=storage.raw!;
  const crease=(item:typeof entry)=>item.cp.segments.find(s=>s.assignment==='M'||s.assignment==='V')!;
  const corruptions:((e:typeof entry)=>void)[]=[
    e=>{e.work.units[0].cp=source(4).cp;},
    e=>{e.work.garden.cells.reverse();},
    e=>{e.work.garden.gapX=2;},
    e=>{e.cp.paper.height++;},
    e=>{e.cp.segments.pop();},
    e=>{e.cp.segments.find(s=>s.assignment==='B')!.a[0]++;},
    e=>{const s=crease(e);s.assignment=s.assignment==='V'?'M':'V';},
    e=>{crease(e).angle=0;}
  ];
  for(const corrupt of corruptions){
    const bad=JSON.parse(before);
    corrupt(bad.entries[0]);
    assert.notEqual(JSON.stringify(bad),before);
    assert.throws(()=>encodeCatalog(bad,'work'));
    storage.raw=JSON.stringify(bad);
    await assert.rejects(works.createCategory('另存'));
    assert.equal(storage.raw,JSON.stringify(bad));
  }
  assert.equal(storage.writes,1);
});

test('四角布局严格要求 2×2 已存单元，拒绝混合布局及不适用的来源',async()=>{
  const {works,storage}=library(),entry=design();
  await works.save(entry);
  const before=storage.raw!;
  const {units,garden}=entry.work;
  const a={unitId:units[0].id},b={unitId:units[1].id},row=[a,b];
  const corners:CornerPlan={version:1,cells:[row,[b,a]]};
  assert.deepEqual(cornerSnapshot(corners,units),corners);
  for(const invalid of [null,{...corners,version:2},...[[],[row],[row,row,row],[row,[a]],
    [row,[a,b,a]],[row,new Array(2)],[row,[null,a]],[row,[{unitId:'missing'},a]]].map(cells=>({version:1,cells}))]){
    assert.throws(()=>cornerSnapshot(invalid as CornerPlan,units));
    const bad=JSON.parse(before);
    bad.entries[0].work={author:'',units,corners:invalid};
    await assert.rejects(works.save(bad.entries[0]));
    assert.throws(()=>decodeCatalog(JSON.stringify(bad),'work'));
  }
  for(const work of [{author:'',units,corners,garden},{author:'',units,corners}]){
    const bad={...entry,work};
    await assert.rejects(works.save(bad));
    await assert.rejects(works.merge([bad]));
    assert.throws(()=>encodeCatalog({entries:[bad],categories:[]},'work'));
  }
  assert.equal(storage.raw,before);
});

// 两种三山一谷十字折线共用搭接带，区分布局方向，无需读取现有单元库。
function cornerSource(id:string,alternate:boolean):HydrangeaUnit {
  const cp:Doc={name:id,paper:{width:52,height:52},segments:[]};
  function line(a:Point,b:Point,assignment:'B'|'M'|'V'){
    cp.segments.push({id:'s'+cp.segments.length,a,b,assignment,angle:defaultAngle(assignment)});
  }
  const points:Point[]=[[0,0],[0,52],[52,52],[52,0]];
  points.forEach((p,i)=>line(p,points[(i+1)%4],'B'));
  if(alternate){
    line([0,24],[28,24],'M');line([28,24],[52,24],'V');line([28,0],[28,52],'M');
  }else{
    line([0,24],[52,24],'M');line([28,0],[28,24],'V');line([28,24],[28,52],'M');
  }
  return {...source(2),id,name:id,cp};
}

test('四角布局按屏幕行列归档，重复引用和附加快照可随单件或混合整库往返，篡改后拒写',async()=>{
  const {works,storage}=library(),a=cornerSource('甲',false),b=cornerSource('乙',true);
  const cells=[[a,b],[a,a]];
  const corners:CornerPlan={version:1,cells:cells.map(row=>row.map(unit=>({unitId:unit.id})))};
  const {cp}=assembleCorners(cells.map(row=>row.map(unit=>unit.cp)));
  const work={author:'设计者',units:[b,a,source(3)],corners};
  const [saved]=await works.save({...a,cp,work});
  assert.deepEqual(saved.work,work);
  const before=storage.raw!;
  assert.equal(JSON.parse(before).version,3);
  for(const version of [1,2])assert.throws(()=>decodeCatalog(JSON.stringify({...JSON.parse(before),version}),'work'));
  for(const change of ['来源','位置','整图']){
    const bad=JSON.parse(before);
    const entry=bad.entries[0];
    if(change==='来源')entry.work.units[0].cp=a.cp;
    if(change==='位置')entry.work.corners.cells[0].reverse();
    if(change==='整图')entry.cp.segments.pop();
    storage.raw=JSON.stringify(bad);
    await assert.rejects(works.catalog());
    assert.throws(()=>decodeCatalog(storage.raw!,'work'));
    storage.raw=before;
  }
  const fresh=library();
  await fresh.works.mergeCatalog(decodeCatalog(before,'work'));
  assert.deepEqual(await fresh.works.list(),[saved]);
  const mixed=await works.saveUnit(design());
  const backup=decodeCatalog(encodeCatalog(mixed,'work'),'work');
  assert.deepEqual(await fresh.works.mergeCatalog(backup),mixed);
  assert.deepEqual(await fresh.works.mergeCatalog(backup),mixed);
  assert.equal(fresh.storage.writes,2);
  assert.equal(storage.writes,2);
});

test('角花从库中按实际纸边筛选，旋转及重开布局保留每个角的独立版本',()=>{
  const a=cornerSource('a',false),b=cornerSource('b',true),other=source(2);
  const planner=cornerPlanner({entries:[a,b,other],categories:[]});
  assert.deepEqual(planner.choices.map(x=>x.unit.id),['a','b']);
  const target=putCorner(sameCorners('a'),0,'b');
  const turned=turnCorners(target);
  assert.deepEqual(turned.cornerIds,[['a','b'],['a','a']]);
  assert.ok(!sameTarget(target,turned));
  assert.ok(sameTarget(target,turnCorners(turnCorners(turnCorners(turned)))));
  const design=planner.compose(target);
  const saved={author:'',units:design.units,corners:design.plan};
  const reopen=cornerPlanner({entries:[{...other,id:'a'}],categories:[]},saved);
  const snapshot=reopen.compose(cornerTarget(design.plan));
  assert.equal(snapshot.units.length,2);
  assert.deepEqual(snapshot.cp,design.cp);
  assert.ok(snapshot.sources.flat().every(s=>s.from==='作品快照'));
  assert.ok(sameCornerSheet(design.cp,snapshot.cp));
  assert.ok(!sameCornerSheet(design.cp,planner.compose(turned).cp));
  assert.throws(()=>reopen.compose(sameCorners('已删除')));
  assert.throws(()=>reopen.compose({cornerIds:[['a']]}));
});
test('附加来源能参与设计，转为在用再被替换后仍只保留一份手动快照',()=>{
  const original=design([[2]]),a=cornerSource('附加角',false),b=source(4);
  original.work.units.push(a,b);
  const catalog={entries:[a,b],categories:[]};
  const picked=cornerPlanner(catalog,original.work);
  assert.equal(picked.choices.length,1);
  assert.equal(picked.choices[0].from,'作品快照');
  const corner=picked.compose(sameCorners(a.id));
  assert.deepEqual(corner.manualUnitIds,[a.id]);
  assert.deepEqual(corner.units.map(x=>x.id),[a.id,b.id]);
  const entry={...original,cp:corner.cp,work:{author:'',corners:corner.plan,units:corner.units,manualUnitIds:corner.manualUnitIds}};
  const saved=decodeCatalog(encodeCatalog({entries:[entry],categories:[]},'work'),'work').entries[0];
  const array=gardenPlanner({entries:[],categories:[]},saved.work)({rings:[[4,4]],gapX:0,gapY:1});
  assert.equal(array.sources[0].from,'作品快照');
  assert.deepEqual(array.manualUnitIds,[b.id]);
  assert.deepEqual(array.units.map(x=>x.id),[b.id,a.id]);
  for(const manualUnitIds of [[a.id,a.id],['不存在'],[b.id]]){
    assert.throws(()=>encodeCatalog({entries:[{...entry,work:{...entry.work,manualUnitIds}}],categories:[]},'work'));
  }
});
