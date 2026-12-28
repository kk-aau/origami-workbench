import test from 'node:test';
import assert from 'node:assert/strict';
import {compilePattern} from '../../src/app/pattern/compile';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {blankPattern,type PatternDocument,type XY} from '../../src/app/pattern/model';
import {readTessParams,tessPreset} from '../../src/app/tessellationParameters';

function grid(columns=2,rows=1,vertices:XY[]=[[0,0],[1,0],[1,1],[0,1]]){
 const d=blankPattern();
 d.points=vertices.map(([x,y],i)=>({id:'p'+i,x,y}));
 d.faces=[{id:'unit',points:d.points.map(p=>p.id)}];
 Object.assign(d.array,{kind:'grid',columns,rows});
 return d;
}
function ready(d:PatternDocument){
 const r=evaluatePattern(d);
 assert.equal(r.stage,'ready',r.error);
 assert.ok(r.params);
 assert.deepEqual(readTessParams(JSON.parse(JSON.stringify(r.params))),r.params);
 return r.params;
}
function custom(d:PatternDocument){
 const p=ready(d);
 assert.ok(p.family==='custom');
 return p;
}
function rejected(d:PatternDocument,error:RegExp,stage='compile'){
 const r=evaluatePattern(d);
 assert.equal(r.params,null);
 assert.equal(r.stage,stage,r.error);
 assert.match(r.error??'',error);
}

test('统一扭转、原始对偶和铺石使用同一求解母网，内切只作用于最终输出',()=>{
 const d=grid(3,2);
 d.variables=[{name:'t',value:15}];
 Object.assign(d.fold,{method:'tiling',angle:'missing',scale:'missing'});
 const mother=custom(d);
 assert.equal(mother.customOutput,'tiling');
 assert.equal(mother.faces.length,6);
 assert.equal(mother.vertices.length,12);
 assert.equal(mother.paper,undefined);
 const paper={shape:'rectangle',aspect:2,fit:'inscribed',margin:.1} as const;
 Object.assign(d.fold,{method:'uniform',angle:'-2*t',scale:'t/30',paper});
 assert.deepEqual(custom(d),{...mother,customOutput:'twist',angle:-30,scale:.5,paper});
 d.fold.method='dual';
 const dual=ready(d);
 assert.ok(dual.family==='primal-dual');
 assert.deepEqual([dual.angle,dual.scale,dual.paper,dual.motherParams],[-30,.5,paper,mother]);
 d.fold.method='flagstone';
 d.fold.width='t/50';
 const flag=ready(d);
 assert.ok(flag.family==='flagstone');
 assert.deepEqual([flag.width,flag.paper,flag.motherParams],[.3,paper,mother]);
});

test('逐面扭转按实例、源面、全局继承并保留自动山谷交替',()=>{
 const d=grid(3);
 d.fold.method='tile';
 d.fold.width=.31;
 const p=custom(d);
 assert.deepEqual(p.tileTwists?.map(t=>[t.width,t.centralTypes]),[
  [.31,['M','M','M','M']],[.31,['V','V','V','V']],[.31,['M','M','M','M']]
 ]);
 d.fold.overrides.unit={width:'.1+.2',tilt:72,offset:-.1,assignment:'auto'};
 const id='unit@grid:2:0';
 d.fold.overrides[id]={width:.4,tilt:111,offset:.2,assignment:'V'};
 const snapshot=structuredClone(d);
 assert.deepEqual(custom(d).tileTwists,[
  {width:.1+.2,tilt:72,offset:-.1,centralTypes:['M','M','M','M']},
  {width:.1+.2,tilt:72,offset:-.1,centralTypes:['V','V','V','V']},
  {width:.4,tilt:111,offset:.2,centralTypes:['V','V','V','V']}
 ]);
 assert.deepEqual(d,snapshot);
 d.fold.overrides[id].offset=.3;
 rejected(d,/unit@grid:2:0.*越过/);
 d.fold.overrides[id].tilt=180;
 rejected(d,/unit@grid:2:0.*倾角/);
});

test('独立构造接受空草图并按行列生成两条不同长度的边界折角序列',()=>{
 const d=blankPattern();
 d.array.rows=3; d.array.columns=6;
 d.fold.method='woven'; d.fold.width=.45;
 assert.deepEqual(ready(d),{family:'woven',rows:3,columns:6,width:.45,weave:'plain',phase:0});
 d.array.columns=7;
 rejected(d,/列数/);
 d.fold.method='pleat'; d.fold.angle=30; d.fold.width=1.5;
 const preset=tessPreset('rigid-quad');
 assert.deepEqual(ready(d),{family:'rigid-quad',minimumEdgeLength:1.5,
  bottomDirectionsDeg:[90,90,90,90,90,90],leftDirectionsDeg:[30,30],
  bottomFoldAnglesDeg:Array(3).fill(preset.bottomFoldAnglesDeg).flat(),leftFoldAnglesDeg:preset.leftFoldAnglesDeg});
 d.array.rows=14;
 rejected(d,/行数/);
 d.fold.paper={shape:'square',fit:'inscribed',margin:.1};
 rejected(d,/原边界/);
});

test('外延按整片斜格阵的物理跨度同比换算，拒绝非法纸形和不兼容方法',()=>{
 const d=grid(2,2,[[100,50],[120,50],[125,60],[105,60]]);
 Object.assign(d.array,{ux:20,vx:5,vy:10});
 d.fold.paper={shape:'regular',sides:6,margin:.1,fit:'extend'};
 const p=custom(d);
 assert.deepEqual(p.lattice,[[6.4,0],[1.6,3.2]]);
 assert.deepEqual(p.vertices.slice(0,4),[[0,0],[3.2,0],[4,1.6],[.8,1.6]]);
 assert.deepEqual(p.paper,d.fold.paper);
 d.fold.method='dual';
 rejected(d,/外延/);
 d.fold.paper.sides=13;
 rejected(d,/纸形/);
 const mirror=grid(3);
 mirror.array.mirror=true;
 mirror.fold.paper={shape:'square',margin:.1};
 rejected(mirror,/偶数列/);
});

test('逐块限制按实际展开面数检查，纸张外延另计至少九份',()=>{
 const d=grid(6,6);
 d.fold.method='tile';
 assert.equal(custom(d).tileTwists?.length,36);
 d.array.rows=7;
 rejected(d,/36/);
 d.array.rows=1;
 d.fold.paper={shape:'square',margin:.1,fit:'extend'};
 rejected(d,/3×3.*36/);
 d.array.columns=4;
 assert.equal(custom(d).tileTwists?.length,4);
});

test('192 面紧凑格阵按旧协议范围还原每个顶点，来源或几何变化不能静默丢失',()=>{
 const d=grid(16,12);
 const p=custom(d),mesh=evaluatePattern(d).mesh!;
 assert.deepEqual([p.range1,p.range2,p.lattice],[[-8,7],[-6,5],[[.5,0],[0,.5]]]);
 assert.equal(p.faces.length,1);
 for(const [i,face] of mesh.faces.entries()){
  const dx=i%16-8,dy=Math.floor(i/16)-6;
  assert.deepEqual(p.faces[0].map(k=>[p.vertices[k][0]+dx*.5,p.vertices[k][1]+dy*.5]),
   face.map(k=>mesh.vertices[k].map(x=>x*.5)));
 }
 mesh.sourceIds[0]='other';
 assert.throws(()=>compilePattern(d,mesh,Number),/无损重复/);
 mesh.sourceIds[0]='unit';
 mesh.vertices[0][0]+=.01;
 assert.throws(()=>compilePattern(d,mesh,Number),/无损重复/);
 d.array.rows=13;
 rejected(d,/192/,'array');
});

test('单向重复允许闭区间 [-64,64]，超出范围或镜像不能冒充平移',()=>{
 const d=grid(129);
 assert.deepEqual(custom(d).range1,[-64,64]);
 d.array.columns=130;
 rejected(d,/129/);
 d.array.columns=48;
 d.array.mirror=true;
 rejected(d,/96/);
});

test('扭转角和缩放按不同方法校验，越界或无效公式均不可发出请求',()=>{
 const d=grid();
 d.fold.angle=-.1; d.fold.scale=.1;
 assert.equal(custom(d).angle,-.1);
 d.fold.method='dual';
 rejected(d,/缩放/);
 d.fold.scale=.2; d.fold.angle=80;
 assert.equal(ready(d).family,'primal-dual');
 for(const angle of [0,.099,-80.01]){
  d.fold.angle=angle;
  rejected(d,/扭转角/);
 }
 d.fold.angle='missing';
 rejected(d,/missing/);
});

test('凹面只输出母网，拒绝直接扭转；超小单元同比放大且不改草图',()=>{
 const d=grid(1,1,[[0,0],[.2,0],[.2,.1],[.1,.05],[0,.1]]);
 rejected(d,/凸多边形/);
 d.fold.method='tiling';
 const p=custom(d);
 assert.deepEqual(p.vertices,[[0,0],[8,0],[8,4],[4,2],[0,4]]);
 assert.deepEqual(p.faces,[[0,1,2,3,4]]);
 assert.equal(d.points[1].x,.2);
});
