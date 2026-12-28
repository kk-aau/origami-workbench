import test from 'node:test';
import assert from 'node:assert/strict';
import {childDepth,parentChoices,unitGroups,unitRows,visibleRows} from '../../src/app/hydrangeaTree';
import type {HydrangeaUnit,HydrangeaRelation} from '../../src/app/hydrangeaLibrary';

function unit(id:string,parentId?:string,relation?:HydrangeaRelation):HydrangeaUnit {
  return {id,name:id,parentId,relation,revision:1,updated:'2026-12-27T00:00:00.000Z',family:'示例',notes:'',depth:5,side:'front',
    cp:{name:id,paper:{width:100,height:100},segments:[{id:'e',a:[0,0],b:[100,100],assignment:'V',angle:180}]}};
}

test('局部整形沿用当前层数，结构扩充建议增加一层，未知或越界不猜数值',()=>{
  assert.equal(childDepth(0,'shape'),0);
  assert.equal(childDepth(0,'expand'),1);
  assert.equal(childDepth(2,'shape'),2);
  assert.equal(childDepth(2,'expand'),3);
  assert.equal(childDepth(null,'shape'),null);
  assert.equal(childDepth(null,'expand'),null);
  assert.equal(childDepth(Number.MAX_SAFE_INTEGER,'shape'),Number.MAX_SAFE_INTEGER);
  assert.equal(childDepth(Number.MAX_SAFE_INTEGER,'expand'),null);
});

test('连续整形同列，扩充缩进，收起和搜索仍严格按来源树',()=>{
  const units=[unit('四','三','shape'),unit('三','二','expand'),unit('二','一','shape'),unit('一','根','shape'),
    unit('另一路','根','expand'),{...unit('根'),category:'四瓣'}];
  const original=structuredClone(units),rows=unitRows(units);
  assert.deepEqual(rows.map(r=>[r.unit.id,r.level,r.indent,r.parentName]),[
    ['根',0,0,undefined],['一',1,0,'根'],['二',2,0,'一'],['三',3,1,'二'],['四',4,1,'三'],['另一路',1,1,'根']
  ]);
  assert.deepEqual(visibleRows(rows,new Set(['一'])).map(r=>r.unit.id),['根','一','另一路']);
  assert.deepEqual(visibleRows(rows,new Set(['根']),u=>u.id==='四').map(r=>r.unit.id),['根','一','二','三','四']);
  assert.deepEqual(parentChoices(rows,'一').map(row=>row.unit.id),['根','另一路']);
  assert.deepEqual(unitGroups(['四瓣'],rows).map(g=>[g.title,g.rows.length]),[['四瓣',6]]);
  assert.deepEqual(units,original);
});

test('旧目录保留原缩进和未标注关系，仅明确标为整形后才改变显示层级',()=>{
  const units=[unit('顶'),unit('旧','顶'),unit('扩','旧','expand')];
  const old=unitRows(units);
  assert.deepEqual(old.map(r=>r.indent),[0,1,2]);
  assert.equal(old[1].unit.relation,undefined);
  const changed=unitRows([units[0],{...units[1],relation:'shape'},units[2]]);
  assert.deepEqual(changed.map(r=>r.indent),[0,0,1]);
  assert.deepEqual(changed.map(r=>r.unit.depth),[5,5,5]);
});
