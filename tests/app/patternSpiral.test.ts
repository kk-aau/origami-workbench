import assert from 'node:assert/strict';
import test from 'node:test';
import {spiralMesh} from '../../src/app/pattern/spiral';
import type {Mesh,SpiralSpec,XY} from '../../src/app/pattern/model';

const spec:SpiralSpec={arms:6,shift:0,layers:3,turn:30,subdivide:false,align:false};
const run=(changes:Partial<SpiralSpec>={})=>spiralMesh({...spec,...changes},Number);
const dist=([x,y]:XY,[s,t]:XY)=>Math.hypot(x-s,y-t);
function near(value:number,target:number){assert.ok(Math.abs(value-target)<1e-10,`${value} ≠ ${target}`);}

function checkDisk(mesh:Mesh,m:number,k:number,layers:number,split=false){
  const {vertices,faces,faceIds,sourceIds}=mesh;
  assert.equal(vertices.length,m*(layers+k+1));
  assert.equal(faces.length,m*((split?2:1)*layers+1)+1);
  assert.equal(new Set(faceIds).size,faces.length);
  assert.equal(sourceIds.length,faces.length);
  const edges=new Map<string,number[]>();
  for(const face of faces){
    let area=0;
    for(const [i,a] of face.entries()){
      const b=face[(i+1)%face.length];
      const [x,y]=vertices[a],[u,v]=vertices[b];
      area+=x*v-y*u;
      const key=[Math.min(a,b),Math.max(a,b)].join('/');
      edges.set(key,[...edges.get(key)??[],Math.sign(b-a)]);
    }
    assert.ok(area>0);
    if(face.length===4&&sourceIds[faces.indexOf(face)]==='spiral-cell'){
      // Ptolemy checks cyclicity without reusing the production center solver.
      const [a,b,c,d]=face.map(i=>vertices[i]);
      near(dist(a,c)*dist(b,d),dist(a,b)*dist(c,d)+dist(b,c)*dist(d,a));
    }
  }
  assert.equal(vertices.length-edges.size+faces.length,1);
  assert.equal([...edges.values()].filter(owners=>owners.length===1).length,m*(k+1));
  for(const owners of edges.values())if(owners.length>1)assert.deepEqual(owners.sort(),[-1,1]);
  assert.equal(sourceIds.filter(id=>id==='spiral-cap').length,m);
  assert.ok(faces.slice(-m-1,-1).every(f=>f.length===k+2));
  assert.equal(faces.at(-1)?.length,m);
}

test('逆求相邻三臂 A1′、A2、An2 共线，转角由结构决定',()=>{
  for(const [arms,expected] of [[8,Math.atan(1-1/Math.sqrt(2))*180/Math.PI],[6,30],[4,Math.atan(2)*180/Math.PI]]){
    const {mesh,turn,residual,ratio}=run({arms,align:true,turn:'unused'});
    near(turn,expected);
    assert.ok(residual<1e-11);
    const [a,b,c]=[0,arms+1,arms+2].map(i=>mesh.vertices[i]);
    near(dist(a,b)+dist(b,c),dist(a,c));
    if(arms===8)near(ratio,0.6785983445458466);
    checkDisk(mesh,arms,1,3);
  }
});

test('零错层反求在全部允许臂数上满足相邻三臂中点关系，包括跨臂号零点和最内圈',()=>{
  for(let arms=3;arms<=24;arms++){
    const layers=3;
    const {mesh,turn,ratio,residual}=run({arms,layers,align:true});
    assert.ok(turn>0&&turn<360/arms&&residual<1e-11);
    const phi=2*Math.PI/arms;
    near(ratio,1/Math.hypot(2-Math.cos(phi),Math.sin(phi)));
    const point=(a:number,j:number)=>mesh.vertices[j*arms+(a+arms)%arms];
    for(let j=0;j<=layers;j++)for(let a=0;a<arms;a++){
      const prev=point(a-1,j),middle=point(a,j+1),next=point(a+1,j+1);
      for(const axis of [0,1])near(prev[axis]+next[axis],2*middle[axis]);
      near(dist(prev,middle)/dist(middle,next),1);
    }
  }
});

test('正错层的相邻三臂不存在主分支共线解，不应退回手填步进角',()=>{
  for(let arms=3;arms<=24;arms++){
    for(let k=2;k<=22;k++)
      assert.throws(()=>run({arms,layers:1,shift:k-1,align:true,turn:180/(arms*k)}),/无共线解/);
  }
});

test('八臂正错层可手填主支步进角，共圆缩放仍成立，三点有向面积严格非零',()=>{
  for(let shift=1;shift<=9;shift++){
    const k=shift+1,layers=10-shift,limit=45/k;
    for(const fraction of [.01,.5,.99]){
      const turn=limit*fraction;
      const {ratio:s,mesh,residual}=run({arms:8,shift,layers,turn});
      const t=turn*Math.PI/180,p=Math.PI/4;
      assert.ok(s>0&&s<1&&residual<1e-11);
      near(Math.sin((Math.PI-p+shift*t)/2)*(1+s**(k+1)),
        Math.sin((Math.PI+p-(shift+2)*t)/2)*(s+s**k));
      const [a,b,c]=[0,9,k*8+2].map(i=>mesh.vertices[i]);
      assert.ok((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])<0);
      checkDisk(mesh,8,k,layers);
    }
    assert.throws(()=>run({arms:8,shift,layers,turn:limit}),/步进角/);
    checkDisk(run({arms:8,shift,layers:layers+1,turn:limit/2}).mesh,8,k,layers+1);
  }
});

test('直接给定角度和共边错层，层号不跨界、臂号闭环',()=>{
  const b=run();
  near(b.ratio,1/Math.sqrt(3));
  assert.deepEqual(b.mesh.faces[0],[0,6,13,7]);
  assert.deepEqual(b.mesh.faces[5],[5,11,12,6]);
  checkDisk(b.mesh,6,1,3);
  const c=run({shift:1,turn:24});
  near(c.ratio,0.8078525508655392);
  assert.deepEqual(c.mesh.faces[0],[0,6,19,13]);
  assert.deepEqual(c.mesh.faces[18],[31,18,24,30]);
  checkDisk(c.mesh,6,2,3);
});

test('隔臂对角线 BD 切分后外三角为等边、内三角顶角为 120°，独立补心不变',()=>{
  const {mesh}=run({subdivide:true});
  checkDisk(mesh,6,1,3,true);
  assert.deepEqual(mesh.sourceIds.slice(0,2),['spiral-outer','spiral-inner']);
  assert.deepEqual(mesh.faces.slice(-7),run().mesh.faces.slice(-7));
  const [a,b,d]=mesh.faces[0].map(i=>mesh.vertices[i]),c=mesh.vertices[mesh.faces[1][1]];
  near(dist(a,b),dist(b,d));near(dist(a,b),dist(a,d));
  near(dist(b,c),dist(c,d));near(dist(b,d),Math.sqrt(3)*dist(c,d));
  for(const [i,quad] of run().mesh.faces.slice(0,18).entries()){
    const [a,b,c,d]=quad;
    assert.deepEqual(mesh.faces.slice(i*2,i*2+2),[[a,b,d],[b,c,d]]);
    const [A,B,C,D]=quad.map(v=>mesh.vertices[v]);
    near(dist(A,B)/dist(B,D),1);
    near(dist(A,D)/dist(B,D),1);
    near(dist(C,B)/dist(C,D),1);
    near(dist(B,D)/dist(C,D),Math.sqrt(3));
  }
});

test('参数表达式和非样例输入同样满足缩放关系、共圆和网格检查',()=>{
  const values:Record<string,number>={arms:7,n:2,count:2,angle:13};
  const result=spiralMesh({...spec,arms:'arms',shift:'n',layers:'count',turn:'angle'},x=>values[x]);
  checkDisk(result.mesh,7,3,2);
  const s=result.ratio,t=13*Math.PI/180,p=Math.PI*2/7;
  near(Math.cos((p-2*t)/2)*(1+s**4),Math.cos((p-4*t)/2)*(s+s**3));
  assert.deepEqual(result,run({arms:7,shift:2,layers:2,turn:13}));
  assert.notEqual(run({arms:7,shift:2,layers:2,turn:12}).ratio,s);
});

test('拒绝不合法、未确认或过于接近退化的输入，超限不截断',()=>{
  for(const args of [{arms:2},{shift:-1},{layers:0},{layers:1.1},{arms:Infinity},{shift:NaN},{turn:0},{turn:60},{turn:NaN},{turn:-1},{shift:1,turn:30},{turn:1e-14}])
    assert.throws(()=>run(args));
  assert.throws(()=>run({align:true,shift:1}),/共线/);
  assert.throws(()=>run({arms:25}),/24 边/);
  checkDisk(run({layers:15}).mesh,6,1,15);
  checkDisk(run({subdivide:true,layers:8}).mesh,6,1,8,true);
  assert.throws(()=>run({layers:Number.MAX_SAFE_INTEGER}),/计算引擎/);
  assert.throws(()=>run({layers:360,subdivide:true}),/6000/);
  assert.throws(()=>run({arms:3,turn:60,layers:20}),/过小|过近/);
});

test('八臂六层三角细分含 105 面，继续增大后完整保留超过 256 面的旋转拓扑',()=>{
  for(const [arms,layers] of [[8,6],[8,12],[12,11]]){
    const {mesh}=run({arms,layers,subdivide:true,align:true});
    checkDisk(mesh,arms,1,layers,true);
    assert.equal(mesh.faces.length,arms*(layers*2+1)+1);
    assert.equal(mesh.faceIds.at(-1),'spiral-center');
  }
});
