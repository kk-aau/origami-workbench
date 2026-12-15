import assert from 'node:assert/strict';
import test from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {RecordingReview} from '../../src/components/tutorialAuthor/RecordingReview';
import {recordingReviewSummary} from '../../src/components/tutorialAuthor/recordingReviewSummary';
import {blank} from '../../src/tutorial/author/draft';
import type {RecordedAction,RecordingFact,RecordingStatus} from '../../src/tutorial/author/recording';
import {generateRecording,recordingCandidates} from '../../src/tutorial/author/recordingCandidates';

const status:RecordingStatus={recordId:'demo',phase:'review',epoch:2,reason:'',count:3,area:'edit',
 sources:[{workspace:'edit',document:'practice',hash:'a'.repeat(64),viewports:['edit-canvas']}]};
function candidates(...actions:RecordedAction[]){
 const facts=actions.map((action,i):RecordingFact=>({action,seq:i+1,epoch:1,area:'edit',viewport:'edit-canvas',ms:i,actionId:'a-'+i}));
 return recordingCandidates(facts,status.sources);
}
const draw:RecordedAction={kind:'draw',a:[0,0],b:[300,300],assignment:'V',before:'before',after:'after',members:['edge'],tolerance:1};
const undo:RecordedAction={kind:'undo',before:'after',after:'before'};

test('真实撤销配对后先呈现将生成的步骤及学员提示，审阅不写草稿且保留证据',()=>{
 const rows=candidates({kind:'tool',before:'select',tool:'line'},draw,undo);
 const draft=blank(),before=structuredClone(rows);
 const html=renderToStaticMarkup(createElement(RecordingReview,{rows,status,busy:false,set:()=>assert.fail(),confirm:async()=>assert.fail(),repick:async()=>assert.fail()}));
 assert.deepEqual(rows,before);
 assert.match(html,/预计生成 1 步/);
 assert.match(html,/第 1 步 · 切换线段工具/);
 assert.match(html,/请选择线段工具/);
 assert.match(html,/你撤销了刚画的线，所以绘线和撤销都不会成为教学步骤/);
 assert.ok(html.indexOf('预计生成')<html.indexOf('全部操作'));
 assert.match(html,/<details class="record-source">[\s\S]*起始工程摘要[\s\S]*a{64}/);
 assert.equal(html.match(/data-record-fact/g)?.length,3);
 assert.equal(draft.steps.length,0);
 generateRecording(draft,rows,status,false);
 assert.deepEqual(draft.steps.map(s=>s.name),['切换线段工具']);
});

test('手动重新纳入绘线及不匹配的撤销都不再提示两项同时略过',()=>{
 const rows=candidates(draw,undo);
 assert.equal(recordingReviewSummary(rows).steps,0);
 rows[0].manual=true;rows[0].include=true;rows[0].name='观察纸面';
 for(const input of [rows,candidates(draw,{...undo,before:'different'})]){
  const summary=recordingReviewSummary(input);
  assert.equal(summary.steps,1);assert.equal(summary.first,input[0]);
  assert.doesNotMatch(summary.reasons.join(''),/你撤销了刚画的线/);
 }
});

test('合并、改名、取消选择、暂停和计算取消分别反映在摘要中',()=>{
 const rows=candidates({kind:'boundary',reason:'paused'},{kind:'boundary',reason:'resumed'},
  {kind:'solve',phase:'before',solved:false,outcome:'cancelled',state:'state',revision:1},
  {kind:'observation'},{kind:'observation'});
 rows[3].name='读工具栏';rows[3].text='先看这里';rows[4].manual=true;rows[4].group=rows[3].key;
 const summary=recordingReviewSummary(rows);
 assert.deepEqual([summary.steps,summary.chosen,summary.excluded],[1,2,3]);
 assert.equal(summary.first?.name,'读工具栏');assert.equal(summary.first?.text,'先看这里');
 assert.equal(summary.reasons.length,2);assert.match(summary.reasons.join(''),/暂停.*计算已取消/);
 rows[3].include=false;rows[4].include=false;
 assert.equal(recordingReviewSummary(rows).first,undefined);
});
