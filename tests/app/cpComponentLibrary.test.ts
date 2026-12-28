import test from 'node:test';
import assert from 'node:assert/strict';
import type {Doc} from '../../src/core/types';
import {CPComponentLibrary,encodeCPComponents,decodeCPComponents} from '../../src/app/cpComponentLibrary';

function input(name='花瓣'){
  const doc:Doc={name:'原工程',paper:{width:300,height:180},metadata:{project:'工程私有资料'},
    segments:[
      {id:'mountain',assignment:'M',angle:-38.5,a:[-15,31],b:[12,27]},
      {id:'aux',assignment:'A',angle:null,displayColor:'#12abcd',a:[3,4],b:[61,72]},
      {id:'edge',assignment:'B',angle:0,a:[0,0],b:[300,0]},
      {id:'frame',assignment:'B',angle:0,a:[115,10],b:[115,100],localCPFrame:true}
    ],objects:[
      {id:'circle',kind:'circle',color:'#ab1122',center:[21,48],radius:14.5},
      {id:'text',kind:'text',color:'#000000',text:'工程注释',position:[2,3],fontSize:12}
    ]};
  return {name,category:' 花卉 ',doc};
}
function memory(){
  return {
    raw:null as string|null,writes:0,
    async getItemAsync(key:string){
      assert.equal(key,'zhezhi.cp-components.v1');
      return this.raw;
    },
    async compareAndSetAsync(key:string,expected:string|null,value:string){
      assert.equal(key,'zhezhi.cp-components.v1');
      if(expected!==this.raw)return false;
      this.raw=value;
      this.writes++;
      return true;
    }
  };
}

test('保留原坐标、纸张、折角、辅助色、真实纸边和辅助圆，不存局部框与工程资料',async()=>{
  const store=memory(),lib=new CPComponentLibrary(store),src=input(' 花瓣 ');
  const before=structuredClone(src.doc);
  const pending=lib.save(src);
  src.doc.paper.width=50;
  src.doc.segments[0].a[0]=123;
  src.doc.objects![0].color='#000000';
  const [saved]=await pending;
  assert.equal(saved.name,'花瓣');
  assert.equal(saved.category,'花卉');
  assert.deepEqual(saved.doc.paper,before.paper);
  assert.deepEqual(saved.doc.segments,before.segments.slice(0,3));
  assert.deepEqual(saved.doc.objects,before.objects!.slice(0,1));
  assert.doesNotMatch(store.raw!,/工程私有资料|工程注释|localCPFrame/);
  assert.deepEqual(await lib.list(),[saved]);
  assert.deepEqual(decodeCPComponents(encodeCPComponents([saved])),[saved]);
});

test('允许纯圆和空分类，拒绝空白、非法折角、曲面及材料拓扑',async()=>{
  const store=memory(),lib=new CPComponentLibrary(store),src=input();
  const circle={...src.doc,segments:[]};
  const [saved]=await lib.save({...src,category:'',doc:circle});
  assert.equal(saved.doc.objects?.length,1);
  const before=store.raw;
  const {segments,objects}=src.doc;
  for(const doc of [
    {...src.doc,segments:[segments[3]],objects:objects!.slice(1)},
    {...src.doc,segments:[{...segments[0],angle:30}]},
    {...src.doc,metadata:{curveDesign:{}}},
    {...src.doc,metadata:{materialTopology:null}}
  ]) await assert.rejects(lib.save({...src,doc}));
  await assert.rejects(lib.save(input(' ')));
  await assert.rejects(lib.save({...src,category:'a'.repeat(81)}));
  assert.equal(store.raw,before);
});

test('多窗口并发新增保留各自内容，拒绝旧版本修改和删除',async()=>{
  const store=memory(),a=new CPComponentLibrary(store),b=new CPComponentLibrary(store);
  await Promise.all([a.save(input('甲')),b.save(input('乙'))]);
  const items=await a.list();
  assert.equal(items.length,2);
  const stale=items[1];
  const [current]=await b.save(input('更名'),stale);
  assert.equal(current.id,stale.id);
  assert.equal(current.revision,2);
  await assert.rejects(a.remove(stale),/更新或删除/);
  await assert.rejects(a.save(input(),stale),/更新或删除/);
  assert.deepEqual(await b.remove(current),[items[0]]);
  await assert.rejects(a.save(input(),current));
});

test('备份按时间排序，重复导入不写盘，同编号异内容整批拒绝，损坏存储不可覆盖',async()=>{
  const store=memory(),lib=new CPComponentLibrary(store);
  const [one]=await lib.save(input());
  const older={...one,id:'older',updated:'2000-01-01T00:00:00.000Z'};
  const sorted=decodeCPComponents(encodeCPComponents([older,one]));
  assert.deepEqual(sorted,[one,older]);
  assert.deepEqual(await lib.merge(sorted),sorted);
  const writes=store.writes;
  assert.deepEqual(await lib.merge(sorted),sorted);
  await assert.rejects(lib.merge([{...older,id:'other'},{...one,name:'覆盖'}]));
  assert.throws(()=>encodeCPComponents([one,one]));
  assert.throws(()=>encodeCPComponents([{...one,revision:0}]));
  for(const bad of ['{',JSON.stringify({format:'zhezhi.hydrangea-library',version:1,items:[]}),
    JSON.stringify({...JSON.parse(encodeCPComponents([one])),items:[{...one,updated:'bad'}]})]){
    store.raw=bad;
    await assert.rejects(lib.save(input()));
    await assert.rejects(lib.remove(one));
    await assert.rejects(lib.merge(sorted));
    assert.equal(store.raw,bad);
  }
  assert.equal(store.writes,writes);
});
