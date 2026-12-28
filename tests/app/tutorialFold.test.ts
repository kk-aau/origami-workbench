import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {importDiagramProject} from '../../src/app/diagramProject';
import {hydrateTutorialFold,prepareTutorialFold} from '../../src/app/tutorialFold';

function lesson(name:string){
  const project=importDiagramProject(readFileSync(new URL('../../src/tutorial/library/guides/'+name+'.project.json',import.meta.url),'utf8'));
  return project.steps[0].pose!;
}

for(const name of ['fold-effects','stacked-corner'])test(name+' 教材首帧保留原始起始面和折后坐标',()=>{
  const pose=lesson(name),doc=pose.sourceDoc;
  const baked=prepareTutorialFold(doc,undefined,undefined,pose.result.geometry.startingFace);
  assert.deepEqual(baked.geometry.vertices,pose.result.geometry.vertices);
  assert.equal(baked.layers.selfDiagnosis?.status,'verified');
  assert.equal(pose.result.layers.status,'unknown');
  const current={...doc,name:'学员',segments:doc.segments.map((s,i)=>({...s,id:'student-'+i}))};
  const restored=hydrateTutorialFold(current,JSON.parse(JSON.stringify(baked)));
  assert.deepEqual(restored.layers,baked.layers);
  assert.equal(restored.geometry.graph!.file_title,current.name);
  restored.geometry.vertices[0][0]+=5;
  assert.notDeepEqual(restored.geometry.vertices,baked.geometry.vertices);
});

test('反射固定侧后重新认证，拒绝损坏的层序、材料和几何',()=>{
  const previous=lesson('stacked-corner'),doc=previous.sourceDoc;
  const baked=prepareTutorialFold(doc,{point:[160,140],matrix:[-1,0,0,1,200,0]},previous);
  assert.equal(baked.layers.selfDiagnosis?.status,'verified');
  assert.deepEqual(hydrateTutorialFold(doc,structuredClone(baked)).layers,baked.layers);
  const invalid=structuredClone(baked);
  invalid.layers.faceOrder!.reverse();
  assert.throws(()=>hydrateTutorialFold(doc,invalid));
  const unverified=structuredClone(baked);
  delete unverified.layers.selfDiagnosis;
  assert.throws(()=>hydrateTutorialFold(doc,unverified));
  const moved=structuredClone(baked);
  moved.geometry.vertices[0][0]+=20;
  assert.throws(()=>hydrateTutorialFold(doc,moved));
  const changed=structuredClone(doc);
  changed.segments.find(s=>s.assignment==='V')!.assignment='M';
  assert.throws(()=>hydrateTutorialFold(changed,baked));
});
