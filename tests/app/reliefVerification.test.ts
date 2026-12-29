import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cubeExtrusion,cubeTopFaces} from '../../src/app/cubeExtrusion';
import {orthogonalTerrain,terrainTopFaces} from '../../src/app/orthogonalTerrain';
import {verifyRelief} from '../../src/app/reliefVerification';

function grid(cells:number[][]){
  return {width:cells[0].length,height:cells.length,cells};
}

test('独立从最终 CP 还原各格高度、方向和毫米尺寸',()=>{
  for(const cells of [[[1,2,3]],[[3]],[[2,2],[2,2]],[[2,2,2],[2,0,2],[2,2,2]],[[0,1,3,0],[2,0,1,2],[3,1,0,0]]]){
    const g=grid(cells),paperWidth=237.25;
    const doc=orthogonalTerrain(g,paperWidth),tops=terrainTopFaces(g,paperWidth);
    const result=verifyRelief({...doc,metadata:undefined},g,tops);
    assert.deepEqual(result.heightMap,cells);
    assert.ok(result.maxError<1e-7);
    assert.ok(result.faces.length>0);
    assert.ok(Math.abs(Math.max(...result.vertices.map(p=>p[2]))-Math.max(...cells.flat())*result.unit)<1e-7);
  }
});

test('共享屋顶的折层与空格，遗漏凸起的参考也必须拒绝',()=>{
  const g=grid([[1,1,1],[1,0,1],[0,1,0]]);
  const doc=cubeExtrusion(g),tops=cubeTopFaces(g);
  assert.deepEqual(verifyRelief({...doc,metadata:undefined},g,tops).heightMap,g.cells);
  const altered=grid([[1,0,1],[1,0,1],[0,1,0]]);
  assert.throws(()=>verifyRelief(doc,altered,tops.filter(t=>t.x!==1||t.y!==0)),/高度/);
});

test('拒绝篡改折角、目标高度、顶面位置或覆盖范围',()=>{
  const g=grid([[1,2,3]]),doc=orthogonalTerrain(g),tops=terrainTopFaces(g);
  assert.throws(()=>verifyRelief(doc,grid([[1,1,1]]),tops),/高度/);
  assert.throws(()=>verifyRelief(doc,g,tops.slice(1)),/缺少/);
  const wrong=structuredClone(tops);
  wrong[0].points[2][1]+=.1;
  assert.throws(()=>verifyRelief(doc,g,wrong),/错位/);
  const edge=doc.segments.find(s=>s.angle===-90)!;
  edge.angle=-75;
  assert.throws(()=>verifyRelief(doc,g,tops),/闭合/);
});

test('三维 FOLD 与 CP 共用拓扑，阶梯四周及层间都有实墙',()=>{
  const g=grid([[1,2,3]]),{graph,vertices,faces,unit}=verifyRelief(orthogonalTerrain(g),g,terrainTopFaces(g));
  assert.equal(graph.faces_vertices,faces);
  assert.equal(graph.vertices_coords.length,vertices.length);
  graph.edges_vertices.forEach(([a,b])=>{
    const d3=Math.hypot(...vertices[a].map((v,i)=>v-vertices[b][i]));
    const d2=Math.hypot(...graph.vertices_coords[a].map((v,i)=>v-graph.vertices_coords[b][i]));
    assert.ok(Math.abs(d3-d2)<1e-7);
  });
  function covered(axis:number,at:number,t:number,z:number){
    return faces.some(face=>{
      if(!face.every(i=>Math.abs(vertices[i][axis]/unit-at)<1e-7))return false;
      let hit=false;
      face.forEach((a,k)=>{
        const b=face[(k+1)%face.length],p=vertices[a],q=vertices[b];
        if((p[2]>z*unit)===(q[2]>z*unit))return;
        const f=(z*unit-p[2])/(q[2]-p[2]);
        if(t*unit<(1-f)*p[1-axis]+f*q[1-axis])hit=!hit;
      });
      return hit;
    });
  }
  for(let x=0;x<3;x++)for(let z=0;z<=x;z++){
    assert.ok(covered(1,0,x+.29,z+.61));
    assert.ok(covered(1,1,x+.29,z+.61));
    if(z===x)assert.ok(covered(0,x,.29,z+.61));
    if(x===2)assert.ok(covered(0,3,.29,z+.61));
  }
});
