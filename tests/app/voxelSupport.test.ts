import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyReliefGrid,readReliefGrid,setVoxel,type ReliefGrid} from '../../src/app/reliefGrid';
import {voxelFold} from '../../src/app/voxelFold';
import {floatingRoots,supportBase,supportConflicts,supportStage} from '../../src/app/voxelSupport';
import {verifyVoxels} from '../../src/app/voxelVerification';

const margin={left:0,right:0,top:0,bottom:0};

function folded(grid:ReliefGrid){
  const {doc,unit,plan}=voxelFold(grid,'supported',237.25);
  const folded=verifyVoxels(doc,grid,unit,plan.margin);
  assert.deepEqual(folded.heightMap,grid.cells);
  assert.ok(folded.maxError<1e-7*unit);
  return {...folded,plan};
}

test('沿六个面判断连通，已有落地支柱的倒 U 无需额外纸墙',()=>{
  assert.deepEqual(floatingRoots(readReliefGrid([[3,3,3]],[[0,3,1]])),[]);
  const free=readReliefGrid([[3,3,3]],[[1,3,1]]);
  assert.equal(floatingRoots(free).length,1);
  assert.equal(folded(free).checkedFaces,25);
  const mixed=readReliefGrid([[0,2,0],[0,0,0],[1,1,0]],[[0,1,0],[0,0,0],[0,0,0]]);
  assert.deepEqual(floatingRoots(mixed),[{x:1,y:0,z:1,side:-1}]);
  assert.equal(folded(mixed).checkedFaces,21);
});

test('共用墙两面承载不同高度的独立方块，地面格与折线坐标按留边移动',()=>{
  const grid=readReliefGrid([[2,0],[0,3]],[[1,0],[0,3]]);
  const roots=floatingRoots(grid);
  assert.deepEqual(roots,[{x:0,y:0,z:1,side:-1},{x:1,y:1,z:2,side:1}]);
  const base=supportBase(grid,roots,{left:1,right:1,top:1,bottom:0});
  assert.deepEqual(base.steps,[{width:4,height:3,rects:[],cubes:[],supports:[{i:2,z:2}]}]);
  assert.deepEqual([base.width,base.height,base.xs,base.ys],[10,3,[1,8],[1,2]]);
  assert.deepEqual(base.anchors,[
    {x:0,y:0,z:1,i:3,j:1,u:3,v:2,n:-1,parentN:3},
    {x:1,y:1,z:2,i:5,j:2,u:-3,v:2,n:1,parentN:3},
  ]);
  const stage=supportStage(base.steps[0]);
  assert.deepEqual(stage.doc.segments.filter(e=>e.angle).map(e=>[e.a,e.b,e.angle]),[
    [[2,0],[2,3],90],[[5,0],[5,3],-180],[[8,0],[8,3],90],
  ]);
  assert.equal(folded(grid).checkedFaces,16);
  const stacked=folded(readReliefGrid([[4]],[[5]]));
  assert.deepEqual(stacked.plan.steps[0].supports,[{i:0,z:3}]);
  assert.equal(stacked.checkedFaces,13);
});

test('底板两侧的墙脚沿纸边自由结束，四个角和地面完整',()=>{
  const grid=emptyReliefGrid(3,2);
  const base=supportBase(grid,[{x:0,y:0,z:1,side:1},{x:2,y:1,z:2,side:-1}],margin);
  const {doc}=supportStage(base.steps[0]);
  assert.deepEqual(base.xs,[4,5,6]);
  assert.deepEqual(base.anchors.map(a=>a.i),[2,9]);
  assert.deepEqual(doc.segments.filter(e=>e.angle).map(e=>[e.a[0],e.angle]),[
    [2,-180],[4,90],[7,90],[10,-180],
  ]);
  assert.equal(verifyVoxels(doc,grid,1,margin).checkedFaces,6);
});

test('横向纸墙只插行，折角、地面和实际高度保留',()=>{
  const {doc,x,y,cols,rows}=supportStage({width:3,height:2,rects:[],cubes:[],
    supportAxis:'y',supports:[{i:1,z:2}]});
  assert.deepEqual([x,y,cols,rows],[[0,1,2],[0,7],3,8]);
  assert.deepEqual(doc.segments.filter(e=>e.angle).map(e=>[e.a,e.b,e.angle]),[
    [[0,1],[3,1],90],[[0,4],[3,4],-180],[[0,7],[3,7],90],
  ]);
  const {vertices}=verifyVoxels(doc,emptyReliefGrid(3,2),1,margin);
  assert.ok(vertices.some(([,b,c])=>Math.abs(b-1)<1e-7&&Math.abs(c-3)<1e-7));
});

test('四面围合时先留出墙两侧的承载面，避免隔墙凸出',()=>{
  const ring=readReliefGrid([[2,2,2],[2,3,2],[2,2,2]],[[0,0,0],[0,3,0],[0,0,0]]);
  const roots=floatingRoots(ring);
  assert.equal(supportConflicts(ring,roots),4);
  const {anchors}=supportBase(ring,roots,margin);
  assert.equal(anchors.length,5);
  for(const y of [0,2])for(const x of [0,1]){
    assert.ok(anchors.some(a=>a.x===x&&a.y===y&&a.z===1&&a.n===(x?1:-1)));
  }
  assert.equal(folded(ring).checkedFaces,47);
  const mixed=readReliefGrid([[0,3,0],[2,2,2],[3,3,0]],[[0,3,0],[1,0,1],[3,1,0]]);
  const picked=floatingRoots(mixed);
  assert.equal(supportConflicts(mixed,picked),1);
  const base=supportBase(mixed,picked,margin);
  assert.deepEqual(base.anchors.map(a=>[a.x,a.y,a.z,a.n]),[[1,0,2,-1],[1,1,1,-1],[2,1,1,1]]);
  assert.equal(folded(mixed).checkedFaces,43);
});

test('悬空单块下方只有底板和连接纸墙，全部折角片留在方块内',()=>{
  for(const z of [1,2])for(const [x,y] of [[0,0],[1,1]]){
    const {checkedFaces,faces,vertices,unit,plan}=folded(setVoxel(emptyReliefGrid(3,3),x,y,z,true));
    assert.equal(checkedFaces,15);
    const axis=plan.steps[0].supportAxis==='y'?1:0;
    const points=vertices.map(p=>p.map(n=>n/unit)),eps=1e-7;
    for(const face of faces){
      const onFloor=face.every(i=>Math.abs(points[i][2])<eps);
      const onWall=face.every(i=>Math.abs(points[i][axis]-[x,y][axis])<eps);
      const inCube=face.every(i=>[x,y,z].every((a,k)=>points[i][k]>=a-eps&&points[i][k]<=a+1+eps));
      assert.ok(onFloor||onWall||inCube);
    }
  }
});
