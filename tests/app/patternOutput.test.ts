import {test} from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {blankPattern} from '../../src/app/pattern/model';
import {patternCopy,patternOutput,type PatternCandidate} from '../../src/app/pattern/output';
import {canAdoptTess,prepareTessResult,tessConstructionKey,tessPreset,type TessParams,type TessResponse} from '../../src/app/tessellation';
import {tessFlatInput} from '../../src/app/tessellationFlat';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {recomputeFlatLayers} from '../../src/core/flatFold';

const skew:Extract<TessParams,{family:'custom'}>={
  family:'custom',vertices:[[0,0],[1,0],[2,0],[.25,1],[1.25,1],[2.25,1],[.5,2],[1.5,2],[2.5,2]],
  faces:[[0,1,4,3],[1,2,5,4],[3,4,7,6],[4,5,8,7]],repeatX:1,repeatY:1,angle:36,scale:.3,customOutput:'twist',
};
const inputs:TessParams[]=[skew,{...skew,customOutput:'tiling'},
  {...skew,vertices:[[0,0],[1,0],[1,1],[0,1]],faces:[[0,1,2,3]]},tessPreset('rigid-quad')];
const run=spawnSync(resolve('.venv/Scripts/python.exe'),['-B','-c',
  "import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
  {input:JSON.stringify(inputs),encoding:'utf8',windowsHide:true,env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
assert.equal(run.status,0,run.stderr);
const responses:TessResponse[]=JSON.parse(run.stdout);
function candidate(index=0){
  const params=structuredClone(inputs[index]),key=tessConstructionKey(params);
  const result=prepareTessResult(structuredClone(responses[index]),params);
  const eligible=canAdoptTess(result,false,key,params);
  return {tessParams:params,tessResult:result,tessParamKey:key,tessSignature:key,tessBusy:false,tessCancelled:false,
    tessError:'',tessTilingOnly:index===1,tessHasSpatialView:index===3,tessAdoptable:eligible,tessCPAdoptable:eligible,
    tileLayerCheck:null} satisfies PatternCandidate;
}
function checked(){
  const state=candidate(),result=state.tessResult,key=state.tessParamKey;
  const geometry=computeTessFlatGeometry(tessFlatInput(result,result.doc,key,true));
  const flat=recomputeFlatLayers(geometry);
  assert.equal(flat.geometry.status,'ready');
  assert.equal(flat.layers.status,'solved');
  return {...state,tileLayerCheck:{result,key,status:'solved' as const,flat,message:flat.layers.message}};
}

test('斜格阵列的实算整片层序和 CP 独立副本保留来源，修改副本不污染设计与候选',()=>{
  const state=checked(),output=patternOutput(state),source=blankPattern();
  source.points=skew.vertices.map(([x,y],i)=>({id:'p'+i,x,y}));
  source.faces=skew.faces.map((face,i)=>({id:'f'+i,points:face.map(v=>'p'+v)}));
  assert.equal(output.flat,state.tileLayerCheck.flat);
  assert.deepEqual(output.counts,{M:6,V:6,B:12,A:0,F:0,U:0});
  assert.equal(output.canAdopt,true);
  const copy=patternCopy(state,source,'adopt');
  const saved=copy.metadata!.patternSource as typeof source;
  assert.deepEqual(saved,source);
  assert.deepEqual((copy.metadata!.tessellation as {parameters:TessParams}).parameters,state.tessParams);
  assert.deepEqual(copy.segments,state.tessResult.doc.segments);
  saved.points[0].x=9;copy.segments[0].a[0]+=3;
  assert.equal(source.points[0].x,0);
  assert.notDeepEqual(copy.segments,state.tessResult.doc.segments);
  assert.equal(state.tessResult.doc.metadata!.patternSource,undefined);
});

test('未验证、取消、超时、错配或缺失折后结果不能当成整片已解，允许明确只取 CP',()=>{
  const state=checked(),check=state.tileLayerCheck;
  for(const tileLayerCheck of [null,{...check,key:'old'},{...check,result:structuredClone(check.result)},
    {...check,flat:undefined},...(['cancelled','timeout','no-solution','checking','invalid','unconfirmed'] as const).map(status=>({...check,status}))]){
    const changed={...state,tileLayerCheck},output=patternOutput(changed);
    assert.equal(output.flat,null);
    assert.equal(output.canAdopt,false);
    assert.throws(()=>patternCopy(changed,blankPattern(),'adopt'));
  }
  const cp=patternCopy({...state,tileLayerCheck:null},blankPattern(),'cp');
  assert.deepEqual(cp.segments,state.tessResult.doc.segments);
  assert.equal(cp.flatFold,undefined);
  assert.equal(cp.metadata?.layers,undefined);
  const geometry=computeTessFlatGeometry(tessFlatInput(check.result,check.result.doc,check.key,true));
  const pending=patternOutput({...state,tileLayerCheck:{...check,status:'checking',flat:geometry}});
  assert.equal(pending.flat,geometry);
  assert.equal(pending.canAdopt,false);
});

test('空输入、不同构造、同参重算失败或停止时拒绝旧的验证和采用',()=>{
  const state=checked();
  assert.equal(patternOutput({...state,tessParamKey:''}).phase,'blocked');
  assert.equal(patternOutput({...state,tessParams:null}).phase,'blocked');
  assert.equal(patternOutput({...state,tessResult:null}).phase,'empty');
  assert.equal(patternOutput(state,'母网错误').result,null);
  assert.equal(patternOutput({...state,tessSignature:'other'}).phase,'stale');
  assert.equal(patternOutput({...state,tessParams:{...skew,angle:48}}).result,null);
  for(const [change,phase] of [[{tessBusy:true},'running'],[{tessError:'重算失败'},'failed'],[{tessCancelled:true},'cancelled']] as const){
    const retry={...state,...change},output=patternOutput(retry);
    assert.equal(output.phase,phase);
    assert.equal(output.result,state.tessResult);
    assert.equal(output.layers,null);
    assert.throws(()=>patternCopy(retry,blankPattern(),'adopt'));
    assert.throws(()=>patternCopy(retry,blankPattern(),'cp'));
  }
  delete state.tessResult.doc.metadata!.tessellation;
  assert.equal(patternOutput(state).result,null);
});

test('母网只能采用为辅助图，单面零山谷不可冒充折痕图，刚性折面需要真实等距坐标',()=>{
  const tiling=candidate(1),single=candidate(2),rigid=candidate(3);
  assert.equal(patternOutput(tiling).canCopyCP,false);
  const copy=patternCopy(tiling,blankPattern(),'adopt');
  assert.ok(copy.segments.some(s=>s.assignment==='A'));
  assert.ok(copy.segments.every(s=>s.assignment==='B'||s.assignment==='A'));
  assert.equal(patternOutput(single).assigned,false);
  assert.equal(patternOutput(single).canCopyCP,false);
  assert.equal(patternOutput(single).canAdopt,false);
  assert.equal(patternOutput(rigid).canAdopt,true);
  delete rigid.tessResult.source.foldedForm3D;
  assert.equal(patternOutput(rigid).canAdopt,false);
});
