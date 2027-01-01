import test from 'node:test';
import assert from 'node:assert/strict';
import {newBaseDesign,parseBaseDesign,serializeBaseDesign,validateBaseDesign} from '../../src/app/baseDesign';
import {parseBaseDesignFile} from '../../src/app/baseDesignFile';
import {BaseDesignLibrary} from '../../src/app/baseDesignLibrary';
import {exportArtworkProject,prepareArtworkProject} from '../../src/app/artworkProject';
import {emptyFoldedModelCollection} from '../../src/app/foldedModelCollection';
import {blankDoc} from '../../src/app/state';
import {tessPreset} from '../../src/app/tessellation';
import {blankCoDocument,convertDesign,fromDesign,preserveNextId,toDesign} from '../../src/app/corigami/document';
import {addNode} from '../../src/app/corigami/tree';
import {meshLines} from '../../src/app/corigami/mesh';
import {validateDocHeader} from '../../src/core/projectValidation.mjs';
import {
  currentShape,currentSolution,operationKey,sourceKey,
  type CoDocument,type CoMesh,type CoOperation,type CoOptions,
} from '../../src/app/corigami/protocol';

function paper():CoMesh {
  return {
    xy:[[0,0],[1,0],[1,1],[0,1]],xyz:[[0,0,0],[1,0,0],[1,-1,0],[0,-1,0]],
    edges:[[0,1],[1,2],[2,3],[3,0]],angles:[0,0,0,0],assignments:['B','B','B','B'],
    faces:[[0,1,2,3]],faceRegions:[0],grid:1,
    regions:[{kind:'flap',sticks:['s2_9'],rects:[[0,0,1,1]]}],
  };
}

function solved():CoDocument {
  const tree={root:9,nextId:17,nodes:[{id:9,name:'根',x:5,y:6,z:-2},{id:2,name:'叶',x:1,y:3,z:7}],
    edges:[{n1:9,n2:2,length:2,width:1}]};
  const operations:CoOperation[]=[
    {id:'姿态',kind:'pose',target:'',at:0,angle:0,enabled:true},
    {id:'待用',kind:'bend',target:'s2_9',at:.5,angle:-35,enabled:false},
  ];
  return {...blankCoDocument(),tree,operations,solution:{
    strategy:'pack',global:null,warnings:['上游诊断'],base:paper(),shaped:paper(),
    sourceKey:sourceKey(tree,'auto'),operationKey:operationKey(operations),
    state:JSON.stringify({version:1,strategy:'pack',request:'auto',guided:false}),
  }};
}

function tuned():CoDocument {
  const doc=solved();
  doc.operations[1].enabled=true;
  doc.options={
    'task.extra_grid_size':1,'solver.max_steps':100,
    'shaping.max_number_of_cps':2,'shaping.fold_strategy_3d':'DEFAULT',
  };
  doc.solution!.sourceKey=sourceKey(doc.tree,doc.strategy,doc.options);
  doc.solution!.operationKey=operationKey(doc.operations,doc.options);
  return doc;
}

function movedLayout():CoDocument {
  const doc=solved();
  doc.tree=addNode(doc.tree,9,{x:6,y:3,z:0});
  doc.operations=[];
  const solution=doc.solution!;
  solution.sourceKey=sourceKey(doc.tree,doc.strategy);
  solution.operationKey=operationKey(doc.operations);
  const pair={first:'s9_17',second:'s2_9',axis:'x' as const};
  solution.base={
    xy:[[0,0],[.5,0],[1,0],[1,1],[.5,1],[0,1]],
    xyz:[[0,0,0],[.5,0,0],[1,0,0],[1,-1,0],[.5,-1,0],[0,-1,0]],
    edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,0],[1,4]],
    angles:[0,0,0,0,0,0,0],assignments:['B','B','B','B','B','B','F'],
    faces:[[0,1,4,5],[1,2,3,4]],faceRegions:[0,1],grid:8,
    regions:[
      {kind:'flap',sticks:[pair.first],rects:[[0,0,4,8]]},
      {kind:'flap',sticks:[pair.second],rects:[[4,0,4,8]]},
    ],
  };
  delete solution.shaped;
  solution.seams=[{...pair,position:4,start:0,end:8,min:2,max:6}];
  solution.moves=[{...pair,position:2,delta:3},{...pair,position:5,delta:-1}];
  return doc;
}

function reopen(doc:CoDocument) {
  const project=toDesign(doc,'例稿');
  const text=serializeBaseDesign(project);
  const restored=parseBaseDesignFile(text);
  assert.equal(restored.type,'design');
  const result=fromDesign(restored.project);
  assert.ok(result);
  assert.equal(serializeBaseDesign(toDesign(result,'例稿')),text);
  return result;
}

test('空白、单点和删除后空树保留已分配编号，旧树形和方格转换不改原稿',()=>{
  const blank=blankCoDocument();
  assert.deepEqual(reopen(blank),blank);
  blank.tree={nodes:[{id:4,name:'',x:0,y:0,z:0}],edges:[],root:4,nextId:5};
  assert.deepEqual(reopen(blank),blank);
  const emptied=blankCoDocument();emptied.tree.nextId=5;
  assert.deepEqual(reopen(emptied),emptied);
  for(const kind of ['tree','box'] as const){
    const original=newBaseDesign(kind);
    if(original.kind==='tree'){
      original.model.conditions=[{type:'edge_length_fixed',edge:1}];
      original.model.edges[0].length=2.75;
    }else original.model.design.layout.stretches.push({selected:true});
    const saved=serializeBaseDesign(original);
    assert.equal(fromDesign(original),null);
    const copy=convertDesign(original);
    assert.deepEqual(reopen(copy),copy);
    assert.equal(copy.tree.nodes[1].y,kind==='tree'?1-.15:20-4);
    assert.equal(copy.tree.edges[0].length,kind==='tree'?2.75:3);
    assert.equal(copy.tree.edges[0].width,1);
    copy.tree.nodes[0].x+=3;copy.tree.edges[0].length++;
    assert.equal(serializeBaseDesign(original),saved);
  }
});

test('单份树保留端点方向、Z、宽度、历史和求解，投影编辑不污染旧稿',()=>{
  const doc=solved(),project=toDesign(doc,'例稿');
  assert.equal(project.kind,'box');
  assert.deepEqual(project.model.design.tree.edges,[{n1:9,n2:2,length:2}]);
  assert.deepEqual(project.model.design.tree.nodes[0],{id:9,name:'根',x:5,y:6});
  assert.ok(project.corigami);
  assert.ok(!('tree' in project.corigami));
  assert.deepEqual(reopen(doc),doc);
  const saved=serializeBaseDesign(project);
  const next=fromDesign(project)!;
  next.tree.nodes[0].z++;next.operations[0].enabled=false;
  doc.tree.nodes[0].name='改名';doc.operations[0].at=.7;
  doc.solution!.base.angles[0]=10;
  assert.equal(serializeBaseDesign(project),saved);
});

test('旧骨架优先以分支最多的节点为根，保留原节点顺序、端点方向和现有立体根',()=>{
  const tree=newBaseDesign('tree'),box=newBaseDesign('box');
  assert.equal(tree.kind,'tree');
  assert.equal(box.kind,'box');
  tree.model.edges.forEach((e,i)=>{e.nodes=[i===0?1:i+2,2];});
  box.model.design.tree.nodes.reverse();
  const a=convertDesign(tree),b=convertDesign(box);
  assert.equal(a.tree.root,2);
  assert.equal(a.tree.nodes[0].id,1);
  assert.deepEqual(a.tree.edges.map(e=>[e.n1,e.n2]),tree.model.edges.map(e=>e.nodes));
  assert.equal(b.tree.root,0);
  assert.equal(b.tree.nodes[0].id,3);
  a.tree.root=1;
  assert.equal(convertDesign(toDesign(a,'自定义根')).tree.root,1);
  tree.model.nodes.length=2;tree.model.edges.length=1;
  assert.equal(convertDesign(tree).tree.root,1);
  tree.model.nodes=[];tree.model.edges=[];
  assert.equal(convertDesign(tree).tree.root,null);
});

test('同一文档撤销、重做、跨改名和分叉编辑不复用已分配编号，不修改历史对象',()=>{
  const older=toDesign(solved(),'原名'),step=fromDesign(older)!;
  step.tree=addNode(step.tree,9,{x:4,y:2,z:0});
  const newer=toDesign(step,'新名');
  const before=[serializeBaseDesign(older),serializeBaseDesign(newer)];
  const undo=preserveNextId(older,newer);
  assert.notEqual(undo,older);
  const restored=fromDesign(parseBaseDesign(serializeBaseDesign(undo)))!;
  assert.equal(restored.tree.nextId,18);
  assert.ok(currentShape(restored));
  assert.equal(addNode(restored.tree,9,{x:3,y:2,z:0}).nodes.at(-1)!.id,18);
  assert.equal(preserveNextId(newer,undo),newer);
  assert.equal(preserveNextId(newer,older),newer);
  assert.deepEqual([serializeBaseDesign(older),serializeBaseDesign(newer)],before);
  for(const kind of ['tree','box'] as const){
    const other=newBaseDesign(kind);
    assert.equal(preserveNextId(older,other),older);
    assert.equal(preserveNextId(other,newer),other);
  }
});

test('恢复参数兼容旧消息，仅允许显式启用 asymmetric，不接受假值、同名变体或附加字段',()=>{
  const doc=solved();
  const original={version:1,strategy:'pack',request:'auto',guided:false};
  for(const extra of [{},{asymmetric:true}]){
    doc.solution!.state=JSON.stringify({...original,...extra});
    assert.deepEqual(reopen(doc),doc);
  }
  for(const extra of [{asymmetric:false},{asymmetric:1},{asymmetric:'true'},{asymmetric:null},
    {Asymmetric:true},{asymmetric:true,payload:'unexpected'}]){
    doc.solution!.state=JSON.stringify({...original,...extra});
    assert.throws(()=>reopen(doc),/恢复参数/);
  }
  doc.solution!.strategy='stack';
  doc.solution!.state=JSON.stringify({...original,strategy:'stack',guided:true});
  assert.deepEqual(reopen(doc),doc);
  doc.solution!.state=JSON.stringify({...original,strategy:'stack',asymmetric:true});
  assert.throws(()=>reopen(doc),/恢复参数/);
});

test('稀疏高级参数独立投影，旧工程不补默认值，键顺序不改变有效性',()=>{
  const original=solved();
  assert.equal(Object.hasOwn(reopen(original),'options'),false);
  assert.equal(sourceKey(original.tree,original.strategy,{}),original.solution!.sourceKey);
  assert.equal(operationKey(original.operations,{}),original.solution!.operationKey);
  const overrides={'task.use_sweep':false,'task.extra_grid_size':0};
  assert.deepEqual(reopen({...blankCoDocument(),options:overrides}).options,overrides);
  const doc=tuned(),s=doc.solution!;
  assert.deepEqual(reopen(doc),doc);
  assert.deepEqual(JSON.parse(s.sourceKey).at(-1),[['solver.max_steps',100],['task.extra_grid_size',1]]);
  assert.deepEqual(JSON.parse(s.operationKey),{
    actions:[['pose','',0,0],['bend','s2_9',.5,-35]],
    shaping:[['shaping.fold_strategy_3d','DEFAULT'],['shaping.max_number_of_cps',2]],
  });
  const reversed=Object.fromEntries(Object.entries(doc.options!).reverse());
  assert.equal(sourceKey(doc.tree,doc.strategy,reversed),s.sourceKey);
  assert.equal(operationKey(doc.operations,reversed),s.operationKey);
  const project=toDesign(doc,'参数历史'),text=serializeBaseDesign(project);
  doc.options!['solver.max_steps']=200;
  const draft=fromDesign(project)!;
  draft.options!['shaping.max_number_of_cps']=3;
  assert.equal(serializeBaseDesign(project),text);
  assert.equal(currentShape(reopen(draft)),undefined);
  assert.ok(currentSolution(reopen(draft)));
  assert.equal(currentSolution(reopen(doc)),undefined);
  assert.equal(currentShape(reopen(doc)),undefined);
  assert.ok(currentShape(fromDesign(parseBaseDesign(text))!));
});

test('旧结果与高级设置可双向共存，关闭自动姿态后整形设置不干扰手动动作',()=>{
  const old=solved();
  old.options={'solver.max_steps':100};
  assert.equal(currentSolution(reopen(old)),undefined);
  old.options={'shaping.max_number_of_cps':2};
  assert.ok(currentSolution(reopen(old)));
  assert.equal(currentShape(reopen(old)),undefined);
  const doc=tuned(),s=doc.solution!;
  delete doc.options;
  assert.deepEqual(reopen(doc).solution,s);
  assert.equal(currentSolution(reopen(doc)),undefined);
  doc.options={'shaping.max_number_of_cps':2};
  doc.operations[0].enabled=false;
  s.sourceKey=sourceKey(doc.tree,doc.strategy);
  s.operationKey=operationKey(doc.operations,doc.options);
  assert.equal(s.operationKey,operationKey(doc.operations));
  delete doc.options;
  assert.ok(currentShape(reopen(doc)));
});

test('删枝后保留无效起始分支供用户修订，求解来源必须包含当时所选的真实分支',()=>{
  const doc=movedLayout();
  const options:CoOptions={'packing.start_stick_name':'s9_17'};
  doc.options=options;
  doc.solution!.sourceKey=sourceKey(doc.tree,doc.strategy,options);
  assert.ok(currentSolution(reopen(doc)));
  doc.tree.nodes.pop();doc.tree.edges.pop();
  const stale=reopen(doc);
  assert.equal(currentSolution(stale),undefined);
  assert.deepEqual(stale.options,options);
  assert.deepEqual(stale.solution?.moves,doc.solution!.moves);
  // Use the current graph for an otherwise valid solution so only the
  // stale start branch distinguishes this forged result from a valid one.
  const fake=solved();
  fake.options=options;
  fake.solution!.sourceKey=sourceKey(fake.tree,fake.strategy,options);
  assert.throws(()=>reopen(fake),/起始分支/);
  fake.strategy='stack';
  fake.solution!.strategy='stack';
  delete fake.solution!.state;
  fake.solution!.sourceKey=sourceKey(fake.tree,fake.strategy,options);
  assert.ok(currentSolution(reopen(fake)),'显式堆叠的求解不依赖紧凑布局起始枝');
});

test('手改稿引用整形结果时按姿态参数校验，直接手改基形只依赖布局与求解参数',()=>{
  const doc=tuned();
  doc.manual={source:'shaped',lines:meshLines(paper()),mesh:paper()};
  assert.deepEqual(reopen(doc),doc);
  doc.options!['shaping.max_number_of_cps']=3;
  assert.throws(()=>reopen(doc),/手改图/);
  doc.manual.source='base';
  assert.deepEqual(reopen(doc),doc);
  doc.options!['solver.max_steps']=200;
  assert.throws(()=>reopen(doc),/手改图/);
});

test('当前与旧来源都拒绝未知参数、越界、重复项、错误分组和伪造的姿态记录',()=>{
  const project=toDesign(tuned(),'参数');
  const ext=project.corigami!,solution=ext.solution!;
  const checkOptions=(options:unknown)=>validateBaseDesign({...project,corigami:{...ext,options}});
  for(const bad of [null,[],true,{'solver.max_steps':0},{'solver.max_steps':NaN},{'solver.unknown':1},
    {'task.extra_grid_size':-1},{'shaping.fold_strategy_3d':'default'},{'shaping.max_number_of_cps':0},
    {'solver.max_steps':{value:100}},JSON.parse('{"__proto__":1}'),{constructor:'x'}]){
    assert.throws(()=>checkOptions(bad));
  }
  let read=false;
  const accessor=Object.defineProperty({},'solver.max_steps',{enumerable:true,get(){read=true;return 50;}});
  assert.throws(()=>toDesign({...solved(),options:accessor},'参数'));
  assert.equal(read,false);
  const source:unknown[]=JSON.parse(solution.sourceKey);
  const prior=source.slice(0,5);
  const checkKey=(patch:Record<string,string>)=>validateBaseDesign({...project,
    corigami:{...ext,solution:{...solution,...patch}}});
  for(const bad of [[],null,{},[['solver.max_steps',0]],[['solver.unknown',1]],[['shaping.max_number_of_cps',2]],
    [['solver.max_steps',100],['solver.max_steps',100]],[['task.extra_grid_size',1],['solver.max_steps',100]],
    [['solver.max_steps',100,10]],[['__proto__',1]]]){
    assert.throws(()=>checkKey({sourceKey:JSON.stringify([...prior,bad])}));
  }
  const {actions,shaping}=JSON.parse(solution.operationKey);
  for(const bad of [{actions,shaping:[]},{actions,shaping:null},{actions,shaping:[['solver.max_steps',100]]},
    {actions,shaping:[['shaping.unknown',1]]},{actions,shaping:[['shaping.max_number_of_cps',0]]},
    {actions,shaping:[...shaping,...shaping]},{actions,shaping:[...shaping].reverse()},
    {actions:actions.slice(1),shaping},{actions:[...actions].reverse(),shaping},{actions,shaping,extra:true}]){
    assert.throws(()=>checkKey({operationKey:JSON.stringify(bad)}));
  }
  const imported={...solution,strategy:'import',state:undefined,global:null,sourceKey:JSON.stringify(prior),
    shaped:undefined,operationKey:'[]'};
  const checkImported=(patch:Record<string,unknown>)=>validateBaseDesign({...project,
    corigami:{...ext,operations:[],solution:{...imported,...patch}}});
  assert.doesNotThrow(()=>checkImported({}));
  for(const bad of [{shaped:paper()},{sourceKey:solution.sourceKey},{operationKey:solution.operationKey},
    {operationKey:JSON.stringify(actions.slice(0,1))},{global:true},{state:solution.state}]){
    assert.throws(()=>checkImported(bad));
  }
});

test('等高线保留原基形顶点编号和有符号格高，独立于整形网格与后续编辑',()=>{
  const doc=movedLayout(),solution=doc.solution!;
  assert.equal(Object.hasOwn(reopen(doc).solution!,'contours'),false);
  solution.shaped=paper();
  solution.contours=[[5,4,-1.125],[1,4,0],[0,1,2.375]];
  const copy=reopen(doc);
  assert.deepEqual(copy,doc);
  const project=toDesign(doc,'等高线'),saved=serializeBaseDesign(project);
  const draft=fromDesign(project)!;
  draft.solution!.contours![0][2]=-3.25;
  solution.contours[1][0]=3;
  assert.equal(serializeBaseDesign(project),saved);
  copy.tree.nodes[0].z++;
  const stale=reopen(copy);
  assert.equal(currentSolution(stale),undefined);
  assert.deepEqual(stale.solution?.contours,project.corigami!.solution!.contours);
});

test('拒绝空等高线、错误索引、非有限高度、仅整形稿才有的顶点和导入图附加的等高线',()=>{
  const source=toDesign(solved(),'基形');
  const ext=source.corigami!,solution=ext.solution!;
  const shaped=movedLayout().solution!.base;
  shaped.regions=[{kind:'flap',sticks:['s2_9'],rects:[[0,0,8,8]]}];
  shaped.faceRegions=[0,0];
  const validate=(contours:unknown)=>validateBaseDesign({...source,corigami:{...ext,
    solution:{...solution,shaped,contours}}});
  for(const bad of [null,{},[],[null],[[0,1]],[[0,1,2,3]],[[0,0,1]],[[0,4,1]],[[5,1,1]],
    [[-1,0,1]],[[0,1.5,1]],[[0,'1',1]],[[0,1,'1']],[[0,1,NaN]],[[0,1,Infinity]],[[0,1,0],[-1,2,1]]]){
    assert.throws(()=>validate(bad),/等高线/);
  }
  assert.doesNotThrow(()=>validate([[0,3,-Number.MAX_VALUE]]));
  const imported=blankCoDocument();
  imported.solution={strategy:'import',base:paper(),global:null,warnings:[],contours:[[0,1,0]],
    sourceKey:sourceKey(imported.tree,imported.strategy),operationKey:operationKey([])};
  assert.throws(()=>reopen(imported),/等高线/);
});

test('分界调整按步骤保留原网格位置，历史副本隔离，删除旧枝后按求解来源校验',()=>{
  const doc=movedLayout();
  assert.deepEqual(reopen(doc),doc);
  const project=toDesign(doc,'布局历史'),saved=serializeBaseDesign(project);
  const draft=fromDesign(project)!;
  draft.solution!.moves![0].position=3;
  draft.solution!.seams![0].min=1;
  doc.solution!.moves![1].delta=-2;
  doc.solution!.seams![0].max=7;
  assert.equal(serializeBaseDesign(project),saved);
  const changed=fromDesign(project)!;
  changed.tree.nodes.pop();changed.tree.edges.pop();
  const stale=reopen(changed);
  assert.equal(currentSolution(stale),undefined);
  assert.deepEqual(stale.solution?.moves,project.corigami!.solution!.moves);
  assert.deepEqual(stale.solution?.seams,project.corigami!.solution!.seams);
  delete stale.solution!.seams;
  assert.deepEqual(reopen(stale),stale);
  delete stale.solution!.state;
  assert.throws(()=>reopen(stale),/恢复参数/);
  stale.solution!.moves=[];
  assert.deepEqual(reopen(stale),stale);
});

test('分界和调整记录拒绝非法枝、越界、非整数、未知参数与导入态',()=>{
  const source=toDesign(movedLayout(),'布局');
  const s=source.corigami!.solution!;
  function validate(patch:Record<string,unknown>){
    return validateBaseDesign({...source,corigami:{...source.corigami,solution:{...s,...patch}}});
  }
  for(const type of ['moves','seams'] as const){
    const entry=s[type]![0];
    const invalid=[{first:entry.second},{first:'s9_16'},{second:'s9_2'},{axis:'z'},
      {position:0},{position:8},{position:1.5},{extra:false}];
    const badValues=type==='moves'?
      [{delta:0},{delta:.5},{delta:-2},{delta:6},{delta:Infinity},{start:0}]:
      [{start:-1},{start:1.5},{end:9},{end:0},{min:-1},{max:9},{min:5},{max:3},{min:4,max:4},{delta:1}];
    for(const change of [...invalid,...badValues]){
      assert.throws(()=>validate({[type]:[{...entry,...change}]}),Error,JSON.stringify(change));
    }
    for(const bad of [null,{},[null]])assert.throws(()=>validate({[type]:bad}));
    assert.throws(()=>validate({strategy:'import',state:undefined,seams:undefined,moves:undefined,[type]:[]}));
  }
  assert.doesNotThrow(()=>validate({seams:[{...s.seams![0],axis:'y',min:0,max:8}]}));
});

test('纸宽与折痕工程一致，三个阶段均拒绝毫米误差溢出，改纸宽后重查不可变网格',()=>{
  for(const width of [1_000_000,1_000_000.001,.01,0,-1,Infinity,NaN]){
    const doc=blankCoDocument();doc.paperWidth=width;
    const checkWidth=()=>validateDocHeader({paper:{width,height:width},name:'例稿',segments:[]});
    if(width>0&&width<=1_000_000){
      assert.doesNotThrow(checkWidth);
      assert.deepEqual(reopen(doc),doc);
    }else{
      assert.throws(checkWidth);
      assert.throws(()=>reopen(doc),/纸宽/);
    }
  }
  for(const stage of ['base','shaped','manual'] as const){
    const doc=solved();
    doc.manual={source:'base',mesh:paper(),lines:meshLines(paper())};
    const mesh=stage==='manual'?doc.manual.mesh!:doc.solution![stage]!;
    mesh.xyz[0][0]=1e305;
    doc.paperWidth=1;
    const project=toDesign(doc,'量纲检查');
    assert.doesNotThrow(()=>serializeBaseDesign(project));
    project.corigami!.paperWidth=1_000_000;
    assert.throws(()=>serializeBaseDesign(project),/边长误差/);
    assert.throws(()=>parseBaseDesign(JSON.stringify(project)),/边长误差/);
    project.corigami!.paperWidth=1;
    assert.doesNotThrow(()=>serializeBaseDesign(project));
  }
});

test('只有深冻结的网格可跨编辑复用，来源、档案副本和可变数据须重新校验',()=>{
  const project=toDesign(solved(),'例稿');
  const text=serializeBaseDesign(project);
  const draft=fromDesign(project)!;
  const mesh=draft.solution!.base;
  assert.equal(Object.isFrozen(mesh.regions[0].sticks),true);
  assert.equal(Object.isFrozen(mesh.xyz[0]),true);
  draft.tree.nodes[0].name='改名';
  const next=toDesign(draft,'例稿');
  assert.equal(next.corigami!.solution!.base,mesh);
  assert.ok(currentSolution(fromDesign(next)!));
  next.corigami!.solution!.sourceKey='[1,"auto",1,[[1,0,0,0],[2,1,1,0]],[[1,2,1,1]]]';
  assert.throws(()=>serializeBaseDesign(next),/分支/);
  for(const copy of [parseBaseDesign(text),structuredClone(project)]){
    assert.equal(serializeBaseDesign(copy),text);
    copy.corigami!.solution!.base.angles[0]=10;
    assert.throws(()=>serializeBaseDesign(copy),/折角/);
  }
  assert.equal(serializeBaseDesign(project),text);
});

test('过期结果可以保存但不可冒充当前姿态，失效枝键不绑定到新枝',()=>{
  const doc=solved();
  doc.operations[1].enabled=true;
  const edited=reopen(doc);
  assert.ok(currentSolution(edited));
  assert.equal(currentShape(edited),undefined);
  edited.tree.nodes[1].id=17;edited.tree.nextId=18;edited.tree.edges[0].n2=17;
  const replaced=reopen(edited);
  assert.equal(currentSolution(replaced),undefined);
  assert.ok(replaced.solution);
  assert.equal(replaced.operations[1].target,'s2_9');
  replaced.manual={source:'base',lines:[],issue:'草稿'};
  assert.throws(()=>serializeBaseDesign(toDesign(replaced,'过期手改')));
});

test('无骨架导入仅保留图面，手改重开校验来源、边界角及实际网格',()=>{
  const doc=blankCoDocument(),base=paper();
  doc.solution={sourceKey:sourceKey(doc.tree,doc.strategy),operationKey:operationKey([]),
    strategy:'import',global:null,warnings:[],base};
  const lines=base.edges.map(([i,j])=>({a:base.xy[i],b:base.xy[j],border:true,angle:0}));
  doc.manual={source:'base',lines,mesh:structuredClone(base)};
  assert.deepEqual(reopen(doc),doc);
  doc.manual.lines[0].angle=10;
  assert.throws(()=>serializeBaseDesign(toDesign(doc,'坏边界')));
  doc.manual.lines[0].angle=0;
  doc.manual.lines[0].b=[.5,0];
  assert.throws(()=>serializeBaseDesign(toDesign(doc,'线段与网格不一致')));
  doc.manual.lines[0].b=[1,0];
  doc.manual.issue='不闭合';
  assert.throws(()=>serializeBaseDesign(toDesign(doc,'失败的手改')));
  delete doc.manual.mesh;
  assert.deepEqual(reopen(doc),doc);
});

test('损坏的扩展、来源、操作、网格与恢复参数均在替换前拒绝',()=>{
  const source=toDesign(solved(),'例稿');
  assert.equal(source.kind,'box');
  assert.throws(()=>validateBaseDesign({...newBaseDesign('tree'),corigami:source.corigami}));
  for(const extra of [null,{version:2},{tree:{}},{nextId:9},{root:0},{paperWidth:Infinity},{strategy:'other'}]){
    assert.throws(()=>validateBaseDesign({...source,corigami:extra===null?null:{...source.corigami,...extra}}));
  }
  const cases:Array<(doc:CoDocument)=>void>=[
    d=>d.tree.nodes[0].z=NaN,d=>d.tree.edges[0].width=0,
    d=>d.operations[0].enabled=undefined!,d=>d.operations[1].id=d.operations[0].id,
    d=>d.operations[1].target='s9_2',d=>d.operations[1].target='s9_17',
    d=>d.operations[0].at=1.2,d=>d.operations[1].angle=Infinity,
    d=>d.solution!.state='opaque',d=>d.solution!.state='{"version":1,"strategy":"pack","request":"auto","guided":false,"payload":"other"}',
    d=>d.solution!.state='{"version":1,"strategy":"stack","request":"auto","guided":false}',
    d=>d.solution!.sourceKey='not-source',d=>d.solution!.operationKey='[["bend","s0_7",0,0]]',
    d=>d.solution!.base.xyz[0][0]=Infinity,d=>d.solution!.shaped!.faces[0][2]=9,
    d=>d.solution!.base.regions[0].sticks=['s2_7'],
  ];
  for(const edit of cases){
    const doc=solved();edit(doc);
    assert.throws(()=>serializeBaseDesign(toDesign(doc,'坏工程')),Error,String(edit));
  }
  assert.deepEqual(parseBaseDesign(serializeBaseDesign(source)),source);
});

test('完整作品、存库、另存副本和跨窗口写冲突保留骨架与求解关联',()=>{
  const design=toDesign(tuned(),'联动');
  const artwork={editor:blankDoc('基础形',200,200),models:emptyFoldedModelCollection(),diagram:null,
    simulation:null,construction:{tessellation:tessPreset('ring'),curve:null},design};
  assert.deepEqual(prepareArtworkProject(exportArtworkProject(artwork)).design,design);
  let disk:string|null=null;
  const store={getItem:()=>disk,setItem:(_:string,text:string)=>{disk=text;},
    compareAndSet:(_:string,expected:string|null,text:string)=>{if(disk!==expected)return false;disk=text;return true;}};
  const a=new BaseDesignLibrary(store),b=new BaseDesignLibrary(store);
  const original=a.write(design,null,true),stale=b.get(original.id)!;
  assert.equal(stale.updated,new Date(original.updated).toISOString());
  assert.equal(b.listSummaries()[0].updated,original.updated);
  const draft=fromDesign(original.project)!;
  draft.tree.nodes[0].z=15;
  const updated=a.write(toDesign(draft,design.name),original);
  assert.equal(a.listSummaries()[0].saved,false);
  assert.throws(()=>b.write(stale.project,stale,true),/另一窗口/);
  const copy=b.write(stale.project,null,true);
  assert.notEqual(updated.id,copy.id);
  assert.ok(currentSolution(fromDesign(a.get(copy.id)!.project)!));
  assert.deepEqual(fromDesign(a.get(copy.id)!.project)!.options,tuned().options);
  const legacy=a.write(toDesign(solved(),'原版'),null,true);
  assert.ok(currentShape(fromDesign(b.get(legacy.id)!.project)!));
  assert.equal(fromDesign(b.get(legacy.id)!.project)!.options,undefined);
  assert.equal(currentSolution(fromDesign(b.get(original.id)!.project)!),undefined);
  assert.equal(b.get(original.id)!.saved,serializeBaseDesign(design));
});
