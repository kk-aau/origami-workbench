import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import {computeModelSurface} from '../../src/app/modelSurfaceAnalysis';
import {rememberCompletedModelSurface} from '../../src/core/modelSurfaceCache';
import {recomputeFlatLayers} from '../../src/core/flatFold';
import {tessFlatInput} from '../../src/app/tessellationFlat';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {canAdoptTess,canAdoptTessWithTileLayers,prepareTessResult,tessConstructionKey} from '../../src/app/tessellation';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {changeMethod} from '../../src/app/pattern/methods';
import {createGrid} from '../../src/app/pattern/operations';
import {setCrossing} from '../../src/app/pattern/fieldCommands';
import type {PatternCandidate} from '../../src/app/pattern/output';
import {captureSolution,solutionChoice} from '../../src/app/pattern/solutions';
import {readSolution,readSolutionRecord} from '../../src/app/pattern/solutionSchema';

function designs(){
  const base=changeMethod(createGrid(4,4),'weave');
  const sources=[base,setCrossing(base,evaluatePattern(base).mesh!,6,'horizontal')];
  const input=sources.map(doc=>evaluatePattern(doc));
  const exe=path.resolve('.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const result=spawnSync(exe,['-B','-c',
    "import json,sys;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
    {windowsHide:true,encoding:'utf8',input:JSON.stringify(input.map(v=>v.params)),
     env:{...process.env,PYTHONUTF8:'1',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
  assert.equal(result.status,0,result.stderr);
  const response=JSON.parse(result.stdout);
  return sources.map((source,i)=>{
    const {params,mesh}=input[i];assert.ok(params&&mesh);
    const key=tessConstructionKey(params),item=prepareTessResult(response[i],params);
    const allowed=canAdoptTess(item,false,key,params);
    const frame=computeTessFlatGeometry(tessFlatInput(item,item.doc,key,allowed));
    const flat=recomputeFlatLayers(frame);
    assert.equal(flat.layers.status,'solved');
    const projection=computeModelSurface({result:flat,bothSides:true,shadows:false});
    assert.equal(projection.status,'complete');
    rememberCompletedModelSurface(flat,projection);
    const engine:PatternCandidate={tessResult:item,tessParams:params,tessParamKey:key,tessSignature:key,
      tessBusy:false,tessCancelled:false,tessError:'',tessTilingOnly:false,tessHasSpatialView:false,
      tessAdoptable:canAdoptTessWithTileLayers(item,false,key,params,flat.layers.status),
      tessCPAdoptable:allowed,tileLayerCheck:{result:item,key,status:flat.layers.status,flat,message:flat.layers.message}};
    const {candidate}=solutionChoice(source,mesh,engine);assert.ok(candidate&&!candidate.cpOnly);
    return candidate;
  });
}

const saved=designs();
const {signal}=new AbortController();
test('同母网两套穿压保留不同的 CP、正面轮廓和规则，读取存档不依赖当前解',async()=>{
  const a=await captureSolution(saved[0],'竖压横',signal);
  const b=await captureSolution(saved[1],'横压竖',signal);
  assert.notEqual(a.id,b.id);
  assert.deepEqual(a.mesh,b.mesh);
  assert.notDeepEqual(a.cp.segments,b.cp.segments);
  assert.deepEqual(a.cp.segments,saved[0].engine.tessResult!.doc.segments);
  assert.notDeepEqual(a.front,b.front);
  assert.equal(a.cp.segments.length,180);
  assert.equal(b.source.fold.design?.over,'horizontal');
  assert.deepEqual(readSolution(JSON.parse(JSON.stringify(a))),a);
  assert.ok(!a.cp.metadata&&a.front.length>0);
  a.cp.segments[0].a[0]+=1;
  assert.notDeepEqual(a.cp.segments,saved[0].engine.tessResult!.doc.segments);
});

test('拒绝过期、串网、失效和未结束的会话；可明确只保存有效 CP',async()=>{
  const [a,b]=saved;
  for(const flag of [{tessBusy:true},{tessCancelled:true},{tessError:'已失败'},{tessSignature:'历史结果'}])
    assert.equal(solutionChoice(a.source,a.mesh,{...a.engine,...flag}).candidate,undefined);
  assert.equal(solutionChoice(a.source,a.mesh,a.engine,'正在拖动').candidate,undefined);
  assert.equal(solutionChoice(changeMethod(a.source,'woven'),a.mesh,a.engine).candidate,undefined);
  const changed=structuredClone(a.mesh);changed.vertices[0][0]+=.025;
  await assert.rejects(captureSolution({...a,mesh:changed},'母网不同',signal),/不同的输入/);
  await assert.rejects(captureSolution({...a,source:b.source},'规则不同',signal),/不同的输入/);
  await assert.rejects(captureSolution(a,'中止',AbortSignal.abort()),{name:'AbortError'});
  const cp=solutionChoice(a.source,a.mesh,{...a.engine,tessAdoptable:false,tileLayerCheck:null}).candidate;
  assert.ok(cp?.cpOnly);
  const item=await captureSolution(cp,'不附折后',signal);
  assert.deepEqual(item.front,[]);
  assert.throws(()=>readSolutionRecord({item,summary:{...item,method:'weave',faces:16,segments:5,
    archived:false,updated:new Date().toISOString(),revision:'a'.repeat(64)}},item.id),/不一致/);
  assert.throws(()=>readSolution({...item,cp:{...item.cp,metadata:{}}}));
  assert.throws(()=>readSolution({...item,mesh:{...item.mesh,vertices:[[0,NaN]]}}));
  assert.throws(()=>readSolution({...item,front:[[new Array(2),[0,1]]]}));
});
