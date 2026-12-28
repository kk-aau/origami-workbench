import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compile} from '../../src/tutorial/author/draft';
import {decodeDraft} from '../../src/tutorial/author/storage';
import {blockedDiagramCommand,guardDiagramEntry} from '../../src/tutorial/stepCommand';
import {PracticeHistory,type PracticeFrame} from '../../src/components/tutorialAuthor/practiceHistory';
import {blankDoc} from '../../src/app/state';
import {importDiagramProject} from '../../src/app/diagramProject';
import {DiagramLessonResults,parseTutorialResults} from '../../src/app/tutorialResults';
import {lesson4Transitions} from '../../scripts/bake-multilayer-guide';

const read=(file:string)=>readFileSync('src/tutorial/library/guides/'+file,'utf8');
const guide=JSON.parse(read('multilayer-valley.manifest.json'));
const lesson=compile(decodeDraft(read(guide.draft)));
const address={owner:'main',sessionId:'lesson',stepEntryId:'1',generation:0,workspaceId:'diagram',
  documentRef:lesson.steps[0].documentRef,viewportId:'diagram-main'};
const linear=(n:number,arrival?:'completed'|'back'|'replay'|'retry')=>({
  stepId:lesson.steps[n-1].id,stepIndex:n-1,address:{...address,stepEntryId:String(n)},arrival,
});
const frames=(name:string)=>new Map<string,PracticeFrame>([['edit',{edit:blankDoc(name,200,200)}]]);
test('第四课按环节保存进场状态，跨折序步回退、重播和重试使用同一份进场状态',()=>{
  const history=new PracticeHistory();
  const results=new DiagramLessonResults(guide.projectHash,parseTutorialResults(read(guide.baked),guide.projectHash));
  const {selected,drawn,anchored}=lesson4Transitions(results.restore(importDiagramProject(read(guide.project))));
  const id=address.documentRef;
  const start=new Map([[id,{diagram:selected}]]);
  history.enter(linear(11)).remember(start);
  for(let n=12;n<=15;n++)history.enter(linear(n,'completed')).remember(new Map([[id,{diagram:n===15?anchored:drawn}]]));
  history.enter(linear(16,'completed'));
  for(let n=15;n>11;n--)assert.equal(history.enter(linear(n,'back')).saved?.documents.get(id)?.diagram,n===15?anchored:drawn);
  for(const action of ['back','retry','replay'] as const){
    const entry=history.enter(linear(11,action));
    assert.equal(entry.saved?.documents,start);
    const project=structuredClone(entry.saved!).documents.get(id)!.diagram!;
    assert.equal(project.steps.length,2);
    assert.equal(project.activeStepId,project.steps[1].id);
    assert.deepEqual(project.steps[1].foldLink?.selectedFaces,[0,2]);
    assert.equal(project.steps[1].annotations?.length??0,0);
    entry.remember(new Map([[id,{diagram:drawn}]]));
  }
  assert.equal(history.enter(linear(12,'completed')).saved,undefined);
  assert.equal(history.enter(linear(12,'retry')).saved,undefined);
  assert.equal(history.enter({...linear(11,'back'),address:{...address,sessionId:'another'}}).saved,undefined);
});
test('图流程重复访问同一节点时按实际路径恢复，回退后废弃旧分支',()=>{
  const history=new PracticeHistory();
  const visit=(path:string[],action:string)=>history.enter({stepIndex:1,stepId:path.at(-1),address,
    graph:{path,transitions:[{action}]}});
  const first=frames('初次'),next=frames('第二次');
  visit(['a'],'completed').remember(first);
  visit(['a','a'],'completed').remember(next);
  visit(['a','a','b'],'completed').remember(frames('末尾'));
  assert.equal(visit(['a','a'],'back').saved?.documents,next);
  assert.equal(visit(['a','a'],'replay').saved?.documents,next);
  assert.equal(visit(['a'],'back').saved?.documents,first);
  assert.equal(visit(['a','a'],'completed').saved,undefined);
  assert.equal(visit(['a','a','b'],'retry').saved,undefined);
});
test('第四课观察结果时不能再生成第 4 步，提示选固定侧和实际进入下一步仍可用',()=>{
  const id=address.documentRef;
  for(const n of [3,9,11,13,14,15,16]){
    const release=guardDiagramEntry(id,lesson.steps[n-1],undefined,lesson);
    try{
      assert.equal(!!blockedDiagramCommand(id,'next'),![3,13,15].includes(n),String(n));
      assert.equal(blockedDiagramCommand('作品','next'),undefined);
    }finally{release();}
    assert.equal(blockedDiagramCommand(id,'next'),undefined);
  }
});
