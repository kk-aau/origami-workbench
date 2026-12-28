import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import {prepareTessResult,tessPreset,type TessGraph,type TessParams,type TessResponse} from '../../src/app/tessellation';
import type {FieldWire} from '../../src/app/pattern/fieldTypes';
import {gridMotion} from '../../src/app/pattern/gridMotion';

function generate(params:TessParams[]):TessResponse[]{
  const python=path.resolve('.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const run=spawnSync(python,['-B','-c',
    "import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
    {input:JSON.stringify(params),encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024,
      env:{...process.env,PYTHONUTF8:'1',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
  assert.equal(run.status,0,run.stderr);
  return JSON.parse(run.stdout);
}

for(const sketch of [false,true])test(sketch?'旋转非均匀手绘网横压竖':'4×4 竖压横',t=>{
  const design:FieldWire={kind:'grid',width:.4,faces:[],edges:[],over:sketch?'horizontal':'vertical',handed:1,anchor:7};
  const p={...tessPreset('custom'),customOutput:'field' as const,design,angle:69.95,scale:.5421316843774445};
  p.vertices=Array.from({length:25},(_,i)=>{
    const x=i%5,y=Math.floor(i/5);
    return sketch?[.8*x-.6*y*1.2+1,.6*x+.8*y*1.2-2]:[x,y];
  });
  p.faces=Array.from({length:16},(_,i)=>{
    const v=i+Math.floor(i/4);
    return [v,v+1,v+6,v+5];
  });
  if(sketch)p.faces.reverse();
  const change=(patch:Partial<FieldWire>)=>({...p,design:{...design,...patch}});
  const h={a:6,b:7,width:.32},v={a:12,b:7,width:.63};
  const edits=[change({width:.56}),change({edges:[h]}),change({edges:[v]}),change({width:.51,edges:[v,h]})];
  const [raw,...expected]=generate([p,...edits]);
  const base=prepareTessResult(raw,p),snapshot=JSON.stringify(base);
  for(const [i,edit] of edits.entries()){
    const result=gridMotion(base,p,edit);
    assert.ok(result);
    const fold=expected[i].fold as TessGraph;
    assert.deepEqual(fold.edges_vertices,(base.fold as TessGraph).edges_vertices);
    assert.deepEqual(fold.faces_vertices,(base.fold as TessGraph).faces_vertices);
    assert.deepEqual(fold.edges_assignment,(base.fold as TessGraph).edges_assignment);
    assert.equal(result.length,fold.vertices_coords.length);
    for(const [j,[x,y]] of result.entries())
      assert.ok(Math.hypot(x-fold.vertices_coords[j][0],y-fold.vertices_coords[j][1])<1e-10);
  }
  for(const bad of [change({width:.05}),change({handed:-1}),change({anchor:6}),
    change({over:sketch?'vertical':'horizontal'}),change({edges:[h,h]}),
    change({edges:[h,{a:7,b:8,width:.4}]}),change({edges:[{a:0,b:6,width:.5}]}),
    {...p,vertices:p.vertices.slice().reverse()}])assert.equal(gridMotion(base,p,bad),undefined);
  assert.equal(gridMotion(base,edits[0],p),undefined);
  const start=performance.now();
  for(let i=0;i<200;i++)assert.ok(gridMotion(base,p,edits[i%4]));
  t.diagnostic('平均 '+((performance.now()-start)/200).toFixed(3)+' ms');
  assert.equal(JSON.stringify(base),snapshot);
  (base.fold as TessGraph).vertices_coords[0][0]++;
  assert.equal(gridMotion(base,p,edits[0]),undefined);
});
