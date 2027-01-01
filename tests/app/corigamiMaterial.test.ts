import test from 'node:test';
import assert from 'node:assert/strict';
import {layoutArea,materialProfile,pathBudget} from '../../src/app/corigami/material';
import type {CoContour,CoMesh,CoTree} from '../../src/app/corigami/protocol';

test('按格量布局矩形的纸内并集，转弯与重叠不能重复计数',()=>{
  assert.equal(layoutArea([[0,6,16,2],[0,8,2,8]],16),48);
  assert.equal(layoutArea([[5,3,5,2],[5,5,2,5]],10),20);
  assert.equal(layoutArea([[-3,0,7,5],[2,1,3,6],[2,1,3,6]],5),24);
  assert.equal(layoutArea([[6,6,2,2]],4),0);
  // Compare arbitrary overlapping integer rectangles with exact cell membership.
  for(let i=1;i<65;i++){
    const rects:[number,number,number,number][]=Array.from({length:8},(_,k)=>[
      (k*k+i)%12-1,(k*5+2*i)%11-1,1+(i*k)%7,1+(k+i)%6]);
    let count=0;
    for(let x=0;x<9;x++)for(let y=0;y<9;y++){
      if(rects.some(([a,b,w,h])=>x>=a&&x<a+w&&y>=b&&y<b+h))count++;
    }
    assert.equal(layoutArea(rects,9),count);
  }
});

test('最长材料路径按树边加权，保留根叶与串接的二度节点',()=>{
  const t:CoTree={nodes:[0,1,2,3,4].map(id=>({id,x:id*1500,y:15,z:0,name:''})),root:0,nextId:5,
    edges:[[0,1,3],[1,2,1],[2,3,4],[1,4,1]].map(([n1,n2,length])=>({n1,n2,length,width:1}))};
  const p=pathBudget(t)!;
  assert.equal(p.tips,3);
  assert.equal(p.length,8);
  assert.deepEqual(p.path.sort(),['s0_1','s1_2','s2_3']);
  assert.equal(pathBudget({...t,edges:t.edges.slice(0,2)}),undefined);
  assert.equal(pathBudget({...t,edges:[...t.edges,{n1:3,n2:4,length:1,width:1}]}),undefined);
});

function foldedStrip():CoMesh{
  // Four accordion strips alternate between levels 1 and 0. Rotate the plane to
  // make the height direction (0, 3/5, 4/5), not the view or world Z axis.
  const mesh:CoMesh={grid:4,xy:[],xyz:[],edges:[],angles:[],assignments:[],faces:[],faceRegions:[],
    regions:[{kind:'flap',sticks:['s0_1'],rects:[[0,0,4,4]]}]};
  const heights=[1,0,1,0,1];
  const edge=(a:number,b:number,kind:'M'|'V'|'B')=>{
    mesh.edges.push([a,b]);mesh.assignments.push(kind);mesh.angles.push(kind==='B'?0:kind==='V'?180:-180);
  };
  heights.forEach((h,i)=>{
    for(const x of [0,1]){
      mesh.xy.push([x,i/4]);mesh.xyz.push([x+7,.6*h/4-4,.8*h/4+6]);
    }
    edge(2*i,2*i+1,i===0||i===4?'B':i===2?'V':'M');
    if(i){
      const at=2*i;
      edge(at-2,at,'B');edge(at-1,at+1,'B');
      mesh.faces.push([at-2,at-1,at+1,at]);mesh.faceRegions.push(0);
    }
  });
  return mesh;
}

test('从原始基形折角标记标定等高线，旋转、平移或改变正负方向不改变横跨',()=>{
  const mesh=foldedStrip();
  for(const sign of [1,-1]){
    const p=materialProfile(mesh,[[2,3,0],[5,4,sign],[6,7,0]])!;
    assert.equal(p.levels.get(0)?.length,2);
    assert.deepEqual(p.levels.get(sign),[4]);
    const range=p.ranges[0]!;
    assert.ok(Math.abs(range.max-range.min-1)<1e-12);
    assert.ok(Math.abs(sign===1?range.max-1:range.min+1)<1e-12);
  }
});

test('旧档或缺轴、重复、跨面、非平面、几何高程不一致均不标出已量到的横跨',()=>{
  const mesh=foldedStrip();
  const marks:CoContour[]=[[2,3,0],[4,5,1]];
  assert.equal(materialProfile(mesh),undefined);
  for(const bad of [[],[marks[0]],[marks[1]],[[2,3,0],[4,5,2]],[[2,3,0],[4,7,1]],
    [...marks,[5,4,1]],[...marks,[8,9,1]],[...marks,[6,7,Infinity]]] as CoContour[][]){
    assert.equal(materialProfile(mesh,bad),undefined);
  }
  mesh.xyz[0][2]+=.0001;
  assert.equal(materialProfile(mesh,marks),undefined);
});

