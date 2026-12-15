import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc} from '../../src/app/state';
import {buildDiagramFold,epsilonFor,polygonArea} from '../../src/core/geometry';
import {computeFlatGeometry} from '../../src/core/flatFold';
import {diagnoseFlatLayerCoverage} from '../../src/core/flatLayerSelfDiagnosis';
import {solveConvexLayerCandidate} from '../../src/core/convexLayerCandidate';
import {flatFoldPublication} from '../../src/app/flatFoldPublication';
import {createDiagramProject,adoptDiagramPose} from '../../src/app/diagramProject';
import {diagramPresentation} from '../../src/app/diagramDrawing';
import {applyDiagramLayerAnalysis,diagramLayerAnalysisKey,diagramLayerNotice,diagramLayerRejection,validDiagramLayerCertificate} from '../../src/app/diagramLayerAnalysis';

test('a rejected candidate stays diagnostic even when a full ordering was attached',()=>{
  // Twenty-one stacked strips. Deliberately constrain only 24 of 210 pairs
  // with an incompatible order and let the actual coverage check run.
  const doc=blankDoc('纸层自检',210,80);
  for(let x=10;x<=200;x+=10)doc.segments.push({id:'h'+x,a:[x,0],b:[x,80],assignment:x%20?'M':'V',angle:x%20?-180:180});
  const epsilon=epsilonFor(doc);
  const geometry=computeFlatGeometry(buildDiagramFold(doc).graph,epsilon);
  assert.equal(geometry.geometry.faces.length,21);
  const initial=createDiagramProject(doc),id=initial.activeStepId,source=initial.states[0].id;
  const project=adoptDiagramPose(initial,id,source,geometry);
  const key=diagramLayerAnalysisKey(project,id)!;
  const candidate=structuredClone(geometry);
  const winding=candidate.geometry.faces.map(f=>Math.sign(polygonArea(f.map(v=>candidate.geometry.vertices[v]))));
  const orders:NonNullable<typeof candidate.layers.faceOrders>=[];
  for(let i=1;i<21&&orders.length<24;i++)for(let j=0;j<i&&orders.length<24;j++)orders.push([i,j,winding[j]]);
  candidate.layers={status:'solved',message:'指定候选',faceOrders:orders,faceOrder:winding.map((_,i)=>i),solutionIndex:0};
  diagnoseFlatLayerCoverage(candidate,options=>solveConvexLayerCandidate(candidate.geometry.graph!,epsilon,options));
  const published=flatFoldPublication(candidate),result=published.result;
  assert.equal(result.layers.status,'error');
  assert.equal(result.layers.selfDiagnosis?.missingPairs,186);
  assert.equal(result.layers.faceOrder?.length,21);
  assert.ok(!published.surface);
  assert.equal(validDiagramLayerCertificate(result,project.steps[0].pose!),false);
  assert.equal(applyDiagramLayerAnalysis(project,id,key,result),project);
  assert.equal(diagramLayerAnalysisKey(project,id),key);
  assert.equal(diagramLayerRejection(result.layers,true),result.layers.message);
  assert.match(diagramLayerRejection(result.layers,false),/纸面已变化/);
  const pose=adoptDiagramPose(initial,id,source,result).steps[0].pose!;
  assert.equal(pose.displayOrder,undefined);
  assert.equal(diagramPresentation(pose).manual,false);
  assert.equal(diagramPresentation(pose).solid,false);
  assert.equal(diagramPresentation({...pose,displayOrder:[...result.layers.faceOrder!]}).manual,true);
  const notice=diagramLayerNotice(result,'9','','原纸层偏好未能确认，已保留本步计算结果。'+result.layers.message);
  assert.equal(notice.split(result.layers.message).length,2);
  assert.match(notice,/第 9 步.*186 组.*原纸层偏好未能确认.*分析层序/);
  assert.match(diagramLayerNotice(result,'9','','另一条独立诊断。'),/另一条独立诊断/);
});
