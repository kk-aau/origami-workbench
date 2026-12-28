import assert from 'node:assert/strict';
import test from 'node:test';
import {DIAGRAM_LESSONS} from '../fixtures/legacyDiagramLessons';
import {createLearningProject} from '../../src/app/diagramLearning';
import {diagramPresentation} from '../../src/app/diagramDrawing';
import {prepareDiagramLocalLayerProbe} from '../../src/app/diagramLocalLayerProbe';
import type {DiagramLineAnnotation} from '../../src/app/diagramAnnotations';
import type {Point} from '../../src/core/types';
import {geometryAdapter} from '../../src/tutorial/targets/adapter';
import {reference,type CPScope} from '../../src/tutorial/targets/cp';
import {diagramMainTargets} from '../../src/tutorial/targets/diagramMain';

const scope:CPScope={workspaceId:'diagram',documentRef:'drawing',businessStepId:'step',stateId:'state',phase:'main',viewportId:'diagram-main',revision:'1'};
test('同一主图位置的两层具有不同材料身份，点击命中业务层序的上层',()=>{
  const project=createLearningProject(DIAGRAM_LESSONS.find(row=>row.id==='layers')!);
  const pose=project.steps[0].pose!,display=diagramPresentation(pose),probe=prepareDiagramLocalLayerProbe(pose);
  const index=diagramMainTargets(pose,display.vertices,display.visibleOrder,[],probe);
  const faces=index.rows.filter(row=>row.kind==='material-face');
  assert.equal(faces.length,2);assert.notEqual(faces[0].identity,faces[1].identity);
  const ring=faces[0].rings[0],p:Point=[0,0];
  for(const vertex of ring){p[0]+=vertex[0]/ring.length;p[1]+=vertex[1]/ring.length;}
  const candidates=index.pick(p,'material-face');
  assert.equal(candidates.length,2);
  const adapter=geometryAdapter(scope,'main',()=>[1,0,0,1,0,0],()=>index);
  const hits=adapter.hitTest!(scope.viewportId,p,['material-face']);
  assert.equal(hits.length,1);assert.deepEqual(hits[0].locator,candidates[0].locator);
  assert.equal(index.rows.some(row=>row.kind==='cp-region'),false);
  assert(!adapter.capabilities.has('target.cp-region'));
  const moved=diagramMainTargets(pose,display.vertices.map(([x,y])=>[x+10,y-5]),display.visibleOrder,[]);
  const target=reference(faces[0],scope),resolution=moved.resolve(target,scope);
  assert(resolution.status==='resolved');assert.notDeepEqual(resolution.geometry.rings,faces[0].rings);
  assert.equal(index.resolve({...target,businessStepId:'another-step'},scope).status,'missing');
});
test('已有主图线段和端点跟随对象编辑，删除后同位置新线不能替代',()=>{
  const line:DiagramLineAnnotation={id:'line',kind:'line',a:[0,0],b:[50,60],style:'valley',width:1,color:'#123456'};
  const index=diagramMainTargets(null,[],[],[line]);
  const picked=index.pick([25,30],'edge')[0],end=index.pick([50,60],'point')[0];
  const moved=diagramMainTargets(null,[],[],[{...line,b:[70,80]}]);
  for(const row of [picked,end]){
    const target=reference(row,scope),hit=moved.resolve(target,scope);
    assert(hit.status==='resolved');assert.notDeepEqual(hit.geometry.rings,row.rings);
    assert.equal(diagramMainTargets(null,[],[],[{...line,id:'other'}]).resolve(target,scope).status,'missing');
  }
});
