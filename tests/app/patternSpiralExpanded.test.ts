import assert from 'node:assert/strict';
import test from 'node:test';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {decodePattern,encodePattern,readPattern} from '../../src/app/pattern/document';
import {detachMesh} from '../../src/app/pattern/array';
import {movePoints} from '../../src/app/pattern/viewport';
import {commitHistory,openHistory,travelHistory} from '../../src/app/pattern/history';
import {readTessParams,prepareTessResult,tessConstructionKey,type TessResponse} from '../../src/app/tessellation';
import {snapshotTessellation} from '../../src/app/tessellationRequest';
import {tessFlatInput} from '../../src/app/tessellationFlat';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {recomputeFlatLayers} from '../../src/core/flatFold';

const example=()=>decodePattern(readFileSync('docs/镶嵌验收/八臂六层-内切正八边形.pattern.json','utf8'));

test('105 和 217 面解除关联后可以移动一个点、保存重开并撤销，不把变形冒充数学递推',()=>{
  for(const layers of [6,13]){
    const doc=example();doc.spiral.layers=layers;
    const current=evaluatePattern(doc);
    assert.equal(current.stage,'ready',current.error);
    assert.equal(current.mesh!.faces.length,8*(2*layers+1)+1);
    const detached=detachMesh(doc,current.mesh!);
    const loaded=decodePattern(encodePattern(detached));
    assert.deepEqual(loaded,detached);
    assert.deepEqual(evaluatePattern(loaded).params,current.params);
    const history=openHistory(loaded);
    const moved=movePoints(loaded,[loaded.points[0].id],[.002,.001]);
    const next=commitHistory(history,moved);
    const saved=decodePattern(encodePattern(next.present.doc));
    const {params,mesh,error}=evaluatePattern(saved);
    assert.ok(mesh&&params?.family==='primal-dual'&&params.motherParams?.family==='custom',error);
    assert.deepEqual(params.motherParams.spiralSource?.editedVertices,[0]);
    assert.deepEqual(readTessParams(JSON.parse(JSON.stringify(params))),params);
    assert.deepEqual(mesh.vertices.slice(1),current.mesh!.vertices.slice(1));
    assert.deepEqual(mesh.faces,current.mesh!.faces);
    assert.deepEqual(travelHistory(next,'undo').present.doc,loaded);
    assert.deepEqual(travelHistory(travelHistory(next,'undo'),'redo').present.doc,saved);
    assert.throws(()=>readPattern({...saved,detachedSpiral:{...saved.detachedSpiral,layers:0}}));
    assert.throws(()=>readPattern({...saved,detachedSpiral:{...saved.detachedSpiral,editedVertices:[0]}}));
    assert.equal(evaluatePattern({...saved,faces:[...saved.faces].reverse()}).params,null);
  }
});

test('三角细分螺旋可以编译大于 256 面的真实母网，表达式求值后才传递数值',()=>{
  const doc=example();
  doc.variables=[{name:'臂数',value:12}];
  doc.spiral={arms:'臂数',shift:0,layers:'臂数-1',align:false,turn:13,subdivide:true};
  const {mesh,params,error}=evaluatePattern(doc);
  assert.equal(mesh?.faces.length,277,error);
  assert.ok(params?.family==='primal-dual'&&params.motherParams?.family==='custom');
  assert.deepEqual(params.motherParams.spiralSource,{arms:12,shift:0,layers:11,turn:13,subdivide:true});
  assert.deepEqual(readTessParams(params),params);
  doc.fold.method='tile';
  assert.match(evaluatePattern(doc).error!,/36/);
});

test('实机参数按生产路径生成八边形内切 CP，逐边旋转 45° 对应并保持山谷、折角和层序有效',()=>{
  const doc=example(),result=evaluatePattern(doc);
  const {params}=result;
  assert.ok(params,result.error);
  const run=spawnSync('.venv/Scripts/python.exe',['-B','-c',
    "import sys,json; sys.path.insert(0,'backend'); from tessellate import generate; print(json.dumps(generate(json.load(sys.stdin))))"],
    {encoding:'utf8',windowsHide:true,input:JSON.stringify(snapshotTessellation(params).request),maxBuffer:8*1024*1024,
     env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
  assert.equal(run.status,0,run.stderr);
  const response:TessResponse=JSON.parse(run.stdout);
  const candidate=prepareTessResult(response,params);
  assert.equal(candidate.source.verifiedRotationOrder,8);
  assert.equal(candidate.stats.checks.geometry.status,'passed');
  assert.equal(candidate.stats.checks.lff?.status,'passed');
  const {segments}=candidate.doc;
  assert.equal(segments.length,584);
  const edges=new Map<string,string>();
  const xs=segments.flatMap(s=>[s.a[0],s.b[0]]),ys=segments.flatMap(s=>[s.a[1],s.b[1]]);
  const center=[(Math.min(...xs)+Math.max(...xs))/2,(Math.min(...ys)+Math.max(...ys))/2];
  const key=(a:number[],b:number[])=>[a.join(','),b.join(',')].sort().join('/');
  const points=[...new Map(segments.flatMap(s=>[s.a,s.b]).map(p=>[p.join(','),p])).values()];
  assert.equal(points.length,304);
  for(const s of segments)edges.set(key(s.a,s.b),s.assignment+' '+s.angle);
  assert.equal(edges.size,segments.length);
  function rotate([x,y]:number[]){
    const dx=x-center[0],dy=y-center[1];
    return [center[0]+(dx-dy)*Math.SQRT1_2,center[1]+(dx+dy)*Math.SQRT1_2];
  }
  // Rounded grid keys can split a pair across a cell boundary. Require one
  // unique geometric match at sub-micrometer tolerance, and a bijection.
  const images=new Map(points.map(p=>{
    const [x,y]=rotate(p);
    const hits=points.filter(q=>Math.hypot(q[0]-x,q[1]-y)<1e-6);
    assert.equal(hits.length,1,p.join(','));
    return [p.join(','),hits[0]];
  }));
  assert.equal(new Set(images.values()).size,points.length);
  for(const s of segments){
    const projected=key(images.get(s.a.join(','))!,images.get(s.b.join(','))!);
    assert.equal(edges.get(projected),s.assignment+' '+s.angle,s.id);
  }
  const flat=recomputeFlatLayers(computeTessFlatGeometry(tessFlatInput(candidate,candidate.doc,tessConstructionKey(params),true)));
  assert.equal(flat.geometry.status,'ready');
  assert.equal(flat.layers.status,'solved');
  assert.ok(flat.layers.faceOrders?.length);
});
