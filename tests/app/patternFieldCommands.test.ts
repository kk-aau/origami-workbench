import assert from 'node:assert/strict';
import test from 'node:test';
import {detachMesh} from '../../src/app/pattern/array';
import {decodePattern,encodePattern} from '../../src/app/pattern/document';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {bandEdges,designRules,readEdgeWidth,readFaceRule,resetDesign,setCrossing,setEdgeWidth,setFaceRules,setHanded,setOver} from '../../src/app/pattern/fieldCommands';
import {changeMethod,designEdgeKey} from '../../src/app/pattern/methods';
import {blankPattern,type PatternDocument} from '../../src/app/pattern/model';
import {createGrid,createUnit} from '../../src/app/pattern/operations';
import {deleteSelection,recognizeFaces} from '../../src/app/pattern/topology';
import {readTessParams} from '../../src/app/tessellationParameters';

function ready(doc:PatternDocument){
  const {error,mesh,params}=evaluatePattern(doc);
  assert.ok(mesh&&params?.family==='custom'&&params.customOutput==='field'&&params.design,error);
  assert.deepEqual(readTessParams(JSON.parse(JSON.stringify(params))),params);
  return {mesh,params,design:params.design};
}
function rejected(doc:PatternDocument,regex:RegExp){
  const result=evaluatePattern(doc);
  assert.equal(result.params,null);
  assert.match(result.error??'',regex);
}
const roundTrip=(doc:PatternDocument)=>decodePattern(encodePattern(doc));

test('单项、双项、解除和按邻接交替保留表达式，求解后才转成下标',()=>{
  const base=changeMethod(createGrid(2,2),'local'),{mesh}=ready(base);
  base.variables.push({name:'t',value:27});
  base.fold.width='inactive';
  let d=setFaceRules(base,mesh,[0],{scale:'t/90'});
  assert.deepEqual(readFaceRule(d,mesh,0),{scale:'t/90'});
  d=setFaceRules(d,mesh,[2,1,0,3],{angle:'t+2'},'alternate');
  assert.deepEqual(ready(d).design.faces,[{face:0,angle:-29,scale:.3},{face:1,angle:29},{face:2,angle:29},{face:3,angle:-29}]);
  assert.equal(ready(d).design.width,.4);
  d=setFaceRules(d,mesh,[0,1],{angle:null});
  assert.deepEqual(readFaceRule(d,mesh,0),{scale:'t/90'});
  assert.equal(ready(d).design.faces.length,3);
  assert.equal(base.fold.design,undefined);
  d.fold.width=.4;
  const saved=roundTrip(d);
  saved.faces.reverse();
  assert.deepEqual(ready(saved).design.faces,[{face:0,angle:-29},{face:1,angle:29},{face:3,scale:.3}]);
  assert.deepEqual(ready(resetDesign(saved,ready(saved).mesh,[{type:'face',index:3}])).design.faces,[{face:0,angle:-29},{face:1,angle:29}]);
});

test('局部宽度仅作用于真实共边，方向无关，删除邻面后失效且能够单独清除',()=>{
  let d=changeMethod(createGrid(2,1),'local');
  const {mesh}=ready(d);
  assert.throws(()=>setEdgeWidth(d,mesh,0,1,.5),/共边/);
  d=setEdgeWidth(setEdgeWidth(d,mesh,1,4,.5),mesh,4,1,'3/5');
  assert.equal(readEdgeWidth(d,mesh,1,4),'3/5');
  assert.deepEqual(ready(d).design.edges,[{a:1,b:4,width:.6}]);
  d.points.reverse();
  assert.deepEqual(ready(roundTrip(d)).design.edges,[{a:1,b:4,width:.6}]);
  d=deleteSelection(d,[d.faces[0].id]);
  rejected(d,/共边|失效/);
  assert.deepEqual(ready(resetDesign(d)).design.edges,[]);
});

test('方格编织支持外边和旋转，整带替换及交点锚定，清除不动局部扭转',()=>{
  let d=changeMethod(createGrid(4,4),'local');
  d=setFaceRules(d,ready(d).mesh,[5],{angle:19});
  d=changeMethod(d,'weave');
  for(const p of d.points){
    const x=Number(p.x),y=Number(p.y);
    p.x=.8*x-.6*y;p.y=.6*x+.8*y;
  }
  const {mesh}=ready(d);
  assert.equal(bandEdges(mesh,0,5).length,4);
  d=setEdgeWidth(d,mesh,0,5,.6);
  const key='band:'+designEdgeKey(mesh.vertexIds![0],mesh.vertexIds![5]);
  d.layout[key]=[32,44];
  const first=d;
  d=setEdgeWidth(d,mesh,20,15,'.2');
  assert.deepEqual(first.layout[key],[32,44]);
  assert.equal(d.layout[key],undefined);
  assert.deepEqual(roundTrip(d).layout['band:'+designEdgeKey(mesh.vertexIds![20],mesh.vertexIds![15])],[32,44]);
  d=setEdgeWidth(d,mesh,0,1,.7);
  assert.equal(readEdgeWidth(d,mesh,5,10),'.2');
  assert.equal(readEdgeWidth(d,mesh,4,3),.7);
  assert.equal(readEdgeWidth(d,mesh,1,6),undefined);
  assert.throws(()=>setCrossing(d,mesh,0,'horizontal'),/内部/);
  d=roundTrip(setCrossing(d,mesh,12,'horizontal'));
  d.fold.angle='inactive';d.fold.scale='inactive';
  const {params,design}=ready(d);
  assert.deepEqual([params.angle,params.scale],[69.95,.5421316843774445]);
  assert.deepEqual(design,{kind:'grid',width:.4,anchor:12,over:'horizontal',faces:[],handed:1,
    edges:[{a:0,b:1,width:.7},{a:15,b:20,width:.2}]});
  assert.equal(ready(setOver(d,'vertical')).design.anchor,undefined);
  assert.equal(ready(setEdgeWidth(d,mesh,5,10,null)).design.edges.length,1);
  assert.deepEqual(ready(resetDesign(d)).design.edges,[]);
  assert.deepEqual(ready(changeMethod(resetDesign(d),'local')).design.faces,[{face:5,angle:19}]);
});

test('格距悬殊时短段精度误差不截断同一织带，也不串入邻带',()=>{
  const d=changeMethod(createGrid(2,2),'weave');
  for(const p of d.points)if(p.x===.5){
    p.x=.001;p.y=Number(p.y)+1e-12;
  }
  const {mesh}=ready(d);
  const changed=setEdgeWidth(d,mesh,0,1,.65);
  assert.equal(readEdgeWidth(changed,mesh,2,1),.65);
  assert.equal(readEdgeWidth(changed,mesh,3,4),undefined);
  assert.equal(bandEdges(mesh,0,1).length,2);
});

test('来源阵列焊接使用所有来源，解除关联重映射两种方法和节点坐标',()=>{
  let d=changeMethod(createUnit(4),'local');
  d.array.kind='grid';
  const {mesh}=ready(d),center=mesh.faces[0][2];
  assert.match(mesh.vertexIds![center],/^@w:/);
  d=setFaceRules(d,mesh,[1],{angle:28});
  d=setEdgeWidth(d,mesh,1,center,.5);
  d=setCrossing(changeMethod(d,'weave'),mesh,center,'horizontal');
  d=setEdgeWidth(d,mesh,0,1,.3);
  d.layout['face:'+mesh.faceIds[1]]=[1,2];
  d.layout['edge:'+designEdgeKey(mesh.vertexIds![1],mesh.vertexIds![center])]=[3,4];
  const saved=roundTrip(d),detached=roundTrip(detachMesh(saved,mesh));
  assert.deepEqual(ready(detached).params,ready(saved).params);
  assert.deepEqual(ready(changeMethod(detached,'local')).params,ready(changeMethod(saved,'local')).params);
  assert.deepEqual(detached.layout['face:'+detached.faces[1].id],[1,2]);
  assert.deepEqual(detached.layout['edge:'+designEdgeKey(detached.points[1].id,detached.points[center].id)],[3,4]);
  saved.array.rows=1;
  rejected(saved,/穿压交点.*失效/);
  saved.array.kind='single';
  rejected(changeMethod(saved,'local'),/母面.*失效/);
});

test('螺旋按臂层和补心身份回绑，换源不串用，正反手传递且拒绝变形冒充',()=>{
  let d=blankPattern();
  d.source='spiral';
  Object.assign(d.spiral,{arms:12,layers:7,turn:15});
  d=changeMethod(d,'weave');
  const {mesh}=ready(d);
  d=setHanded(d,-1);
  d.fold.width='inactive';
  const {params,design}=ready(d);
  assert.equal(design.kind,'radial');
  assert.equal(design.handed,-1);
  assert.equal(design.width,.4);
  assert.equal(params.spiralSource?.arms,12);
  assert.deepEqual(params.vertices,mesh.vertices);
  d.fold.width=.4;
  const free=detachMesh(d,mesh);
  assert.deepEqual(ready(roundTrip(free)).params,params);
  free.points[0].x=1.01;
  rejected(free,/规则风筝/);
  d=setFaceRules(changeMethod(d,'local'),mesh,[0,84,96],{scale:.5});
  assert.throws(()=>setEdgeWidth(d,mesh,0,12,.4),/共边/);
  d=setEdgeWidth(d,mesh,12,24,.4);
  assert.deepEqual(ready(roundTrip(detachMesh(d,mesh))).params,ready(roundTrip(d)).params);
  d.spiral.layers=8;
  rejected(d,/失效/);
  d.spiral.arms=10;
  rejected(d,/失效/);
  const sketch=createUnit(4);
  sketch.faces[0].id='spiral-0-0';
  sketch.fold=d.fold;
  rejected(sketch,/失效/);
});

test('不规则草图按真实邻接关系检测奇数环，统一设值不受选中顺序影响',()=>{
  const d=changeMethod(blankPattern(),'local');
  d.points=[[0,0],[3,0],[1,2],[1,.5]].map(([x,y],i)=>({x,y,id:'p'+i}));
  d.faces=[0,1,2].map(i=>({id:'f'+i,points:['p'+i,'p'+((i+1)%3),'p3']}));
  const {mesh}=ready(d);
  assert.throws(()=>setFaceRules(d,mesh,[1,2,0],{angle:18},'alternate'),/奇数环/);
  const {design}=ready(setFaceRules(d,mesh,[1,2,0],{angle:18,scale:.3}));
  assert.deepEqual(design.faces,[0,1,2].map(face=>({face,angle:18,scale:.3})));
  assert.equal(d.fold.design,undefined);
});

test('拆分有局部规则的父面不向首个子面误投，逐块覆盖仍保留',()=>{
  let d=changeMethod(createUnit(4),'local');
  const parent=d.faces[0].id;
  d=setFaceRules(d,ready(d).mesh,[0],{angle:20});
  d.fold.overrides[parent]={width:.3,tilt:60,offset:0,assignment:'M'};
  d.edges.push({id:'diag',kind:'segment',a:d.points[0].id,b:d.points[2].id});
  const split=recognizeFaces(d,evaluatePattern(d).coords);
  assert.equal(split.faces.length,2);
  for(const f of split.faces){
    assert.notEqual(f.id,parent);
    assert.deepEqual(split.fold.overrides[f.id],d.fold.overrides[parent]);
  }
  rejected(roundTrip(split),/失效/);
  assert.equal(ready(resetDesign(split)).params.faces.length,2);
});

test('拒绝不兼容的纸张、越界数值、同带冲突、重复边与会丢失实例的紧凑格阵',()=>{
  let d=changeMethod(createGrid(2,2),'weave');
  const {mesh}=ready(d);
  d=setEdgeWidth(d,mesh,0,1,.5);
  const rules=designRules(d);
  rules.bands.push({a:mesh.vertexIds![2],b:mesh.vertexIds![1],width:.5});
  assert.equal(ready(d).design.edges.length,1);
  rules.bands[1].width=.4;
  rejected(d,/不同的宽度/);
  rules.bands[1].a=mesh.vertexIds![0];
  rejected(d,/重复/);
  d=setEdgeWidth(d,mesh,0,1,.05);
  rejected(d,/宽度/);
  d=changeMethod(d,'local');
  rejected(setFaceRules(d,mesh,[1],{angle:81}),/母面 2.*角度/);
  rejected(setFaceRules(d,mesh,[2],{scale:.09}),/母面 3.*缩放/);
  rejected(setEdgeWidth(d,mesh,1,4,0),/宽度/);
  d.fold.paper={shape:'square',margin:.1,fit:'inscribed'};
  rejected(d,/原边界/);
  const large=changeMethod(createUnit(4),'local');
  Object.assign(large.array,{kind:'grid',rows:10,columns:10});
  rejected(large,/96/);
});
