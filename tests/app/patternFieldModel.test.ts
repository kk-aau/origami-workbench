import assert from 'node:assert/strict';
import test from 'node:test';
import {decodePattern,encodePattern,readPattern,semanticKey} from '../../src/app/pattern/document';
import {changeMethod,designEdgeKey,methodLabels} from '../../src/app/pattern/methods';
import {blankPattern,type Method,type PatternDocument,type XY} from '../../src/app/pattern/model';
import {connectPort,disconnectPort,moveNodes,patternGraph,removeVariable,renameVariable} from '../../src/app/pattern/nodeCommands';
import {spiralMesh} from '../../src/app/pattern/spiral';
import {setCrossing,setEdgeWidth,setFaceRules} from '../../src/app/pattern/fieldCommands';
import {arrayMesh,detachMesh} from '../../src/app/pattern/array';
import {createFaceGroup} from '../../src/app/pattern/fieldGroups';
import {createGrid} from '../../src/app/pattern/operations';
import {nodeLayout} from '../../src/app/pattern/nodeLayout';

const reopen=(doc:PatternDocument)=>decodePattern(encodePattern(doc));
const ports=(doc:PatternDocument)=>patternGraph(doc).items.find(node=>node.id==='fold')!.ports.filter(p=>!p.inactive).map(p=>p.key);

test('旧源稿维持原样，全部折法轮换后，各自恢复角度、缩放和不同意义的宽度',()=>{
  const old=blankPattern();
  Object.assign(old.fold,{angle:21,scale:.25,width:.15});
  assert.deepEqual(reopen(old),old);
  const local=changeMethod(old,'local');
  assert.deepEqual([local.fold.angle,local.fold.scale],[36,.3]);
  assert.deepEqual(ports(local),['angle','scale']);
  Object.assign(local.fold,{angle:-14,scale:.28});
  const weave=changeMethod(local,'weave');
  assert.deepEqual([weave.fold.angle,weave.fold.scale,weave.fold.width],[69.95,.5421316843774445,.4]);
  assert.deepEqual(ports(weave),['width']);
  assert.deepEqual(ports({...weave,source:'spiral'}),['angle','scale']);
  const detached={...weave,detachedSpiral:{arms:12,shift:0,layers:7,turn:15,subdivide:false}};
  assert.deepEqual(ports(detached),['angle','scale']);
  assert.deepEqual(ports({...detached,array:{...weave.array,kind:'grid'}}),['width']);
  Object.assign(weave.fold,{angle:68,scale:.52,width:.47});
  let doc=weave;
  for(const method of Object.keys(methodLabels) as Method[])doc=reopen(changeMethod(doc,method));
  assert.equal(Object.keys(doc.fold.remembered!).length,15);
  for(const prior of [old,local,weave]){
    const {angle,scale,width}=changeMethod(doc,prior.fold.method).fold;
    assert.deepEqual([angle,scale,width],[prior.fold.angle,prior.fold.scale,prior.fold.width]);
  }
});

function draft(){
  const doc=changeMethod(blankPattern(),'local');
  const a='P@grid:1:0',b='@w:'+JSON.stringify(['B@grid:0:0','C@grid:1:0']);
  doc.variables=[{name:'宽',value:.22},{name:'宽度',value:.11}];
  doc.fold.design={faces:{'f@grid:0:0':{angle:'宽*100',scale:'宽+宽度'}},
    edges:[{a,b,width:'宽'}],bands:[{a:b,b:a,width:'宽度'}],anchor:b,over:'horizontal',handed:-1};
  return doc;
}

test('共边和织带可独立绑定，停用公式参与改名与删除保护，节点布局可独立重开',()=>{
  const doc=draft(),{a,b}=doc.fold.design!.edges[0];
  const edge='edge:'+designEdgeKey(a,b),band='band:'+designEdgeKey(a,b),face='face:f@grid:0:0';
  const placed=moveNodes(doc,{[edge]:[1,2],[band]:[3,4],[face]:[5,6]});
  assert.deepEqual(reopen(placed),placed);
  assert.equal(semanticKey(doc),semanticKey(placed));
  const hidden=changeMethod(placed,'uniform');
  assert.throws(()=>removeVariable(hidden,'宽'),/断开/);
  assert.throws(()=>removeVariable(hidden,'宽度'),/断开/);
  assert.ok(patternGraph(hidden).items.filter(n=>[edge,band,face].includes(n.id)).every(n=>n.ports.every(p=>p.inactive)));
  const next=reopen(renameVariable(renameVariable(hidden,'宽','甲'),'宽度','乙'));
  assert.deepEqual(next.fold.design!.faces,{'f@grid:0:0':{angle:'甲*100',scale:'甲+乙'}});
  assert.equal(next.fold.design!.edges[0].width,'甲');
  assert.equal(next.fold.design!.bands[0].width,'乙');
  const active=changeMethod(next,'weave');
  assert.deepEqual(patternGraph(active).items.find(n=>n.id===band)!.ports.map(p=>p.inactive),[false]);
  const unbound=disconnectPort(active,{source:'乙',target:band,port:'width'});
  assert.equal(unbound.fold.design!.bands[0].width,.11);
  const bound=connectPort(unbound,{source:'甲',target:band,port:'width'});
  assert.equal(bound.fold.design!.bands[0].width,'甲');
  assert.equal(bound.fold.design!.edges[0].width,'甲');
  delete bound.fold.design!.faces['f@grid:0:0'];
  assert.deepEqual(reopen(bound).layout,{[edge]:[1,2],[band]:[3,4]});
});

test('螺旋身份区分臂数、错层、分片与收口层，失效后保留设置不按下标重绑',()=>{
  const doc=changeMethod(blankPattern(),'local');
  doc.source='spiral';
  doc.spiral.subdivide=true;
  const {mesh}=spiralMesh(doc.spiral,Number);
  const next=setFaceRules(doc,mesh,[0,1,mesh.faces.length-2,mesh.faces.length-1],{angle:25});
  assert.deepEqual(reopen(next),next);
  assert.equal(patternGraph(next,mesh).items.find(n=>n.id.startsWith('face:'))!.title,'局部母面 · 1');
  next.source='sketch';
  assert.deepEqual(reopen(next),next);
});

test('带转义字符的焊接标识在重开和解除关联后保留端点、穿压起点与局部节点位置',()=>{
  const doc=changeMethod(blankPattern(),'local');
  const coords:Record<string,XY>={A:[0,0],B:[1,0],'C"\\%':[1,1],D:[0,1]};
  doc.points=Object.entries(coords).map(([id,[x,y]])=>({id,x,y}));
  doc.faces=[{id:'f',points:Object.keys(coords)}];
  doc.array.kind='grid';
  const mesh=arrayMesh(doc,coords,Number);
  const [,a,b]=mesh.faces[0];
  const local=setEdgeWidth(setFaceRules(doc,mesh,[0],{angle:18}),mesh,a,b,.2);
  const weave=setCrossing(setEdgeWidth(changeMethod(local,'weave'),mesh,a,b,.25),mesh,b,'horizontal');
  const from=designEdgeKey(mesh.vertexIds![a],mesh.vertexIds![b]);
  const current=moveNodes(weave,{['face:'+mesh.faceIds[0]]:[1,2],['edge:'+from]:[3,4],['band:'+from]:[5,6]});
  assert.deepEqual(reopen(current),current);
  const next=reopen(detachMesh(current,mesh));
  const to=designEdgeKey(next.points[a].id,next.points[b].id);
  assert.equal(next.fold.design!.anchor,next.points[b].id);
  assert.deepEqual(next.layout,{['face:'+next.faces[0].id]:[1,2],['edge:'+to]:[3,4],['band:'+to]:[5,6]});
  assert.deepEqual(reopen(current),current);
});

test('源稿拒绝未知字段、重复键与边、无效标识、访问器和停用的非法公式',()=>{
  const doc=draft(),rules=doc.fold.design!,{a,b}=rules.edges[0];
  const read=(patch:object)=>readPattern({...doc,fold:{...doc.fold,design:{...rules,...patch}}});
  for(const bad of [
    {extra:0},{handed:true},{handed:0},{over:'y'},{anchor:1},{anchor:'constructor'},
    {anchor:'@s:6:0:1:6'},{anchor:'@w:["X@grid:1:0","Y@grid:1:0"]'},{anchor:'@w:["y","x"]'},
    {anchor:'@w:["b@grid:1:0","a@grid:0:0"]'},{anchor:'@w:["a@grid:0:0"]'},
    {faces:JSON.parse('{"__proto__":{"scale":0.3}}')},{faces:{prototype:{angle:1}}},
    {faces:{'@s:6:0:spiral-1-6':{angle:1}}},{faces:{'A@spiral:01':{scale:.2}}},
    {faces:{f:{}}},{faces:{f:{angle:Infinity}}},{faces:{f:{scale:'未知'}}},
    {faces:{f:{angle:5,locked:true}}},{faces:{f:{scale:undefined}}},
    {edges:[{a,b:a,width:.2}]},{edges:[...rules.edges,{a:b,b:a,width:.3}]},
    {bands:[{a,b,width:'1e999'}]},{bands:[{a,b,width:'未知'}]},{bands:new Array(6001)},
  ])assert.throws(()=>read(bad),/[\u4e00-\u9fff]/);
  let accessed=false;
  assert.throws(()=>read({faces:{f:{get scale(){accessed=true;return .3;}}}}));
  assert.equal(accessed,false);
  for(const id of ['face:__proto__','edge:invalid','band:["x","x"]','edge:["B","A"]'])
    assert.throws(()=>readPattern({...doc,layout:{[id]:[0,0]}}));
  const duplicate=encodePattern(doc).replace('"handed":-1','"handed":1,"\\u0068anded":-1');
  assert.throws(()=>decodePattern(duplicate),/重复/);
  assert.throws(()=>decodePattern(encodePattern(doc).replace('"f@grid:0:0":','"f@grid:0:0":{"angle":15},"f@grid:0:0":')),/重复/);
});

test('面组八条连线只跨相邻两列，九个未连点仍可绑定，定位范围不含无关端口',()=>{
  const original=changeMethod(createGrid(2,2),'local');
  const mesh=arrayMesh(original,Object.fromEntries(original.points.map(p=>[p.id,[Number(p.x),Number(p.y)]])),Number);
  const turns=createFaceGroup(original,mesh,[0,1,2,3],{key:'angle',mode:'alternate',start:35});
  const doc=reopen(createFaceGroup(turns,mesh,[0,1,2,3],{key:'scale',mode:'same',start:.34}));
  const {items,links}=patternGraph(doc,mesh);
  const {positions,connected}=nodeLayout(items,links,doc.layout);
  assert.equal(links.length,8);
  assert.equal(connected.size,6);
  assert.equal(Object.keys(positions).length,items.length);
  const x=positions[links[0].target][0];
  for(const link of links){
    assert.equal(positions['v:'+link.source][0],0);
    assert.equal(positions[link.target][0],x);
    assert.ok(connected.has(link.target)&&link.target.startsWith('face:'));
  }
  for(const item of items)if(!connected.has(item.id))assert.ok(positions[item.id][0]>x+224);
  assert.equal(items.filter(i=>i.point).length,9);
  const next=connectPort(doc,{source:doc.variables[0].name,target:'point:'+doc.points[0].id,port:'x'});
  assert.equal(next.points[0].x,doc.variables[0].name);
  assert.deepEqual(doc.layout,{});
});

test('前向公式按依赖次序排布，已保存位置保持不变，缺省布局避开手动位置',()=>{
  const doc=blankPattern();
  doc.variables=[{name:'乙',value:'甲+1'},{name:'甲',value:23}];
  doc.fold.angle='乙';
  const {items,links}=patternGraph(doc);
  const {positions}=nodeLayout(items,links,{});
  assert.ok(positions['v:甲'][0]<positions['v:乙'][0]&&positions['v:乙'][0]<positions.fold[0]);
  const manual=moveNodes(doc,{fold:[0,0]});
  const after=nodeLayout(items,links,manual.layout);
  assert.deepEqual(after.positions.fold,[0,0]);
  assert.ok(after.positions['v:甲'][1]>=120);
  assert.deepEqual(manual.layout,{fold:[0,0]});
  assert.equal(nodeLayout(patternGraph(blankPattern()).items,[],{}).connected.size,0);
});
