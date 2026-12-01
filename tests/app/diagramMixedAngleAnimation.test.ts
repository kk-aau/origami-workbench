import assert from 'node:assert/strict';
import test from 'node:test';
import type {FoldGraph,Point} from '../../src/core/types';
import {simulationSourceSignature} from '../../src/engine/simLayerOrder';
import {prepareSimulationDocument} from '../../src/engine/simmodel';
import {createSimulationStepPathEvaluator} from '../../src/engine/simStepPath';
import {planDiagramStepPlayback} from '../../src/engine/simStepPlanning';
import {validateSimulationStepAnimation} from '../../src/engine/simStepAnimation';

// The sheet starts folded in half. A 45° diagonal turns the corner in while
// the lower half of the old 180° crease opens to 90°. The upper half stays closed.
const radius=Math.SQRT1_2;
const rim:Point[]=[[1,0],[0,1],[-1,0],[-radius,-radius],[0,-1]];
const center=rim.length;
const openingAngles=[0,180,0,0,180];
const boxAngles=[90,90,90,-180,180];

function cornerPose(alpha:number){
  const half=alpha/2;
  const beta=Math.atan2(Math.sin(half),Math.SQRT2*Math.cos(half));
  // Rodrigues rotation about the diagonal gives vertex 2. Intersecting the
  // two adjacent unit faces gives the separate pitch of vertex 1.
  return [1,0,0, 0,-Math.sin(beta),Math.cos(beta),
    Math.cos(half)**2,-Math.sin(alpha)*radius,-(Math.sin(half)**2),
    radius,0,-radius, 0,0,-1, 0,0,0];
}

for(const reverse of [false,true]){
  test(`diagram playback ${reverse?'unfolds':'folds'} a 45° box corner on its closed four-panel branch`,()=>{
    const before=reverse?boxAngles:openingAngles, after=reverse?openingAngles:boxAngles;
    const fold:FoldGraph={
      vertices_coords:[...rim,[0,0]],
      edges_vertices:[...rim.map((_,i):[number,number]=>[i,(i+1)%center]),...rim.map((_,i):[number,number]=>[i,center])],
      edges_assignment:['B','B','B','B','B','V','V','V','M','V'],
      edges_foldAngle:[0,0,0,0,0,...after],
      faces_vertices:rim.map((_,i)=>[i,(i+1)%center,center]),
    };
    const {prepared}=prepareSimulationDocument(fold);
    const sourceSignature=simulationSourceSignature(fold);
    const {method,animation}=planDiagramStepPlayback(fold,{
      version:1,sourceSignature,initialPositions:cornerPose(reverse?Math.PI:0),
      fixedVertices:[4,0,center],ranges:prepared.creaseParams.map(c=>({
        edge:c.edge,fromAngle:before[c.edge-center],toAngle:after[c.edge-center],
      })),
    });
    assert.equal(method,'coupled');
    // Rebuild the playback evaluator from the data that crosses the worker boundary.
    const restored=validateSimulationStepAnimation(JSON.parse(JSON.stringify(animation)),prepared,sourceSignature);
    assert.ok(restored.motion);
    const player=createSimulationStepPathEvaluator(prepared,restored,restored.motion);
    const start=cornerPose(reverse?Math.PI:0);
    const edgeLength=(positions:ArrayLike<number>,a:number,b:number)=>
      Math.hypot(...[0,1,2].map(k=>positions[3*a+k]-positions[3*b+k]));
    let prior=0;
    for(let frame=0;frame<=128;frame++){
      const pose=player.evaluate(frame/128);
      const alpha=Math.atan2(Math.max(0,-Math.SQRT2*pose[7]),pose[6]+pose[8]);
      const travelled=reverse?Math.PI-alpha:alpha;
      assert.ok(travelled>=prior-1e-6 && travelled-prior<.06,'the corner moves continuously');
      if(frame===0)assert.ok(travelled<1e-6);
      if(frame===64)assert.ok(travelled>.45 && travelled<2.7);
      if(frame===128)assert.ok(Math.abs(travelled-Math.PI)<1e-6);
      const expected=cornerPose(alpha);
      for(let i=0;i<pose.length;i++)assert.ok(Math.abs(pose[i]-expected[i])<2e-6,`frame ${frame}, coordinate ${i}`);
      for(const [a,b] of prepared.edgesVertices)assert.ok(Math.abs(edgeLength(pose,a,b)-edgeLength(start,a,b))<2e-6);
      prior=travelled;
    }
  });
}
