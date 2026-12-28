import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {bakeMultilayer,lesson4Transitions} from '../../scripts/bake-multilayer-guide';
import {DiagramLessonResults,parseTutorialResults} from '../../src/app/tutorialResults';
import {importDiagramProject} from '../../src/app/diagramProject';
import {prepareSimulationDocument} from '../../src/engine/simmodel';
import {seedSimulationStepAnimation,simulationStepFoldProfile} from '../../src/engine/simStepAnimation';
import {OrigamiModel} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/model';
import {ReferenceSolver} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/referenceSolver';

test('第四课回放未固定与固定后的双层谷折，右侧两层向左翻',()=>{
  const raw=readFileSync('src/tutorial/library/guides/multilayer-valley.project.json','utf8');
  const source=createHash('sha256').update(raw).digest('hex');
  const pack=parseTutorialResults(bakeMultilayer(raw),source);
  const player=new DiagramLessonResults(source,pack);
  const {origin,drawn,anchored,doc}=lesson4Transitions(player.restore(importDiagramProject(raw)));
  assert.ok(player.animation(origin,origin.activeStepId));
  const crease=(x:number,y:number)=>doc.segments.find(s=>s.a[0]===100&&s.a[1]===100&&s.b[0]===x&&s.b[1]===y||s.b[0]===100&&s.b[1]===100&&s.a[0]===x&&s.a[1]===y);
  assert.equal(crease(100,0)?.angle,-180);
  assert.equal(crease(200,100)?.angle,0);
  assert.equal(crease(0,100)?.angle,-180);
  const line=drawn.steps[1].annotations?.find(a=>a.kind==='line');
  assert.deepEqual(line?.foldFaces,[0,2]);
  const result=player.lookup(anchored,doc)!.result!;
  assert.deepEqual(result.geometry.vertices,[[0,200],[100,200],[0,200],[100,200],[200,200],[0,200],[100,200],[100,100]]);
  for(const p of [drawn,anchored]){
    const {plan,clip}=player.animation(p,p.activeStepId)!;
    const {animation}=plan;
    const {prepared}=prepareSimulationDocument(plan.fold??clip.fold);
    const model=new OrigamiModel(prepared),solver=new ReferenceSolver(model);
    const dynamic=seedSimulationStepAnimation(solver,animation);
    function seek(t:number){
      if(dynamic)dynamic(t);
      else{solver.setFoldProfile(simulationStepFoldProfile(animation,t));solver.setFoldPercent(100*t);}
      return Array.from(model.positions);
    }
    const start=seek(0),middle=seek(.5),end=seek(1);
    // 两个翻动的三角面共享右上角顶点 2。其余顶点在轴线上或属于静止纸层。
    assert.ok(start[6]>0 && Math.abs(middle[6])<1e-6 && middle[7]>0);
    assert.ok(Math.abs(end[6]+start[6])<1e-6 && Math.abs(end[7])<1e-6);
    for(const frame of [middle,end]){
      frame.forEach((value,i)=>{
        if(Math.floor(i/3)!==2)assert.ok(Math.abs(value-start[i])<1e-6);
      });
    }
    solver.dispose();
  }
});
