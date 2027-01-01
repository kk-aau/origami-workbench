import test from 'node:test';
import assert from 'node:assert/strict';
import type {CoLine,CoMesh,CoSeam,CoTree} from '../../src/app/corigami/protocol';
import {addPaperLine,changePaperLine,markedRegions,paperIndex,pickPaper,previewRegions,seamLine,seamMove,snapPaperPoint} from '../../src/app/corigami/paper';

test('9 格布局的分界沿屏幕 X 轴移动，保持原位置、相邻枝及整数限制',()=>{
  const seam:CoSeam={first:'s0_2',second:'s0_1',axis:'x',position:6,min:3,max:6,start:6,end:9};
  assert.deepEqual(seamLine(seam,9),{a:[6/9,6/9],b:[6/9,1],center:[6/9,7.5/9]});
  assert.deepEqual(seamMove(seam,-.6),{first:'s0_2',second:'s0_1',axis:'x',position:6,delta:-1});
  assert.deepEqual(seamLine(seam,9,-1).a,[5/9,6/9]);
  assert.equal(seamMove(seam,-10)?.delta,-3);
  for(const n of [0,-.4,5,NaN,Infinity])assert.equal(seamMove(seam,n),null);
  assert.equal(seam.position,6);
});

test('横向分界保持屏幕 Y 向下，向上与向下半格对称取整',()=>{
  const seam:CoSeam={first:'s0_1',second:'s0_2',axis:'y',position:3,min:2,max:5,start:0,end:6};
  assert.deepEqual(seamLine(seam,8,1),{a:[0,.5],b:[.75,.5],center:[.375,.5]});
  assert.equal(seamMove(seam,.5)?.delta,1);
  assert.equal(seamMove(seam,-.5)?.delta,-1);
  assert.equal(seamMove(seam,3)?.delta,2);
  assert.equal(seamMove(seam,-8)?.delta,-1);
});

const tree:CoTree={
  root:1,nextId:4,nodes:[1,2,3].map(id=>({id,name:'同名',x:id,y:0,z:0})),
  edges:[{n1:2,n2:1,length:1,width:1},{n1:3,n2:2,length:1,width:1}]
};
const mesh:CoMesh={
  xy:[[0,0],[1,0],[1,1],[0,1]], xyz:[[0,1,0],[1,1,0],[1,0,0],[0,0,0]],
  edges:[[0,1],[1,2],[2,3],[3,0],[0,2]],angles:[0,0,0,0,-180],assignments:['B','B','B','B','M'],
  faces:[[0,1,2],[0,2,3]],faceRegions:[1,0],grid:8,
  regions:[{kind:'flap',sticks:['s1_2'],rects:[]},{kind:'river',sticks:['s2_3'],rects:[]}]
};
const lines:CoLine[]=mesh.edges.map(([a,b],i)=>({a:mesh.xy[a],b:mesh.xy[b],angle:mesh.angles[i],border:i<4}));

test('试算重新划分面区后只按稳定枝键高亮，不复用面号和折线号',()=>{
  const frame=structuredClone(mesh);
  frame.regions.reverse();
  frame.regions.push({kind:'flap',sticks:['s2_3'],rects:[]});
  const source={face:0,region:1,edge:4};
  assert.deepEqual(previewRegions(mesh,frame,tree,source),new Set([0,2]));
  assert.deepEqual(previewRegions(mesh,frame,tree,{edge:4}),new Set());
  assert.deepEqual(previewRegions(mesh,frame,tree,{node:1}),new Set([1]));
  assert.deepEqual(previewRegions(mesh,frame,tree,source,
    {first:'s1_2',second:'s2_3',axis:'x',position:2,min:1,max:3,start:1,end:4}),new Set([0,1,2]));
  assert.deepEqual(markedRegions(mesh,tree,source),new Set([1]));
  frame.regions=[];
  assert.deepEqual(previewRegions(mesh,frame,tree,source),new Set());
});

test('布局按二维面索引关联有向枝，名称相同也可反查',()=>{
  const index=paperIndex(mesh,lines);
  assert.deepEqual(pickPaper(mesh,tree,lines,index,[.501,.5],.01,true),{face:0,region:1,stick:'s2_3'});
  assert.deepEqual(pickPaper(mesh,tree,lines,index,[.499,.5],.01,true),{face:1,region:0,stick:'s1_2'});
  assert.deepEqual(markedRegions(mesh,tree,{node:2}),new Set([0,1]));
  assert.deepEqual(markedRegions(mesh,tree,{stick:'s1_2'}),new Set([0]));
  assert.deepEqual(markedRegions(mesh,tree,{face:0}),new Set([1]));
  assert.deepEqual(pickPaper(mesh,tree,lines,index,[.5,-.05],.01,false),{});
  assert.deepEqual(pickPaper(mesh,{...tree,edges:[]},lines,index,[.2,.5],.01,false),{face:1,region:0});
});

test('选折线只反查真实相邻面，精确分界线上不猜区域',()=>{
  const index=paperIndex(mesh,lines);
  assert.deepEqual(index.incident[4],[0,1]);
  assert.deepEqual(pickPaper(mesh,tree,lines,index,[.5,.5],.01,false),{edge:4});
  assert.deepEqual(pickPaper(mesh,tree,lines,index,[.501,.5],.01,false),{edge:4,face:0,region:1,stick:'s2_3'});
  assert.deepEqual(pickPaper(mesh,tree,lines,index,[.501,.5],0,false),{face:0,region:1,stick:'s2_3'});
});

test('布局按格数取实际打包矩形，跨界的 CP 面仍按原区域号返回，留白不误选',()=>{
  const m=structuredClone(mesh);
  m.regions[0].rects=[[0,4,4,4],[4,0,4,3]];
  const index=paperIndex(m,lines);
  assert.deepEqual(pickPaper(m,tree,lines,index,[.8,.15],.01,true),{region:0,stick:'s1_2'});
  assert.deepEqual(pickPaper(m,tree,lines,index,[.8,.15],.01,false),{face:0,region:1,stick:'s2_3'});
  assert.deepEqual(pickPaper(m,tree,lines,index,[.7,.9],.01,true),{});
});

test('山谷、零度与未指派分离，边界、无效数和无变化值不写历史',()=>{
  const unknown={...mesh,angles:[0,0,0,0,0],assignments:[...mesh.assignments]};
  unknown.assignments[4]='U';
  assert.equal(paperIndex(unknown,changePaperLine(lines,4,0)).assignments[4],'U');
  for(const angle of [null,20,0,-180])assert.equal(changePaperLine(lines,0,angle),lines);
  for(const angle of [181,-181,Infinity,NaN,-180])assert.equal(changePaperLine(lines,4,angle),lines);
  for(const [angle,type] of [[32.452,'V'],[0,'F'],[-120,'M']] as const){
    const edited=changePaperLine(lines,4,angle);
    assert.equal(edited[4].angle,angle);
    assert.equal(edited[4].a,lines[4].a);
    assert.equal(paperIndex(mesh,edited).assignments[4],type);
  }
  assert.equal(lines[4].angle,-180);
});

test('手改拓扑未闭合时可继续选线，不复用过期面区和折痕索引',()=>{
  const removed=changePaperLine(lines,4,null);
  const draft=addPaperLine(removed,[.5,0],[.5,.8]);
  assert.ok(Array.isArray(draft));
  const index=paperIndex(mesh,draft);
  assert.equal(index.linked,false);
  assert.equal(index.assignments[4],'V');
  assert.deepEqual(pickPaper(mesh,tree,draft,index,[.5,.25],.01,false),{edge:4});
  assert.deepEqual(pickPaper(mesh,tree,draft,index,[.8,.25],.01,false),{});
  assert.equal(lines.length,5);
  assert.equal(removed.length,4);
});

test('新增线吸附顶点、格点与线投影，拒绝重叠、越界、零长和纸边',()=>{
  assert.equal(snapPaperPoint([.003,.003],lines,8,.01),lines[0].a);
  assert.deepEqual(snapPaperPoint([.249,.503],lines,8,.01),[.25,.5]);
  assert.deepEqual(snapPaperPoint([.319,.321],lines,8,.01),[.32,.32]);
  assert.deepEqual(snapPaperPoint([.319,.321],lines,8,0),[.319,.321]);
  assert.equal(snapPaperPoint([-.02,.4],lines,8,.01),null);
  assert.equal(typeof addPaperLine(lines,[.2,.2],[.7,.7]),'string');
  assert.equal(typeof addPaperLine(lines,[1,.3],[1,.8]),'string');
  assert.equal(typeof addPaperLine(lines,[.7,.3],[.7,.3]),'string');
  assert.equal(typeof addPaperLine(lines,[.2,.3],[1.1,.8]),'string');
  assert.ok(Array.isArray(addPaperLine(lines,[0,1],[1,0])));
});
