import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import {prepareTessResult,type TessParams,type TessGraph,type TessResponse,type XY} from '../../src/app/tessellation';
import {localMotion} from '../../src/app/pattern/localMotion';

function grid(angle:number,scale:number){
  return {family:'custom',customOutput:'field',repeatX:1,repeatY:1,angle,scale,
    vertices:Array.from({length:16},(_,i):XY=>[1+2*(i%4),-5+Math.floor(i/4)]),
    faces:Array.from({length:9},(_,i)=>{const p=i+Math.floor(i/3);return [p,p+1,p+5,p+4]}),
    design:{kind:'local',width:.4,faces:[],edges:[],over:'vertical',handed:1}} satisfies TessParams;
}

test('局部扭转在正负两个方向分别逐顶点核对 Python，并保留山谷、折角、面序',()=>{
  const h=Math.sqrt(3)/2;
  const vertices:XY[]=[[-h,-.5],[0,-1],[h,-.5],[h,.5],[0,1],[-h,.5],[2*h,-1],[3*h,-.5],[3*h,.5],[2*h,1]];
  const hex={vertices,faces:[[0,1,2,3,4,5],[2,6,7,8,9,3]]};
  const params=[grid(36,.3),grid(27,.52),grid(-36,.3),grid(-17,.65),
    {...grid(36,.3),...hex},{...grid(25,.4),...hex}];
  const python=path.resolve('.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const run=spawnSync(python,['-B','-c',
    "import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
    {input:JSON.stringify(params),encoding:'utf8',windowsHide:true,env:{...process.env,PYTHONUTF8:'1',OPENBLAS_NUM_THREADS:'1'}});
  assert.equal(run.status,0,run.stderr);
  const results:TessResponse[]=JSON.parse(run.stdout);
  for(const i of [0,2,4]){
    const p=params[i],q=params[i+1],base=prepareTessResult(results[i],p);
    const xy=localMotion(base,p,q);
    assert.ok(xy);
    const {vertices_coords}=results[i+1].fold as TessGraph;
    assert.deepEqual({...(base.fold as TessGraph),vertices_coords},results[i+1].fold);
    assert.equal(xy.length,vertices_coords.length);
    xy.forEach(([x,y],j)=>assert.ok(Math.hypot(x-vertices_coords[j][0],y-vertices_coords[j][1])<1e-10));
    for(const angle of [-q.angle,0,75,NaN])assert.equal(localMotion(base,p,{...q,angle}),undefined);
    for(const design of [{...q.design,faces:[{face:1,scale:.3}]},{...q.design,faces:[{face:1,angle:36}]},
      {...q.design,edges:[{a:1,b:5,width:.3}]}])assert.equal(localMotion(base,p,{...q,design}),undefined);
    const edited=structuredClone(q);
    edited.vertices[5][0]+=.01;
    assert.equal(localMotion(base,p,edited),undefined);
    assert.equal(localMotion(base,edited,edited),undefined);
  }
});


