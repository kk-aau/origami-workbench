import test from 'node:test';
import assert from 'node:assert/strict';
import {findAutomaticSinkPattern,diagramSinkPattern} from '../../src/app/diagramSinkGuide';
import {blankDoc} from '../../src/app/state';
import type {Doc,Point,Segment} from '../../src/core/types';

const ring:Point[]=[[40,40],[160,40],[160,160],[40,160]];
const line=(id:string,a:Point,b:Point,assignment:'M'|'V'):Segment=>({id,a,b,assignment,angle:assignment==='M'?-180:180});
const rim=()=>ring.map((p,i)=>line('rim-'+i,p,ring[(i+1)%4],'M'));
const sheet=(segments:Segment[]):Doc=>{const doc=blankDoc('沉折条件',200,200);return {...doc,segments:[...doc.segments,...segments]};};
const old=()=>[line('inside',[55,80],[140,80],'V'),line('through',[0,120],[200,120],'M')];
const changed=()=>[line('inside',[55,80],[140,80],'M'),line('left',[0,120],[40,120],'M'),line('middle',[40,120],[160,120],'V'),line('right',[160,120],[200,120],'M')];
const fixture=()=>({before:sheet(old()),after:sheet([...rim(),...changed()])});
test('新增同型闭环且所有内部折线峰谷互换才识别，内部独立折线也纳入检查',()=>{
 const {before,after}=fixture(),saved=JSON.stringify([before,after]);
 assert.equal(findAutomaticSinkPattern(before,after)?.assignment,'M');
 assert.equal(JSON.stringify([before,after]),saved);
 for(const edit of ['unchanged','deleted','added'] as const){
  const pair=fixture();
  if(edit==='unchanged')pair.after.segments.find(s=>s.id==='inside')!.assignment='V';
  if(edit==='deleted')pair.after.segments=pair.after.segments.filter(s=>s.id!=='inside');
  if(edit==='added')pair.after.segments.push(line('new-inside',[65,95],[135,95],'M'));
  assert.equal(findAutomaticSinkPattern(pair.before,pair.after),undefined,edit);
 }
});
test('缺口、混合线型、旧环和部分旧边均不能作为新增同型闭环',()=>{
 for(const kind of ['open','mixed','existing','part-existing'] as const){
  const {before,after}=fixture();
  if(kind==='open')after.segments=after.segments.filter(s=>s.id!=='rim-0');
  if(kind==='mixed'){const edge=after.segments.find(s=>s.id==='rim-0')!;edge.assignment='V';edge.angle=180;}
  if(kind==='existing')before.segments.push(...rim());
  if(kind==='part-existing')before.segments.push(line('old-half',[40,40],[100,40],'M'));
  assert.equal(findAutomaticSinkPattern(before,after),undefined,kind);
 }
});
test('操作后看似跨环变号，但操作前没有折线或本来就是此线型，不算互换',()=>{
 const {after}=fixture();
 assert.equal(findAutomaticSinkPattern(sheet([]),after),undefined);
 assert.equal(findAutomaticSinkPattern(sheet(changed()),after),undefined);
 assert.equal(findAutomaticSinkPattern(sheet([]),sheet(rim())),undefined);
});
test('只翻转一部分内部线段、或者改变角度而不改变峰谷类型，不能识别',()=>{
 const {before,after}=fixture();
 after.segments=after.segments.filter(s=>s.id!=='inside');
 after.segments.push(line('one',[55,80],[100,80],'M'),line('two',[100,80],[140,80],'V'));
 assert.equal(findAutomaticSinkPattern(before,after),undefined);
 const pair=fixture();pair.after.segments.find(s=>s.id==='inside')!.assignment='V';
 assert.equal(findAutomaticSinkPattern(pair.before,pair.after),undefined);
});
test('分段、倒序和编号改变不影响识别，检查的是几何覆盖而不是线段ID',()=>{
 const {before,after}=fixture();
 after.segments=after.segments.flatMap((s,i)=>{
  const mid:Point=[(s.a[0]+s.b[0])/2,(s.a[1]+s.b[1])/2];
  return [{...s,id:'x'+i,a:mid,b:s.a},{...s,id:'y'+i,a:s.b,b:mid}];
 }).reverse();
 assert.equal(findAutomaticSinkPattern(before,after)?.ring.length,4);
});
test('没有外伸段或公共尖点也可识别，外部线不附加内外变号条件',()=>{
 const before=sheet([old()[0]]),after=sheet([...rim(),changed()[0]]);
 assert.ok(findAutomaticSinkPattern(before,after));
 const pair=fixture();pair.after.segments.find(s=>s.id==='left')!.assignment='V';
 assert.ok(findAutomaticSinkPattern(pair.before,pair.after));
});
test('保存了空间中间图也不能绕过完整的内部翻转条件',()=>{
 const {before,after}=fixture();after.segments.find(s=>s.id==='inside')!.assignment='V';
 const guide=sheet(rim().map(s=>({...s,angle:-90})));
 assert.equal(diagramSinkPattern(before,guide,after),undefined);
});
