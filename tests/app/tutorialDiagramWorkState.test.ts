import {describeFrame} from '../../src/tutorial/workFrames';
import assert from 'node:assert/strict';
import test from 'node:test';
import {DIAGRAM_LESSONS} from '../fixtures/legacyDiagramLessons';
import {createLearningProject} from '../../src/app/diagramLearning';
import {addDiagramBranch,appendDiagramStep,createDiagramProject,selectDiagramStep,updateDiagramPoseViewport,exportDiagramProject} from '../../src/app/diagramProject';
import {blankDoc} from '../../src/app/state';
import {diagramWorkProject,diagramWorkViewport,parseDiagramWorkState,type DiagramWorkState} from '../../src/tutorial/diagramWorkState';
import {registerWorkState,restoreWorkState,workStateHost} from '../../src/tutorial/workState';
import {FrameWriter,loadControls,sampleWork} from '../../src/tutorial/workSnapshots';
import {RecordingFrames} from '../../src/tutorial/author/recordingFrames';
import {AuthorRecording} from '../../src/tutorial/author/recording';
import {sha} from '../../src/tutorial/library/identity';
import {expectedChange} from '../../src/tutorial/workResults';

function snapshot(stepId:string,stepIndex=0):DiagramWorkState{
  return {
    workspace:'diagram',viewportId:'diagram-main',stepId,stepIndex,comparison:false,comparisonPhase:'after',editCP:null,overview:false,
    toolsCollapsed:true,toolsWidth:210,cpCollapsed:false,cpWidth:253,comparisonCPCollapsed:false,
    propertiesOpen:false,tabletPanel:'',tab:'drawing',lineToolsOpen:true,lineTypesOpen:true,foldToolsOpen:false,
    precisionOpen:true,layersOpen:false,symbolDock:{group:'开层与塑形',expanded:false},
    tool:'line',lineStyle:'mountain',foldAction:'precrease',newFoldAngle:137.5,drawingColor:'#ab1234',drawingWidth:.5,drawingPattern:'dash-dot',
    symbol:'rotate',showSymbolBaseline:false,symbolPen:{color:'#123456',width:.4},
    selection:{group:[0,1],selected:[1]},selectedAnnotations:[{id:'edge-17',faces:[0]}],selectedImageId:null,selectedCalloutId:null,
    cpSelection:{phase:'after',revision:0,kind:'face',index:1,point:[45,11],fromDrawing:false},
    layerScopeEditing:false,layerOrderEditing:false,layerOrderFace:null,fixedHighlightShown:false,
    canvas:{grid:false,snap:true,gridDivisions:11,diagonalGrid:true,anglePreset:22.5,drawingRotation:-15},
    camera:{side:'front',rotation:0,xray:false,cameras:{'front-solid':{x:17,y:33,width:40,height:50,rotation:0}}},
    zoomed:false,comparisonCamera:null,cpEditor:null,
  };
}

test('折序录制按可见视口和最后操作位置选取，不强制左右对照',()=>{
  const layout=snapshot('step'),cards=['card-after','card-before','diagram-toolbar','diagram-main'];
  assert.equal(diagramWorkViewport(cards,layout),'diagram-main');
  assert.equal(diagramWorkViewport(cards,layout,'card-after'),'card-after');
  assert.equal(diagramWorkViewport(['diagram-main'],layout,'card-after'),'diagram-main');
  assert.equal(diagramWorkViewport(cards,{...layout,overview:true}),'diagram-toolbar');
  assert.equal(diagramWorkViewport(['diagram-window'],{...layout,overview:true}),'diagram-window');
  assert.equal(diagramWorkViewport(['main-after','diagram-toolbar'],{...layout,editCP:'after'}),'main-after');
  const compare={...layout,comparison:true};
  assert.equal(diagramWorkViewport(['diagram-main','card-after'],compare),'card-after');
  assert.equal(diagramWorkViewport(['diagram-main','card-after'],compare,'diagram-main'),'diagram-main');
  assert.throws(()=>diagramWorkViewport([],layout));
});

test('recording checkpoints join at committed controls, never write the original, and settle before review',async()=>{
  const native=createDiagramProject(blankDoc('状态验证',200,200));
  const original=snapshot(native.activeStepId),copy=structuredClone(native);
  let state=structuredClone(original);
  const source={workspace:'diagram' as const,project:()=>native,capture:()=>original};
  const r=new AuthorRecording('test',{draftId:'draft',revision:0},'diagram',()=>{});
  const id=r.documents.diagram,offSource=registerWorkState('origin',source);
  const offOld=registerWorkState(id,source);
  const off=registerWorkState(id,{workspace:'diagram',project:()=>copy,capture:()=>structuredClone(state),restore:next=>{state=next;}});
  const blobs=new Map<string,string>(),io={
    async put(value:string){const hash=await sha(value);blobs.set(hash,value);return hash;},
    async raw(key:string){return blobs.get(key)!;}
  };
  try{
    offOld();assert(workStateHost(id));
    assert.throws(()=>restoreWorkState('origin',original));
    const writer=new FrameWriter(io),first=await writer.save(sampleWork('origin'));
    r.frames=new RecordingFrames(first,writer,a=>r.documents[a],reason=>r.interrupt(reason));r.resume();
    r.frames.beforeInput('diagram');
    restoreWorkState(id,{...state,tool:'select'});
    r.add('diagram','diagram-window','tool',{kind:'activation'});
    r.add('diagram','diagram-window','tool',{kind:'activation'});
    r.frames.beforeInput('diagram');
    restoreWorkState(id,{...state,lineStyle:'valley'});
    r.add('diagram','diagram-window','type',{kind:'activation'});r.stop();await r.frames.ready();
    const {rows}=r.page(0);assert.equal(rows.length,2);
    assert.deepEqual(rows[0].work?.before,first);
    assert.deepEqual(rows[0].work?.after,rows[1].work?.before);
    assert.equal(rows[0].work?.after?.tool,'select');
    const last=rows[1].work!.after!;
    assert.equal(last.project,first.project);assert.equal(last.style,'valley');
    assert.deepEqual(await loadControls(io,last),state);
    await assert.rejects(loadControls(io,{...last,style:'mountain'}),/不一致/);
    assert.equal(original.tool,'line');assert.equal(original.lineStyle,'mountain');
    const check=expectedChange(original,state)!;
    assert(!check(original));assert(check({...state,toolsWidth:380}));assert(!check({...state,tool:'line'}));
    assert.equal(blobs.size,4);
  }finally{r.cancel();off();offSource();}
  assert.equal(workStateHost(id),undefined);
});

test('a storage error or a cancelled recording cannot supply a valid review',async()=>{
  const project=createDiagramProject(blankDoc('存储失败',200,200)),state=snapshot(project.activeStepId);
  const r=new AuthorRecording('test',{draftId:'draft',revision:0},'diagram',()=>{});
  const off=registerWorkState(r.documents.diagram,{workspace:'diagram',project:()=>project,capture:()=>state});
  try{
    const writer=new FrameWriter({put:async()=>{throw Error('设备离线');}});
    const first={workspace:'diagram' as const,project:'a'.repeat(64),controls:'b'.repeat(64),style:'valley',tool:'select',viewportId:'diagram-main'};
    r.frames=new RecordingFrames(first,writer,a=>r.documents[a],reason=>r.interrupt(reason));
    r.resume();r.add('diagram','diagram-window','id',{kind:'activation'});r.stop();
    await assert.rejects(r.frames.ready(),/离线/);assert.equal(r.phase,'interrupted');
    assert.throws(()=>r.page(0));
  }finally{r.cancel();off();}
});

test('折序工具、预折、对照和中央 CP 通过 JSON 往返，隔离选区并拒绝额外文本或非法参数',()=>{
  const state=snapshot('step'),copy=parseDiagramWorkState(state);
  assert.deepEqual(copy,state);
  copy.selection.group.push(7);assert.deepEqual(state.selection.group,[0,1]);
  const cp={...state,viewportId:'main-after',editCP:'after',cpEditor:{
    tool:'line',preset:'M',drawingSwap:true,selected:['edge-17'],selectedCircles:[],
    displayLayers:{main:true,marks:false,auxiliary:false,comments:true},showNames:{faces:true,edges:false},view:{x:0,y:1,w:170,h:90},
  }};
  const compare={...state,viewportId:'compare-after',comparison:true,comparisonCamera:{x:7,y:-2,size:128}};
  for(const value of [state,cp,compare])assert.deepEqual(parseDiagramWorkState(JSON.parse(JSON.stringify(value))),value);
  for(const patch of [
    {title:'私人标题'},{symbolDock:{...state.symbolDock,search:'输入'}},{drawingColor:'red'},{tool:'random'},
    {lineStyle:'V'},{newFoldAngle:181},{propertiesOpen:1},{lineToolsOpen:undefined},{viewportId:'compare-before'},
    {selection:{group:[0],selected:[1]}},{camera:{...state.camera,colors:{}}},{cpSelection:{...state.cpSelection,index:-1}},
    {canvas:{...state.canvas,drawingRotation:180}},{canvas:{...state.canvas,gridDivisions:1.5}},
    {...cp,cpEditor:{...cp.cpEditor,view:{x:0,y:1,w:0,h:10}}},{...compare,comparisonCamera:{x:0,y:Infinity,size:128}},
  ])assert.throws(()=>parseDiagramWorkState({...state,...patch}));
});

test('隔离恢复仅改变当前步骤的网格和镜头，保留已有 CP、几何、纸层与成果',()=>{
  const project=createLearningProject(DIAGRAM_LESSONS.find(row=>row.id==='fold')!);
  const original=structuredClone(project),state=snapshot(project.activeStepId);
  const restored=diagramWorkProject(project,state);
  assert.deepEqual(project,original);
  assert.deepEqual(restored.states,project.states);
  assert.deepEqual(restored.steps[0].annotations,project.steps[0].annotations);
  assert.deepEqual(restored.steps[0].foldLink,project.steps[0].foldLink);
  assert.equal(restored.steps[0].pose?.result,project.steps[0].pose?.result);
  assert.deepEqual(restored.steps[0].pose?.view?.cameras,state.camera?.cameras);
  assert.equal(restored.steps[0].canvas?.gridDivisions,11);
  assert.equal(diagramWorkProject(restored,state),restored);
});

test('录制平折纸面的相机去重同步活动姿态，仍拒绝损坏的快照',async()=>{
  const p=createLearningProject(DIAGRAM_LESSONS.find(row=>row.id==='fold')!);
  const step=p.steps.find(s=>s.id===p.activeStepId)!;
  assert(step.pose);
  step.paperStates={active:'flat',flat:step.pose};
  const state=snapshot(step.id);
  const first=diagramWorkProject(p,state),writer=new FrameWriter({put:sha});
  const a=await writer.save({project:first,state});
  const cameras={'front-solid':{x:21,y:39,width:40,height:50,rotation:0}};
  const second=updateDiagramPoseViewport(first,step.id,cameras);
  const b=await writer.save({project:second,state:{...state,camera:{...state.camera!,cameras}}});
  assert.equal(a.project,b.project);assert.notEqual(a.controls,b.controls);
  const bad=structuredClone(second);
  bad.steps.find(s=>s.id===step.id)!.paperStates!.flat=first.steps.find(s=>s.id===step.id)!.pose!;
  assert.throws(()=>exportDiagramProject(bad),/姿态不一致/);
});

test('按真实分支定位，学员的下一步可有新 ID，尚未走到的步骤不能凭恢复创建',()=>{
  const first=createDiagramProject(blankDoc('测试',200,200)),second=appendDiagramStep(first);
  const branch=addDiagramBranch(second,first.activeStepId);
  const restored=diagramWorkProject(branch,snapshot(second.activeStepId,1));
  assert.equal(restored.activeStepId,second.activeStepId);
  assert.equal(restored.steps[1].beforeId,restored.steps[0].afterId);
  assert.equal(diagramWorkProject(second,snapshot('author-next',1)).activeStepId,second.activeStepId);
  assert.throws(()=>diagramWorkProject(first,snapshot('author-next',1)));
  assert.throws(()=>diagramWorkProject(selectDiagramStep(second,first.activeStepId),snapshot('author-next',1)));
  assert.equal(first.steps.length,1);
});

test('legacy controls authenticate their original viewport before card conversion',async()=>{
  const state=parseDiagramWorkState({...snapshot('step'),comparison:true,viewportId:'compare-after',cpCollapsed:true,comparisonCamera:{x:0,y:0,size:64}});
  const repo={raw:async()=>JSON.stringify(state)};
  const frame=describeFrame(state,'a'.repeat(64),'b'.repeat(64));
  const next=await loadControls(repo,frame);
  assert.ok(next.workspace==='diagram');
  assert.equal(next.viewportId,'card-after');
  assert.equal(next.comparison,false);
  assert.equal(next.comparisonCamera,null);
  assert.equal(next.cpCollapsed,false);
  await assert.rejects(loadControls(repo,{...frame,viewportId:'card-after'}));
});
