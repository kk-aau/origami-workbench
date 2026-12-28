import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import {prepareTessResult,tessConstructionKey,tessPreset,type TessGraph,type TessParams,type TessResponse} from '../../src/app/tessellation';
import {foldMotion} from '../../src/app/pattern/foldMotion';
import {radialMotion} from '../../src/app/pattern/radialMotion';
import {tessFlatInput} from '../../src/app/tessellationFlat';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {snapshotTessellation} from '../../src/app/tessellationRequest';
import {spiralMesh} from '../../src/app/pattern/spiral';
import type {FieldWire} from '../../src/app/pattern/fieldTypes';

function sample(kind:FieldWire['kind']='local'){
  const design:FieldWire={kind,width:.4,faces:[],edges:[],over:'vertical',handed:1};
  return {...tessPreset('custom'),customOutput:'field' as const,design,
    ...kind==='local'?{}:{angle:69.95,scale:.5421316843774445}};
}

function generate(params:TessParams[]):TessResponse[]{
  const python=path.resolve('.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const run=spawnSync(python,['-B','-c',
    "import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
    {input:JSON.stringify(params),encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024,
      env:{...process.env,PYTHONUTF8:'1',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
  assert.equal(run.status,0,run.stderr);
  return JSON.parse(run.stdout);
}

test('局部、方格和十六臂预览保持正式平折的起点、尺度、朝向与编号',()=>{
  const spiralSource={arms:16,shift:0,layers:12,turn:11.25,subdivide:false};
  const {vertices,faces}=spiralMesh({...spiralSource,align:false},Number).mesh;
  const grid=sample('grid');
  grid.vertices=Array.from({length:25},(_,i)=>[i%5,Math.floor(i/5)]);
  grid.faces=Array.from({length:16},(_,i)=>{
    const v=i+Math.floor(i/4);
    return [v,v+1,v+6,v+5];
  });
  const params=[sample(),grid,{...sample('radial'),angle:66.8,scale:.4,vertices,faces,spiralSource}];
  const responses=generate(params.map(p=>snapshotTessellation(p).request));
  for(const [i,p] of params.entries()){
    const base=prepareTessResult(responses[i],p);
    const input=tessFlatInput(base,base.doc,tessConstructionKey(p),true);
    const expected=computeTessFlatGeometry(input).geometry;
    assert.equal(expected.status,'ready',expected.message);
    const cp=(base.fold as TessGraph).vertices_coords;
    const minX=Math.min(...cp.map(v=>v[0])),minY=Math.min(...cp.map(v=>v[1]));
    const scale=200/Math.max(...cp.map(([x,y])=>Math.max(x-minX,y-minY)));
    const flat=foldMotion(base,cp);
    assert.ok(flat);
    assert.equal(flat.length,expected.vertices!.length);
    flat.forEach(([x,y],j)=>{
      const [u,v]=expected.vertices![j];
      assert.ok(Math.hypot((x-minX)*scale-u,(y-minY)*scale-v)<1e-7);
    });
    const moved=foldMotion(base,cp.map(([x,y])=>[-y+1,x+2]));
    assert.ok(moved);
    flat.forEach(([x,y],j)=>assert.ok(Math.hypot(moved[j][0]+y-1,moved[j][1]-x-2)<1e-7));
    assert.equal(foldMotion(base,cp.slice(1)),undefined);
    assert.equal(foldMotion(base,cp.map(()=>[0,0])),undefined);
    const broken=structuredClone(cp);
    const [a,b]=(base.fold as TessGraph).edges_vertices[0];
    broken[a]=broken[b];
    assert.equal(foldMotion(base,broken),undefined);
    assert.deepEqual(foldMotion(base,cp),flat);
    if(p.design.kind==='radial'){
      for(const angle of [71.4,72.35,73]){
        const live=radialMotion(base,p,{...p,angle,scale:.65});
        assert.ok(live);
        const projected=foldMotion(base,live);
        assert.ok(projected,`短折痕投影失败 ${angle}°`);
        const left=Math.min(...live.map(v=>v[0])),top=Math.min(...live.map(v=>v[1]));
        const k=200/Math.max(...live.map(([x,y])=>Math.max(x-left,y-top)));
        const reference=computeTessFlatGeometry({...input,graph:{...input.graph,
          vertices_coords:live.map(([x,y])=>[(x-left)*k,(y-top)*k])}}).geometry;
        assert.equal(reference.status,'ready',reference.message);
        projected.forEach(([x,y],j)=>{
          const [u,v]=reference.vertices![j];
          assert.ok(Math.hypot((x-left)*k-u,(y-top)*k-v)<1e-7);
        });
      }
    }
  }
});
