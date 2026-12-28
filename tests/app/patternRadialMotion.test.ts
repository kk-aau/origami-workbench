import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import {prepareTessResult,type TessGraph,type TessParams,type TessResponse} from '../../src/app/tessellation';
import {spiralMesh} from '../../src/app/pattern/spiral';
import {radialMotion} from '../../src/app/pattern/radialMotion';

function sample(arms:number,layers:number,handed:1|-1){
  const spiralSource={arms,shift:0,layers,turn:180/arms,subdivide:false};
  const {vertices,faces}=spiralMesh({...spiralSource,align:false},Number).mesh;
  return {family:'custom',repeatX:1,repeatY:1,customOutput:'field',vertices,faces,spiralSource,
    angle:66.8,scale:.4,design:{kind:'radial',width:.4,faces:[],edges:[],over:'vertical',handed}} satisfies TessParams;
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

test('风筝连续预览对照引擎全部顶点，包括裁边、反手、中心收口和不可闭合参数',t=>{
  const samples=[sample(12,7,1),sample(16,12,1),sample(12,7,-1)];
  const pairs=samples.map(p=>[p,{...p,scale:.48,angle:69.95}]);
  const responses=generate(pairs.flat());
  for(const [i,[p,next]] of pairs.entries()){
    const base=prepareTessResult(responses[i*2],p);
    const expected=responses[i*2+1].fold as TessGraph;
    const coords=radialMotion(base,p,next);
    assert.ok(coords);
    assert.equal(coords.length,expected.vertices_coords.length);
    const error=Math.max(...coords.map(([x,y],k)=>Math.hypot(x-expected.vertices_coords[k][0],y-expected.vertices_coords[k][1])));
    assert.ok(error<1e-10,String(error));
    const start=performance.now();
    for(let k=0;k<150;k++)assert.ok(radialMotion(base,p,{...next,angle:69+k/200}));
    const elapsed=(performance.now()-start)/150;
    t.diagnostic(`${p.spiralSource.arms} 臂 ${p.spiralSource.layers} 层，旋向 ${p.design.handed}，误差 ${error}，平均 ${elapsed.toFixed(3)} ms`);
    assert.equal(radialMotion(base,p,{...next,angle:59}),undefined);
    assert.equal(radialMotion(base,p,{...next,design:{...next.design,handed:p.design.handed===1?-1:1}}),undefined);
    const moved=structuredClone(next);
    moved.vertices[0][0]+=.001;
    assert.equal(radialMotion(base,p,moved),undefined);
    assert.equal(radialMotion(base,p,{...next,faces:next.faces.slice().reverse()}),undefined);
    assert.equal(radialMotion(base,p,{...next,scale:NaN}),undefined);
    assert.equal(radialMotion(base,next,p),undefined);
    if(i===0)assert.equal(radialMotion(base,p,{...next,angle:60,scale:.65}),undefined);
  }
});
