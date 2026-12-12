import test from 'node:test';
import {cpAdapter,resolveTargetTree} from '../../src/tutorial/targets/adapter';
import {loadTutorial} from '../../src/tutorial/schema';
import {ModuleRegistry} from '../../src/tutorial/contracts';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {polygonArea,buildDiagramFold,buildFold} from '../../src/core/geometry';
import type {Doc,Point} from '../../src/core/types';
import {area,candidate,collectionResult,cpTargets,GeometryTargetIndex,reference,ringKey,type CPScope} from '../../src/tutorial/targets/cp';
import {customGeometry,mergeOutlines,type Affine} from '../../src/tutorial/targets/shapes';
import {materialDoc} from '../fixtures/materialModel';
import {materialCanonical} from '../../src/core/materialFaceCommon';

type Line=[Point,Point];
const scope:CPScope={documentRef:'cp',viewportId:'compare-after',stateId:'s2',businessStepId:'b1',phase:'after',revision:'1'};
const vertical=(x:number):Line=>[[x,0],[x,100]],horizontal=(y:number):Line=>[[0,y],[100,y]];
function paper(lines:Line[]=[]){const d=blankDoc('区域验收',100,100);lines.forEach(([a,b],i)=>d.segments.push({id:'f'+i,a,b,assignment:'F',angle:0}));return d;}
function regions(doc:Doc){return cpTargets(doc,'1').rows.filter(c=>c.kind==='cp-region');}
function verify(d:Doc,count:number,total=10000){
 const cells=regions(d);assert.equal(cells.length,count);assert.ok(Math.abs(cells.reduce((n,c)=>n+area(c.rings),0)-total)<1e-6);
 const reversed={...d,segments:[...d.segments].reverse()};assert.deepEqual(regions(reversed).map(c=>c.identity).sort(),cells.map(c=>c.identity).sort());return cells;
}
test('P2-01 四种基本分割',()=>{
 verify(paper(),1);verify(paper([vertical(50)]),2);verify(paper([[[0,0],[100,100]],[[100,0],[0,100]]]),4);verify(paper([vertical(50),horizontal(50)]),4);
});
test('P2-02 F 仅影响视觉分割，材料与常规导出图等价',()=>{
 const d=paper([vertical(50)]),before=JSON.stringify([d,buildDiagramFold(d),buildFold(d)]);
 const index=cpTargets(d,'1');assert.deepEqual(regions(d).map(c=>area(c.rings)),[5000,5000]);
 assert.equal(index.hit([25,50],'material-face')[0],index.hit([75,50],'material-face')[0]);assert.equal(JSON.stringify([d,buildDiagramFold(d),buildFold(d)]),before);
});
test('P2-03 T 接、悬边、重复重叠、小面与密集网格',()=>{
 verify(paper([vertical(50),[[0,50],[50,50]]]),3);verify(paper([[[10,10],[30,10]],[[0,60],[35,60]]]),1);
 verify(paper([vertical(50),vertical(50),[[50,10],[50,70]]]),2);
 assert.ok(verify(paper([vertical(50),vertical(50.01)]),3).some(c=>area(c.rings)<2));
 verify(paper(Array.from({length:9},(_,i)=>[vertical((i+1)*10),horizontal((i+1)*10)]).flat()),100);
});
function sheet(rings:Point[][]){const d=paper();d.segments=rings.flatMap((r,j)=>r.map((a,k)=>({id:'b'+j+'-'+k,a,b:r[(k+1)%r.length],assignment:'B' as const,angle:0})));return d;}
const square=(x:number,y:number,s:number):Point[]=>[[x,y],[x+s,y],[x+s,y+s],[x,y+s]];
test('P2-04 凹纸、孔、重合材料及封闭 F 环',()=>{
 const d=sheet([[[0,0],[100,0],[100,40],[50,40],[50,100],[0,100]],square(10,10,10)]);
 verify(d,1,6900);const i=cpTargets(d,'1');for(const p of [[15,15],[75,75],[-5,5]] as Point[])assert.equal(i.pick(p,'cp-region').length,0);
 const exterior=sheet([[[0,0],[100,0],[100,40],[50,40],[50,100],[0,100]]]);exterior.segments.push({id:'exterior',a:[50,100],b:[100,40],assignment:'V',angle:180});
 assert.equal(cpTargets(exterior,'1').pick([70,55],'cp-region').length,0);
 const ring=square(25,25,50);const cells=verify(paper(ring.map((p,i)=>[p,ring[(i+1)%4]])),2);
 assert.deepEqual(cells.map(c=>area(c.rings)).sort(),[2500,7500]);
 const vs=[...square(0,0,100),...square(0,0,100)],es=[0,4].flatMap(o=>[0,1,2,3].map(k=>[o+k,o+(k+1)%4] as [number,number])),fs=[[0,1,2,3],[4,5,6,7]];
 const material=materialDoc(materialCanonical(vs,es,es.map(()=>'B'),es.map(()=>0),fs,fs),vs),overlap=cpTargets(material,'1').pick([20,20],'material-face');
 assert.equal(overlap.length,2);assert.notEqual(overlap[0].material,overlap[1].material);assert.deepEqual(overlap.map(c=>area(c.rings)),[10000,10000]);assert.equal(mergeOutlines(overlap).length,2);
});
test('P2-05、09 仿射投影下的像素距离、顶点优先、公共边与来源粒度',()=>{
 const index=cpTargets(paper([vertical(50),horizontal(50)]),'1'),m:Affine=[0,2,-.5,0,300,-200];
 assert.equal(index.pick([50,50],'auto',m)[0].kind,'point');assert.equal(index.pick([52.5,20],'auto',m)[0].kind,'edge');assert.equal(index.pick([54,20],'auto',m)[0].kind,'cp-region');
 assert.equal(index.pick([50,30],'cp-region').length,2);assert.equal(index.pick([50,30],'edge',m,1,'source')[0].locator.segmentId,'f0');
 assert.notEqual(index.pick([50,30],'edge',m,1)[0].identity,index.pick([50,70],'edge',m,1)[0].identity);
});
test('P2-06 合并部分共线边、顶点接触、离散分量、孔和逐成员诊断',()=>{
 const cells=regions(paper([vertical(50),[[50,50],[100,50]]]));assert.equal(mergeOutlines(cells).length,1);assert.equal(Math.abs(polygonArea(mergeOutlines(cells)[0])),10000);
 const rect=(p:Point[])=>candidate('cp-region',{ring:p},[p],'sheet');
 const partial=[rect([[0,0],[40,0],[40,80],[0,80]]),rect([[40,20],[80,20],[80,60],[40,60]])];
 assert.equal(mergeOutlines(partial).length,1);assert.equal(Math.abs(polygonArea(mergeOutlines(partial)[0])),4800);
 assert.equal(mergeOutlines([rect(square(0,0,10)),rect(square(50,50,10))]).length,2);
 const quad=cpTargets(paper([horizontal(50),vertical(50)]),'1');assert.equal(mergeOutlines([quad.hit([25,25],'cp-region')[0],quad.hit([75,75],'cp-region')[0]]).length,2);
 const grid=regions(paper([vertical(25),vertical(75),horizontal(25),horizontal(75)]));const border=grid.filter(c=>area(c.rings)!==2500);assert.equal(mergeOutlines(border).length,2);
 const ref={...reference(candidate('collection',{display:'merged'},[],''),scope),members:['a','b']};
 const r=collectionResult(ref,[{status:'missing',reason:'已拆分'},{status:'missing',reason:'已移除'}],scope);assert.match(JSON.stringify(r),/a 已拆分.*b 已移除/);
});
test('P2-07 自定义区域、闭合与非法几何',()=>{
 const index=cpTargets(paper(),'1');
 for(const shape of ['rectangle','circle','polygon']){
  const loc={shape,points:shape==='polygon'?square(5,5,20):[[1,2],[4,6]],closed:true};const ref=reference(candidate('region',loc,customGeometry(loc),''),scope);
  assert.equal(index.resolve(JSON.parse(JSON.stringify(ref)),scope).status,'resolved');
 }
 for(const loc of [{shape:'rectangle',points:[[0,0],[0,2]]},{shape:'circle',points:[[0,0],[0,0]]},{shape:'circle',points:[[0,0],[NaN,0]]},{shape:'polygon',points:square(0,0,10),closed:false},{shape:'polygon',points:[[0,0],[10,10],[0,10],[10,0]],closed:true}])assert.throws(()=>customGeometry(loc));
});
test('P2-10 几何重排、revision、状态隔离、拆并失效及重绑',()=>{
 const d=paper([vertical(50)]),ix=cpTargets(d,'1'),ref=reference(ix.hit([25,25],'cp-region')[0],scope);
 const face=reference(ix.hit([25,25],'material-face')[0],scope);const withoutF=structuredClone(d);withoutF.segments.pop();assert.equal(cpTargets(withoutF,'2').resolve(face,scope).status,'resolved');
 const cloned=structuredClone(d);cloned.segments.reverse();assert.equal(cpTargets(cloned,'2').resolve(ref,{...scope,revision:'2'}).status,'resolved');
 const cell=ix.hit([25,25],'cp-region')[0];assert.equal(new GeometryTargetIndex([cell,structuredClone(cell)]).resolve(ref,scope).status,'ambiguous');
 assert.equal(ix.resolve(ref,{...scope,documentRef:'other'}).status,'missing');assert.equal(ix.resolve(ref,{...scope,stateId:'s1'}).status,'missing');assert.equal(cpTargets(paper(),'2').resolve(ref,scope).status,'missing');
 const split=cpTargets(paper([vertical(50),horizontal(50)]),'2');assert.equal(split.resolve(ref,scope).status,'missing');
 assert.equal(split.resolve(reference(split.hit([25,25],'cp-region')[0],scope,ref.id),scope).status,'resolved');
 const ring=square(0,0,10);assert.equal(ringKey(ring,.01),ringKey([...ring.slice(1),ring[0]].reverse(),.01));
});
test('P2-13 两项模块配置经生产 schema 与工作区适配引用同一几何',()=>{
 const d=paper([vertical(50)]),adapter=cpAdapter(d,scope,'main',()=>[2,0,0,3,10,20]);
 const [ref]=adapter.hitTest!(scope.viewportId,[50,80],['cp-region']);assert.ok(ref);
 assert.equal(cpAdapter(d,scope,'main',()=>undefined).resolveTarget(ref,[]).status,'not-ready');
 const registry=new ModuleRegistry();
 for(const type of ['inspectOutline','inspectIdentity'])registry.add({type,version:1,role:'visual',capabilities:[],validate(config){assert.deepEqual(config,{});},create(){throw Error('本项仅验证模块配置绑定');}});
 const document=loadTutorial(JSON.parse(JSON.stringify({id:'two',title:'同目标',schemaVersion:2,targets:[ref],steps:[{id:'entry',name:'同一纸面',workspaceId:'diagram',documentRef:scope.documentRef,viewportId:scope.viewportId,modules:['inspectOutline','inspectIdentity'].map(type=>({type,id:type,version:1,targetIds:[ref.id]}))}]})),registry);
 const refs=new Map(document.targets.map(t=>[t.id,t]));
 const result=document.steps[0].modules.map(m=>resolveTargetTree(adapter,refs.get(m.targetIds[0])!,refs));
 assert.deepEqual(result[0],result[1]);assert.equal(result[0].status,'resolved');
 if(result[0].status==='resolved')assert.deepEqual(result[0].geometry.toClient,[2,0,0,3,10,20]);
 const loop={...ref,kind:'collection' as const,members:[ref.id]};assert.notEqual(resolveTargetTree(adapter,loop,new Map([[ref.id,loop]])).status,'resolved');
});
test('缓存初测：重复命中复用同一 revision 的拓扑',()=>{
 for(const n of [1,15]){
  const d=paper(Array.from({length:n},(_,i)=>[vertical((i+1)*100/(n+1)),horizontal((i+1)*100/(n+1))]).flat());
  const t=performance.now(),index=cpTargets(d,'p'),built=performance.now();
  for(let i=0;i<1000;i++){assert.equal(cpTargets(d,'p'),index);index.pick([i%100,(i*3)%100],'auto');}
  console.log(JSON.stringify({segments:d.segments.length,rows:index.rows.length,coldMs:built-t,hot1000Ms:performance.now()-built}));
 }
});
