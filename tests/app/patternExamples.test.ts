import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {decodePattern,encodePattern} from '../../src/app/pattern/document';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {canAdoptTess,prepareTessResult,tessConstructionKey,type TessResponse} from '../../src/app/tessellation';
import {snapshotTessellation} from '../../src/app/tessellationRequest';
import {tessFlatInput} from '../../src/app/tessellationFlat';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {recomputeFlatLayers} from '../../src/core/flatFold';
import {rigidQuadScene} from '../../src/app/rigidQuadView';

test('随指南提供的源稿通过真实离线计算及各自输出检查，无内嵌结果',()=>{
  const dir='docs/镶嵌示例/';
  const names=readdirSync(dir).filter(name=>name.endsWith('.pattern.json')).sort();
  const counts=[[24,6,6],[240,104,104],[252,108,108],[186,78,72],[84,27,33],[68,20,28],[84,32,16],[12,1,3],[30,9,9]];
  assert.equal(names.length,counts.length);
  const params=names.map(name=>{
    const doc=decodePattern(readFileSync(dir+name,'utf8'));
    assert.deepEqual(decodePattern(encodePattern(doc)),doc);
    const evaluated=evaluatePattern(doc);
    assert.ok(evaluated.params,evaluated.error);
    return evaluated.params;
  });
  const run=spawnSync('.venv/Scripts/python.exe',['-B','-c',
    "import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
    {input:JSON.stringify(params.map(p=>snapshotTessellation(p).request)),encoding:'utf8',windowsHide:true,
      maxBuffer:16*1024*1024,env:{...process.env,OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
  assert.equal(run.status,0,run.stderr);
  const replies:TessResponse[]=JSON.parse(run.stdout);
  assert.equal(replies.length,names.length);
  for(const [i,input] of params.entries()){
    const result=prepareTessResult(replies[i],input),key=tessConstructionKey(input);
    const edges=result.doc.segments;
    assert.deepEqual([edges.length,...['M','V'].map(a=>edges.filter(e=>e.assignment===a).length)],counts[i],names[i]);
    assert.equal(result.stats.checks.geometry.status,'passed',names[i]);
    assert.equal(canAdoptTess(result,false,key,input),true,names[i]);
    if(input.family==='rigid-quad'){assert.ok(rigidQuadScene(result));continue;}
    const flat=recomputeFlatLayers(computeTessFlatGeometry(tessFlatInput(result,result.doc,key,true)));
    assert.equal(flat.geometry.status,'ready',names[i]);assert.equal(flat.layers.status,'solved',names[i]);
  }
});
