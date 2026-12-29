import {test} from 'node:test';
import assert from 'node:assert/strict';
import {materialFaceContainsMark} from '../../src/core/materialRings';
import type {Point} from '../../src/core/types';
import {cubeStage} from '../../src/app/cubeExtrusion';
import {readReliefGrid,reliefSample,reliefStats,type ReliefGrid} from '../../src/app/reliefGrid';
import {reliefLayerStats} from '../../src/app/reliefLayerStats';
import {reconstruct} from '../../src/app/reliefVerification';
import {voxelFold} from '../../src/app/voxelFold';
import {voxelPlan} from '../../src/app/voxelPlan';
import {pleatTransfer} from '../../src/app/voxelPleatTransfer';
import {verifyVoxels} from '../../src/app/voxelVerification';

function plateau(width:number,depth:number,left:number,mirror=false){
  const rows=Array.from({length:depth+4},(_,y)=>Array.from({length:left+width+4},(_,x)=>{
    if(y>=2&&y<depth+2){
      if(x<left||x>=left+width+3)return 0;
      return x>left&&x<=left+width?3:2;
    }
    return (y===1||y===depth+2)&&(x===left+1||x===left+width+1)?1:0;
  }));
  return readReliefGrid(mirror?rows.map(row=>row.reverse()):rows);
}

function flatVertices({graph}:ReturnType<typeof reconstruct>){
  const cp=graph.vertices_coords;
  const incident=cp.map(()=>[] as {angle:number;direction:number}[]);
  graph.edges_vertices.forEach(([i,j],k)=>{
    for(const [a,b] of [[i,j],[j,i]])incident[a].push({angle:graph.edges_foldAngle[k],
      direction:Math.atan2(cp[b][1]-cp[a][1],cp[b][0]-cp[a][0])});
  });
  let count=0;
  for(const rays of incident)if(rays.every(r=>Math.abs(r.angle)===180)){
    assert.equal(Math.abs(rays.reduce((s,r)=>s+r.angle,0)),360);
    rays.sort((a,b)=>a.direction-b.direction);
    const n=rays.length,tau=2*Math.PI;
    const sectors=rays.map((r,i)=>(rays[(i+1)%n].direction-r.direction+tau)%tau);
    assert.ok(Math.abs(sectors.reduce((sum,a,i)=>sum+(i%2?-a:a),0))<1e-7);
    // A strictly smaller sector must close between unlike signed folds.
    // The count alone accepts invalid assignments on the diagonal junctions.
    sectors.forEach((a,i)=>{
      if(a+1e-7<Math.min(sectors[(i+1)%n],sectors[(i+n-1)%n]))
        assert.equal(rays[i].angle,-rays[(i+1)%n].angle);
    });
    count++;
  }
  return count;
}

function checkPlateau(grid:ReliefGrid){
  const {doc,unit,plan,tops}=voxelFold(grid,'block',237.25);
  const result=verifyVoxels(doc,grid,unit,plan.margin);
  const {vertices,faces,heightMap,graph,checkedFaces,maxError}=result;
  assert.deepEqual(heightMap,grid.cells);
  assert.ok(maxError<unit*1e-7);
  const roof=faces.filter(f=>f.every(i=>Math.abs(vertices[i][2]/unit-3)<1e-7));
  assert.equal(roof.length,1);
  const area=roof[0].reduce((sum,k,i,f)=>{
    const [x,y]=vertices[k],[a,b]=vertices[f[(i+1)%f.length]];
    return sum+x*b-y*a;
  },0);
  assert.ok(Math.abs(Math.abs(area)/(2*unit*unit)-grid.cells.flat().filter(h=>h===3).length)<1e-7);
  assert.deepEqual(reliefLayerStats(result,grid),{peak:11,roofPeak:1,roofFaces:1,
    roofArea:grid.cells.flat().filter(h=>h===3).length});
  for(const vertex of vertices){
    const [x,y,z]=vertex.map(n=>n/unit);
    assert.ok(x>=-1e-7&&x<=grid.width+1e-7&&y>=-1e-7&&y<=grid.height+1e-7&&z>=-1e-7);
    if(z<=1e-7)continue;
    const heights=[x-1e-7,x+1e-7].flatMap(a=>[y-1e-7,y+1e-7].map(b=>grid.cells[Math.floor(b)]?.[Math.floor(a)]??0));
    assert.ok(z<=Math.max(...heights)+1e-7);
  }
  // Recover marked material points on actual CP facets. The two band
  // drawings use different coordinates, including for the low side tabs.
  assert.equal(tops.length,reliefStats(grid).filled);
  const cp=graph.vertices_coords;
  for(const {x,y,z,points} of tops){
    const mark:Point=[points[0][0]+.37*unit,points[0][1]+.43*unit];
    const face=faces.find(f=>materialFaceContainsMark(cp,[f],mark));
    assert.ok(face);
    const target=[x+.37,y+.43,z!+1];
    for(const k of face){
      const oldDistance=Math.hypot(mark[0]-cp[k][0],mark[1]-cp[k][1])/unit;
      const newDistance=Math.hypot(...vertices[k].map((v,j)=>v/unit-target[j]));
      assert.ok(Math.abs(oldDistance-newDistance)<1e-7);
    }
  }
  for(let n=0;n<=3;n++){
    const partial=voxelFold(grid,'block',237.25,n);
    assert.deepEqual(partial.doc.paper,doc.paper);
    for(const {a,b} of partial.doc.segments)for(const [x,y] of [a,b]){
      assert.ok(x>=-1e-7&&x<=doc.paper.width+1e-7&&y>=-1e-7&&y<=doc.paper.height+1e-7);
    }
    const posture=reconstruct(partial.doc);
    assert.ok(posture.maxError<unit*1e-7);
    assert.equal(flatVertices(posture)>0,n>0);
    const o=posture.corner(0,0),u=posture.corner(doc.paper.width,0),v=posture.corner(0,doc.paper.height);
    const distance=(p:number[])=>Math.hypot(...p.map((a,i)=>a-o[i]))/unit;
    const base=plan.steps[3-n];
    assert.ok(Math.abs(distance(u)-(base?.width??plan.cols))<1e-7);
    assert.ok(Math.abs(distance(v)-(base?.height??plan.rows))<1e-7);
  }
  return {plan,checkedFaces};
}

test('三层矩形上的侧翼褶带移到顶面外，三批共用同一张纸，原共用侧面保留',()=>{
  const grid=reliefSample('car'),reference=voxelPlan(grid,'side');
  assert.deepEqual([reference.cols,reference.rows],[17,17]);
  const {plan,checkedFaces}=checkPlateau(grid);
  assert.equal(checkedFaces,112);
  assert.deepEqual([plan.cols,plan.rows],[16,18]);
  assert.ok(plan.cols*plan.rows<reference.cols*reference.rows);
});

test('改变顶面宽深、底板与左右朝向仍能转移，保留整片顶面及可定位的各格顶面',()=>{
  for(const grid of [plateau(2,5,1,true),plateau(4,6,2),plateau(5,5,1,true)]){
    const {plan}=checkPlateau(grid);
    assert.deepEqual([plan.cols,plan.rows],[grid.width+8,grid.height+11]);
    const turned=readReliefGrid(grid.cells[0].map((_,i)=>grid.cells.map(row=>row[i]).reverse()));
    const rotated=checkPlateau(turned);
    assert.deepEqual([rotated.plan.cols,rotated.plan.rows],[plan.rows,plan.cols]);
  }
});

test('缺少侧翼、跨度不匹配、增加用纸时不转移，分带缺少有效侧壁会拒绝',()=>{
  const grid=reliefSample('car');
  const rows=grid.cells.map(row=>row.slice());
  rows[1][2]=0;
  assert.equal(pleatTransfer(voxelPlan(readReliefGrid(rows),'side')),undefined);
  rows[1][3]=1;
  assert.equal(pleatTransfer(voxelPlan(readReliefGrid(rows),'side')),undefined);
  assert.equal(pleatTransfer(voxelPlan(plateau(5,2,2),'side')),undefined);
  const last=voxelPlan(grid,'side').steps[2];
  assert.throws(()=>cubeStage(last.width,last.height,last.rects,{starts:[],ends:[],active:last.rects}),/侧壁/);
});
