import assert from 'node:assert/strict';
import test from 'node:test';
import {changeTessParams,readTessParams,tessConstructionKey,tessPreset} from '../../src/app/tessellationParameters';
import {spiralMesh} from '../../src/app/pattern/spiral';

function sample(layers:number,arms=24){
  const spiralSource={arms,shift:0,layers,turn:7,subdivide:true};
  const {vertices,faces}=spiralMesh({...spiralSource,align:false},Number).mesh;
  return {family:'custom',vertices,faces,repeatX:1,repeatY:1,angle:36,scale:.3,customOutput:'tiling',spiralSource} as const;
}

test('解除关联后只允许精确列出所有已移动的顶点，保留原面序',()=>{
  for(const p of [sample(6,8),sample(4)]){
    assert.ok([105,217].includes(p.faces.length));
    const vertices=structuredClone(p.vertices),last=vertices.length-1;
    vertices[0][1]=1e-10;
    vertices[1][0]+=.0001;
    vertices[last][1]-=.0001;
    const spiralSource={...p.spiralSource,editedVertices:[1,last]};
    const edited={...p,vertices,spiralSource};
    for(const value of [edited,{...tessPreset('primal-dual'),motherParams:edited}]){
      const restored=readTessParams(JSON.parse(JSON.stringify(value)));
      assert.deepEqual(restored,value);
      assert.deepEqual(readTessParams(restored),value);
    }
    assert.equal(readTessParams({...p,vertices}),null);
    assert.equal(readTessParams({...p,spiralSource}),null);
    assert.equal(readTessParams({...edited,faces:p.faces.slice().reverse()}),null);
    assert.equal(readTessParams({...edited,spiralSource:{...spiralSource,extra:1}}),null);
    for(const editedVertices of [undefined,null,[],[1],[last],[last,1],[1,1,last],[1,last+1],[-1,1,last],
      [1.1,last],['1',last],[0,1,last],true,'1']){
      assert.equal(readTessParams({...edited,spiralSource:{...spiralSource,editedVertices}}),null);
    }
    for(const x of [NaN,Infinity,10.001,-10.001]){
      const invalid=structuredClone(vertices);
      invalid[1][0]=x;
      assert.equal(readTessParams({...edited,vertices:invalid}),null);
    }
  }
});

test('螺旋来源随单份母网和嵌套母网完整恢复，普通母网仍受原限制',()=>{
  const p=sample(10);
  assert.ok(p.vertices.length>256);
  assert.ok(p.faces.length>256);
  for(const value of [p,{...p,customOutput:'twist'},...(['primal-dual','flagstone'] as const).map(family=>({...tessPreset(family),motherParams:p}))]){
    const checked=readTessParams(JSON.parse(JSON.stringify(value)));
    assert.deepEqual(checked,value);
    assert.deepEqual(readTessParams(checked),checked);
  }
  const {spiralSource,...ordinary}=p;
  assert.equal(readTessParams(ordinary),null);
  assert.equal(readTessParams({...p,faces:p.faces.slice(1)}),null);
  assert.equal(readTessParams({...p,vertices:p.vertices.slice(1)}),null);
  assert.equal(readTessParams({...tessPreset('flagstone'),motherParams:{...p,repeatX:2}}),null);
  assert.equal(readTessParams({...tessPreset('primal-dual'),motherParams:p,dualEdgeFlips:[[1,256]]}),null);
});

test('小母网同样校验螺旋参数、每个点和每个面，改动几何清除来源',()=>{
  const p=sample(1),s=p.spiralSource;
  assert.deepEqual(readTessParams(p),p);
  const {spiralSource,...legacy}=p;
  assert.deepEqual(readTessParams(legacy),legacy);
  assert.notEqual(tessConstructionKey(p),tessConstructionKey(legacy));
  assert.equal(readTessParams({...legacy,repeatX:3}),null);
  assert.equal(readTessParams({...legacy,faces:[...legacy.faces,...legacy.faces]}),null);
  assert.equal(readTessParams({...legacy,vertices:[...legacy.vertices,...legacy.vertices]}),null);
  const vertices=structuredClone(p.vertices),faces=structuredClone(p.faces);
  vertices.at(-1)![0]+=.001;
  faces.at(-1)!.reverse();
  for(const patch of [{vertices},{faces},{repeatX:2},{repeatY:undefined},{lattice:[[1,0],[0,1]]},
    {customOutput:'tile-twists'},{tileSpecs:[]},{pruneBoundary:[]},{family:'periodic'},
    ...[null,{},...[{turn:0},{turn:15},{turn:'7'},{turn:6},{arms:25},{layers:1.5},{layers:1e12},
      {shift:-1},{subdivide:1},{subdivide:false},{align:false}].map(change=>({...s,...change}))].map(spiralSource=>({spiralSource}))])
    assert.equal(readTessParams({...p,...patch}),null,JSON.stringify(patch));
  const changed=changeTessParams(p,{vertices});
  assert.ok(!('spiralSource' in changed));
  assert.ok(!('spiralSource' in changeTessParams(p,{repeatX:2})));
  assert.deepEqual(changeTessParams(p,{customOutput:'twist'}),{...p,customOutput:'twist'});
  assert.deepEqual(changeTessParams(p,{angle:35}),{...p,angle:35});
  assert.notEqual(tessConstructionKey(p),tessConstructionKey(changed));
});
