import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {once} from 'node:events';
import path from 'node:path';
import test from 'node:test';
import {Worker} from 'node:worker_threads';
import {p36In3081Params} from '../../src/app/p36In3081Source';
import {prepareTessResult,readTessParams,tessConstructionKey,tessPreset,type TessResponse} from '../../src/app/tessellation';
import {tessFlatInput,type TessFlatInput,type TessFlatFrame} from '../../src/app/tessellationFlat';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {hasCompleteModelSurface} from '../../src/app/modelRenderMode';
import type {FlatFoldPublication} from '../../src/core/modelSurfaceProtocol';
import type {FlatFoldResult} from '../../src/core/types';

function inputs(){
 const mixed=tessPreset('archimedean');delete mixed.paper;
 const params=[
  ...[30,29.99999999,30.00000001].map(angle=>readTessParams(p36In3081Params(.18,angle))!),
  ...[.3,.31,.35].map(scale=>({...mixed,scale})),
 ];
 const requests=structuredClone(params);
 for(const p of requests)if(p.family==='custom')delete p.tileSpecs;
 const run=spawnSync(path.resolve(process.platform==='win32'?'.venv/Scripts/python.exe':'.venv/bin/python'),
  ['-c',"import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
  {input:JSON.stringify(requests),encoding:'utf8',windowsHide:true,timeout:30000,maxBuffer:8*1024*1024,
   env:{...process.env,PYTHONUTF8:'1',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
 assert.equal(run.status,0,run.error?.message||run.stderr);
 const results=(JSON.parse(run.stdout) as TessResponse[]).map((raw,i)=>prepareTessResult(raw,params[i]));
 const [center,lower,higher,...ratios]=results.map((p,i)=>tessFlatInput(p,p.doc,tessConstructionKey(params[i]),true));
 const p=results[0],edited=structuredClone(p.doc);
 edited.segments[0].a[0]+=4e-12;
 return {center,lower,higher,ratios,manual:tessFlatInput(p,edited,center.key,true),unchecked:tessFlatInput(p,p.doc,center.key,false)};
}

const thread=(workerData:'preview'|'layers')=>new Worker(new URL('../fixtures/tessContinuationThread.mjs',import.meta.url),{workerData});
async function solve(worker:Worker,result:FlatFoldResult):Promise<FlatFoldPublication>{
 const finished=new Promise<FlatFoldPublication>((resolve,reject)=>{
  const clear=()=>{worker.off('message',receive);worker.off('error',fail);};
  function receive(reply:FlatFoldPublication|{type:string}){
   if(reply.type!=='result')return;
   clear();resolve(reply as FlatFoldPublication);
  }
  function fail(error:Error){clear();reject(error);}
  worker.on('message',receive);worker.once('error',fail);
 });
 worker.postMessage({kind:'layers',result});
 return finished;
}

test('warm tile frames verify coverage before carrying an order and leave incomplete frames for the full worker',{timeout:60000},async t=>{
 const {center,lower,higher,unchecked,manual,ratios}=inputs();
 const preview=thread('preview'),layers=thread('layers');
 t.after(async()=>{await Promise.all([preview.terminate(),layers.terminate()]);});
 let serial=0;
 async function frame(input:TessFlatInput,side:'front'|'back'='front'){
  const id=++serial;
  preview.postMessage({id,input,side});
  const [reply]=await once(preview,'message') as [Omit<TessFlatFrame,'input'>];
  assert.equal(reply.id,id);
  assert.deepEqual(reply.result.geometry.vertices,computeTessFlatGeometry(input).geometry.vertices);
  return reply;
 }
 const initial=await frame(center);
 assert.equal(initial.result.layers.status,'unknown');
 const first=await solve(layers,initial.result);
 assert.equal(first.result.layers.status,'solved');
 assert.equal(first.result.layers.faceOrders?.length,282);
 preview.postMessage({type:'layers',result:first.result});

 await t.test('both sides of the contact require a new complete solve',async()=>{
  for(const [input,count] of [[lower,4],[higher,8]] as const){
   assert.equal(input.verifyTileContinuation,true);
   const current=await frame(input);
   assert.equal(current.result.layers.status,'unknown');
   assert.equal(current.result.layers.faceOrders,undefined);
   assert.equal(current.surface,undefined);
   const full=await solve(layers,current.result);
   assert.equal(full.result.layers.status,'solved');
   assert.equal(full.result.layers.faceOrders?.length,282+count);
   assert.equal(full.result.layers.selfDiagnosis?.missingPairs,count);
   assert.equal(full.result.layers.solutionCountExact,undefined);
   assert.ok(full.surface?.status==='complete'&&full.surface.exact);
   assert.equal(full.surface.exactAnalysis.verifiedCells,full.surface.exactAnalysis.cellCount);
   assert.ok(hasCompleteModelSurface(full.surface));
  }
 });

 await t.test('unconfirmed and edited frames cannot inherit the old order',async()=>{
  for(const input of [unchecked,manual]){
   assert.equal(input.contactRays,undefined);
   assert.equal(input.verifyTileContinuation,true);
   const reply=await frame(input);
   assert.equal(reply.result.layers.status,'unknown');
   assert.equal(reply.surface,undefined);
   const full=await solve(layers,reply.result);
   assert.equal(full.result.layers.status,'error');
   assert.equal(full.result.layers.selfDiagnosis?.missingPairs,16);
  }
 });

 await t.test('a valid continuation still publishes certified front and back without a solution count',async()=>{
  for(const side of ['front','back','front'] as const){
   const reply=await frame(center,side);
   assert.equal(reply.result.layers.status,'solved');
   assert.equal(reply.result.layers.solutionCountExact,undefined);
   assert.equal(reply.result.layers.selfDiagnosis?.status,'verified');
   const data=reply.surface?.reply;
   assert.ok(data?.status==='complete'&&data.exact);
   assert.equal(data.exact.side,side);
   assert.equal(data.exactAnalysis.verifiedCells,data.exactAnalysis.cellCount);
   assert.ok(hasCompleteModelSurface(data));
  }
 });

 await t.test('unrelated mixed tiling keeps the existing live continuation',async()=>{
  const firstMixed=await solve(layers,(await frame(ratios[0])).result);
  assert.equal(firstMixed.result.layers.status,'solved');
  preview.postMessage({type:'layers',result:firstMixed.result});
  for(const input of ratios.slice(1)){
   assert.equal(input.verifyTileContinuation,undefined);
   const reply=await frame(input);
   assert.equal(reply.result.layers.status,'solved');
   assert.equal(reply.result.layers.solutionCountExact,undefined);
   assert.equal(reply.result.layers.selfDiagnosis,undefined);
  }
 });
});
