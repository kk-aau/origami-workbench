import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {compute_json,initSync} from '../../src/wasm/design/zhezhi_design_wasm.js';
import {designBuildFeedback,parseBaseDesign,serializeBaseDesign,type TreeDesign} from '../../src/app/baseDesign';
import {blankCoDocument,toDesign} from '../../src/app/corigami/document';
import {inspirationExamples} from '../../src/app/corigami/inspirationIdeas';
import {currentShape,edgeKey,operationKey,sourceKey,type CoDocument,type CoMesh,type CoTree} from '../../src/app/corigami/protocol';
import {autoTreeMaker,checkLayout,treeMakerSeeds,type TreeMakerLayout,type TreeMakerSettings} from '../../src/app/corigami/treeMaker';

initSync({module:readFileSync(new URL('../../src/wasm/design/zhezhi_design_wasm_bg.wasm',import.meta.url))});
type Compute=Parameters<typeof autoTreeMaker>[3];
const wasm:Compute=async(request,signal)=>{
  signal.throwIfAborted();
  const {result,error}=JSON.parse(compute_json(JSON.stringify(request)));
  if(error)throw Error(error);
  assert.equal(result.kind,'tree');
  return result;
};

function sketch():CoTree{
  return {root:11,nextId:22,nodes:[
    {id:9,name:'左翼',x:-2,y:-2,z:0},{id:11,name:'根',x:0,y:0,z:1},
    {id:0,name:'右翼',x:2,y:-2,z:0},{id:17,name:'下',x:0,y:2,z:-1},
  ],edges:[
    {n1:11,n2:0,length:3,width:1},{n1:9,n2:11,length:3,width:2},{n1:11,n2:17,length:2,width:1},
  ]};
}

function sameTree(tree:CoTree,model:TreeDesign){
  assert.deepEqual(model.nodes.map(n=>[n.id,n.label]),tree.nodes.map((n,i)=>[i+1,n.name]));
  assert.deepEqual(model.edges.map(e=>[e.id,...e.nodes.map(n=>tree.nodes[n-1].id),e.length]),
    tree.edges.map((e,i)=>[i+1,e.n1,e.n2,e.length]));
  assert.ok(model.edges.every(e=>e.strain===0&&e.stiffness===1));
}

async function solve(tree:CoTree,name:string):Promise<TreeMakerLayout>{
  const before=structuredClone(tree);
  const controller=new AbortController();
  const actions:string[]=[];
  const layout=await autoTreeMaker(tree,name,287.5,(request,signal)=>{
    assert.equal(signal,controller.signal);
    actions.push(request.action);
    sameTree(before,request.project);
    return wasm(request,signal);
  },controller.signal,()=>{});
  assert.equal(actions[0],'optimize');
  assert.equal(actions.at(-1),'build');
  const {project,result,paperWidth}=layout;
  assert.deepEqual(tree,before);
  sameTree(before,project.model);
  assert.deepEqual(parseBaseDesign(serializeBaseDesign(project)),project);
  assert.equal(project.corigami,undefined);
  assert.equal(result.snapshot.summary.is_feasible,true);
  assert.equal(result.snapshot.cp_status_report.status,'has_full_cp');
  assert.ok(result.fold);
  assert.equal(paperWidth,287.5);
  const {doc,message}=designBuildFeedback(project,result,paperWidth);
  assert.ok(doc,message);
  assert.deepEqual(doc.paper,{width:paperWidth,height:paperWidth});
  for(const a of ['B','M','V'])assert.ok(doc.segments.some(s=>s.assignment===a),name+' 缺 '+a);
  return layout;
}

test('12 个内置骨架通过本地 TreeMaker WASM 优化、构造和 CP 交接',async t=>{
  const examples=inspirationExamples();
  assert.equal(examples.length,12);
  for(const {tree,name} of examples)await t.test(name,async()=>{await solve(tree,name);});
});

test('自绘骨架的零号、跳号和反向枝可重编号，编辑副本不改变原稿的整形与三维姿态',async()=>{
  const tree=sketch();
  const base:CoMesh={
    grid:4,xy:[[0,0],[1,0],[1,1],[0,1]],xyz:[[0,1,0],[1,1,0],[1,0,0],[1,1,0]],
    edges:[[0,1],[1,2],[2,3],[3,0],[0,2]],assignments:['B','B','B','B','V'],
    angles:[0,0,0,0,180],faces:[[0,1,2],[0,2,3]],faceRegions:[0,0],
    regions:[{kind:'flap',sticks:tree.edges.map(edgeKey),rects:[[0,0,4,4]]}],
  };
  const shaped=structuredClone(base);
  shaped.angles[4]=90;
  shaped.xyz[3]=[.5,.5,-Math.SQRT1_2];
  const operations:CoDocument['operations']=[{id:'姿态',kind:'pose',target:'',at:0,angle:0,enabled:true}];
  const original:CoDocument={...blankCoDocument(),tree,operations,paperWidth:287.5,solution:{
    strategy:'pack',global:null,warnings:[],base,shaped,
    sourceKey:sourceKey(tree,'auto'),operationKey:operationKey(operations),
  }};
  const saved=serializeBaseDesign(toDesign(original,'自绘'));
  const layout=await solve(original.tree,'自绘');
  layout.project.model.nodes[0].label='改名';
  layout.project.model.edges[1].length=17;
  assert.equal(serializeBaseDesign(toDesign(original,'自绘')),saved);
  assert.equal(currentShape(original),shaped);
});

test('重合末端获得分开的初始位置，优化可完成且不移动原骨架',async()=>{
  const tree=sketch();
  for(const n of tree.nodes)n.x=n.y=n.z=0;
  const seed=treeMakerSeeds(tree,'重合')(0);
  const tips=seed.model.nodes.filter((_,i)=>tree.nodes[i].id!==tree.root);
  assert.equal(new Set(tips.map(n=>JSON.stringify(n.loc))).size,3);
  await solve(tree,'重合');
  assert.ok(tree.nodes.every(n=>n.x===0&&n.y===0&&n.z===0));
});

test('三个正交投影使用对应坐标，旋转角与重试角相加，单位纸张纵轴向上',()=>{
  const tree=sketch();
  tree.nodes[2].z=1;
  for(const [projection,x,y] of [['XY',.1,.9],['XZ',.1,.5],['ZY',.5,.9]] as const){
    const {model}=treeMakerSeeds(tree,'投影',{projection,angle:0,rotate:true})(0);
    sameTree(tree,model);
    const point=model.nodes[0].loc;
    assert.ok(Math.abs(point.x-x)<1e-12&&Math.abs(point.y-y)<1e-12);
  }
  const rotated=treeMakerSeeds(tree,'旋转',{projection:'XY',angle:75,rotate:true})(15);
  const {x,y}=rotated.model.nodes[0].loc;
  assert.ok(Math.abs(x-.9)<1e-12&&Math.abs(y-.9)<1e-12);
});

test('指定投影与角度直接进入 WASM，关闭旋转时不另选方向替代失败的构造',async()=>{
  const tree=sketch();
  for(const projection of ['auto','XY','XZ','ZY'] as const){
    const settings={projection,angle:15,rotate:false};
    const seed=treeMakerSeeds(tree,'指定方向',settings)(0);
    const calls:string[]=[];
    const layout=await autoTreeMaker(tree,'指定方向',315,async(request,signal)=>{
      calls.push(request.action);
      if(request.action==='optimize')assert.deepEqual(request.project,seed.model);
      return wasm(request,signal);
    },new AbortController().signal,()=>{},settings);
    assert.deepEqual(calls,['optimize','build']);
    sameTree(tree,layout.project.model);
    assert.equal(layout.result.snapshot.cp_status_report.status,'has_full_cp');
  }
  const actions:string[]=[];
  await assert.rejects(autoTreeMaker(tree,'固定方向',315,async(request,signal)=>{
    actions.push(request.action);
    const reply=await wasm(request,signal);
    if(request.action==='build'&&reply.kind==='tree'){
      reply.snapshot.cp_status_report.status='polys_multiple_ibps';
      reply.fold=null;
    }
    return reply;
  },new AbortController().signal,()=>{},{projection:'XY',angle:15,rotate:false}),/完整|多边形/);
  assert.deepEqual(actions,['optimize','build']);
});

test('非法投影、起始角、旋转开关与无效纸宽均在计算前拒绝',async()=>{
  const tree=sketch(),settings={projection:'XY',angle:0,rotate:true} as const;
  for(const override of [{projection:'YX'},{angle:NaN},{angle:181},{angle:-181},{rotate:1}]){
    assert.throws(()=>treeMakerSeeds(tree,'设置',{...settings,...override} as TreeMakerSettings)(0));
  }
  for(const width of [NaN,Infinity,0,-1]){
    let calls=0;
    await assert.rejects(autoTreeMaker(tree,'纸宽',width,async()=>{calls++;throw Error('不应调用');},
      new AbortController().signal,()=>{}));
    assert.equal(calls,0);
  }
});

test('缺端点、重复编号、无效坐标、零长枝、断树和环均在调用求解器前拒绝',async()=>{
  const invalid:((tree:CoTree)=>void)[]=[
    t=>{t.edges[0].n1=99;},t=>{t.nodes[1].id=9;},t=>{t.nodes[1].z=NaN;},
    t=>{t.edges[1].length=0;},t=>{t.nodes.push({...t.nodes[1],id:12});},
    t=>{t.edges.push({...t.edges[1],n2:17});},t=>{t.edges.pop();t.nodes.pop();},
    // A disconnected triangle preserves both the tip count and |E| = |V| - 1.
    t=>{
      for(const id of [18,19,20]){
        t.nodes.push({...t.nodes[1],id});
        t.edges.push({...t.edges[0],n1:id,n2:id===20?18:id+1});
      }
    },
  ];
  for(const breakTree of invalid){
    const tree=sketch();
    breakTree(tree);
    let calls=0;
    await assert.rejects(autoTreeMaker(tree,'损坏',300,async()=>{calls++;throw Error('不应调用');},
      new AbortController().signal,()=>{}));
    assert.equal(calls,0);
  }
});

test('取消前不启动，优化或构造的真实回包迟到时不能提交，也不继续尝试',async()=>{
  for(const phase of ['before','optimize','build']){
    const tree=sketch(),before=structuredClone(tree);
    const controller=new AbortController(),actions:string[]=[];
    if(phase==='before')controller.abort();
    await assert.rejects(autoTreeMaker(tree,'取消',300,async(request,signal)=>{
      actions.push(request.action);
      const reply=await wasm(request,signal);
      if(phase===request.action)controller.abort();
      return reply;
    },controller.signal,()=>{}),{name:'AbortError'});
    assert.deepEqual(actions,phase==='before'?[]:phase==='optimize'?['optimize']:['optimize','build']);
    assert.deepEqual(tree,before);
  }
});

test('线程异常原样传出，不能以重试或半成品掩盖',async()=>{
  for(const phase of ['optimize','build']){
    const failure=Error('引擎意外退出'),tree=sketch(),before=structuredClone(tree);
    let failures=0;
    await assert.rejects(autoTreeMaker(tree,'失败',300,async(request,signal)=>{
      if(request.action===phase){failures++;throw failure;}
      return wasm(request,signal);
    },new AbortController().signal,()=>{}),e=>e===failure);
    assert.equal(failures,1);
    assert.deepEqual(tree,before);
  }
});

// 两例首个角度分别触发 ALM 未收敛和多边形内缩失败，后续角度可生成完整 CP。
for(const [name,projection,angle] of [['双分叉','ZY',0],['跳蛙','XZ',3.75]] as const){
  test(name+' '+projection+' 从 '+angle+'° 开始时，局部求解失败仍可换角度完成构造',async()=>{
    const {tree}=inspirationExamples().find(example=>example.name===name)!;
    const before=structuredClone(tree);
    const layout=await autoTreeMaker(tree,name,288,wasm,new AbortController().signal,()=>{},
      {projection,angle,rotate:true});
    assert.deepEqual(tree,before);
    sameTree(before,layout.project.model);
    assert.equal(layout.result.snapshot.summary.is_feasible,true);
    assert.equal(layout.result.snapshot.cp_status_report.status,'has_full_cp');
    assert.ok(designBuildFeedback(layout.project,layout.result,layout.paperWidth).doc);
  });
}

test('拒绝不可行、缺失或未完成的 CP、只有纸边的结果，以及篡改枝长、连接或名称的回包',async()=>{
  const layout=await solve(sketch(),'回包');
  const corrupt:((r:TreeMakerLayout['result'])=>void)[]=[
    r=>{r.snapshot.summary.is_feasible=false;},
    r=>{Object.assign(r.snapshot.summary,{is_feasible:'false'});},
    r=>{r.fold=null;},r=>{r.snapshot.cp_status_report.status='polys_not_filled';},
    r=>{r.fold!.edges_assignment=(r.fold!.edges_vertices as unknown[]).map(()=>'B');},
    r=>{r.project.edges[0].length++;},r=>{r.project.edges[0].nodes.reverse();},
    r=>{r.project.nodes[0].label='另一骨架';},
  ];
  for(const corruptReply of corrupt){
    const result=structuredClone(layout.result);
    corruptReply(result);
    assert.throws(()=>checkLayout(layout,result));
  }
});

test('即使状态仍为完整，也要拒绝损坏的 TreeMaker FOLD',async t=>{
  const layout=await solve(sketch(),'损坏回包');
  type Fold={
    vertices_coords:number[][];edges_vertices:number[][];edges_assignment:string[];
    edges_foldAngle:(number|null)[];edges_faces:number[][];faces_edges:number[][];faces_vertices:number[][];
  };
  const cases:[string,(f:Fold)=>void][]=[
    ['赋型为空',f=>{f.edges_assignment=[];}],
    ['缺最后一条赋型',f=>{f.edges_assignment.pop();}],
    ['只有纸边与平线',f=>{f.edges_assignment=f.edges_assignment.map(a=>a==='B'?'B':'F');}],
    ['只有纸边与未赋型线',f=>{f.edges_assignment=f.edges_assignment.map(a=>a==='B'?'B':'U');}],
    ['没有纸边',f=>{f.edges_assignment=f.edges_assignment.map(a=>a==='B'?'V':a);}],
    ['只截掉最后一条边',f=>{f.edges_vertices.pop();}],
    ['边及其平行属性同步截掉一条，面仍引用该边',f=>{
      f.edges_vertices.pop();f.edges_assignment.pop();f.edges_foldAngle.pop();f.edges_faces.pop();
    }],
    ['边引用越界顶点',f=>{f.edges_vertices[0][0]=f.vertices_coords.length;}],
    ['边引用负编号',f=>{f.edges_vertices[0][1]=-1;}],
    ['两个端点相同',f=>{f.edges_vertices[0][1]=f.edges_vertices[0][0];}],
    ['不同编号的端点坐标重合',f=>{const [a,b]=f.edges_vertices[0];f.vertices_coords[b]=[...f.vertices_coords[a]];}],
    ['全部坐标坍缩',f=>{f.vertices_coords=f.vertices_coords.map(()=>[.5,.5]);}],
    ['多余未使用顶点',f=>{f.vertices_coords.push([.5,.5]);}],
    ['面引用越界边',f=>{f.faces_edges[0][0]=f.edges_vertices.length;}],
    ['面引用越界顶点',f=>{f.faces_vertices[0][0]=f.vertices_coords.length;}],
    ['边引用越界面',f=>{f.edges_faces[0][0]=f.faces_vertices.length;}],
    ['顶点坐标不是有限数',f=>{f.vertices_coords[0][1]=NaN;}],
    ['顶点坐标缺少一维',f=>{f.vertices_coords[0].pop();}],
    ['顶点坐标超过纸幅',f=>{f.vertices_coords[0][0]=2;}],
  ];
  for(const [name,damage] of cases)await t.test(name,()=>{
    const result=structuredClone(layout.result);
    damage(result.fold as Fold);
    assert.throws(()=>checkLayout(layout,result));
  });
});

test('所有角度都只返回部分构造时，不能发布最后一次优化结果',async()=>{
  let attempts=0;
  await assert.rejects(autoTreeMaker(sketch(),'部分结果',300,async(request,signal)=>{
    const reply=await wasm(request,signal);
    if(request.action==='build'&&reply.kind==='tree'){
      attempts++;
      reply.snapshot.cp_status_report.status='polys_not_filled';
      reply.fold=null;
    }
    return reply;
  },new AbortController().signal,()=>{}),/完整|填充/);
  assert.ok(attempts>1);
});
