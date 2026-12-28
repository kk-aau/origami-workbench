import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Doc,Segment} from '../../src/core/types';
import {alignCPPlacement,applyCPPlacement,placementGeometry,placementMatrix,preparePlacementSource,type CPPlacement} from '../../src/app/cpPlacement';

const line=(id:string,x=0,end=10,assignment:Segment['assignment']='M',angle:number|null=-45):Segment=>
  ({id,a:[x,0],b:[end,0],assignment,angle});
const doc=(...segments:Segment[]):Doc=>({name:'示例',paper:{width:200,height:200},segments});
const pose:CPPlacement={at:[0,0],anchor:[0,0],scale:1,rotation:0,boundary:'omit',includeAuxiliary:true,swap:false};
const layers={main:true,auxiliary:true,marks:true,comments:true};
const insert=(base:Doc,source:Doc,overwrite=false,p=pose,visibility=layers)=>
  applyCPPlacement(base,preparePlacementSource(source),p,{layers:visibility,overwrite});

test('两点对齐精确保留两个吸附点，矩阵和落图方向一致',()=>{
  const source=preparePlacementSource(doc({...line('m'),a:[-2.3,6.1],b:[4.2,-3.78]}));
  const {a:anchor,b:reference}=source.doc.segments[0];
  const aligned=alignCPPlacement({...pose,anchor,swap:true},reference,[20.1,17.2],[0.123456789,-0.3]);
  const [a,b,c,d,e,f]=placementMatrix(aligned);
  assert.ok(a*d-b*c>0);
  assert.equal(aligned.swap,true);
  const line1=placementGeometry(source,aligned).segments[0];
  assert.deepEqual(line1.a,[20.1,17.2]);
  assert.deepEqual(line1.b,[0.123456789,-0.3]);
  assert.equal(line1.assignment,'V');
  for(const k of ['a','b'] as const){
    const [x,y]=source.doc.segments[0][k];
    assert.ok(Math.hypot(a*x+c*y+e-line1[k][0],b*x+d*y+f-line1[k][1])<1e-12);
  }
  const right=alignCPPlacement(pose,[2,0],[2,4],[2,10]);
  assert.equal(right.scale,3);
  assert.equal(right.rotation,90);
  assert.throws(()=>alignCPPlacement(pose,[0,0],[2,4],[2,10]),/源|原图/);
  assert.throws(()=>alignCPPlacement(pose,[2,0],[2,4],[2,4]),/目标/);
  assert.throws(()=>alignCPPlacement(pose,[2,0],[2,4],[2,NaN]),/坐标|目标/);
});

test('重复交错覆盖只保留有效线段，不复用来源辅助圆编号',()=>{
  const input=doc(line('a',2,6,'V',40),line('b',6,2,'V',40),line('c',4,9),line('d',6,8,'V',35));
  input.objects=[{kind:'circle',id:'library-circle:1',center:[2,3],radius:5,color:'#234567'}];
  const result=insert(doc(line('old')),input,true);
  assert.ok(!result.circleIds.has('library-circle:1'));
  for(const [x,angle] of [[1,-45],[3,40],[5,-45],[7,35],[8.5,-45],[9.5,-45]]){
    const covering=result.doc.segments.filter(s=>Math.min(s.a[0],s.b[0])<x&&Math.max(s.a[0],s.b[0])>x);
    assert.deepEqual(covering.map(s=>s.angle),[angle]);
  }
});

test('已有同型线不能掩盖另一条冲突旧线的覆盖',()=>{
  const base=doc(line('m'),line('v',0,10,'V',45));
  const input=doc(line('same'),line('tail',10,12));
  const result=insert(base,input,true);
  assert.deepEqual(result.doc.segments.map(s=>s.assignment),['M','M']);
  assert.equal(result.doc.segments[0].id,'m');
});

test('独立快照排除临时框与批注，实际纸边决定锚点',()=>{
  const input=doc({...line('temp',-50,60,'B',0),localCPFrame:true},line('b',2,12,'B',0),line('m',-10,20));
  input.objects=[{kind:'mark',a:[0,1],b:[1,2],id:'mark',color:'#345678'}];
  input.metadata={source:'x'};
  const source=preparePlacementSource(input);
  input.segments[1].a[0]=100;
  assert.deepEqual(source.center,[7,0]);
  assert.equal(source.doc.segments[0].a[0],2);
  assert.equal(source.doc.metadata,undefined);
  assert.equal(source.doc.objects?.length??0,0);
  assert.deepEqual(placementGeometry(source,pose).segments.map(s=>s.id),['m']);
  assert.equal(placementGeometry(source,{...pose,boundary:'auxiliary'}).segments[0].assignment,'A');
  assert.equal(placementGeometry(source,{...pose,boundary:'keep'}).segments[0].assignment,'B');
});

test('绕锚点顺时针旋转与等比缩放，山谷只互换一次',()=>{
  const source=preparePlacementSource(doc(line('m'),line('v',10,20,'V',0),line('n',20,30,'M',null),line('f',30,40,'F',0)));
  const p:CPPlacement={...pose,anchor:[5,0],at:[8,10],rotation:450,scale:2,swap:true};
  assert.deepEqual(placementMatrix(p),[0,2,-2,0,8,0]);
  const {segments}=placementGeometry(source,p);
  assert.deepEqual(segments[0].b,[8,20]);
  assert.deepEqual(segments.map(s=>[s.assignment,s.angle]),[['V',45],['M',0],['V',null],['F',0]]);
  assert.equal(source.doc.segments[0].angle,-45);
  for(const scale of [0,-1,Infinity,NaN])assert.throws(()=>placementMatrix({...pose,scale}));
});

test('只含圆的来源保留颜色，生成独立编号并尊重辅助层',()=>{
  const input=doc();
  input.objects=[{kind:'circle',id:'c',center:[2,3],radius:5,color:'#234567'}];
  assert.deepEqual(preparePlacementSource(input).bounds,{minX:-3,minY:-2,maxX:7,maxY:8});
  const result=insert(doc(line('c')),input,false,{...pose,scale:2,rotation:-90});
  const circle=result.doc.objects![0];
  assert.ok(result.circleIds.has(circle.id)&&circle.id!=='c');
  assert.deepEqual(circle,{...input.objects[0],id:circle.id,center:[6,-4],radius:10});
  assert.throws(()=>insert(doc(),input,false,pose,{...layers,auxiliary:false}),/辅助/);
  assert.throws(()=>insert(doc(),input,false,{...pose,includeAuxiliary:false}));
});

test('不同赋型或折角须明确覆盖，只替换实际重合区间',()=>{
  const base=doc(line('old'));
  for(const addition of [line('x',2,7,'V',60),line('x',2,7,'M',-80)]){
    assert.throws(()=>insert(base,doc(addition)),/覆盖重合折痕/);
    const {doc:next,segmentIds}=insert(base,doc(addition),true);
    assert.equal(next.segments.length,3);
    assert.deepEqual(next.segments.filter(s=>segmentIds.has(s.id)).map(s=>s.angle),[addition.angle]);
    assert.deepEqual(next.segments.filter(s=>!segmentIds.has(s.id)).map(s=>[s.a[0],s.b[0]]),[[0,2],[7,10]]);
  }
  assert.deepEqual(base,doc(line('old')));
});

test('同型同角只补缺失区间，交点分段后仅选择新片段',()=>{
  const base=doc(line('m'),{...line('cross'),a:[12,-3],b:[12,3]});
  const {doc:next,segmentIds}=insert(base,doc(line('m',5,15)));
  assert.deepEqual(next.segments.filter(s=>segmentIds.has(s.id)).map(s=>[s.a[0],s.b[0]]),[[10,12],[12,15]]);
  assert.throws(()=>insert(base,doc(line('m'))));
});

test('部分重合也保留插入线未裁剪的原始端点',()=>{
  const input=doc(line('new',-9999,0.123456789));
  const {doc:next,segmentIds}=insert(doc(line('old',-9999,-10)),input);
  const [added]=next.segments.filter(s=>segmentIds.has(s.id));
  assert.deepEqual(added.a,[-10,0]);
  assert.deepEqual(added.b,input.segments[0].b);
});

test('覆盖也不能替换纸边、隐藏辅助线或写入隐藏主层',()=>{
  const input=doc(line('m'));
  assert.throws(()=>insert(doc(line('b',1,7,'B',0)),input,true),/纸边|边界/);
  assert.throws(()=>insert(doc(line('a',1,7,'A',0)),input,true,pose,{...layers,auxiliary:false}),/隐藏/);
  assert.throws(()=>insert(doc(),input,true,pose,{...layers,main:false}),/隐藏/);
});

test('新交点合并后才出现的重合也必须保护纸边和隐藏线',()=>{
  const base=doc(line('edge',0,100,'B',0));
  const before=structuredClone(base);
  const crease:Segment={...line('v',0,100,'V',90),b:[100,0.00002]};
  const cross:Segment={...line('axis',0,1,'A',0),a:[1,-1],b:[1,1]};
  for(const overwrite of [false,true]){
    assert.throws(()=>insert(base,doc(crease,cross),overwrite),/纸边/);
    const shallow:Segment={...crease,a:[0,2e-7],b:[100,-19.8e-6]};
    assert.throws(()=>insert(base,doc(shallow),overwrite),/纸边/);
    assert.throws(()=>insert(doc(line('hidden',0,100,'A',0)),doc(shallow),overwrite,pose,{...layers,auxiliary:false}),/隐藏/);
  }
  assert.deepEqual(base,before);
  const near:Segment={...crease,b:[100,0.001]};
  const ok=insert(base,doc(near,cross));
  assert.equal(ok.doc.segments.filter(s=>s.assignment==='B').length,2);
  assert.equal(ok.doc.segments.filter(s=>s.assignment==='V').length,2);
});

test('同次覆盖移除的旧线编号不能转给新辅助圆',()=>{
  const input=doc(line('new',0,10,'V',45));
  input.objects=[{kind:'circle',id:'circle',center:[2,3],radius:2,color:'#123456'}];
  const base=doc(line('library-circle:1'));
  const result=insert(base,input,true);
  assert.equal(result.segmentIds.size,1);
  assert.equal(result.circleIds.size,1);
  assert.ok(!result.circleIds.has(base.segments[0].id));
  assert.equal(result.doc.objects![0].id,[...result.circleIds][0]);
});

test('纸边转辅助独立于源辅助开关，辅助线触及目标纸边时仅作交点分段',()=>{
  const base=doc(line('b',0,10,'B',0));
  const input=doc({...line('edge',0,10,'B',0),a:[5,0],b:[5,10]},line('aux',0,10,'A',0));
  const p:CPPlacement={...pose,boundary:'auxiliary',includeAuxiliary:false};
  const {doc:next,segmentIds}=insert(base,input,false,p);
  assert.deepEqual(next.segments.filter(s=>s.assignment==='B').map(s=>[s.a,s.b]),[[[0,0],[5,0]],[[5,0],[10,0]]]);
  assert.deepEqual(next.segments.filter(s=>segmentIds.has(s.id)).map(s=>s.assignment),['A']);
  assert.throws(()=>insert(base,doc(line('aux',2,8,'A',0)),true),/纸边/);
});

test('拒绝空来源、材料、曲面、越界和退化线段',()=>{
  assert.throws(()=>preparePlacementSource(doc()));
  const input=doc(line('m'));
  for(const metadata of [{materialTopology:{}},{curveDesign:{}}]){
    assert.throws(()=>preparePlacementSource({...input,metadata}),/材料|曲面/);
    assert.throws(()=>insert({...doc(),metadata},input),/材料|曲面/);
  }
  assert.throws(()=>insert(doc(),input,false,{...pose,at:[1e6,0]}));
  assert.throws(()=>insert(doc(),input,false,{...pose,scale:1e-10}));
});

test('批量无重合插入保留每个原始端点，分段身份不与原线和对象重复',()=>{
  const lines=Array.from({length:300},(_,i):Segment=>({
    ...line('s'+i),a:[-9999,i],b:[0.123456789,i]
  }));
  const base=doc({...line('s0'),a:[-1,-1],b:[-1,300]});
  base.objects=[{kind:'circle',id:'s1::library:1',color:'#123456',center:[0,0],radius:1}];
  const {doc:next,segmentIds}=insert(base,doc(...lines));
  assert.equal(segmentIds.size,600);
  assert.equal(next.segments.length,901);
  assert.ok(!segmentIds.has('s0')&&!segmentIds.has('s1::library:1'));
  const added=next.segments.filter(s=>segmentIds.has(s.id));
  for(const [i,s] of lines.entries())assert.deepEqual(added[2*i+1].b,s.b);
});
