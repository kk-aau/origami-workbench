import {adaptPlaybackCards} from '../../src/tutorial/cardViews';
import test from 'node:test';
import assert from 'node:assert/strict';
import {AuthorHistory,blank,compile,makeModule,makeStep} from '../../src/tutorial/author/draft';
import {copyStep} from '../../src/tutorial/author/commands';
import {decodeDraft,encodeDraft} from '../../src/tutorial/author/storage';
import {bindWorkFrame} from '../../src/tutorial/author/workEditing';
import {recordingCandidates,generateRecording} from '../../src/tutorial/author/recordingCandidates';
import {checkRecordingReply,type RecordingFact,type RecordingStatus} from '../../src/tutorial/author/recording';
import {checkedSources,signature} from '../../src/tutorial/author/sources';
import {linearFlow} from '../../src/tutorial/graphFlow';
import {adaptLegacyControlViews} from '../../src/tutorial/library/controlViews';
import {sameFrame,parseStepWork,type WorkFrame} from '../../src/tutorial/workFrames';
import {semanticLocator} from '../../src/tutorial/targets/semantic';
import {projectMenuParent} from '../../src/tutorial/targets/controlAccess';
import type {TargetRef} from '../../src/tutorial/contracts';
import {thumbPath} from '../../src/app/scrollTracks';
import {expectsFixedPrompt,stepCommandTarget} from '../../src/tutorial/stepCommand';

const sheet={workspaceId:'diagram',documentRef:'sheet',viewportId:'diagram-window'};
const source={workspace:'diagram' as const,document:'sheet',hash:'1'.repeat(64),viewports:['diagram-window']};
const before:WorkFrame={workspace:'diagram',project:source.hash,controls:'2'.repeat(64),viewportId:'diagram-main',tool:'select',style:'valley',comparison:false,stepIndex:0};
const line={...before,tool:'line',controls:'3'.repeat(64)};
const drawn={...line,project:'4'.repeat(64)};
const control=(anchor:string):TargetRef=>({...sheet,id:'control',kind:'ui',phase:'main',locator:semanticLocator({anchor,role:'control',label:'线段'})});
const status:RecordingStatus={recordId:'demo',epoch:2,phase:'review',count:1,area:'diagram',reason:'',sources:[source]};
const fact:RecordingFact={seq:1,epoch:1,actionId:'trusted',ms:12,area:'diagram',viewport:'diagram-window',
 action:{kind:'activation'},targets:[control('diagram.tool.line')],work:{before,after:line},controlLabel:'线段'};

test('scroll guidance starts at the measured thumb centre and stays within its actual travel',()=>{
 assert.deepEqual(thumbPath(78,238.40625,78,421,0,327,481),[197.203125,379.796875]);
 assert.deepEqual(thumbPath(260.59375,238.40625,78,421,327,327,-600),[379.796875,197.203125]);
 assert.deepEqual(thumbPath(20,40,20,240,0,1000,100),[40,60]);
 assert.equal(thumbPath(20,40,20,40,0,0,20),undefined);
 assert.equal(thumbPath(20,40,20,240,0,1000,-100),undefined);
});

test('旧稿仅相邻的同状态双下一步可将首次真实固定提示作为独立操作',()=>{
 const d=blank(),target=control('diagram.step.next');
 const old={...fact,targets:[target],work:{before,after:line}};
 const facts=[old,{...old,seq:2,actionId:'second',work:{before:line,after:line}}];
 generateRecording(d,recordingCandidates(facts,[source]),{...status,count:2},false);
 const doc=compile(d);
 assert(expectsFixedPrompt(doc,d.steps[0].id));
 assert(!expectsFixedPrompt(doc,d.steps[1].id));
 doc.steps[1].work!.before={...line,project:drawn.project};
 assert(!expectsFixedPrompt(doc,d.steps[0].id));
 assert.deepEqual(stepCommandTarget({...target,locator:{...target.locator,itemKey:'fixed-guide'}}),target);
});

test('one recorded activation builds a single step with an ID target shared by real modules',async()=>{
 const stepDraft=blank(),rows=recordingCandidates([fact],[source]);
 const proofs=generateRecording(stepDraft,rows,status,false);
 const [s]=stepDraft.steps;
 assert.equal(stepDraft.steps.length,1);assert.equal(stepDraft.targets.length,1);
 assert.deepEqual(stepDraft.targets[0].locator,{locatorVersion:2,windowRole:'workbench',anchor:'diagram.tool.line',role:'control'});
 for(const type of ['highlight','text','mouseGuide','clickCheck']){
   const m=s.modules.find(m=>m.type==='core.'+type);
   assert.deepEqual(m?.targetIds,[stepDraft.targets[0].id]);
 }
 assert.deepEqual(s.work,fact.work);assert.deepEqual(compile(decodeDraft(encodeDraft(stepDraft))).steps[0].work,s.work);
 const verified={[s.id]:{signature:await signature(stepDraft,s),source:proofs.get(s.id)!}};
 s.name='改名';s.modules.find(m=>m.type==='core.text')!.config.body='请点击线段。';
 stepDraft.steps.push(copyStep(s));
 assert.equal((await checkedSources(stepDraft,verified)).length,1);
 stepDraft.targets[0].locator.anchor='diagram.tool.select';
 await assert.rejects(checkedSources(stepDraft,verified),/验证/);
});

test('linear boundaries are shared, undoable, and never inferred from graph storage order',()=>{
 const h=new AuthorHistory(),a=makeStep(sheet),b=makeStep(sheet);
 for(const s of [a,b])s.modules.push(makeModule('core.text'));
 h.change(d=>{d.steps.push(a);bindWorkFrame(d,a.id,'before',before);});
 h.change(d=>{d.steps.push(b);bindWorkFrame(d,b.id,'before',line);});
 assert.deepEqual(h.current.steps[0].work!.after,h.current.steps[1].work!.before);
 h.change(d=>{bindWorkFrame(d,b.id,'after',drawn);});
 h.undo();assert.equal(h.current.steps[1].work?.after,undefined);h.redo();
 assert(sameFrame(drawn,h.current.steps[1].work?.after));
 h.change(d=>{d.flow=linearFlow(d.steps);bindWorkFrame(d,a.id,'after',before);});
 assert(sameFrame(line,h.current.steps[1].work?.before));
 const doc=compile(decodeDraft(encodeDraft(h.current)));
 assert.equal(doc.schemaVersion,3);assert.deepEqual(doc.steps[1].work,{before:line,after:drawn});
});

test('malformed, cross-workspace and position-based work receipts are rejected',()=>{
 const input={recordId:'demo',epoch:2,command:'page',cursor:0};
 const reply={...status,cursor:0,next:1,rows:[fact]};
 assert.doesNotThrow(()=>checkRecordingReply(reply,input));
 for(const v of [{...before,project:'../project'},{...before,controls:'bad'},{...before,screenX:17},{...before,workspace:['diagram']},{...before,viewportId:'x y'}])
   assert.throws(()=>parseStepWork({before:v},'diagram'));
 assert.throws(()=>parseStepWork({before},'edit'));
 assert.throws(()=>checkRecordingReply({...reply,rows:[{...fact,work:{before}}]},input));
 assert.throws(()=>checkRecordingReply({...reply,rows:[{...fact,controlLabel:'a'.repeat(81)}]},input));
 assert.throws(()=>checkRecordingReply({...reply,rows:[{...fact,work:{before,after:{workspace:'edit',viewportId:'edit-canvas',tool:'line',style:'V',project:source.hash,controls:before.controls}}}]},input));
});

test('removed toolbar button needs rebinding while the legacy line tool remains reachable',()=>{
 const d=blank(),s=makeStep({...sheet,viewportId:'diagram-toolbar'}),m=makeModule('core.highlight');
 const target={...control('diagram.view.compare'),viewportId:'diagram-toolbar',locator:{anchor:'diagram.view.compare',windowId:'old'}};
 m.targetIds=[target.id];s.modules.push(m);d.steps.push(s);d.targets.push(target);d.names[target.id]='对照';
 const doc=compile(d),items=[{id:'sheet',viewports:['diagram-toolbar']}];
 adaptLegacyControlViews(doc,items);
 assert.throws(()=>adaptPlaybackCards(doc),/重新绑定/);
 assert.equal(doc.steps[0].viewportId,'diagram-toolbar');
 assert.equal(projectMenuParent(doc.targets[0]),undefined);
 const line=compile(d);
 line.steps[0].viewportId=line.targets[0].viewportId='diagram-line-tool';
 line.targets[0].locator.anchor='diagram.tool.line';
 adaptPlaybackCards(line);
 adaptLegacyControlViews(line,items);
 assert.equal(line.steps[0].viewportId,'diagram-window');
 assert.equal(line.targets[0].locator.anchor,'diagram.tool.line');
 assert.equal(projectMenuParent(control('diagram.project.basic')),'diagram.project.menu');
 assert.equal(projectMenuParent(control('diagram.tool.line')),undefined);
 assert.equal(d.steps[0].viewportId,'diagram-toolbar');assert.equal(d.targets[0].locator.windowId,'old');
});
