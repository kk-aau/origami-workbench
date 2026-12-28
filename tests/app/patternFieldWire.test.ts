import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import path from 'node:path';
import test from 'node:test';
import {canAdoptTess,canAdoptTessWithTileLayers,changeTessParams,needsTessellationLayerCheck,
  prepareTessResult,readTessParams,tessConstructionKey,tessPreset,type TessGraph,type TessParams,type TessResponse} from '../../src/app/tessellation';
import {tessFlatInput} from '../../src/app/tessellationFlat';
import {computeTessFlatGeometry} from '../../src/app/tessellationFlatGeometry';
import {recomputeFlatLayers} from '../../src/core/flatFold';
import {snapshotTessellation} from '../../src/app/tessellationRequest';
import {paperExtensionError,selectConstructionPreset,supportsPaperExtension} from '../../src/app/pattern/requestState';
import {spiralMesh} from '../../src/app/pattern/spiral';
import type {FieldWire} from '../../src/app/pattern/fieldTypes';

function sample(kind:FieldWire['kind']='local'){
  const design:FieldWire={kind,width:.4,faces:[],edges:[],over:'vertical',handed:1};
  return {...tessPreset('custom'),customOutput:'field' as const,design,
    ...kind==='local'?{}:{angle:69.95,scale:.5421316843774445}};
}
function invalid(raw:unknown){
  assert.equal(readTessParams(raw),null);
  assert.throws(()=>snapshotTessellation(raw as TessParams));
}
test('局部规则保留完整签名和本次快照，换网或切回旧方法不沿用索引',()=>{
  const p=sample();
  p.design.faces=[{face:3,angle:-80,scale:.85}];
  p.design.edges=[{a:1,b:4,width:.125}];
  const saved=JSON.parse(JSON.stringify(p));
  const {snapshot,request}=snapshotTessellation(p);
  p.design.faces[0].angle=12;
  assert.deepEqual(snapshot,saved);
  assert.deepEqual(request,saved);
  assert.deepEqual(readTessParams(saved),saved);
  assert.notEqual(tessConstructionKey(snapshot),tessConstructionKey(p));
  assert.deepEqual(changeTessParams(p,{scale:.45}),{...p,scale:.45});
  const vertices=structuredClone(p.vertices);
  vertices[0][1]=1e-9;
  for(const patch of [{vertices},{faces:p.faces.slice().reverse()},{customOutput:'tiling'}])
    assert.ok(!('design' in changeTessParams(p,patch)));
});

test('新旧协议隔离，禁止序列化前剥掉非法字段、套用纸张或将折法作为嵌套母网',()=>{
  const p=sample();
  const paper={shape:'square',fit:'inscribed',margin:.1} as const;
  for(const bad of [{paper},{postRotation:'none'},{lattice:[[1,0],[0,1]]},{repeatX:2},{repeatY:0},
    {tileSpecs:[]},{tileTwists:[]},{tileDecorations:{}},{stationaryFace:1},{pruneBoundary:[]},
    {design:undefined},{customOutput:'tiling'},{family:'twist'},{passed:true},{angle:NaN},{scale:.05}])invalid({...p,...bad});
  for(const family of ['flagstone','primal-dual'] as const)invalid({...tessPreset(family),motherParams:p});
  assert.equal(supportsPaperExtension(p),false);
  assert.ok(paperExtensionError({...p,paper}));
  assert.deepEqual(selectConstructionPreset({...tessPreset('custom'),paper},p,new Map()),p);
});

test('拒绝无效母面、越界或重复局部规则和非共边',()=>{
  const p=sample(),edge={a:1,b:4,width:.2};
  for(const bad of [{faces:[...p.faces,p.faces[0]]},{faces:[[1,2,3]]},{faces:[[1,2,4,1]]},
    {vertices:[[1,2,3],...p.vertices.slice(1)]},{vertices:[[Infinity,0],...p.vertices.slice(1)]}])invalid({...p,...bad});
  for(const bad of [{faces:[{face:0}]},{faces:[{face:4,angle:1}]},{faces:[{face:1,scale:0}]},
    {faces:[{face:1,angle:1},{face:1,scale:.4}]},{faces:[{face:1,angle:1,proof:true}]},
    {edges:[{...edge,b:0}]},{edges:[{...edge,b:3}]},{edges:[edge,{...edge,a:4,b:1}]},
    {edges:[{...edge,width:0}]},{edges:[{...edge,width:NaN}]},{extra:1},{width:1},{anchor:4},
    {kind:'other'},{handed:0},{over:'other'}])invalid({...p,design:{...p.design,...bad}});
});

test('方格允许边界织带，穿压起点须为四价内点',()=>{
  const p=sample('grid');
  Object.assign(p.design,{anchor:4,over:'horizontal',edges:[{a:0,b:1,width:.2}]});
  assert.deepEqual(readTessParams(p),p);
  for(const bad of [{anchor:2},{anchor:1.5},{edges:[{a:0,b:1,width:.05}]},{faces:[{face:0,angle:30}]}])
    invalid({...p,design:{...p.design,...bad}});
});

test('十二臂七层的 108 点和 97 面只凭可复核的螺旋来源放行',()=>{
  const spiralSource={arms:12,shift:0,layers:7,turn:15,subdivide:false};
  const {vertices,faces}=spiralMesh({...spiralSource,align:false},Number).mesh;
  const raw={...sample('radial'),vertices,faces};
  const p={...raw,spiralSource};
  assert.deepEqual(readTessParams(p),p);
  invalid(raw);
  invalid({...p,faces:faces.slice().reverse()});
  invalid({...p,spiralSource:{...spiralSource,layers:1e12}});
  const moved=structuredClone(vertices);
  moved[0][1]+=.0002;
  invalid({...p,vertices:moved});
  const edited={...sample(),vertices:moved,faces,spiralSource:{...spiralSource,editedVertices:[0]}};
  assert.deepEqual(readTessParams(edited),edited);
  invalid({...p,vertices:moved,spiralSource:edited.spiralSource});
  assert.ok(!('spiralSource' in changeTessParams(p,{vertices:moved})));
});

function generate(params:TessParams[]):TessResponse[]{
  const python=path.resolve('.venv',process.platform==='win32'?'Scripts/python.exe':'bin/python');
  const run=spawnSync(python,['-B','-c',
    "import sys,json;sys.path.insert(0,'backend');from tessellate import generate;print(json.dumps([generate(p) for p in json.load(sys.stdin)]))"],
    {input:JSON.stringify(params),encoding:'utf8',windowsHide:true,maxBuffer:8*1024*1024,
      env:{...process.env,PYTHONUTF8:'1',OPENBLAS_NUM_THREADS:'1',OMP_NUM_THREADS:'1'}});
  assert.equal(run.status,0,run.stderr);
  return JSON.parse(run.stdout);
}

test('真实局部扭转、方格和十二臂编织沿用原 CP 面顺序、求解起点和完整层序门禁',()=>{
  const spiralSource={arms:12,shift:0,layers:7,turn:15,subdivide:false};
  const {vertices,faces}=spiralMesh({...spiralSource,align:false},Number).mesh;
  const grid=sample('grid');
  grid.vertices=Array.from({length:25},(_,i)=>[i%5,Math.floor(i/5)]);
  grid.faces=Array.from({length:16},(_,i)=>{
    const v=i+Math.floor(i/4);
    return [v,v+1,v+6,v+5];
  });
  const params=[sample(),grid,{...sample('radial'),vertices,faces,spiralSource}];
  const responses=generate(params.map(p=>snapshotTessellation(p).request));
  for(const [i,p] of params.entries()){
    const key=tessConstructionKey(p);
    const result=prepareTessResult(responses[i],p);
    assert.equal(result.stats.faces,[9,81,289][i]);
    if(i===2){
      const wrong=structuredClone(responses[i]);
      wrong.source.design!.actualFaces![12]!.angle*=-1;
      assert.throws(()=>prepareTessResult(wrong,p));
    }
    assert.equal(result.doc.name,['局部扭转','方格编织','螺旋编织'][i]);
    assert.equal(needsTessellationLayerCheck(p),true);
    assert.equal(canAdoptTess(result,false,key,p),true);
    assert.equal(canAdoptTessWithTileLayers(result,false,key,p),false);
    const input=tessFlatInput(result,result.doc,key,true);
    assert.equal(input.startingFace,result.source.design!.root);
    assert.deepEqual(input.graph.faces_vertices?.map(f=>[...f].sort()),(result.fold as TessGraph).faces_vertices.map(f=>[...f].sort()));
    const flat=recomputeFlatLayers(computeTessFlatGeometry(input));
    assert.equal(flat.geometry.status,'ready',flat.geometry.message);
    assert.equal(flat.layers.status,'solved',flat.layers.message);
    assert.equal(canAdoptTessWithTileLayers(result,false,key,p,flat.layers.status),true);
  }
});

test('拒绝错配参数、母网、来源、残缺 CP 与过期层序输入',()=>{
  const p=sample('grid'),key=tessConstructionKey(p);
  const [raw]=generate([p]);
  const edits:Array<(r:TessResponse)=>void>=[
    r=>{r.mother!.vertices_coords[1][0]+=.01;},
    r=>{r.mother!.faces_vertices.reverse();},
    r=>{r.source.design!.root=r.stats.faces;},
    r=>{r.source.design!.root=1;},
    r=>{r.source.design!.origins.reverse();},
    r=>{r.source.design!.origins[0]=['edge',0,4];},
    r=>{r.source.design!.actualEdges!.pop();},
    r=>{r.source.design!.actualEdges![0].width=.7;},
    r=>{for(const edge of r.source.design!.actualEdges!)edge.width=.7;},
    r=>{r.source.design!.crossings![0].over='horizontal';},
    r=>{(r.fold as TessGraph).faces_vertices[0].pop();},
    r=>{(r.fold as TessGraph).edges_assignment[0]='U';},
    r=>{r.stats.checks.lff!.status='failed';},
    r=>{r.stats.checks.local.status='failed';},
    r=>{r.stats.checks.geometry.status='failed';},
  ];
  assert.throws(()=>prepareTessResult(raw,{...p,design:{...p.design,width:.2}}));
  assert.throws(()=>prepareTessResult(raw,tessPreset('custom')));
  for(const edit of edits){
    const bad=structuredClone(raw);
    edit(bad);
    assert.throws(()=>prepareTessResult(bad,p),String(edit));
  }
  const result=prepareTessResult(raw,p);
  assert.throws(()=>tessFlatInput(result,result.doc,key+'x',true));
  const doc=structuredClone(result.doc);
  doc.segments[0].a[0]+=.01;
  assert.throws(()=>tessFlatInput(result,doc,key,true));
  result.source.design!.root=2;
  assert.equal(canAdoptTess(result,false,key,p),false);
  assert.throws(()=>tessFlatInput(result,result.doc,key,true));
});

test('实际缩转与褶宽可从 CP 复核，包括自由面、单面、旋转格网和整带传播',()=>{
  const single={...sample(),vertices:[[0,0],[1,0],[1,1],[0,1]] as [number,number][],faces:[[0,1,2,3]]};
  const local=sample(),grid=sample('grid');
  local.design.faces=[{face:2,angle:25}];
  grid.design.edges=[{a:0,b:1,width:.25}];
  grid.vertices=grid.vertices.map(([x,y])=>[.8*x-.6*y,.6*x+.8*y]);
  const params=[single,local,grid];
  const replies=generate(params);
  for(const [i,p] of params.entries()){
    const raw=replies[i];
    assert.ok(prepareTessResult(raw,p));
    if(i<2)for(const edit of [{angle:130},{angle:22},{scale:.22}]){
      const bad=structuredClone(raw);
      Object.assign(bad.source.design!.actualFaces![0]!,edit);
      assert.throws(()=>prepareTessResult(bad,p));
    }
    if(i!==0){
      const bad=structuredClone(raw);
      const edge=bad.source.design!.actualEdges!.find(e=>i===1||e.a===1&&e.b===2)!;
      edge.width+=.01;
      assert.throws(()=>prepareTessResult(bad,p));
    }
  }
});

test('风筝各臂可复核每片来源，内圈收口不可占用原有褶带和交点',()=>{
  const params=[[12,3,66,1],[14,6,72,-1],[10,7,69.95,1],[12,7,69.95,-1]].map(([arms,layers,angle,handed])=>{
    const spiralSource={arms,shift:0,layers,turn:180/arms,subdivide:false};
    const {vertices,faces}=spiralMesh({...spiralSource,align:false},Number).mesh;
    const p=sample('radial');
    p.design.handed=handed as 1|-1;
    return {...p,vertices,faces,spiralSource,angle};
  });
  const replies=generate(params);
  for(const [i,p] of params.entries()){
    const raw=replies[i];
    assert.ok(prepareTessResult(raw,p));
    for(const role of ['face','edge','vertex','cap']){
      const bad=structuredClone(raw),{origins,root}=bad.source.design!;
      const first=origins.findIndex((o,j)=>o[0]===role&&j!==root);
      const last=origins.findIndex((o,j)=>o[0]===(role==='cap'?'edge':role)&&j!==first&&j!==root);
      [origins[first],origins[last]]=[origins[last],origins[first]];
      assert.throws(()=>prepareTessResult(bad,p),role);
      if(role==='edge'||role==='vertex'){
        const removed=structuredClone(raw);
        removed.source.design!.origins[first]=['cap'];
        assert.throws(()=>prepareTessResult(removed,p),role);
      }
    }
  }
});

test('整张 CP 换成相反穿压不得沿用原规则，按旋转母网轴核对真实截宽',()=>{
  const params=[0,30,45,-45,72,135].flatMap(degrees=>{
    const p=sample('grid'),theta=degrees*Math.PI/180,c=Math.cos(theta),s=Math.sin(theta);
    const xs=[0,.5,1,2,2.5],ys=[0,.75,1.5,2,3];
    p.vertices=ys.flatMap(y=>xs.map(x=>[2+c*x-s*y,-3+s*x+c*y] as [number,number]));
    p.faces=Array.from({length:16},(_,i)=>{
      const v=i+Math.floor(i/4);
      return [v,v+1,v+6,v+5];
    });
    if(degrees!==0){
      p.design.anchor=7;
      p.design.edges=[{a:1,b:6,width:.21},{a:10,b:11,width:.72}];
    }
    return (['vertical','horizontal'] as const).map(over=>({...p,design:{...p.design,over}}));
  });
  const replies=generate(params);
  for(const [i,p] of params.entries()){
    const r=replies[i],other=replies[i^1];
    assert.ok(prepareTessResult(r,p));
    assert.throws(()=>prepareTessResult({...r,fold:other.fold},p));
    const bad=structuredClone(r),info=bad.source.design!;
    info.root=info.origins.findIndex((o,j)=>o[0]==='vertex'&&j!==info.root);
    assert.throws(()=>prepareTessResult(bad,p));
  }
});
