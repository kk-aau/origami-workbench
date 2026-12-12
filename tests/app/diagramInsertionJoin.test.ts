import assert from 'node:assert/strict';
import test from 'node:test';
import type {Point,Segment} from '../../src/core/types';
import {blankDoc} from '../../src/app/state';
import {assertDiagramInsertionJoin} from '../../src/app/diagramInsertionJoin';
import type {DiagramCPState} from '../../src/app/diagramProject';

function state(...segments:Segment[]):DiagramCPState {
  const doc=blankDoc('回接',100,100);
  doc.segments.push(...segments);
  return {id:'boundary',revision:0,doc};
}

const crease:Segment={id:'fold',a:[50,0],b:[50,100],assignment:'V',angle:180};

test('按展开 CP 双向比较区段；编号、顺序、绘制方向、分段和同类型目标角度都可不同',()=>{
  const start=state(crease),mid:Point=[50+1e-13,40];
  const end=state({...crease,id:'upper',a:crease.b,b:mid,angle:null},{...crease,id:'lower',a:mid,b:crease.a,angle:0});
  end.doc.segments.reverse();
  end.id='other';end.revision=8;
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(start,end));
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(end,start));
  end.doc.segments.find(s=>s.id==='upper')!.angle=90;
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(start,end));
});

test('已有折痕与辅助线可以新增、删除、移位或与参与折痕重叠',()=>{
  const flat:Segment={...crease,id:'mark',assignment:'F',angle:0};
  const guide:Segment={id:'guide',a:[4,8],b:[99,81],assignment:'A',angle:0};
  const start=state({...flat,id:'old-mark',a:[5,0],b:[0,6]},crease);
  const end=state(flat,guide,crease);
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(start,end));
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(end,start));
});

test('非零、零度和未指定角度的山谷折均保留 CP 类型，未指派折痕是独立类型',()=>{
  for(const [assignment,other] of [['M','山折'],['V','谷折'],['U','未指派折痕']] as const){
    const marked=state({...crease,assignment:'F',angle:0});
    const folded=state({...crease,assignment,angle:0});
    assert.throws(()=>assertDiagramInsertionJoin(folded,marked),new RegExp('原步骤操作前为'+other+'，插入末步操作后为已有折痕'));
    assert.throws(()=>assertDiagramInsertionJoin(marked,folded),new RegExp('原步骤操作前为已有折痕，插入末步操作后为'+other));
    assert.doesNotThrow(()=>assertDiagramInsertionJoin(folded,state({...crease,assignment,angle:null})));
  }
  assert.throws(()=>assertDiagramInsertionJoin(state({...crease,assignment:'U',angle:null}),state(crease)),/原步骤操作前为未指派折痕，插入末步操作后为谷折/);
});

test('新增折痕提示真实的两个端点，同点相交和辅助线不算对应折痕',()=>{
  const a:Point=[12.500000000000526,87.49999999999997],b:Point=[18.749999999999872,93.74999999999972];
  const start=state({id:'horizontal',a:[0,87.5],b:[25,87.5],assignment:'M',angle:-180},{id:'guide',a,b,assignment:'A',angle:0});
  const end=structuredClone(start);
  end.doc.segments.push({...crease,id:'diagonal',a,b});
  assert.throws(()=>assertDiagramInsertionJoin(start,end),/（12\.5，87\.5）至（18\.75，93\.75）.*原步骤操作前为无折痕，插入末步操作后为谷折/);
  assert.throws(()=>assertDiagramInsertionJoin(end,start),/原步骤操作前为谷折，插入末步操作后为无折痕/);
});

test('折痕仅部分区段变更类型、缩短或移位均拒绝',()=>{
  const start=state(crease);
  const mixed=state({...crease,b:[50,20]}, {...crease,id:'middle',a:[50,60],b:[50,20],assignment:'M',angle:-90},
    {...crease,id:'upper',a:[50,60]});
  assert.throws(()=>assertDiagramInsertionJoin(start,mixed),/（50，60）至（50，20）.*原步骤操作前为谷折，插入末步操作后为山折/);
  const shortened=state({...crease,b:[50,75]});
  assert.throws(()=>assertDiagramInsertionJoin(start,shortened),/（50，75）至（50，100）.*无折痕/);
  const moved=state({...crease,a:[51,0],b:[51,100]});
  assert.throws(()=>assertDiagramInsertionJoin(start,moved),/（51，0）至（51，100）/);
});

test('纸张大小及实际边界须相同，纸边描画方向、空折角和分段无关',()=>{
  const start=state(),end=state(),border=end.doc.segments.shift()!;
  const mid:Point=[(border.a[0]+border.b[0])/2,(border.a[1]+border.b[1])/2];
  end.doc.segments.push({...border,a:mid,b:border.a,angle:null},{...border,id:'border-end',a:border.b,b:mid});
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(start,end));
  end.doc.segments.pop();
  assert.throws(()=>assertDiagramInsertionJoin(start,end),/纸张边界/);
  end.doc.paper.width=125;
  assert.throws(()=>assertDiagramInsertionJoin(start,end),/纸张尺寸/);
});

test('文件有效性也检查不参与对比的线段',()=>{
  const bad=state({...crease,assignment:'F',angle:42});
  assert.throws(()=>assertDiagramInsertionJoin(state(),bad),/不能设置非零折角/);
});
