import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import {decodePattern,encodePattern} from '../../src/app/pattern/document';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {readFaceRule,setFaceRules} from '../../src/app/pattern/fieldCommands';
import {createFaceGroup,sharedFaceGroup,similarFaces,sourceFaces,updateFaceGroup,type GroupSpec} from '../../src/app/pattern/fieldGroups';
import {commitHistory,openHistory,travelHistory} from '../../src/app/pattern/history';
import {changeMethod} from '../../src/app/pattern/methods';
import {blankPattern,type Mesh,type PatternDocument,type XY} from '../../src/app/pattern/model';
import {patternGraph,renameVariable} from '../../src/app/pattern/nodeCommands';
import {createGrid} from '../../src/app/pattern/operations';
import {detachMesh} from '../../src/app/pattern/array';
import {prepareTessResult,type TessResponse} from '../../src/app/tessellation';

const grid=(cols:number,rows=1)=>changeMethod(createGrid(cols,rows),'local');
function ready(doc:PatternDocument){
  const {error,mesh,params}=evaluatePattern(doc);
  assert.ok(mesh&&params?.family==='custom'&&params.customOutput==='field'&&params.design,error);
  return {mesh,params,faces:params.design.faces};
}
const reopen=(doc:PatternDocument)=>decodePattern(encodePattern(doc));

test('同形比较保留有序边长和转角，允许循环、旋转、镜像和等比缩放，忽略同边不同角的菱形',()=>{
  const mesh:Mesh={vertices:[],faces:[],faceIds:[],sourceIds:[]};
  function add(points:XY[]){
    mesh.faces.push(points.map(p=>mesh.vertices.push(p)-1));
    mesh.faceIds.push('f'+mesh.faces.length);
    mesh.sourceIds.push('s'+mesh.faces.length);
  }
  const shape:XY[]=[[0,0],[4,0],[3,1],[1,3],[0,2]];
  add(shape);
  add(shape.map(([x,y])=>[7-2*y,1+2*x]));
  add([...shape.slice(2),...shape.slice(0,2)].reverse().map(([x,y])=>[8-x/3,y/3]));
  add(shape.map(([x,y])=>[x+.0001*y,y]));
  add([[0,0],[1,0],[1,1],[0,1]]);
  add([[0,0],[1,0],[1.6,.8],[.6,.8]]);
  const original=structuredClone(mesh);
  assert.deepEqual(similarFaces(mesh,2),[2,0,1]);
  assert.deepEqual(similarFaces(mesh,4),[4]);
  assert.deepEqual(sourceFaces(mesh,1),[1]);
  assert.deepEqual(mesh,original);
  assert.throws(()=>similarFaces(mesh,6),/失效/);
  assert.throws(()=>sourceFaces(mesh,-1),/失效/);
});

test('实际镜像阵列的同源与同形选择独立，解除关联保留变量和实例公式',()=>{
  const doc=grid(2);
  Object.assign(doc.array,{kind:'grid',rows:1,columns:3,mirror:true});
  const {mesh}=ready(doc);
  assert.deepEqual(similarFaces(mesh,3),[3,0,1,2,4,5]);
  assert.deepEqual(sourceFaces(mesh,3),[3,1,5]);
  const group=createFaceGroup(doc,mesh,sourceFaces(mesh,3),{key:'angle',mode:'mirror',name:'旋向',start:24});
  assert.deepEqual(ready(group).faces,[{face:1,angle:-24},{face:3,angle:24},{face:5,angle:-24}]);
  const free=reopen(detachMesh(group,mesh));
  assert.deepEqual(ready(free).params,ready(group).params);
  const moved=updateFaceGroup(free,ready(free).mesh,1,'angle',-18);
  assert.deepEqual(ready(moved).faces.map(f=>f.angle),[18,-18,18]);
});

test('组创建、改名、改值和解除保留节点语义，创建只占一次撤销',()=>{
  const doc=grid(2,2),{mesh}=ready(doc);
  doc.variables.push({name:'联动角度1',value:.25});
  const base=setFaceRules(setFaceRules(doc,mesh,[0],{scale:'联动角度1'}),mesh,[2],{angle:22});
  const saved=structuredClone(base);
  const next=createFaceGroup(base,mesh,[2,0,1,3],{key:'angle',mode:'alternate'});
  assert.deepEqual(base,saved);
  assert.equal(next.variables.length,2);
  assert.deepEqual(ready(next).faces.map(f=>f.angle),[-22,22,22,-22]);
  assert.equal(readFaceRule(next,mesh,0).scale,'联动角度1');
  const history=commitHistory(openHistory(base),next),prior=travelHistory(history,'undo');
  assert.equal(history.past.length,1);
  assert.deepEqual(prior.present.doc,base);
  assert.deepEqual(travelHistory(prior,'redo').present.doc,next);
  const renamed=reopen(renameVariable(next,next.variables[1].name,'转角'));
  assert.deepEqual(patternGraph(renamed,mesh).links.filter(l=>l.source==='转角').map(l=>l.target).sort(),
    mesh.faceIds.map(id=>'face:'+id).sort());
  const values=sharedFaceGroup(renamed,mesh,3,'angle');
  assert.deepEqual(values,{name:'转角',value:22,indices:[0,1,2,3],readonly:false,min:-80,max:80});
  const updated=updateFaceGroup(renamed,mesh,3,'angle',30);
  assert.deepEqual(updated.fold.design,renamed.fold.design);
  assert.deepEqual(ready(updated).faces.map(f=>f.angle),[-30,30,30,-30]);
  const released=setFaceRules(updated,mesh,[1,2,3],{angle:null});
  assert.equal(sharedFaceGroup(released,mesh,0,'angle'),undefined);
  assert.equal(released.variables.length,2);
});

test('递推采用明确选中顺序，改动任一成员的组基准仍逐面检查上下限',()=>{
  const doc=grid(3),{mesh}=ready(doc);
  const angle=createFaceGroup(doc,mesh,[1,2,0],{key:'angle',mode:'series',start:30,step:-4});
  const both=createFaceGroup(angle,mesh,[2,0,1],{key:'scale',mode:'series',start:.2,step:2});
  assert.deepEqual(ready(both).faces,[{face:0,angle:22,scale:.4},{face:1,angle:30,scale:.8},{face:2,angle:26,scale:.2}]);
  assert.equal(sharedFaceGroup(both,mesh,2,'angle')?.min,-72);
  assert.equal(sharedFaceGroup(both,mesh,1,'scale')?.max,.85/4);
  assert.throws(()=>updateFaceGroup(both,mesh,1,'angle',-73),/母面 1.*角度/);
  assert.throws(()=>updateFaceGroup(both,mesh,0,'scale',.3),/母面 2.*缩放/);
  const updated=updateFaceGroup(reopen(both),mesh,1,'scale',.1);
  assert.deepEqual(ready(updated).faces.map(f=>f.scale),[.2,.4,.1]);
  assert.equal(updated.variables[0].value,30);
});

test('统一编组仅锁定明确选择的字段，未选母面和其它公式保持原样',()=>{
  const doc=grid(4),{mesh}=ready(doc);
  const base=setFaceRules(setFaceRules(doc,mesh,[1],{scale:.42,angle:'28+2'}),mesh,[2],{scale:'1/4'});
  const grouped=createFaceGroup(base,mesh,[1,3,0],{key:'scale',mode:'same'});
  assert.deepEqual(ready(grouped).faces.map(f=>f.scale),[.42,.42,.25,.42]);
  assert.equal(readFaceRule(grouped,mesh,1).angle,'28+2');
  assert.equal(readFaceRule(grouped,mesh,2).scale,'1/4');
  assert.deepEqual(ready(updateFaceGroup(grouped,mesh,0,'scale',.5)).faces.map(f=>f.scale),[.5,.5,.25,.5]);
});

test('不覆盖任何原有公式，不猜测多输入或计算节点，保留原变量区间',()=>{
  const doc=grid(2),{mesh}=ready(doc);
  doc.variables.push({name:'t',value:22,min:20,max:28},{name:'u',value:'2*t'});
  const custom=setFaceRules(setFaceRules(doc,mesh,[0],{angle:'t+1',scale:'u/100'}),mesh,[1],{angle:'2*t',scale:'u/90'});
  assert.throws(()=>createFaceGroup(custom,mesh,[1,0],{key:'angle',mode:'same'}),/已有公式/);
  assert.equal(sharedFaceGroup(custom,mesh,0,'scale')?.readonly,true);
  assert.throws(()=>updateFaceGroup(custom,mesh,0,'scale',.5),/上游变量/);
  assert.throws(()=>updateFaceGroup(custom,mesh,1,'angle',30),/上界/);
  const edited=updateFaceGroup(custom,mesh,1,'angle',24);
  assert.deepEqual(ready(edited).faces.map(f=>f.angle),[25,48]);
  assert.deepEqual(edited.fold.design,custom.fold.design);
  const mixed=setFaceRules(custom,mesh,[0],{angle:'t+u'});
  assert.equal(sharedFaceGroup(mixed,mesh,0,'angle'),undefined);
  assert.equal(sharedFaceGroup(mixed,mesh,88,'angle'),undefined);
  assert.throws(()=>updateFaceGroup(mixed,mesh,0,'angle',10),/唯一/);
  assert.throws(()=>createFaceGroup(setFaceRules(doc,mesh,[1],{angle:'30+1'}),mesh,[0,1],{key:'angle',mode:'same'}),/已有公式/);
});

test('空选、重复、同名变量、非法区间和奇数环都在提交前拒绝',()=>{
  const d=changeMethod(blankPattern(),'local');
  d.points=[[0,0],[3,0],[1,2],[1,.5]].map(([x,y],i)=>({x,y,id:'p'+i}));
  d.faces=[0,1,2].map(i=>({id:'f'+i,points:['p'+i,'p'+((i+1)%3),'p3']}));
  d.variables=[{name:'已有变量',value:30}];
  const {mesh}=ready(d),before=structuredClone(d);
  const group=(spec:GroupSpec,indices=[0,1,2])=>createFaceGroup(d,mesh,indices,spec);
  for(const indices of [[],[0],[1,1],[0,9]])assert.throws(()=>group({key:'angle',mode:'same'},indices),/母面/);
  assert.throws(()=>group({key:'angle',mode:'alternate'}),/奇数环/);
  assert.throws(()=>group({key:'angle',mode:'same',name:'已有变量'}),/重复/);
  assert.throws(()=>group({key:'angle',mode:'series',step:30}),/母面 3/);
  assert.throws(()=>group({key:'angle',mode:'series',step:Infinity}),/步角/);
  assert.throws(()=>group({key:'scale',mode:'series',step:0}),/公比/);
  assert.throws(()=>group({key:'scale',mode:'series',step:2}),/母面 3/);
  assert.throws(()=>group({key:'scale',mode:'alternate'}),/缩放/);
  assert.deepEqual(d,before);
});

test('二、三、四个真实母面的镜像、等差、等比和交替均按约束生成',()=>{
  const cases:[PatternDocument,GroupSpec][]=[
    [grid(2),{key:'angle',mode:'mirror',start:26}],
    [grid(3),{key:'angle',mode:'series',start:26,step:2}],
    [grid(4),{key:'scale',mode:'series',start:.3,step:1.02}],
    [grid(2,2),{key:'angle',mode:'alternate',start:24}]
  ];
  const params=cases.map(([doc,spec])=>{
    const {mesh}=ready(doc);
    return ready(reopen(createFaceGroup(doc,mesh,similarFaces(mesh,0),spec))).params;
  });
  const python=path.resolve('.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const run=spawnSync(python,['-B','-c',
    "import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
    {input:JSON.stringify(params),encoding:'utf8',windowsHide:true,
      env:{...process.env,PYTHONUTF8:'1',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
  assert.equal(run.status,0,run.stderr);
  const results:TessResponse[]=JSON.parse(run.stdout);
  for(const [i,p] of params.entries()){
    const result=prepareTessResult(results[i],p);
    const actual=result.source.design!.actualFaces!;
    assert.equal(actual.length,[2,3,4,4][i]);
    assert.equal(result.stats.faces,[3,5,7,9][i]);
    const key=cases[i][1].key;
    for(const rule of p.design!.faces)assert.ok(Math.abs(actual[rule.face]![key]-rule[key]!)<1e-9);
  }
});
