import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc,line} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {assembleJoin,joinCenterDistance} from '../../src/app/hydrangeaJoinGeometry';
import {defaultJoinLayout,type JoinFrame,type JoinInput,type JoinSource} from '../../src/app/hydrangeaJoinTypes';
import {HydrangeaLibrary,decodeCatalog,encodeCatalog,makeHydrangeaSolution,type UnitInput} from '../../src/app/hydrangeaLibrary';
import {encodeUnitBackup} from '../../src/app/hydrangeaReferences';

function memory(){
  return {
    raw:null as string|null,writes:0,
    async getItemAsync(){return this.raw;},
    async compareAndSetAsync(_key:string,expected:string|null,value:string){
      if(this.raw!==expected)return false;
      this.raw=value;this.writes++;return true;
    }
  };
}
function unit(name:string):UnitInput {
  const cp=blankDoc(name,100,100);
  cp.segments.push(line([50,0],[50,100],'M'));
  return {name,cp,side:'both',depth:0,family:'',notes:''};
}
function source(name:string):JoinSource {
  return {unitId:name,revision:1,name,cp:unit(name).cp};
}
function input(first=source('甲'),second=source('乙'),rule:'direct'|'hinge'='direct'):JoinInput {
  const layout=defaultJoinLayout();
  const {cp,changes}=assembleJoin(first.cp,second.cp,layout,rule);
  return {name:'试接',notes:'保留两个单元',first,second,layout,rule,cp,changes,status:'unverified',message:''};
}

test('两种接法分别归档，完整解、差异和失败说明随整库备份，重复合并不写入',async()=>{
  const lib=new HydrangeaLibrary(memory()),a=input(),b=input(a.first,a.second,'hinge');
  const result=computeFlatFold(a.cp),solution=makeHydrangeaSolution('层序',result);
  const centerDistance=joinCenterDistance(result,a.cp,a.layout);
  assert.equal(centerDistance,160);
  await lib.saveJoin({...a,status:'verified',solution,centerDistance});
  const catalog=await lib.saveJoin({...b,status:'failed',message:'未找到层序'});
  const [failed,verified]=catalog.joins!;
  assert.notEqual(failed.id,verified.id);
  assert.equal(failed.message,'未找到层序');
  assert.deepEqual(verified.solution,solution);
  assert.deepEqual(verified.changes,a.changes);
  assert.deepEqual(failed.changes,b.changes);
  assert.equal(verified.centerDistance,160);
  const backup=encodeUnitBackup(catalog);
  assert.equal(JSON.parse(backup).version,4);
  assert.deepEqual(decodeCatalog(backup),catalog);
  const store=memory(),target=new HydrangeaLibrary(store);
  await target.mergeCatalog(decodeCatalog(backup));
  await target.mergeCatalog(decodeCatalog(backup));
  assert.equal(store.writes,1);
  assert.equal(encodeUnitBackup(await target.catalog()),backup);
  const updated=await target.saveJoin({...verified,notes:'新备注'},verified);
  assert.equal(updated.joins![0].revision,2);
  assert.deepEqual(updated.joins![0].solution,solution);
  const before=store.raw;
  await assert.rejects(target.mergeCatalog({...catalog,categories:['意外新增']}),/连接编号相同/);
  assert.equal(store.raw,before);
});

test('同一来源历史快照相互独立，单元、目录、图录改动与合并不影响连接',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [original]=await lib.save(unit('原单元'));
  const s={unitId:original.id,revision:original.revision,name:original.name,cp:original.cp};
  const a=input(s,s);
  const pending=lib.saveJoin(a);
  a.first.cp.segments[0].a[0]=99;
  a.changes[0].a[0]=99;
  const [saved]=(await pending).joins!;
  assert.notEqual(saved.first.cp,saved.second.cp);
  assert.equal(saved.first.cp.segments[0].a[0],0);
  assert.equal(saved.changes[0].a[0],160);
  await lib.createCategory('甲');
  await lib.ensureCategoryPath(['甲','花']);
  await lib.assignReference('petal','甲 › 花');
  const [old]=await lib.list();
  await lib.saveUnit({...old,name:'修改',category:'甲 › 花'},old);
  await lib.renameCategory('甲','乙');
  await lib.moveCategory('乙 › 花',undefined);
  await lib.removeCategory('花');
  await lib.removeUnit((await lib.list())[0]);
  const merged=await lib.mergeCatalog({entries:[],categories:['新']});
  assert.deepEqual(merged.joins,[saved]);
  assert.deepEqual(decodeCatalog(encodeUnitBackup(merged)),merged);
  const empty=await lib.removeJoin(saved);
  assert.equal(empty.joins,undefined);
  assert.equal(JSON.parse(store.raw!).version,3);
  assert.deepEqual(empty.referenceSlots,[{referenceId:'petal',category:''}]);
});

test('多窗口并发新增、旧版本覆盖与删除、最后一条删除后恢复第 2 版',async()=>{
  const store=memory(),a=new HydrangeaLibrary(store),b=new HydrangeaLibrary(store);
  await Promise.all([a.saveJoin(input()),b.saveJoin(input())]);
  const catalog=await a.catalog();
  assert.equal(catalog.joins?.length,2);
  const [old,other]=catalog.joins!;
  const [current]=(await a.saveJoin({...old,name:'新名称'},old)).joins!;
  await assert.rejects(b.removeJoin(old),/刷新/);
  await assert.rejects(b.saveJoin(old,old),/刷新/);
  assert.deepEqual((await b.removeJoin(other)).joins,[current]);
  assert.deepEqual(await b.removeJoin(current),{entries:[],categories:[]});
  assert.equal(JSON.parse(store.raw!).version,2);
  await assert.rejects(a.removeJoin(current),/刷新/);
});

test('自定义结果往返，拒绝伪造几何、差异、状态、来源和损坏备份，原数据不变',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store),a=input();
  const custom=assembleJoin(a.first.cp,a.second.cp,a.layout,'custom',a.cp);
  const initial=await lib.saveJoin({...a,rule:'custom',cp:custom.cp,changes:custom.changes});
  assert.deepEqual(decodeCatalog(store.raw!),initial);
  const data=JSON.parse(store.raw!),[record]=data.joins;
  const before=store.raw;
  const change=a.changes[0];
  for(const patch of [{name:' '},{notes:42},{layout:{...a.layout,direction:'up'}},{layout:{...a.layout,first:{turn:4,flip:false}}},
    {rule:'unknown'},{rule:'hinge'},{first:{...a.first,revision:0}},{changes:[]},{changes:[{...change,after:'M'}]},
    {changes:[{...change,a:[null,0]}]},{changes:[{...change,after:change.before}]},{status:'verified'},
    {status:'failed',message:' '},{status:'unknown'},{solution:{}},{status:'verified',solution:{name:'非法解',layers:{status:'error'}}},
    {centerDistance:12},{cp:{...a.cp,paper:{width:350,height:160}}}]){
    const invalid={...record,...patch};
    assert.throws(()=>decodeCatalog(JSON.stringify({...data,joins:[invalid]})));
    assert.throws(()=>encodeCatalog({...initial,joins:[invalid]}));
    await assert.rejects(lib.mergeCatalog({...initial,joins:[invalid]}));
    await assert.rejects(lib.saveJoin(invalid));
  }
  const solution=makeHydrangeaSolution('一',computeFlatFold(a.cp));
  for(const centerDistance of [-1,NaN,Infinity])await assert.rejects(lib.saveJoin({...a,status:'verified',solution,centerDistance}));
  await assert.rejects(lib.saveJoin({...a,changes:[{...change,a:[NaN,0]}]}));
  assert.equal(store.raw,before);
  for(const joins of [[{...record,changes:[]}],[{...record,rule:'hinge'}],null,[],[record,record],undefined]){
    const broken=store.raw=JSON.stringify({...data,joins});
    await assert.rejects(lib.createCategory('新'));
    assert.equal(store.raw,broken);
  }
});

test('旧版本与作品库拒绝连接字段，空列表沿用旧版',async()=>{
  const catalog=await new HydrangeaLibrary(memory()).saveJoin(input());
  const data=JSON.parse(encodeCatalog(catalog));
  for(const version of [1,2,3,5])assert.throws(()=>decodeCatalog(JSON.stringify({...data,version})));
  assert.equal(JSON.parse(encodeCatalog({...catalog,joins:[]})).version,2);
  const works=new HydrangeaLibrary(memory(),'work');
  assert.throws(()=>encodeCatalog(catalog,'work'));
  assert.throws(()=>decodeCatalog(JSON.stringify({...data,version:1,format:'zhezhi.hydrangea-works'}),'work'));
  await assert.rejects(works.mergeCatalog(catalog));
  await assert.rejects(works.saveJoin(input()));
  await assert.rejects(works.removeJoin(catalog.joins![0]));
});

test('第 4 版原有排布与独立方框共存，直接和自定义结果保留纸张与坐标',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store),a=input();
  const original=await lib.saveJoin(a);
  const old=encodeUnitBackup(original);
  assert.equal(JSON.parse(old).version,4);
  assert.ok(!('frame' in decodeCatalog(old).joins![0].layout));
  const malformed=JSON.parse(old);
  malformed.joins[0].layout.frame=null;
  assert.throws(()=>decodeCatalog(JSON.stringify(malformed)));
  const frame:JoinFrame={width:360,height:200,first:[10,10,150],second:[180,10,150]};
  const layout={...a.layout,frame};
  const {cp,changes}=assembleJoin(a.first.cp,a.second.cp,layout,'direct');
  const stored=await lib.saveJoin({...a,layout,cp,changes});
  const [direct,legacy]=stored.joins!;
  assert.deepEqual(direct.layout.frame,frame);
  assert.deepEqual(direct.cp.paper,{width:360,height:200});
  assert.deepEqual(legacy,original.joins![0]);
  const edited=structuredClone(cp);
  Object.assign(edited.segments.find(s=>s.assignment==='M')!,{assignment:'V',angle:180});
  const custom=assembleJoin(a.first.cp,a.second.cp,layout,'custom',edited);
  const all=await lib.saveJoin({...a,layout,cp:custom.cp,changes:custom.changes,rule:'custom'});
  assert.deepEqual(all.joins![0].changes.map(c=>[c.before,c.after]),[['M','V']]);
  frame.first[0]=0;
  assert.equal(all.joins![0].layout.frame!.first[0],10);
  const backup=encodeUnitBackup(all);
  assert.equal(JSON.parse(backup).version,4);
  assert.deepEqual(decodeCatalog(backup),all);
  const target=new HydrangeaLibrary(memory());
  await target.mergeCatalog(decodeCatalog(old));
  await assert.rejects(target.mergeCatalog({...stored,joins:[{...direct,id:legacy.id}]}),/连接编号相同/);
  assert.deepEqual(await target.mergeCatalog(decodeCatalog(backup)),all);
  assert.deepEqual(await target.mergeCatalog(decodeCatalog(old)),all);
  const before=store.raw;
  for(const rule of ['hinge','strip'] as const) await assert.rejects(lib.saveJoin({...direct,rule}));
  for(const patch of [{width:0},{height:-1},{height:Infinity},{first:[0,10]},{second:[180,10,150,0]},
    {first:[NaN,0,1]},{first:[-1,0,1]},{second:[0,0,0]},{second:[180,50,151]},{second:[211,0,150]},
    {first:[12,10,150]}]){
    const invalid={...direct,layout:{...layout,frame:{...direct.layout.frame,...patch} as JoinFrame}};
    await assert.rejects(lib.saveJoin(invalid));
    assert.throws(()=>decodeCatalog(JSON.stringify({...JSON.parse(before!),joins:[invalid]})));
  }
  assert.equal(store.raw,before);
});

test('同编号同修订的本地 CP 不替换历史快照，快照与连接结果不符则拒写',async()=>{
  const store=memory(),lib=new HydrangeaLibrary(store);
  const [live]=await lib.save(unit('甲'));
  const cp=structuredClone(live.cp);
  cp.segments.at(-1)!.a[0]=cp.segments.at(-1)!.b[0]=25;
  const saved=await lib.saveJoin(input({unitId:live.id,revision:live.revision,name:live.name,cp}));
  const reopened=decodeCatalog(encodeUnitBackup(saved));
  assert.deepEqual(reopened.entries[0].cp,live.cp);
  assert.deepEqual(reopened.joins![0].first.cp,cp);
  const record=reopened.joins![0];
  const changed={...record,first:{...record.first,cp:live.cp}};
  const before=store.raw;
  await assert.rejects(lib.saveJoin(changed,record));
  assert.equal(store.raw,before);
  const corrupt=store.raw=JSON.stringify({...JSON.parse(before!),joins:[changed]});
  await assert.rejects(lib.createCategory('新'));
  assert.equal(store.raw,corrupt);
});
