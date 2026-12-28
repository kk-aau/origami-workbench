import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getEventListeners} from 'node:events';
import {prepareTessResult,tessPreset,tessConstructionKey,type TessResponse,type TessPaperSpec} from '../../src/app/tessellation';
import {currentPreview,paperExtensionError,rejectPreview,requestConstruction,selectConstructionPreset} from '../../src/app/pattern/requestState';

const response:TessResponse={
  fold:{vertices_coords:[[0,0],[1,0],[1,1],[0,1]],edges_vertices:[[0,1],[1,2],[2,3],[3,0],[0,2]],
    edges_assignment:['B','B','B','B','M'],faces_vertices:[[0,1,2],[0,2,3]]},
  stats:{vertices:4,edges:5,faces:2,tiles:1,checks:{geometry:{status:'passed'},local:{status:'passed'}}},
  warnings:[],source:{}
};
const params=tessPreset('periodic');
const a={scope:'first',key:tessConstructionKey(params)};
const b={scope:'first',key:tessConstructionKey(tessPreset('nonperiodic'))};
const result=prepareTessResult(response,params);
const previous={candidate:{...a,result}};

test('首次选周期和混合平铺保留原边界，非周期不继承外延，显式内切只属于原方案',()=>{
  const papers=new Map<string,TessPaperSpec>();
  const initial=selectConstructionPreset(tessPreset('twist'),params,papers);
  assert.equal(initial.paper,undefined);
  const nonperiodic=selectConstructionPreset(params,tessPreset('nonperiodic'),papers);
  assert.equal(nonperiodic.paper,undefined);
  assert.ok(paperExtensionError({...nonperiodic,paper:params.paper}));
  const clipped={...nonperiodic,paper:{shape:'square',margin:.1,fit:'inscribed'} as const};
  assert.equal(paperExtensionError(clipped),'');
  const restored=selectConstructionPreset(clipped,params,papers);
  assert.deepEqual(restored,params);
  assert.notEqual(restored.paper,params.paper);
  const mixed=selectConstructionPreset(restored,tessPreset('archimedean'),papers);
  assert.equal(mixed.paper,undefined);
  assert.deepEqual(selectConstructionPreset(mixed,nonperiodic,papers),clipped);
  assert.ok(paperExtensionError({...params,pruneBoundary:[[0,0],[1,0],[1,1]]}));
});

test('不同平铺子型和镜像拼接各自保留兼容纸形',()=>{
  const papers=new Map<string,TessPaperSpec>();
  const arch=tessPreset('archimedean');
  assert.ok(arch.family==='archimedean');
  const changed=selectConstructionPreset(arch,{...arch,tiling:'cairo'},papers);
  assert.equal(changed.paper,undefined);
  assert.deepEqual(selectConstructionPreset(changed,arch,papers),arch);
  const twist=tessPreset('twist');
  assert.ok(twist.family==='twist');
  const plain={...twist,paper:params.paper};
  const split=selectConstructionPreset(plain,{...plain,splitCount:2},papers);
  assert.equal(split.paper,undefined);
  assert.deepEqual(selectConstructionPreset(split,twist,papers),plain);
});

test('A 成功、B 失败、返回 A 不带 B 的错误；其他工程或新工作区不展示旧参数的图',()=>{
  const state=rejectPreview(previous,b,{error:'B failed'});
  assert.equal(currentPreview(state,b,false).signature,a.key);
  assert.equal(currentPreview(state,b,true).result,null);
  assert.equal(currentPreview(state,b,true).error,'B failed');
  assert.deepEqual(currentPreview(state,a,true),{signature:a.key,result,error:'',cancelled:false});
  for(const input of [a,b]){
    assert.deepEqual(currentPreview(state,{...input,scope:'second'},false),{signature:'',result:null,error:'',cancelled:false});
  }
});

test('同参重算失败或取消后，即使另一参数也失败，旧图仍不可当作重算成功',()=>{
  for(const failure of [{error:'422',cancelled:false},{error:'',cancelled:true}]){
    const state=rejectPreview(rejectPreview(previous,a,failure),b,{error:'B failed'});
    assert.deepEqual(currentPreview(state,a,true),{result,signature:a.key,...failure});
    assert.equal(currentPreview(state,b,true).error,'B failed');
    assert.equal(currentPreview(previous,a,true).error,'');
    assert.equal(currentPreview(previous,a,true).cancelled,false);
  }
});

test('429 只重试原请求快照，原参数随后被改动不影响请求或生成结果',async()=>{
  const input=structuredClone(params);
  let calls=0;
  const job=new AbortController();
  const pending=requestConstruction(input,job.signal,async(request,signal)=>{
    assert.equal(signal,job.signal);
    assert.deepEqual(request,params);
    if(++calls===1)throw Object.assign(new Error('busy'),{status:429});
    return response;
  });
  delete input.paper;
  assert.deepEqual(await pending,{snapshot:params,response});
  assert.equal(calls,2);
  assert.equal(getEventListeners(job.signal,'abort').length,0);
});

test('停止取消 429 定时器并丢弃迟到结果，422 原样返回且不重试',async()=>{
  const busy=new AbortController();
  let calls=0;
  const waiting=requestConstruction(params,busy.signal,async()=>{
    calls++;
    throw Object.assign(new Error('busy'),{status:429});
  });
  await Promise.resolve();
  assert.equal(getEventListeners(busy.signal,'abort').length,1);
  busy.abort();
  await assert.rejects(waiting,{name:'AbortError'});
  assert.equal(getEventListeners(busy.signal,'abort').length,0);
  const late=new AbortController();
  const pending=requestConstruction(params,late.signal,async()=>response);
  late.abort();
  await assert.rejects(pending,{name:'AbortError'});
  const failed=Object.assign(new Error('invalid'),{status:422});
  await assert.rejects(requestConstruction(params,new AbortController().signal,async()=>{calls++;throw failed;}),failed);
  assert.equal(calls,2);
});
