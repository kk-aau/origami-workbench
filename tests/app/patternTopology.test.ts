import assert from 'node:assert/strict';
import {test} from 'node:test';
import {blankPattern, type PatternDocument, type XY} from '../../src/app/pattern/model';
import {addFace, deleteSelection, recognizeFaces} from '../../src/app/pattern/topology';
import {polygonArea} from '../../src/core/geometry';

const square:Record<string,XY>={a:[0,0],b:[1,0],c:[1,1],d:[0,1]};
function sketch(coords:Record<string,XY>, edges:string[]=[], lines:string[]=[]){
 const doc=blankPattern();
 doc.points=Object.entries(coords).map(([id,[x,y]])=>({id,x,y}));
 doc.edges=[...edges,...lines].map(([a,b],i)=>({id:'e'+i,a,b,kind:i<edges.length?'segment':'line'}));
 return doc;
}
function solved(doc:PatternDocument):Record<string,XY>{
 return Object.fromEntries(doc.points.map(({id,x,y})=>[id,[Number(x),Number(y)]]));
}
const outline=['ab','bc','cd','da'];
const order='abcd'.split('');
test('斜四边形遵循点序、纠正环方向，临时线和参考圆不触发隐式切分',()=>{
 const p:Record<string,XY>={...square,c:[1.25,1],d:[.25,1],o:[.5,.5]};
 const doc=sketch(p,['ao']);
 doc.circles=[{id:'circle',center:'o',through:'a'}];
 const next=addFace(doc,['a','d','c','b'],p);
 assert.deepEqual(next.faces[0].points,order);
 assert.deepEqual(next.edges,doc.edges);
 assert.equal(doc.faces.length,0);
 assert.throws(()=>addFace(next,order,p),/重复|重叠/);
 assert.throws(()=>addFace(doc,['a','c','d','b'],p),/退化|自交/);
 assert.throws(()=>recognizeFaces(next,p),/悬边/);
 assert.equal(recognizeFaces({...next,edges:[]},p).circles,doc.circles);
});
test('线段方格生成唯一中心和 T 接，重算不换点面 ID，中心移位可编辑',()=>{
 const p:Record<string,XY>={...square,e:[.5,0],f:[.5,1],g:[0,.5],h:[1,.5]};
 const doc=sketch(p,[...outline,'ef','gh']);
 const result=recognizeFaces(doc,p), coords=solved(result);
 assert.equal(doc.points.length,8);
 assert.equal(result.points.length,9);
 assert.equal(result.faces.length,4);
 const center=result.points.at(-1)!.id;
 assert.deepEqual(coords[center],[.5,.5]);
 for(const f of result.faces){
  assert.ok(f.points.includes(center));
  assert.equal(f.points.length,4);
  assert.equal(polygonArea(f.points.map(id=>coords[id])),.25);
 }
 assert.deepEqual(recognizeFaces(result,coords),result);
});
test('已有面内裁出直线，原公式、约束、锁定与源面和实例覆盖保留给所有子面',()=>{
 const p:Record<string,XY>={...square,e:[-1,.5],f:[-.2,.5]};
 const doc=addFace(sketch(p,[],['ef']),order,p);
 doc.points[0]={id:'a',x:'x0',y:0,locked:true};
 doc.constraints=[{id:'k',kind:'vertical',points:['a','d']}];
 const source=doc.faces[0].id, settings={width:'.1',tilt:10,offset:0,assignment:'V' as const};
 doc.fold.overrides={[source]:settings,[source+'@grid:1:0']:{...settings,tilt:20}};
 const before=structuredClone(doc),next=recognizeFaces(doc,p);
 assert.deepEqual(doc,before);
 assert.deepEqual(next.points.slice(0,6),doc.points);
 assert.deepEqual(next.constraints,doc.constraints);
 assert.equal(next.points.length,8);
 assert.equal(next.faces.length,2);
 assert.equal(next.faces[0].id,source);
 for(const f of next.faces){
  assert.equal(f.points.length,4);
  assert.deepEqual(next.fold.overrides[f.id],settings);
  assert.equal(next.fold.overrides[f.id+'@grid:1:0'].tilt,20);
 }
});
test('相邻面共享同一条分段边，拒绝交叠和仅在一点相接的非流形',()=>{
 const p:Record<string,XY>={...square,e:[2,0],f:[2,.5],g:[1,.5],h:[2,1],i:[1,2],j:[2,2],k:[.5,.5]};
 const first=addFace(sketch(p),order,p);
 const second=addFace(first,['b','e','f','g'],p);
 assert.deepEqual(second.faces[0].points,['a','b','g','c','d']);
 assert.throws(()=>addFace(first,['c','h','j','i'],p),/非流形/);
 assert.throws(()=>addFace(first,['k','e','h'],p),/重叠|交叉/);
});
test('重复、零长度、嵌套轮廓、悬边与不成面图形都明确报错',()=>{
 const p:Record<string,XY>={...square,e:[.2,.2],f:[.8,.2],g:[.8,.8],h:[.2,.8]};
 assert.throws(()=>recognizeFaces(sketch(p,[...outline,'ba']),p),/重复|重叠/);
 assert.throws(()=>recognizeFaces(sketch(p,[...outline,'aa']),p),/零长/);
 assert.throws(()=>recognizeFaces(sketch(p,[...outline,'ef','fg','gh','he']),p),/孔洞/);
 assert.throws(()=>recognizeFaces(sketch(p,['ab','bc']),p),/悬边|闭合/);
 assert.throws(()=>recognizeFaces(sketch(p,[],['ae']),p),/已有面|闭合/);
});
test('删除需明确处理关联对象，面覆盖同步移除，保留其余点、边与面',()=>{
 const doc=addFace(sketch(square,['ab']),order,square);
 const id=doc.faces[0].id;
 doc.constraints=[{id:'k',kind:'horizontal',points:['a','b']}];
 doc.circles=[{id:'circle',center:'a',through:'c'}];
 doc.fold.overrides[id+'@radial:0']={width:.2,tilt:20,offset:0,assignment:'M'};
 assert.throws(()=>deleteSelection(doc,['a']),/引用/);
 assert.throws(()=>deleteSelection(doc,['a','e0',id]),/引用/);
 assert.throws(()=>deleteSelection(doc,['a','e0',id,'k']),/引用/);
 assert.throws(()=>deleteSelection(doc,['e0']),/面/);
 const next=deleteSelection(doc,['a','e0',id,'k','circle','a']);
 assert.deepEqual(next.points.map(p=>p.id),['b','c','d']);
 assert.deepEqual(next.fold.overrides,{});
 assert.equal(doc.faces.length,1);
 next.points[0]={...next.points[0],locked:true};
 assert.throws(()=>deleteSelection(next,['b']),/锁定/);
 next.points[0]={...next.points[0],locked:false,x:'a'};
 assert.throws(()=>deleteSelection(next,['b']),/公式/);
});
