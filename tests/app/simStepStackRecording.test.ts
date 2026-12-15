import test from 'node:test';
import assert from 'node:assert/strict';
import {OrigamiModel} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/model';
import {ReferenceSolver} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/referenceSolver';
import {prepareSimulationDocument} from '../../src/engine/simmodel';
import {findSimulationStepCoincidentLayers} from '../../src/engine/simStepCoincidentLayers';
import {closedHingesDuring,createClosedHingeTracker} from '../../src/engine/simStepClosedHinges';
import {createStackRecordingBatch} from '../../src/engine/simStepStackRecording';
import {simulationStepDynamicAngles} from '../../src/engine/simStepDynamic';
import type {SimulationStepAnimation} from '../../src/engine/simStepAnimation';

// Unequal strips bent around two more hinges. Pin a non-first member of
// one of the welded groups and include a mix of old and moving hinges.
function stack(layers:number){
  const vertices:number[][]=[],faces:number[][]=[],edges:[number,number][]=[],angles:number[]=[];
  const id=(x:number,y:number)=>4*y+x;
  for(let y=0;y<=layers;y++){
    for(const x of [-9.75,-1,3.25,9.125])vertices.push([x,5.125*y]);
    for(let x=0;x<3;x++){
      edges.push([id(x,y),id(x+1,y)]);
      angles.push(!y||y===layers?0:y%2?180:-180);
      if(y<layers)faces.push([id(x,y),id(x+1,y),id(x+1,y+1),id(x,y+1)]);
    }
  }
  for(let y=0;y<layers;y++)for(let x=0;x<4;x++){
    edges.push([id(x,y),id(x,y+1)]);
    angles.push((y%2?-1:1)*(x===1?37.125:x===2?-49.25:0));
  }
  const {prepared}=prepareSimulationDocument({vertices_coords:vertices,faces_vertices:faces,
    edges_vertices:edges,edges_assignment:angles.map(a=>!a?'B':a<0?'M':'V'),edges_foldAngle:angles});
  const base=new OrigamiModel(prepared).originalPositions;
  const initialPositions=Array.from(base);
  for(let v=0;v<prepared.vertexCount;v++)initialPositions[3*v+2]=base[3*id(0,Math.floor(v/4)%2)+2];
  const animation:SimulationStepAnimation={version:1,sourceSignature:'accordion',initialPositions,
    fixedVertices:[id(0,2),id(0,1),id(1,1)],collisionPolicy:'allow',motionPolicy:'allow-dynamic',
    ranges:prepared.creaseParams.map(c=>({edge:c.edge,fromAngle:Math.abs(c.targetAngle)===180?c.targetAngle:0,toAngle:c.targetAngle}))};
  const {vertexGroups}=findSimulationStepCoincidentLayers(prepared,animation);
  assert.ok(vertexGroups.some(g=>g.includes(id(0,2))&&g[0]!==id(0,2)));
  return {prepared,animation,vertexGroups};
}

for(const layers of [2,5])for(const merged of [true,false])test(layers+' 层叠褶的'+(merged?'':'未合并')+'批处理逐批保持三维参考位置、速度、展开角和闭脊投影',()=>{
  const {prepared,animation,vertexGroups:groups}=stack(layers);
  const vertexGroups=merged?groups:[];
  for(const strength of [1,4,16]){
    const seed=()=>{
      const solver=new ReferenceSolver(new OrigamiModel(prepared),{integrationType:'euler',
        axialStiffness:40*strength,creaseStiffness:.7,panelStiffness:.7,
        faceStiffness:strength>1?.5*strength:.2,damping:.5,timeStepScale:.35});
      solver.setInitialPositions(Float32Array.from(animation.initialPositions),animation.ranges.map(r=>r.fromAngle));
      for(const v of animation.fixedVertices)solver.setVertexConstraint(v,animation.initialPositions.slice(3*v,3*v+3) as [number,number,number]);
      return solver;
    };
    const ref=seed(),actual=seed(),advance=merged?ref.coincidentEulerStepper(vertexGroups):(count:number)=>ref.step(count);
    const batch=createStackRecordingBatch(actual,vertexGroups);
    const tracker=()=>createClosedHingeTracker(prepared,new Set(animation.fixedVertices),true,vertexGroups);
    const oldTracker=tracker(),newTracker=tracker();
    const expectedAngles=new Float32Array(prepared.creaseParams.length);
    for(let frame=1;frame<=12;frame++){
      const targets=simulationStepDynamicAngles(animation,frame/12,1);
      const ranges=animation.ranges.map((r,i)=>({edge:r.edge,fromAngle:r.fromAngle||r.toAngle,toAngle:targets[i]}));
      ref.setFoldProfile({ranges});ref.setFoldPercent(100);batch.profile(ranges);
      const hinges=closedHingesDuring(animation,(frame-1)/12,frame/12);
      const project=oldTracker(hinges,Array.from(ref.model.positions));
      const nextProject=newTracker(hinges,Array.from(actual.model.positions));
      for(const count of [1,7,72,80]){
        advance(count);batch.step(count);
        ref.readCreaseAngles(expectedAngles);
        assert.deepEqual(batch.readCreaseAngles(),expectedAngles);
        assert.deepEqual(actual.model.positions,ref.model.positions);
        assert.deepEqual(actual.model.velocities,ref.model.velocities);
        assert.equal(actual.maxVelocity(),ref.maxVelocity());
        assert.equal(!!project,!!nextProject);
        if(project&&nextProject){
          ref.projectEulerPositions(project);batch.projectEulerPositions(nextProject);
          assert.deepEqual(actual.model.positions,ref.model.positions);
        }
      }
    }
    ref.dispose();actual.dispose();
  }
});
