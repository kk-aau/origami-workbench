import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import ear from 'rabbit-ear';
import {brocardPreset} from '../../src/app/brocardParams';
import {unitRegularCircularTwist} from '../../src/app/circularTwistOriginal';
import {canAdoptTess,prepareTessResult,type TessParams,type CircularTwistParams} from '../../src/app/tessellation';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {nextNumber} from '../../src/core/modelExactArithmetic';
import {tessFlatInput} from '../../src/app/tessellationFlat';
import {buildFold,epsilonFor} from '../../src/core/geometry';
import {computeFlatGeometry,computeFlatFold,recomputeFlatLayers,solveEditorFlatRequest} from '../../src/core/flatFold';
import {flatExactProof} from '../../src/core/flatExactProof';
import {flatConstructedContacts} from '../../src/core/flatConstructedContacts';
import {materialLengthError} from '../../src/core/flatRoundoffRecovery';
import {flatLayerOrder} from '../../src/core/flatLayerOrder';
import {createLayerSolutionSelector,type LayerNode,type FaceOrder} from '../../src/core/layerSolutions';
import {convexLayerGeometry} from '../../src/core/convexLayerGeometry';
import {solveConvexLayerCandidate} from '../../src/core/convexLayerCandidate';
import {buildExactModelTopology,walkExactCoverage,type ExactCoverageVisitor} from '../../src/core/modelExactTopology';
import {diagnoseFlatLayerCoverage} from '../../src/core/flatLayerSelfDiagnosis';
import type {FlatFoldResult,FoldGraph} from '../../src/core/types';

function generate(params:TessParams){
 const output=spawnSync('.venv/Scripts/python.exe',['-c',
  "import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps(generate(json.load(sys.stdin))))"],
  {input:JSON.stringify(params),encoding:'utf8',windowsHide:true,env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
 assert.equal(output.status,0,output.stderr);
 return prepareTessResult(JSON.parse(output.stdout),params);
}

test('闭背扭转复核保留每组原关系，已保存几何、修改过的 CP 或伪造构造不能取得校准',async()=>{
 const {doc}=generate({...brocardPreset('triangle'),clockwise:true}),before=structuredClone(doc);
 const {graph}=buildFold(doc),eps=epsilonFor(doc);
 let preview:FlatFoldResult|undefined;
 const fixed=computeFlatFold(doc,g=>preview=g);
 assert.ok(preview);
 const raw=recomputeFlatLayers(preview,{},doc);
 assert.equal(raw.layers.status,'error');
 assert.deepEqual(raw.geometry.vertices,preview.geometry.vertices);
 const conflict=raw.layers.conflicts?.[0];
 assert.equal(conflict?.kind,'transitivity');assert.equal(conflict.scope,'branch');
 assert.deepEqual(conflict.faces,[0,4,5]);assert.equal(conflict.relations?.length,3);
 for(const face of conflict.faces){
  assert.equal(conflict.relations!.filter(r=>r.above===face).length,1);
  assert.equal(conflict.relations!.filter(r=>r.below===face).length,1);
 }
 assert.equal(raw.layers.faceOrders?.length,21);
 for(const verified of [fixed,await solveEditorFlatRequest({doc},()=>undefined)]){
  assert.equal(verified.layers.status,'solved',verified.layers.message);
  assert.deepEqual(verified.layers.faceOrders,raw.layers.faceOrders);
  const proof=flatExactProof(verified);
  assert.ok(proof&&proof.topology.cellCount>0&&proof.certificate.verifiedCells===proof.topology.cellCount);
  const error=(f:FlatFoldResult)=>materialLengthError(graph.vertices_coords,f.geometry.vertices,f.geometry.faces);
  assert.ok(error(verified)<error(raw));
  assert.deepEqual(verified.geometry.graph?.vertices_coords,verified.geometry.vertices);
 }
 assert.deepEqual(doc,before);
 const edited=structuredClone(doc);
 edited.segments[0].a[0]+=1e-10;
 assert.equal(flatConstructedContacts(raw,edited,graph,eps),null);
 const forged=structuredClone(doc);
 const data=forged.metadata!.tessellation as {source:{brocard:{center:number[]}}};
 data.source.brocard.center[0]+=.001;
 assert.equal(computeFlatFold(forged).layers.status,'error');
 const changed=structuredClone(raw);changed.geometry.modified=true;
 assert.equal(flatConstructedContacts(changed,doc,graph,eps),null);
});

test('整数折后点仅在每面材料弦长精确相同时恢复，不抹平真实小偏移',()=>{
 const {doc}=generate(brocardPreset('cyclic-offset')),source=buildFold(doc).graph,eps=epsilonFor(doc);
 const raw=computeFlatGeometry(source,eps),verified=computeFlatFold(doc);
 assert.equal(verified.layers.status,'solved');
 assert.ok(flatExactProof(verified));
 assert.equal(materialLengthError(source.vertices_coords,verified.geometry.vertices,verified.geometry.faces),0);
 const changed=structuredClone(source);changed.vertices_coords[0][0]+=1e-10;
 assert.equal(flatConstructedContacts(raw,doc,changed,eps),null);
 const mismatched=structuredClone(source);mismatched.vertices_coords[0][0]++;
 assert.equal(flatConstructedContacts(raw,doc,mismatched,eps),null);
});

for(const clockwise of [false,true])test(`整点折痕先核对原线段和折角，拒绝被构图合并的编辑（顺时针 ${clockwise}）`,async()=>{
 const {doc}=generate({...brocardPreset('cyclic-offset'),clockwise});
 const {graph}=buildFold(doc),eps=epsilonFor(doc),raw=computeFlatGeometry(graph,eps);
 const base=computeFlatFold(doc);
 assert.equal(base.layers.status,'solved');assert.ok(flatExactProof(base));
 const plain=structuredClone(doc);delete plain.metadata;
 const plainFold=computeFlatFold(plain);
 assert.ok(flatExactProof(plainFold));assert.deepEqual(plainFold.geometry.vertices,base.geometry.vertices);
 assert.equal(recomputeFlatLayers(raw,{},doc).layers.status,'error');
 for(const delta of [1e-9,1e-6,0]){
  const changed=structuredClone(doc),edge=changed.segments.find(s=>s.assignment==='V')!;
  if(delta)edge.a[0]+=delta;else edge.angle=20;
  const edited=structuredClone(changed);
  assert.deepEqual(buildFold(changed).graph.vertices_coords,graph.vertices_coords);
  for(const rejected of [computeFlatFold(changed),await solveEditorFlatRequest({doc:changed},()=>undefined)]){
   assert.equal(rejected.layers.status,'error');
   assert.equal(rejected.layers.selfDiagnosis?.status,'conflict');
   assert.deepEqual(rejected.geometry.vertices,raw.geometry.vertices);
   assert.equal(flatExactProof(rejected),undefined);
  }
  assert.deepEqual(changed,edited);
 }
 for(const [i,edge] of doc.segments.entries()){
  for(const end of ['a','b'] as const){
   const changed=structuredClone(doc);changed.segments[i][end][1]+=1e-10;
   assert.equal(flatConstructedContacts(raw,changed,graph,eps),null);
  }
  const changed=structuredClone(doc);changed.segments[i].angle=edge.assignment==='B'?1:20;
  assert.equal(flatConstructedContacts(raw,changed,graph,eps),null);
 }
});

test('P32 六边形的原容差树有一个解，固定它以后有六种不同的已认证精确扩展',()=>{
 const params:TessParams={family:'circular-twist',...unitRegularCircularTwist(6,3),angle:30,circleDivisions:64,centralTypes:['M','V','M','V','M','V'],stationaryFace:'auto'};
 const t=generate(params),input=tessFlatInput(t,t.doc,JSON.stringify(params),true);
 // The bare CP has no live construction evidence. Reproduce the original
 // rounded placement and keep every ambiguity witnessed on that placement.
 const geometry=computeFlatGeometry(structuredClone(input.graph),2e-6,{startingFace:input.startingFace}),result=recomputeFlatLayers(geometry);
 assert.equal(result.layers.status,'solved');assert.equal(result.layers.selfDiagnosis?.missingPairs,4);
 const {vertices,faces,graph}=geometry.geometry;
 const normalized=convexLayerGeometry(graph!,2e-6);
 const tree=createLayerSolutionSelector(ear.layer(normalized.graph,normalized.epsilon) as unknown as LayerNode);
 assert.equal(tree.count,1n);
 const original=tree.select(0)!;
 assert.equal(original.length,42);
 const oldOrder=[8,1,10,3,12,5,0,2,4,6,7,9,11];
 assert.deepEqual(flatLayerOrder(vertices,faces,original),oldOrder);
 const added=result.layers.faceOrders!.filter(([a,b])=>!original.some(([x,y])=>a===x&&b===y||a===y&&b===x));
 assert.equal(added.length,4);
 const top=buildExactModelTopology(result);
 const coverage={cellCount:top.cellCount,faceCount:top.faceCount,walk:(visitor:ExactCoverageVisitor)=>walkExactCoverage(top,visitor)};
 let accepted=0,historical=0;
 for(let mask=0;mask<2**added.length;mask++){
  const fixedOrders=[...original,...added.map(([a,b,v],i):FaceOrder=>[a,b,mask&(1<<i)?-v:v])];
  const candidate=solveConvexLayerCandidate(normalized.graph,normalized.epsilon,{fixedOrders,coverage});
  if(!candidate)continue;
  assert.equal(candidate.coverageCertificate?.verifiedCells,top.cellCount);
  const checked=diagnoseFlatLayerCoverage({...geometry,layers:{status:'solved',message:'',faceOrders:fixedOrders}},()=>null);
  assert.equal(checked.layers.selfDiagnosis?.status,'verified');
  if(flatLayerOrder(vertices,faces,fixedOrders).join()===oldOrder.join())historical++;
  accepted++;
 }
 assert.equal(accepted,6);assert.equal(historical,1);
});

function regularTwist(n:number):CircularTwistParams{
 return {family:'circular-twist',...unitRegularCircularTwist(n,3),angle:180/n,circleDivisions:64,
  centralTypes:Array.from({length:n},(_,i)=>i%2?'V':'M'),stationaryFace:'auto'};
}

test('正多边形对角接触只在当前 CP 上重建，固定面保持不变，传输后完整认证',()=>{
 const p=regularTwist(6),t=generate(p),key=JSON.stringify(p),before=structuredClone(t);
 const input=tessFlatInput(t,t.doc,key,canAdoptTess(t,false,key,p)),{graph,startingFace}=input;
 assert.ok(input.twistContacts);assert.ok(input.verifyTileContinuation);
 const raw=computeFlatGeometry(structuredClone(graph),2e-6,{startingFace});
 const local=computeFlatGeometry(graph,2e-6,{startingFace});
 const worker=computeTessFlatGeometry(structuredClone(input));
 assert.deepEqual(local,worker);assert.deepEqual(before,t);
 const {vertices,faces}=local.geometry;
 assert.deepEqual(vertices,local.geometry.graph!.vertices_coords);
 const error=(r:FlatFoldResult)=>materialLengthError(graph.vertices_coords,r.geometry.vertices,faces);
 assert.ok(error(local)<error(raw));
 for(const i of faces[startingFace!])assert.deepEqual(vertices[i],graph.vertices_coords[i]);
 assert.deepEqual(vertices.flatMap((v,i)=>v.some((c,k)=>c!==raw.geometry.vertices[i][k])?[i]:[]),[11]);
 const solved=recomputeFlatLayers(worker),proof=flatExactProof(solved);
 assert.equal(solved.layers.solutionCountExact,'1');assert.equal(solved.layers.faceOrders?.length,42);
 assert.equal(solved.layers.selfDiagnosis?.missingPairs,0);
 assert.equal(proof?.topology.cellCount,31);assert.equal(proof?.certificate.verifiedCells,31);
 const restored=recomputeFlatLayers(structuredClone(raw));
 assert.deepEqual(restored.geometry,raw.geometry);assert.equal(restored.layers.selfDiagnosis?.missingPairs,4);
 for(const invalid of [{...input,key:'stale'},{...input,checked:false},{...input,twistContacts:undefined}]){
  assert.deepEqual(computeTessFlatGeometry(invalid),raw);
 }
 const edited=structuredClone(input);
 edited.graph.vertices_coords[11][0]=nextNumber(edited.graph.vertices_coords[11][0],true);
 assert.deepEqual(computeTessFlatGeometry(edited),computeFlatGeometry(edited.graph,2e-6,{startingFace}));
 assert.deepEqual(computeFlatGeometry(graph,2e-6,{startingFace:0}),computeFlatGeometry(structuredClone(graph),2e-6,{startingFace:0}));
});

test('逐值核验原射线、文档和后端参数，任一端点手改均不能借用构造',()=>{
 const p=regularTwist(6),t=generate(p),key=JSON.stringify(p),n=p.polygon.length;
 const fresh=tessFlatInput(t,t.doc,key,true);
 assert.ok(fresh.twistContacts);
 const copy=structuredClone(t);
 assert.equal(tessFlatInput(copy,copy.doc,key,true).twistContacts,undefined);
 for(const [i] of t.doc.segments.entries()){
  for(const end of ['a','b'] as const){
   const edited=structuredClone(t.doc),a=edited.segments[i][end];
   a[0]=nextNumber(a[0],true);
   const input=tessFlatInput(t,edited,key,true);
   assert.equal(input.twistContacts,undefined);
   if(i===0)assert.deepEqual(input.graph,fresh.graph);
  }
  const edited=structuredClone(t.doc);edited.segments[i].angle=20;
  assert.equal(tessFlatInput(t,edited,key,true).twistContacts,undefined);
 }
 for(let i=n;i<3*n;i++){
  const response=structuredClone(t),v=(response.fold as FoldGraph).vertices_coords[i];
  v[0]=nextNumber(v[0],true);
  const altered=prepareTessResult(response,p);
  assert.equal(tessFlatInput(altered,altered.doc,key,true).twistContacts,undefined);
 }
 const mismatched=structuredClone(t.doc);
 (mismatched.metadata!.tessellation as {parameters:CircularTwistParams}).parameters.angle=nextNumber(p.angle,true);
 assert.equal(tessFlatInput(t,mismatched,key,true).twistContacts,undefined);
 const response=structuredClone(t);
 (response.stats as unknown as {parameters:CircularTwistParams}).parameters.angle=nextNumber(p.angle,true);
 const bad=prepareTessResult(response,p);
 assert.equal(tessFlatInput(bad,bad.doc,key,true).twistContacts,undefined);
});

test('近似正多边形、角度变化、固定点冲突和材料误差增大时仍按原几何处理',()=>{
 const changed=regularTwist(6);changed.polygon[2][0]=nextNumber(changed.polygon[2][0],true);
 for(const p of [changed,{...regularTwist(6),angle:30+1e-10},{...regularTwist(6),angle:30-1e-10},regularTwist(4),regularTwist(8)]){
  const t=generate(p),input=tessFlatInput(t,t.doc,JSON.stringify(p),true);
  if(p.polygon.length===6)assert.equal(input.twistContacts,undefined);
  const raw=computeFlatGeometry(structuredClone(input.graph),2e-6,{startingFace:input.startingFace});
  const actual=computeTessFlatGeometry(structuredClone(input));
  assert.deepEqual(actual,raw);
  if(p.angle===30+1e-10)assert.equal(recomputeFlatLayers(actual).layers.selfDiagnosis?.missingPairs,24);
 }
});
