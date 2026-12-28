import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {tutorialScenarios} from '../../scripts/tutorial-scenarios';
import {DiagramLessonResults,parseTutorialResults} from '../../src/app/tutorialResults';
import {validateTutorialAnimation} from '../../src/app/tutorialAnimation';
import {importDiagramProject} from '../../src/app/diagramProject';
import {recomputeFlatLayers} from '../../src/core/flatFold';

const read=(file:string)=>readFileSync('src/tutorial/library/guides/'+file,'utf8');
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
for(const id of ['fold-effects','stacked-corner']){
  test(id+' · 按真实操作匹配随课折图和动画，拒绝错误或过期输入',async()=>{
    const g=JSON.parse(read(id+'.manifest.json')),source=read(g.project),raw=read(g.baked);
    assert.equal(sha(raw),g.bakedHash);
    assert.equal(sha(source),g.projectHash);
    const data=parseTutorialResults(raw,g.projectHash);
    const store=new DiagramLessonResults(g.projectHash,data);
    const initial=importDiagramProject(source);
    assert.equal(initial.steps[0].pose?.result.layers.status,'unknown');
    store.restore(initial);
    assert.equal(initial.steps[0].pose?.result.layers.status,'solved');
    assert.equal(importDiagramProject(source).steps[0].pose?.result.layers.status,'unknown');
    const scenes=await tutorialScenarios(g.key,source);
    assert.equal(data.folds.length,scenes.folds.length);
    assert.equal(data.animations.length,scenes.animations.length);
    for(const {project,doc} of scenes.folds){
      const hit=store.lookup(project,doc)!.result!;
      assert.equal(hit.layers.selfDiagnosis?.status,'verified');
      hit.geometry.vertices[0][0]+=10;
      assert.notDeepEqual(hit.geometry.vertices,store.lookup(project,doc)!.result!.geometry.vertices);
      const wrong=structuredClone(project);
      const after=wrong.states[wrong.steps.length].doc;
      const edge=after.segments.findLast(e=>e.assignment==='V'||e.assignment==='M'||e.assignment==='F')!;
      if(edge.assignment==='F'){edge.assignment='V';edge.angle=180;}
      else edge.angle=edge.assignment==='M'?-73:73;
      assert.throws(()=>store.lookup(wrong,after),/操作与随课折图不符/);
    }
    for(const original of scenes.animations){
      const p=structuredClone(original);
      const clip=store.animation(p,p.activeStepId);
      assert.ok(validateTutorialAnimation(p,p.activeStepId,clip));
      const step=p.steps.find(s=>s.id===p.activeStepId)!;
      const line=step.annotations!.find(s=>s.kind==='line'&&s.style==='valley')!;
      if(line.kind!=='line')assert.fail();
      line.style='mountain';
      assert.equal(store.animation(p,p.activeStepId),null);
    }
    assert.throws(()=>parseTutorialResults(raw,'other'),/摘要|不符/);
    assert.throws(()=>parseTutorialResults(JSON.stringify({...data,folds:[data.folds[0],data.folds[0]]}),g.projectHash),/唯一/);
  });
}

test('从未附结果的隔离工程捕获初始层序后重开，不将导入的未知层序当作可用结果',()=>{
  const g=JSON.parse(read('stacked-corner.manifest.json')),raw=read(g.project);
  const recording=new DiagramLessonResults(g.projectHash,undefined,true);
  const project=recording.restore(importDiagramProject(raw)),pose=project.steps[0].pose!;
  recording.rememberStart(project);
  assert.throws(()=>recording.encode(),/尚未取得/);
  pose.result=recomputeFlatLayers(pose.result,{solutionIndex:0},pose.sourceDoc);
  recording.rememberStart(project);
  const player=new DiagramLessonResults(g.projectHash,parseTutorialResults(recording.encode(),g.projectHash));
  const restored=player.restore(importDiagramProject(raw));
  assert.deepEqual(restored.steps[0].pose!.result.layers.faceOrders,pose.result.layers.faceOrders);
  const changed=importDiagramProject(raw);changed.steps[0].pose!.result.geometry.vertices[0][0]+=1;
  assert.throws(()=>player.restore(changed),/起始纸面/);
});
