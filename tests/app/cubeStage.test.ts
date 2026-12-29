import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cubeStage} from '../../src/app/cubeExtrusion';
import {buildFold} from '../../src/core/geometry';
import {materialFaceContainsMark} from '../../src/core/materialRings';
import {applyRigidFoldTransform,solveRigidFoldGeometry} from '../../src/core/rigidFoldGeometry';

type Block=Parameters<typeof cubeStage>[2][number];
const block=(left:number,top:number,right=left+1,bottom=top+1)=>({left,right,top,bottom});

function verify(width:number,height:number,blocks:Block[]){
  const {doc,cols,rows,x,y}=cubeStage(width,height,blocks);
  assert.deepEqual(doc.paper,{width:cols,height:rows});
  assert.equal(doc.segments.filter(s=>s.assignment==='B').length,4);
  const graph=buildFold(doc).graph;
  function face(a:number,b:number){
    const f=graph.faces_vertices!.findIndex(ring=>materialFaceContainsMark(graph.vertices_coords,[ring],[a+.5,b+.5]));
    assert.ok(f>=0);
    return f;
  }
  const raised=(i:number,j:number)=>Number(blocks.some(b=>b.left<=i&&i<b.right&&b.top<=j&&j<b.bottom));
  const solved=solveRigidFoldGeometry(graph,{startingFace:face(x[0],y[0])});
  assert.equal(solved.status,'ready',solved.message+' '+JSON.stringify(blocks));
  assert.ok(solved.diagnostics.maximumClosureErrorMm<1e-8);
  const transforms=solved.faceTransforms;
  const offset=[x[0],y[0],-raised(0,0)];
  function square(a:number,b:number,target:(u:number,v:number)=>number[]){
    const transform=transforms[face(a,b)];
    for(const u of [0,1])for(const v of [0,1]){
      const p=applyRigidFoldTransform(transform,[a+u,b+v]);
      const q=target(u,v);
      assert.ok(q.every((n,k)=>Math.abs(n+offset[k]-p[k])<1e-8),JSON.stringify({blocks,a,b,p,q,offset}));
    }
  }
  for(let j=0;j<height;j++)for(let i=0;i<width;i++)
    square(x[i],y[j],(u,v)=>[i+u,j+v,raised(i,j)]);
  for(const {left:l,right:r,top:t,bottom:b} of blocks){
    for(let j=t;j<b;j++){
      square(x[l]-1,y[j],(u,v)=>[l,j+v,u]);
      square(x[r-1]+1,y[j],(u,v)=>[r,j+v,1-u]);
    }
    for(let i=l;i<r;i++){
      square(x[i],y[t]-1,(u,v)=>[i+u,t,v]);
      square(x[i],y[b-1]+1,(u,v)=>[i+u,b,1-v]);
    }
  }
}

test('unit extrusion keeps old squares and four walls rigid including free edges',()=>{
  verify(1,1,[]);
  verify(1,1,[block(0,0)]);
  verify(4,3,[block(0,0,4,3)]);
  verify(5,4,[block(0,0,2,4),block(2,1,4,3),block(4,2)]);
  verify(5,4,[block(0,0,5,1),block(0,1,4,2),block(0,2,3,3),block(0,3,2,4)]);
});
test('independent adjacent roofs share pleats without merging side faces',()=>{
  for(let mask=0;mask<64;mask++){
    const blocks=Array.from({length:6},(_,i)=>block(i%3,Math.floor(i/3))).filter((_,i)=>mask&(1<<i));
    verify(3,2,blocks);
  }
});
test('stage validates half-open rectangles and leaves the input untouched',()=>{
  const rects=[block(1,0),block(0,0)];
  const stage=cubeStage(2,1,rects);
  assert.equal(rects[0].left,1);
  assert.deepEqual(stage.x,[1,4]);
  assert.deepEqual(stage.y,[1]);
  assert.throws(()=>cubeStage(2,1,[block(0,0,2),block(1,0)]),/重叠/);
  assert.throws(()=>cubeStage(2,1,[block(-1,0)]),/底纸内/);
});

