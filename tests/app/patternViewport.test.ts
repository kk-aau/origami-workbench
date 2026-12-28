import test from 'node:test';
import assert from 'node:assert/strict';
import {blankPattern,type PatternDocument,type XY} from '../../src/app/pattern/model';
import {arrayMesh} from '../../src/app/pattern/array';
import {solveSketch,applySolution} from '../../src/app/pattern/constraints';
import {recognizeFaces} from '../../src/app/pattern/topology';
import {distance,drawPrimitive,extendLine,fitPattern,gridPitch,inBox,movePoints,relatedPoints,screen,
 selectedIds,setVector,snapSite,world,zoomAt,type Coords,type Site} from '../../src/app/pattern/viewport';

const vertices:XY[]=[[0,0],[1,0],[1.25,1],[.25,1]];
const sites=vertices.map(xy=>({xy}));
const positions=(doc:PatternDocument):Coords=>solveSketch(doc).coords;

test('宽、窄窗口都能画完整斜单元，滚轮缩放保持鼠标下的模型点',()=>{
 for(const size of [[1000,620],[260,540],[640,212]] as XY[]){
  const view=fitPattern(size,blankPattern(),{});
  assert.equal(gridPitch(view.scale),.05);
  for(const p of vertices){
   const q=screen(view,p);
   assert.ok(inBox([0,0],size,q));
   assert.ok(distance(world(view,q),p)<1e-12);
   assert.deepEqual(snapSite(world(view,[Math.round(q[0]),Math.round(q[1])]),view.scale,[],true).xy,p);
   const next=zoomAt(view,q,1.4);
   assert.ok(next.scale>view.scale);
   assert.ok(distance(screen(next,p),q)<1e-10);
  }
  assert.equal(zoomAt(view,[0,0],0),view);
 }
});

test('几何命中按屏幕像素，已有点优先于网格，选点保持顺序',()=>{
 const p:Site={id:'a',xy:[.012,.003]};
 assert.equal(snapSite([.025,0],300,[p],true),p);
 assert.deepEqual(snapSite([.025,0],900,[p],false),{xy:[.025,0]});
 assert.deepEqual(snapSite([.998,-.102],300,[],true),{xy:[1,-.1]});
 assert.deepEqual(snapSite([.05,0],130,[{id:'p',xy:[0,0]}],true),{xy:[.05,0]});
 assert.deepEqual(selectedIds(['b','a'],['b','c','d'],true),['a','c','d']);
 assert.deepEqual(selectedIds(['b','a'],['b'],false),['b']);
 assert.ok(inBox([2,4],[0,0],[1,4]));
 assert.ok(!inBox([2,4],[0,0],[3,4]));
 const [a,b]=extendLine([300,100],[300,102],[800,600]);
 assert.ok(a[1]<0&&b[1]>600&&a[0]===300&&b[0]===300);
});

test('斜四边形一次提交，共边共享顶点，U/V 向量展开为真实 2×2 格阵',()=>{
 const blank=blankPattern();
 const first=drawPrimitive(blank,{},'face',sites);
 assert.equal(blank.points.length,0);
 assert.equal(first.doc.faces[0].id,first.id);
 assert.equal(first.doc.edges.length,4);
 assert.equal(first.doc.points.length,4);
 const coords=positions(first.doc);
 const u=setVector(first.doc,'U',vertices[0],vertices[1]);
 const v=setVector(u,'V',vertices[0],vertices[3]);
 assert.equal(v.array.vx,.25);
 const m=arrayMesh(v,coords,Number);
 assert.equal(m.vertices.length,9);
 assert.equal(m.faces.length,4);
 const view=fitPattern([510,390],v,coords,m);
 assert.ok(m.vertices.every(p=>inBox([0,0],[510,390],screen(view,p))));
 const existing=first.doc.points.map(({id})=>({id,xy:coords[id]}));
 const second=drawPrimitive(first.doc,coords,'face',[existing[1],{xy:[2,0]},{xy:[2.25,1]},existing[2]]).doc;
 assert.equal(second.points.length,6);
 assert.equal(second.edges.length,7);
 assert.equal(recognizeFaces(second,positions(second)).faces.length,2);
 assert.throws(()=>drawPrimitive(first.doc,coords,'face',[existing[0],existing[2],existing[3]]),/交叉|重复|重叠/);
 assert.throws(()=>setVector(v,'V',[0,0],[0,0]),/不能相同/);
 assert.throws(()=>setVector({...u,array:{...u.array,ux:'x'}},'U',[0,0],[1,1]),/公式/);
});

test('T 接点分割面时不重复添加已有线段的子段',()=>{
 const unit:XY[]=[[0,0],[1,0],[1,1],[0,1]];
 const a=drawPrimitive(blankPattern(),{},'face',unit.map(xy=>({xy}))).doc;
 const b=drawPrimitive(a,positions(a),'face',[
  {id:a.points[1].id,xy:[1,0]},{xy:[2,0]},{xy:[2,.5]},{xy:[1,.5]}
 ]).doc;
 assert.equal(b.faces[0].points.length,5);
 assert.equal(b.edges.length,7);
 assert.equal(recognizeFaces(b,positions(b)).faces.length,2);
});

test('参考圆与构造线独立，端点可复用，单一目标拖动不累加预览偏差',()=>{
 const a=drawPrimitive(blankPattern(),{},'point',[sites[0]]);
 const start={id:a.id,xy:vertices[0]};
 const b=drawPrimitive(a.doc,positions(a.doc),'segment',[start,sites[1]]);
 const end={id:b.doc.points[1].id,xy:vertices[1]};
 const c=drawPrimitive(b.doc,positions(b.doc),'circle',[start,end]);
 const d=drawPrimitive(c.doc,positions(c.doc),'line',[start,end]);
 assert.equal(d.doc.points.length,2);
 assert.equal(d.doc.faces.length,0);
 assert.throws(()=>drawPrimitive(d.doc,positions(d.doc),'segment',[end,start]),/已经存在/);
 assert.throws(()=>drawPrimitive(d.doc,positions(d.doc),'circle',[end,end]),/不同/);
 const ids=relatedPoints(d.doc,[a.id,b.id,c.id,d.id]);
 assert.deepEqual(ids,[a.id,end.id]);
 const view=fitPattern([700,500],d.doc,positions(d.doc));
 for(const p of [[1,1],[-1,-1]] as XY[])assert.ok(inBox([0,0],[700,500],screen(view,p)));
 const doc:PatternDocument={...d.doc,constraints:[{id:'k',kind:'horizontal',points:ids}]};
 const before=structuredClone(doc);
 for(const y of [.1,.3,.5]){
  const moved=movePoints(doc,[a.id],[0,y]);
  const result=applySolution(moved,solveSketch(moved,[a.id]));
  assert.equal(result.points[0].y,y);
  assert.ok(Math.abs(Number(result.points[1].y)-y)<1e-7);
 }
 assert.deepEqual(doc,before);
 const frame=movePoints(doc,[a.id],[0,.1],{[a.id]:[0,.2]});
 assert.ok(Math.abs(Number(frame.points[0].y)-.3)<1e-14);
 doc.points[1].locked=true;
 assert.throws(()=>movePoints(doc,ids,[1,0]),/锁定/);
 doc.points[1].locked=false;doc.points[1].x='1';
 assert.throws(()=>movePoints(doc,ids,[1,0]),/公式/);
});
