import assert from 'node:assert/strict';
import test from 'node:test';
import {geometryAdapter} from '../../src/tutorial/targets/adapter';
import {candidate,GeometryTargetIndex} from '../../src/tutorial/targets/cp';
import {diagramMainTargets} from '../../src/tutorial/targets/diagramMain';
import {editGeometryTargets} from '../../src/tutorial/targets/edit';
import type {CPScope} from '../../src/tutorial/targets/cp';
import {DIAGRAM_LESSONS} from '../fixtures/legacyDiagramLessons';
import {createLearningProject} from '../../src/app/diagramLearning';
import {diagramPresentation} from '../../src/app/diagramDrawing';

const main:CPScope={documentRef:'d',phase:'main',businessStepId:'s',stateId:'paper',viewportId:'diagram-main',revision:'1'};
const edit:CPScope={documentRef:'d',workspaceId:'edit',phase:'main',viewportId:'edit-canvas',revision:'1'};
function drawing(id:string,scope=main){
  return geometryAdapter(scope,'w',()=>id==='old'?[1,0,0,1,0,0]:[0,3,-3,0,101,45],()=>new GeometryTargetIndex([candidate('material-face',{},[[[0,0],[10,0],[10,10],[0,10]]],'sheet'),...diagramMainTargets(null,[],[],[
    {id,kind:'line',a:[1,1],b:[2,2],width:1,color:'#000',style:'valley'}
  ]).rows]));
}
test('主图连续画线沿用模型端点，邻近自由点不吸到前一条标注，缩放旋转和新标注 ID 不影响结果',()=>{
  const refs=drawing('old').recordingPoints!([[2,2],[2.001,2]]);
  assert.equal(refs.length,2);
  for(const [i,r] of refs.entries()){
    assert.equal(r.locator.annotationId,undefined);
    const result=drawing('new').resolveTarget(r,[]);
    assert(result.status==='resolved');
    assert.deepEqual(result.geometry.rings,[[[i?2.001:2,2]]]);
    assert.equal(drawing('new',{...main,stateId:'other'}).resolveTarget(r,[]).status,'missing');
    assert.equal(drawing('new').resolveTarget({...r,locator:{...r.locator,x:Infinity}},[]).status,'missing');
  }
  assert.deepEqual(drawing('old').recordingPoints!([[0,0],[NaN,2]]),[]);
  assert.deepEqual(drawing('old').recordingPoints!([[0,0],[11,2]]),[]);
});
test('编辑顶点要求模型中确有该点，线 ID 变化和自由网格点不依赖源线身份',()=>{
  const adapter=(id:string)=>geometryAdapter(edit,'w',()=>[1,0,0,1,0,0],()=>editGeometryTargets({
    name:'d',paper:{width:10,height:10},segments:[...([[0,0],[10,0],[10,10],[0,10]] as [number,number][]).map((a,i,r)=>({a,b:r[(i+1)%4],assignment:'B' as const,id:String(i)})),...id?[{id,a:[1,1],b:[2,2],assignment:'V' as const}]:[]]
  },id?[{id,point:[1,1],kind:'endpoint',segmentIds:[id]}]:[]));
  const [vertex,grid]=adapter('old').recordingPoints!([[1,1],[1,1.01]]);
  assert.equal(adapter('new').resolveTarget(vertex,[]).status,'resolved');
  assert.equal(adapter('').resolveTarget(vertex,[]).status,'missing');
  assert.equal(adapter('').resolveTarget(grid,[]).status,'resolved');
});

test('折序主图精确命中单一纸顶点时保留来源，禁止跨步骤或跨分支解析',()=>{
  const pose=createLearningProject(DIAGRAM_LESSONS.find(row=>row.id==='layers')!).steps[0].pose!;
  const display=diagramPresentation(pose);
  const index=diagramMainTargets(pose,display.vertices,display.visibleOrder,[]);
  const adapter=geometryAdapter(main,'w',()=>[1,0,0,1,0,0],()=>index);
  const vertex=index.rows.find(row=>row.kind==='point'&&index.pick(row.rings[0][0],'point',undefined,0).length===1);
  assert(vertex);
  const [ref]=adapter.recordingPoints!([vertex.rings[0][0]]);
  assert.deepEqual(ref.locator,vertex.locator);
  assert.equal(adapter.resolveTarget(ref,[]).status,'resolved');
  assert.equal(adapter.resolveTarget({...ref,businessStepId:'other'},[]).status,'missing');
  assert.equal(adapter.resolveTarget({...ref,branchId:'other'},[]).status,'missing');
});
