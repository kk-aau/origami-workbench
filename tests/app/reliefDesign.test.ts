import {test} from 'node:test';
import assert from 'node:assert/strict';
import {newRelief,readReliefDesign,reliefDesignFile,reliefView} from '../../src/app/reliefDesign';
import {emptyReliefGrid,readReliefGrid,reliefStats,resizeReliefGrid,setReliefHeight} from '../../src/app/reliefGrid';
import {generateRelief,reliefPlan} from '../../src/app/reliefFold';
import {generationFileTool} from '../../src/app/generationTools';

test('自动折法按同尺寸用纸比较，保留多高度正交地形的逐格还原',()=>{
  const design=newRelief(true);
  const set=(row:number[])=>({...design,grid:readReliefGrid([row])});
  for(const [row,expected] of [
    [[0,0,0],undefined], [[1,1,0],15], [[1,2,0],35],
    [[1,2,3],63], [[1,1,1],15], [[0,32,0],4355],
  ] as const){
    const input=set([...row]),result=generateRelief(input);
    assert.equal(reliefPlan(input).terrain,false);
    assert.equal(result.terrain,false);
    if(expected){
      assert.equal(result.method,'block');
      assert.equal(Math.round(result.material),expected);
    }
    if(Math.max(...row)>1){
      const terrain=generateRelief({...input,forceTerrain:true});
      assert.equal(terrain.terrain,true);
      assert.deepEqual(terrain.verified.heightMap[0],row);
      assert.ok(result.material<terrain.material);
    }
    assert.deepEqual(result.verified.heightMap[0],row);
    assert.equal(result.paths.at(-1)?.angle,0);
    assert.equal(result.doc.segments.length,result.verified.graph.edges_vertices.length);
    assert.equal(result.creaseCount,result.verified.graph.edges_foldAngle.filter(Boolean).length);
  }
  const alternating={...design,grid:readReliefGrid([[0,3],[3,0]])};
  assert.equal(reliefPlan(alternating).terrain,true);
  const automatic=generateRelief(alternating);
  assert.equal(automatic.terrain,true);
  assert.equal(Math.round(automatic.material),187);
  assert.deepEqual(automatic.verified.heightMap,alternating.grid.cells);
  const forced=generateRelief({...set([1,0,1]),forceTerrain:true});
  assert.equal(forced.terrain,true);
  assert.deepEqual(forced.verified.heightMap[0],[1,0,1]);
});

test('单层共用折褶在每个交点切开，送入编辑器与 FOLD 的几何和折角一致',()=>{
  const grid=readReliefGrid([[0,1,0],[1,1,1],[0,1,0]]);
  const {doc,verified}=generateRelief({...newRelief(),grid});
  assert.equal(doc.segments.length,verified.graph.edges_vertices.length);
  doc.segments.forEach(({a,b,angle,assignment},i)=>{
    const [u,v]=verified.graph.edges_vertices[i];
    assert.deepEqual([a,b],[verified.graph.vertices_coords[u],verified.graph.vertices_coords[v]]);
    assert.equal(angle,verified.graph.edges_foldAngle[i]);
    assert.equal(assignment,verified.graph.edges_assignment[i]);
  });
});

test('阶梯叠高、改纸宽、重开，层高和格点位置不变',()=>{
  const design={...newRelief(),color:'#334455',extended:true,forceTerrain:true};
  const grid=setReliefHeight(design.grid,3,1,4);
  assert.equal(design.grid.cells[1][3],3);
  assert.equal(grid.cells[1][3],4);
  assert.deepEqual(reliefStats(grid),{max:4,count:13,filled:6});
  const view={yaw:-135,pitch:-45},updated={...design,grid,paperWidth:420};
  const raw=reliefDesignFile(updated,view);
  assert.equal(generationFileTool(raw),'relief');
  const saved=readReliefDesign('\uFEFF'+raw);
  assert.deepEqual(saved,{view,design:updated});
  const a=generateRelief({...design,grid}),b=generateRelief(saved.design);
  assert.deepEqual(b.verified.heightMap,a.verified.heightMap);
  assert.ok(Math.abs(b.verified.unit/a.verified.unit-1.4)<1e-8);
  assert.deepEqual(b.verified.graph.edges_foldAngle,a.verified.graph.edges_foldAngle);
  assert.deepEqual(resizeReliefGrid(resizeReliefGrid(grid,7,5),5,4),grid);
});

test('不丢弃错误高度，不接收缺格、悬空体素、错误文件或非法参数',()=>{
  const template=JSON.parse(reliefDesignFile(newRelief(),reliefView()));
  for(const fields of [
    {cells:[]},{cells:[[]]},{cells:[[1],[1,2]]},{cells:[[0,1,-1]]},{cells:[[1.5]]},
    {cells:[[[1,0,1]]]},{cells:[[true]]},{cells:[['3']]},{cells:[[33]]},{cells:[Array(65).fill(2)]},
    {format:'origami-maze'},{version:2},{paperWidth:0},{color:'red'},{view:{yaw:0,pitch:92}},
    {extended:'false'},{forceTerrain:1},{tint:null},
  ])assert.throws(()=>readReliefDesign(JSON.stringify({...template,...fields})));
  assert.throws(()=>readReliefDesign('{"invalid":'));
  assert.throws(()=>emptyReliefGrid(-1,1));
  assert.throws(()=>setReliefHeight(emptyReliefGrid(),0,0,NaN));
});
