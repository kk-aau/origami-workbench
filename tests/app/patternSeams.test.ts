import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {readPattern,encodePattern,decodePattern} from '../../src/app/pattern/document';
import {seamOrder,sourceDiagnostic} from '../../src/app/pattern/seams';
import {problemFaces,repairOptions} from '../../src/app/pattern/repairs';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {patternProvenance} from '../../src/app/pattern/provenance';
import {prepareTessResult,tessConstructionKey,type TessResponse} from '../../src/app/tessellation';
import {tessFlatInput} from '../../src/app/tessellationFlat';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {recomputeFlatLayers} from '../../src/core/flatFold';

const sample=()=>decodePattern(readFileSync('docs/镶嵌验收/接缝顺序对照.pattern.json','utf8'));
test('柱序和行序只调整编译顺序，每个拼块的覆盖、环和源 ID 保持配对',()=>{
  const doc=sample();
  doc.fold.overrides[doc.faces[9].id]={width:.23,assignment:'M',tilt:92,offset:.01};
  const before=structuredClone(doc),initial=evaluatePattern(doc);
  assert.ok(initial.params?.family==='custom');
  assert.throws(()=>readPattern({...doc,fold:{...doc.fold,seamOrder:'other'}}));
  const options=repairOptions(doc,initial.coords,initial.mesh,[]).filter(o=>o.seamOnly);
  assert.equal(options.length,2);
  for(const {candidate} of options){
    const d=decodePattern(encodePattern(candidate));
    assert.deepEqual(d.faces,before.faces);assert.deepEqual(d.points,before.points);assert.deepEqual(d.fold.overrides,before.fold.overrides);
    const {params,mesh}=evaluatePattern(d);
    assert.ok(params?.family==='custom'&&mesh&&params.tileTwists);
    const order=seamOrder(mesh,d.fold.seamOrder);
    assert.equal(new Set(order).size,36);
    assert.notDeepEqual(order,seamOrder(mesh));
    for(const [i,j] of order.entries()){
      assert.deepEqual(params.faces[i],initial.params.faces[j]);
      assert.deepEqual(params.tileTwists[i],initial.params.tileTwists![j]);
    }
    const warning='源面 7、8（分别为第 1、3 边）：错位';
    assert.deepEqual(problemFaces(d,mesh,warning),[d.faces[order[6]].id,d.faces[order[7]].id]);
    assert.equal(sourceDiagnostic(warning,mesh,d.fold),'源面 '+(order[6]+1)+'、'+(order[7]+1)+'（分别为第 1、3 边）：错位');
  }
  assert.deepEqual(doc,before);
});

test('真实六阶分区与按行接缝试算保留相同几何，分别验证原赋型无解和新赋型有解',()=>{
  const doc=sample(),base=evaluatePattern(doc);
  const option=repairOptions(doc,base.coords,base.mesh,[]).find(o=>o.candidate.fold.seamOrder==='rows')!;
  const next=evaluatePattern(option.candidate);
  assert.ok(base.params&&next.params&&next.mesh);
  const params=[base.params,next.params];
  const run=spawnSync('.venv/Scripts/python.exe',['-B','-c',
    "import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
    {input:JSON.stringify(params),encoding:'utf8',windowsHide:true,maxBuffer:16*1024*1024,
      env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
  assert.equal(run.status,0,run.stderr);
  const responses:TessResponse[]=JSON.parse(run.stdout);
  const results=responses.map((response,i)=>prepareTessResult(response,params[i]));
  const [a,b]=results.map(r=>r.doc.segments);
  assert.equal(a.length,684);
  assert.deepEqual(a.map(s=>[s.id,s.a,s.b]),b.map(s=>[s.id,s.a,s.b]));
  assert.equal(a.filter((s,i)=>s.assignment!==b[i].assignment).length,48);
  const layers=results.map((r,i)=>recomputeFlatLayers(computeTessFlatGeometry(tessFlatInput(r,r.doc,tessConstructionKey(params[i]),true))).layers);
  assert.equal(layers[0].status,'no-solution');assert.equal(layers[1].status,'solved');
  assert.equal(layers[1].faceOrders?.length,41958);
  const late=b.find(s=>s.assignment==='V'&&patternProvenance(results[1],next.mesh!,s.id,'rows').some(o=>o.sourceIndex>=12))!;
  assert.ok(late);
  assert.deepEqual(patternProvenance(results[1],next.mesh,late.id),[]);
  for(const item of patternProvenance(results[1],next.mesh,late.id,'rows')){
    assert.equal(item.sourceId,doc.faces[item.sourceIndex].id);
  }
});
