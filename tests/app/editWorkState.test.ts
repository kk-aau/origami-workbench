import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc,line} from '../../src/app/state';
import {defaultDisplayLayers} from '../../src/app/displayLayers';
import {defaultGridAppearance} from '../../src/app/gridAppearance';
import {defaultCreaseDisplay} from '../../src/app/creaseDisplay';
import {defaultCanvasPicking} from '../../src/app/canvasPicking';
import {defaultCanvasZoom} from '../../src/app/canvasZoom';
import {emptyMeasurements,measureLength} from '../../src/app/measurements';
import {defaultAngleSettings} from '../../src/app/angleSettings';
import {defaultDrawRatio} from '../../src/app/dividedLine';
import {activeToolLayoutTemplate,defaultToolLayoutPreferences} from '../../src/app/toolLayoutPreferences';
import {createEditorState,editorCommand} from '../../src/app/editorCommands';
import {captureEditWorkState,parseEditWorkState,restorePracticeEditor,practiceToolLayout,type EditParameters} from '../../src/tutorial/editWorkState';
import {fitCreaseView,parseCreaseView} from '../../src/tutorial/creaseCamera';

function fixture(){
  const doc=blankDoc('私有项目',100,100);
  doc.segments.push({...line([0,20],[100,20],'M'),id:'old1'},{...line([0,40],[100,40],'V'),id:'old2'});
  doc.objects=[{id:'c1',kind:'circle',radius:4,center:[30,40],color:'#000000'}];
  const source=createEditorState(doc,{scope:'editor',localCP:true},17);
  source.tool='copyselection';source.preset='V';source.snap=false;source.drawingSwap=true;
  source.gridScope='canvas';source.diagonalGrid=true;source.lockBoundary=true;
  source.selected=new Set(['old2','old1']);source.selectedCircles=new Set(['c1']);
  const template=activeToolLayoutTemplate(defaultToolLayoutPreferences());
  template.name='自定义模板';template.groups.push({id:'私有编号',name:'自定义名称',side:'left',items:[]});
  const visual={keepSelection:false,focused:true,display:{...defaultCreaseDisplay(),pointSize:7},layers:{...defaultDisplayLayers(),comments:false},
    gridAppearance:{...defaultGridAppearance(),pattern:'triangular' as const,squareRotation:-52},picking:defaultCanvasPicking(),zoom:defaultCanvasZoom(),
    measurements:{...emptyMeasurements(),L1:5,A2:-50},lengthDetails:{L1:measureLength([0,0],[3,4],1)}};
  const view={x:-300,y:20,w:400,h:200};
  const snapshot=captureEditWorkState(source,visual,view,{template,expanded:{'default:copy-move':false,'default:drawing':true,'default:私有编号':true}});
  return {source,visual,view,snapshot,doc};
}

test('折痕工作状态往返保留活动工具、选区顺序、吸附、网格、分组、视图和显示，不带原工程和自定义名称',()=>{
  const {source,visual,view,snapshot,doc}=fixture();
  const wire=JSON.stringify(snapshot);
  assert.doesNotMatch(wire,/私有|自定义|history|access|localCP|segments/);
  const state=parseEditWorkState(JSON.parse(wire));
  const restored=restorePracticeEditor(createEditorState(structuredClone(doc),{scope:'practice'},4),state);
  const {preferences,expanded}=practiceToolLayout(state);
  assert.equal(expanded['practice:copy-move'],false);
  assert.equal(expanded['practice:drawing'],true);
  const actual=captureEditWorkState(restored,visual,view,{template:activeToolLayoutTemplate(preferences),expanded});
  assert.deepEqual(actual,snapshot);
  assert.equal(restored.access.scope,'practice');
  assert.notEqual(restored.selected,source.selected);
  assert.deepEqual([...restored.selected],['old2','old1']);
  assert.deepEqual([...restored.selectedCircles],['c1']);
  assert.equal(restored.history.past.length,0);
  assert.throws(()=>restorePracticeEditor(source,state));
  visual.layers.comments=true;visual.lengthDetails.L1.mm=42;view.x=12;source.selected.clear();
  assert.equal(snapshot.layers.comments,false);assert.equal(snapshot.lengthDetails.L1?.mm,5);
  assert.equal(snapshot.view.x,-300);assert.equal(snapshot.selected.length,2);
});

test('恢复前后状态时保留学习者已提交几何和历史，只恢复仍有效的选区，不修改源工程',()=>{
  const {doc,snapshot,source}=fixture(),copy=structuredClone(doc);
  const initial=restorePracticeEditor(createEditorState(copy,{scope:'practice'},4),snapshot);
  const options={layers:snapshot.layers,keepSelection:snapshot.keepSelection};
  const removed=editorCommand(initial,{type:'delete'},options);
  assert.equal(removed.status,'applied');
  const after=restorePracticeEditor(removed.state,snapshot);
  assert.equal(after.history,removed.state.history);
  assert.equal(after.history.past.length,1);assert.equal(after.history.present.segments.length,4);
  assert.equal(after.selected.size,0);assert.equal(after.selectedCircles.size,0);
  assert.equal(source.history.present.segments.length,6);assert.equal(source.history.past.length,0);
  const undone=editorCommand(after,{type:'undo'},options);
  assert.equal(undone.state.history.present.segments.length,6);
  const drawing=restorePracticeEditor(undone.state,{...snapshot,tool:'line'});
  const result=editorCommand(drawing,{type:'draw',line:line([20,60],[70,60],'M')},options);
  assert.equal(result.status,'applied');assert.equal(result.stroke?.line.assignment,'M');
});

test('拒绝额外字段、非法枚举、重复标识、畸形视图和不一致的测量／网格配置',()=>{
  const {snapshot}=fixture();
  for(const invalid of [{workspace:'diagram'},{viewportId:'edit-window'},{tool:'toString'},{tool:'select'},{assignment:'U'},
    {gridScope:'none'},{divisions:1.5},{divisions:513},{snap:'false'},{selected:['old1','old1']},{selected:['c1']},
    {layers:{...snapshot.layers,path:'private'}},{display:{...snapshot.display,pointStyle:'auto'}},
    {zoom:{...snapshot.zoom,zoomSpeed:-1}},{picking:{...snapshot.picking,mouseRadius:Infinity}},
    {measurements:{...snapshot.measurements,L1:33}},{lengthDetails:{L1:undefined}},{view:{...snapshot.view,w:0}},
    {gridAppearance:{...snapshot.gridAppearance,squareRotation:370}},
    {layout:{...snapshot.layout,groups:[...snapshot.layout.groups,snapshot.layout.groups[2]]}},
    {layout:{...snapshot.layout,groups:[{category:null,side:'left',items:['fake'],expanded:true}]}},
    {history:{}},{access:{scope:'editor'}}]){
    assert.throws(()=>parseEditWorkState({...snapshot,...invalid}),JSON.stringify(invalid));
  }
});

test('折痕视口适配不同长宽比，保留原中心和完整可见区域',()=>{
  const view={x:-100,y:20,w:300,h:200};
  for(const size of [{w:1500,h:1000},{w:900,h:300},{w:300,h:900}]){
    const result=fitCreaseView(view,size);
    assert.equal(result.x+result.w/2,50);assert.equal(result.y+result.h/2,120);
    assert.equal(result.w/size.w,result.h/size.h);
    assert.ok(result.w>=view.w&&result.h>=view.h);
  }
  assert.throws(()=>parseCreaseView({...view,h:NaN}));
  assert.throws(()=>parseCreaseView({...view,path:'private'}));
});

test('保存已提交的构造参数和面板，关闭网格保留上一次的全画布范围',()=>{
  const {snapshot}=fixture();
  const parameters:EditParameters={
    drawCount:12,drawRatio:defaultDrawRatio(),typeSource:'folds',typeTarget:'V',angleSettings:defaultAngleSettings(),
    offsetWidth:18.5,continuousAlternate:false,mirrorMaterialScope:'source',mirrorFixedSide:'right',mirrorCpOnly:true,
    divisionCount:6,ratioA:2,ratioB:3,polygonCount:8,polygonClockwise:false,circleRadius:75,customColor:'#b2a100',markColor:'yellow',
  };
  const panels={gridCollapsed:true,styleCollapsed:false,previousScope:'canvas'};
  const state=parseEditWorkState({...snapshot,gridScope:'off',parameters,panels});
  assert.deepEqual(state.panels,panels);assert.deepEqual(state.parameters,parameters);
  parameters.angleSettings.abc[0]=20;
  assert.equal(state.parameters?.angleSettings.abc[0],40);
  for(const patch of [{offsetWidth:0},{markColor:'cyan'},{polygonCount:2},{angleSettings:{...parameters.angleSettings,path:'private'}},
    {drawRatio:{...parameters.drawRatio,s:{a:1,b:0,c:-3}}},{mirrorCpOnly:1},{customColor:'transparent'}]){
    assert.throws(()=>parseEditWorkState({...state,parameters:{...parameters,...patch}}));
  }
  assert.throws(()=>parseEditWorkState({...state,panels:{...panels,previousScope:'off'}}));
  assert.throws(()=>parseEditWorkState({...state,panels:undefined}));
});
