import test from 'node:test';
import assert from 'node:assert/strict';
import {readReliefGrid,reliefSample,reliefStats} from '../../src/app/reliefGrid';
import {newRelief,readReliefDesign,reliefDesignFile,reliefView} from '../../src/app/reliefDesign';
import {generateRelief,reliefPlan} from '../../src/app/reliefFold';
import {voxelSequence} from '../../src/app/voxelSequence';
import {importDocument} from '../../src/core/formats';
import {reliefFoldFile} from '../../src/app/reliefExport';
import {reconstruct} from '../../src/app/reliefVerification';

const stepped=[[0,0,1,1,0],[0,1,2,2,1],[0,1,2,2,1],[0,0,1,1,0]];
type Mesh=Pick<ReturnType<typeof generateRelief>['verified'],'unit'|'faces'|'vertices'>;
function roof(mesh:Mesh,h:number) {
  const {vertices,faces,unit}=mesh;
  const q=(a:number)=>Math.round(a/unit*1e8)/1e8;
  return faces.map(face=>face.map(i=>vertices[i].map(q))).filter(ps=>ps.every(p=>p[2]===h))
    .map(ps=>{
      const xs=ps.map(v=>v[0]),ys=ps.map(v=>v[1]);
      const area=Math.abs(ps.reduce((sum,[x,y],i)=>sum+x*ys[(i+1)%ps.length]-y*xs[(i+1)%ps.length],0))/2;
      return [Math.max(...xs)-Math.min(...xs),Math.max(...ys)-Math.min(...ys),area];
    }).filter(r=>r[2]>1e-8);
}
test('5×4 交互稿自动生成整块 2×2×1 屋顶，真实展开、第一批姿态和文件一致',()=>{
  const grid=readReliefGrid(stepped), input={...newRelief(),grid};
  const legacy=generateRelief({...input,forceTerrain:true});
  const actual=generateRelief(input);
  const area=(r:typeof actual)=>Math.round(r.doc.paper.width*r.doc.paper.height/r.verified.unit**2);
  assert.equal(area(legacy),208);
  assert.equal(legacy.creaseCount,580);
  assert.equal(roof(legacy.verified,2).length,2);
  assert.deepEqual(roof(actual.verified,2),[[2,2,4]]);
  assert.ok(area(actual)<=104);
  assert.equal(actual.batches.length,2);
  assert.equal(reliefPlan(input).batches,2);
  assert.deepEqual(actual.verified.heightMap,grid.cells);
  assert.equal(actual.batches.reduce((a,b)=>a+b,0),reliefStats(grid).count);
  assert.equal(actual.creaseCount<legacy.creaseCount,true);
  const first=voxelSequence(input,1);
  assert.ok(roof(first,1).some(([w,h,a])=>w===2&&h===2&&a===4));
  assert.deepEqual(actual.blocks.at(-1),[
    {width:2,depth:2,height:1,count:1},{width:1,depth:2,height:1,count:2},
  ]);
  assert.equal(actual.referenceArea,208);
  assert.equal(Math.round(actual.material),104);
  const saved=readReliefDesign(reliefDesignFile(input,reliefView())).design;
  assert.deepEqual(generateRelief(saved).doc,actual.doc);
  const restored=importDocument(reliefFoldFile(actual.doc,actual.verified.graph),'fold').doc;
  assert.equal(restored.segments.length,actual.doc.segments.length);
  assert.ok(reconstruct(restored).maxError<1e-7);
});

test('长方形屋顶的整块成形适用于旋转、不同尺寸、不同层高和纸宽',()=>{
 for(const [a,b] of [[1,2],[2,2],[2,3],[4,2],[5,4]]){
  let cells=Array.from({length:b+2},(_,y)=>Array.from({length:a+2},(_,x)=>Number(x>0&&x<=a)+Number(y>0&&y<=b)));
  for(let d=0;d<4;d++){
    const grid=readReliefGrid(cells);
    const actual=generateRelief({...newRelief(),grid,paperWidth:123.4});
    const [w,h]=d%2?[b,a]:[a,b];
    assert.deepEqual(roof(actual.verified,2),[[w,h,a*b]]);
    assert.deepEqual(actual.verified.heightMap,cells);
    cells=Array.from({length:grid.width},(_,x)=>cells.map(row=>row[x]).reverse());
  }
 }
 for(const h of [1,2,3,5]){
   const grid=readReliefGrid(Array.from({length:2},()=>[h,h]));
   const actual=generateRelief({...newRelief(),grid});
   assert.equal(actual.batches.length,h);
   assert.deepEqual(roof(actual.verified,h),[[2,2,4]]);
   assert.ok(actual.doc.paper.width/actual.verified.unit<=2+2*h+1e-8);
 }
});

test('手选路线和旧课件参考尺寸仍可用',()=>{
 const grid=reliefSample('car');
 const actual=generateRelief({...newRelief(),grid,strategy:'side'});
 assert.equal(Math.round(actual.doc.paper.width/actual.verified.unit),17);
 assert.equal(Math.round(actual.doc.paper.height/actual.verified.unit),17);
 assert.deepEqual(actual.batches,[18,18,13]);
 assert.equal(roof(actual.verified,3).length,3);
});

test('自动与共用侧面对比，内置小汽车上层 3×3 完整，等尺寸用纸不增加',()=>{
  const g=reliefSample('car');
  for(const cells of [g.cells,g.cells.map(row=>[...row].reverse()),Array.from({length:g.width},(_,x)=>g.cells.map(r=>r[x]))]){
    const input={...newRelief(),grid:readReliefGrid(cells)};
    const legacy=generateRelief({...input,strategy:'side'});
    const automatic=generateRelief(input);
    assert.deepEqual(roof(automatic.verified,3),[[3,3,9]]);
    assert.deepEqual(roof(voxelSequence(input,1),1).filter(r=>r[2]>1),[[3,3,9]]);
    assert.ok(automatic.material<=legacy.material);
    assert.ok(automatic.layers&&legacy.layers&&automatic.layers.peak<legacy.layers.peak);
    assert.equal(automatic.layers.roofPeak,1);
    assert.equal(automatic.layers.roofFaces,1);
    assert.ok('checkedFaces' in automatic.verified&&automatic.verified.checkedFaces===112);
    assert.equal(automatic.blocks.at(-1)?.length,2);
    assert.deepEqual(automatic.verified.heightMap,cells);
  }
});

test('离地小块自动折出纸墙，支撑和用户格各自核对，空格保留，不生成实心柱',()=>{
  for(const [w,h,x,y,z] of [[6,6,3,3,2],[6,2,1,1,3],[2,6,1,3,2],[3,3,0,2,1],[1,1,0,0,31]]){
    const cells=Array.from({length:h},()=>Array(w).fill(0));
    const gaps=cells.map(row=>row.slice());
    cells[y][x]=z+1;
    gaps[y][x]=2**z-1;
    const input={...newRelief(),grid:readReliefGrid(cells,gaps)};
    const actual=generateRelief(input);
    assert.equal(actual.method,'supported');
    assert.equal(actual.supports.length,1);
    assert.deepEqual(actual.batches,[0,1]);
    assert.deepEqual(actual.verified.heightMap,cells);
    assert.ok('checkedSupport' in actual.verified&&Number(actual.verified.checkedSupport)>=z);
    assert.equal(reliefStats(input.grid).count,1);
    // The normal of this extrusion is horizontal. Its two corner tucks
    // return against the top and bottom, each covering a quarter square.
    for(const level of [z,z+1]){
      const panels=roof(actual.verified,level);
      assert.deepEqual(panels.map(p=>p[2]).sort((a,b)=>a-b),[.25,.25,1]);
      assert.deepEqual(panels.find(p=>p[2]===1),[1,1,1]);
    }
    const below=actual.verified.vertices.filter(p=>p[2]/actual.verified.unit>1e-7&&p[2]/actual.verified.unit<z-1e-7);
    const coordinate=actual.supportAxis==='x'?0:1;
    assert.ok(below.every(p=>Math.abs(p[coordinate]/actual.verified.unit-actual.supports[0].i)<1e-7));
    const again=readReliefDesign(reliefDesignFile(input,reliefView())).design;
    assert.deepEqual(again.grid,input.grid);
    assert.deepEqual(generateRelief(again).doc,actual.doc);
    for(let i=0;i<=2;i++)assert.ok(voxelSequence(again,i).vertices.every(v=>v.every(Number.isFinite)));
  }
});
