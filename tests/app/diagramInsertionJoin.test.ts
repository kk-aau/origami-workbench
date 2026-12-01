import assert from 'node:assert/strict';
import test from 'node:test';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import type {FlatFoldOptions,Point} from '../../src/core/types';
import {adoptDiagramPose,createDiagramProject,exportDiagramProject,importDiagramProject,type DiagramCPState,type DiagramPose} from '../../src/app/diagramProject';
import {createDiagramSpatialPose,reprojectDiagramSpatialPose} from '../../src/app/diagramSpatialPose';
import {assertDiagramInsertionJoin} from '../../src/app/diagramInsertionJoin';

function sheet(creases:number[]=[],angle=180):DiagramCPState {
  const doc=blankDoc('回接',100,100);
  for(const x of creases)doc.segments.push({a:[x,0],b:[x,100],id:'fold-'+x,assignment:'V',angle});
  return {id:'boundary',revision:0,doc};
}
function flat(s:DiagramCPState,options:FlatFoldOptions={flatCreases:'marks'}):DiagramPose {
  const result=computeFlatFold(s.doc,undefined,options);
  assert.equal(result.layers.status,'solved',result.layers.message);
  return {sourceStateId:s.id,sourceRevision:s.revision,sourceDoc:s.doc,result};
}

test('从无姿态的唯一折图回接，材料边编号、分段及新增 F 痕可不同',()=>{
  const old=sheet(),end=sheet();
  end.id='new';
  end.doc.segments=end.doc.segments.reverse().map((s,i)=>({...s,id:'b'+i,a:s.b,b:s.a}));
  const b=end.doc.segments.shift()!,mid:Point=[(b.a[0]+b.b[0])/2,(b.a[1]+b.b[1])/2];
  end.doc.segments.push({...b,b:mid},{...b,id:'split',a:mid},{a:[0,50],b:[100,50],id:'mark',assignment:'F',angle:0});
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(old,end));
});

test('新增 F 折痕在旧几何中把材料细分时仍确认相同的折后叠层，允许更换基面',()=>{
  const old=sheet([50]),end=structuredClone(old);
  end.doc.segments.push({a:[0,50],b:[100,50],id:'existing',assignment:'F',angle:0});
  const initial=flat(old),terminal=flat(end,{startingFace:2});
  assert.ok(terminal.result.geometry.faces.length>initial.result.geometry.faces.length);
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(old,end,initial,terminal));
});

test('同样的完全平折轮廓，选定不同合法层序要拒绝；未知多解不能取第一个',()=>{
  const state=sheet([20,40,60,80]),initial=flat(state,{flatCreases:'marks',solutionIndex:0}),terminal=flat(state,{flatCreases:'marks',solutionIndex:1});
  assert.deepEqual(initial.result.geometry.vertices,terminal.result.geometry.vertices);
  assert.notDeepEqual(initial.result.layers.faceOrders,terminal.result.layers.faceOrders);
  assert.throws(()=>assertDiagramInsertionJoin(state,state,initial,terminal),/上下顺序/);
  assert.throws(()=>assertDiagramInsertionJoin(state,state,initial),/选定/);
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(state,state,terminal,terminal));
});

test('空间相机变化保持回接，剩余折角、山谷反转或改纸边都拒绝',()=>{
  const s=sheet([50],64),p={sourceDoc:s.doc,sourceRevision:0,sourceStateId:s.id,...createDiagramSpatialPose(s.doc)};
  const camera={...p,...reprojectDiagramSpatialPose(p,{yaw:23,elevation:32})};
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(s,s,p,camera));
  assert.throws(()=>assertDiagramInsertionJoin(s,s,p),/实际姿态/);
  const changed=structuredClone(s);
  changed.doc.segments.at(-1)!.angle=63;
  assert.throws(()=>assertDiagramInsertionJoin(s,changed,p,camera),/折角/);
  changed.doc.segments.at(-1)!.assignment='M';changed.doc.segments.at(-1)!.angle=-64;
  assert.throws(()=>assertDiagramInsertionJoin(s,changed,p,camera),/折痕方向/);
  const boundary=structuredClone(s);boundary.doc.segments[0].b=[66,0];
  assert.throws(()=>assertDiagramInsertionJoin(s,boundary,p,camera),/边界/);
});

test('过时快照、拉伸几何以及缺少实际重叠对的已求解标记不能通过',()=>{
  const state=sheet([50]),p=flat(state),stale={...p,sourceRevision:1};
  assert.throws(()=>assertDiagramInsertionJoin(state,state,p,stale),/修订/);
  const other={...p,sourceStateId:'另一个外观相同的边界'};
  assert.throws(()=>assertDiagramInsertionJoin(state,state,other,null),/原步骤操作前.*修订/);
  assert.throws(()=>assertDiagramInsertionJoin(state,state,null,other),/最后插入步骤操作后.*修订/);
  const modified=structuredClone(p);modified.result.geometry.modified=true;
  modified.result.geometry.vertices[0][0]+=3;
  assert.throws(()=>assertDiagramInsertionJoin(state,state,p,modified),/塑形/);
  const missing=structuredClone(p);missing.result.layers.faceOrders=[];
  assert.throws(()=>assertDiagramInsertionJoin(state,state,p,missing),/纸层关系/);
});

test('保存并重开后按材料验证原 B 的刚体快照',()=>{
  const state=sheet([50]),initial=createDiagramProject(state.doc),b=initial.steps[0];
  const project=adoptDiagramPose(initial,b.id,b.beforeId,flat(state).result);
  const reopened=importDiagramProject(exportDiagramProject(project));
  const pose=reopened.steps[0].pose!;
  assert.equal(pose.result.geometry.modified,true);
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(reopened.states[0],state,pose,flat(state)));
});

test('相机侧立时的零度辅助分面仍保留实体接触，屏幕的空遮挡表不能充当层序',()=>{
  const old=sheet([50]),end=structuredClone(old),initial=flat(old);
  end.doc.segments.push({a:[0,50],b:[100,50],id:'division',assignment:'V',angle:0});
  const pose={sourceDoc:end.doc,sourceStateId:end.id,sourceRevision:0,...createDiagramSpatialPose(end.doc,0,undefined,initial,{yaw:0,elevation:90})};
  assert.deepEqual(pose.result.layers.faceOrders,[]);
  assert.doesNotThrow(()=>assertDiagramInsertionJoin(old,end,initial,pose));
});

test('相同的自适应折角 CP 具有不同实测姿态时，回接必须检查三维材料位置',()=>{
  const state=sheet([50]);
  state.doc.segments.at(-1)!.angle=null;
  function measured(angle:number):DiagramPose {
    const input=sheet([50],angle);
    const pose=createDiagramSpatialPose(input.doc);
    const graph=pose.result.geometry.graph!;
    graph.edges_foldAngle=graph.edges_foldAngle.map((target,i)=>graph.edges_assignment[i]==='V'?null:target);
    return {...pose,sourceStateId:state.id,sourceRevision:0,sourceDoc:state.doc};
  }
  const a=measured(30),b=measured(75);
  assert.notDeepEqual(a.spatial!.measuredAngles,b.spatial!.measuredAngles);
  assert.throws(()=>assertDiagramInsertionJoin(state,state,a,b),/实际折叠姿态/);
});
