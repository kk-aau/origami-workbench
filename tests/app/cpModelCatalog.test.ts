import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Doc,Point} from '../../src/core/types';
import {cpModelGridStep,cpModelSources,currentSelectionSource,type CPModelContext} from '../../src/app/cpModelCatalog';
import {encodeCPComponents} from '../../src/app/cpComponentLibrary';
import {setPreferenceService} from '../../src/app/preferenceStorage';
import {defaultDisplayLayers} from '../../src/app/displayLayers';
import {paperGridGeometry} from '../../src/app/gridGeometry';
import {getGridReferenceBounds,paperOutline} from '../../src/app/paper';

function drawing(name:string,angle:number):Doc{
  return {name,paper:{width:180,height:120},segments:[
    {id:'fold',a:[10,20],b:[70,20],assignment:angle<0?'M':'V',angle},
  ]};
}
function context():CPModelContext{
  return {doc:drawing('当前图',-95),layers:defaultDisplayLayers(),models:[],
    selection:{segments:new Set(['fold']),circles:new Set()}};
}
const signal=new AbortController().signal;

test('来源按库注册，独立窗口列表仅在提供编辑器接口时出现，预取消不得访问任何库',async()=>{
  const ctx=context();
  const sources=cpModelSources(ctx);
  assert.deepEqual(sources.map(s=>s.id),['components','current','models','projects','hydrangea-unit',
    'hydrangea-work','solutions','design','precrease','diagram']);
  ctx.editors={async list(){throw Error('不应枚举窗口');},async read(){throw Error('不应读取窗口');}};
  const all=cpModelSources(ctx);
  assert.equal(all.length,sources.length+1);
  assert.equal(all.find(s=>s.id==='open')?.label,'已打开的折痕');
  assert.equal(new Set(all.map(s=>s.id)).size,all.length);
  const controller=new AbortController();
  controller.abort();
  for(const source of all)await assert.rejects(source.list(controller.signal),{name:'AbortError'});
});

test('选区过滤隐藏层、过期 ID、局部框、标记及文字，保留真实边界和来源元数据',async()=>{
  const ctx=context(),doc=ctx.doc;
  doc.metadata={origin:'fixture'};
  doc.segments.push({id:'edge',assignment:'B',angle:0,a:[0,0],b:[180,0]},
    {id:'frame',assignment:'B',angle:0,a:[0,0],b:[0,120],localCPFrame:true},
    {id:'aux',assignment:'A',angle:0,a:[10,5],b:[50,5]});
  doc.objects=[{id:'circle',kind:'circle',center:[80,60],radius:6,color:'#123456'},
    {id:'note',kind:'text',position:[10,8],text:'标签',fontSize:3,color:'#123456'},
    {id:'mark',kind:'mark',a:[10,8],b:[20,8],color:'#123456'}];
  const original=structuredClone(doc);
  ctx.selection={segments:new Set(['fold','edge','frame','aux','lost']),circles:new Set(['circle','note','mark','lost'])};
  const selected=currentSelectionSource(ctx)!;
  assert.deepEqual(selected.segments,[doc.segments[0],doc.segments[1],doc.segments[3]]);
  assert.deepEqual(selected.objects,[doc.objects[0]]);
  assert.deepEqual(selected.metadata,doc.metadata);
  const current=cpModelSources(ctx,selected).find(s=>s.id==='current')!;
  const {items}=await current.list(signal);
  assert.deepEqual(items.map(i=>i.id),['selection','canvas']);
  assert.deepEqual((await items[0].load(signal))[0].doc,selected);
  assert.deepEqual((await items[1].load(signal))[0].doc,original);
  ctx.layers.auxiliary=false;
  assert.deepEqual(currentSelectionSource(ctx)?.segments.map(s=>s.id),['fold','edge']);
  assert.deepEqual(currentSelectionSource(ctx)?.objects,[]);
  ctx.layers.main=false;
  assert.equal(currentSelectionSource(ctx),undefined);
  ctx.layers.auxiliary=true;
  assert.deepEqual(currentSelectionSource(ctx)?.segments.map(s=>s.id),['aux']);
  ctx.selection={segments:new Set(['frame']),circles:new Set(['note','mark'])};
  ctx.layers.main=true;
  assert.equal(currentSelectionSource(ctx),undefined);
  ctx.selection={segments:new Set(),circles:new Set(['circle'])};
  assert.deepEqual(currentSelectionSource(ctx)?.objects,[doc.objects[0]]);
  ctx.selection={segments:new Set(),circles:new Set()};
  assert.equal(currentSelectionSource(ctx),undefined);
  assert.deepEqual(doc,original);
});

test('元件、模型、已打开工程和画布同 ID 时仍分别保留分类、来源快照和真实折角',async t=>{
  const ctx=context(),id='canvas',reads:string[]=[];
  const model=drawing('模型计算快照',73),editor=drawing('窗口原稿',-124);
  ctx.models=[{id,name:'已折模型',source:{doc:model,graph:{vertices_coords:[[10,20],[70,20]],
    edges_vertices:[[0,1]],edges_assignment:['V'],edges_foldAngle:[73]}}}];
  ctx.editors={async list(){return [{id,title:'另一窗口',detail:'未保存'}];},
    async read(key){reads.push(key);return editor;}};
  const text=encodeCPComponents([{id,name:'元件甲',category:'基础形',revision:3,updated:'2026-01-01T00:00:00.000Z',doc:drawing('元件甲',-41)}]);
  setPreferenceService({cacheOnly:true,getItem:()=>text,setItem(){throw Error('目录只读');}});
  t.after(()=>setPreferenceService(undefined));
  const sources=cpModelSources(ctx);
  const items=await Promise.all(['components','models','open','current'].map(async key=>{
    const result=await sources.find(s=>s.id===key)!.list(signal);
    assert.equal(result.items.length,1);
    return result.items[0];
  }));
  assert.deepEqual(reads,[]);
  assert.deepEqual(items.map(i=>i.id),[id,id,id,id]);
  assert.deepEqual(items.map(i=>i.name),['元件甲','已折模型','另一窗口','当前图']);
  assert.deepEqual(items.map(i=>i.category),['基础形',undefined,undefined,undefined]);
  assert.equal(items[0].component?.revision,3);
  assert.equal(items[1].detail,model.name);
  assert.equal(items[2].detail,'未保存');
  const variants=await Promise.all(items.map(async i=>(await i.load(signal))[0]));
  assert.deepEqual(variants.map(v=>v.doc.segments[0].angle),[-41,73,-124,-95]);
  assert.deepEqual(variants.map(v=>v.id),['cp','cp','editor','cp']);
  assert.deepEqual(variants[1].doc,model);
  assert.deepEqual(variants[2].doc,editor);
  assert.deepEqual(reads,[id]);
  const controller=new AbortController();
  controller.abort();
  for(const item of items)await assert.rejects(item.load(controller.signal),{name:'AbortError'});
  assert.deepEqual(reads,[id]);
});

test('窗口枚举或读取尚未返回时取消，晚到的结果不会进入目录',async()=>{
  const ctx=context();
  ctx.editors={async list(){return [{id:'doc-1',title:'测试'}];},async read(){return ctx.doc;}};
  const open=cpModelSources(ctx).find(s=>s.id==='open')!;
  const list=new AbortController(),pending=open.list(list.signal);
  list.abort();
  await assert.rejects(pending,{name:'AbortError'});
  const [item]=(await open.list(signal)).items;
  const read=new AbortController(),result=item.load(read.signal);
  read.abort();
  await assert.rejects(result,{name:'AbortError'});
});

test('网格边长与主画布一致，正方网格按纸宽，三角网格按行高或旋转正三角纸边',()=>{
  const doc=context().doc;
  assert.equal(cpModelGridStep({doc}),undefined);
  function verify(pattern:'square'|'triangular',expected:number){
    const grid={pattern,divisions:6};
    const ring=pattern==='triangular'?paperOutline(doc).ring:undefined;
    const canvas=paperGridGeometry(getGridReferenceBounds(doc,pattern),6,{pattern},ring);
    const step=cpModelGridStep({doc,grid});
    assert.equal(step,canvas.stepX);
    assert.ok(Math.abs(step!-expected)<1e-8);
  }
  verify('square',30);
  verify('triangular',40/Math.sqrt(3));
  const points:Point[]=[[0,0],[0,90],[45*Math.sqrt(3),45]];
  doc.segments=points.map((a,i)=>({id:'side'+i,a,b:points[(i+1)%3],assignment:'B',angle:0}));
  verify('triangular',15);
});
