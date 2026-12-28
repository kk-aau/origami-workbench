import test from 'node:test';
import assert from 'node:assert/strict';
import {bakeTutorialAnimation,recordTutorialAnimation,validateTutorialAnimation} from '../../src/app/tutorialAnimation';
import {prepareSimulationDocument} from '../../src/engine/simmodel';
import {seedSimulationStepAnimation,simulationStepFoldProfile} from '../../src/engine/simStepAnimation';
import {OrigamiModel} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/model';
import {ReferenceSolver} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/referenceSolver';
import {diagramSingleLayerCornerFixture} from '../fixtures/diagramStepAnimationScope';

import {recomputeFlatLayers} from '../../src/core/flatFold';

function fixture(action:'fold'|'precrease'){
  const data=diagramSingleLayerCornerFixture(undefined,action);
  const pose=data.project.steps[0].pose!;
  pose.result=recomputeFlatLayers(pose.result);
  return data;
}
for(const action of ['fold','precrease'] as const)test('tutorial '+action+' replays the saved material path and contact timeline without physics iterations',()=>{
  const {project,stepId}=fixture(action);
  const data=bakeTutorialAnimation(project,stepId);
  const saved=JSON.parse(JSON.stringify(recordTutorialAnimation(project,stepId,data.clip,data.plan)));
  assert.ok(validateTutorialAnimation(project,stepId,saved));
  assert.deepEqual(saved,data);
  const other=fixture(action==='fold'?'precrease':'fold');
  assert.equal(validateTutorialAnimation(other.project,other.stepId,saved),false);
  const {animation}=saved.plan;
  const {prepared}=prepareSimulationDocument(saved.plan.fold??saved.clip.fold);
  const model=new OrigamiModel(prepared),solver=new ReferenceSolver(model);
  const dynamic=seedSimulationStepAnimation(solver,animation);
  function seek(t:number){
    if(dynamic)dynamic(t);
    else{solver.setFoldProfile(simulationStepFoldProfile(animation,t));solver.setFoldPercent(100*t);}
    const poseUpdates=solver.stepCount; // Profile and progress setters each apply the saved pose.
    solver.step(100);
    assert.equal(solver.stepCount,poseUpdates);
    return model.positions.slice();
  }
  const start=seek(0),middle=seek(.5),end=seek(1);
  assert.notDeepEqual(middle,start);
  assert.deepEqual(seek(.5),middle);

  assert.equal(end.every((v,i)=>Math.abs(v-start[i])<1e-5),action==='precrease');
  solver.dispose();
  animation.layerTimeline!.pop();
  assert.equal(validateTutorialAnimation(project,stepId,saved),false);
});

