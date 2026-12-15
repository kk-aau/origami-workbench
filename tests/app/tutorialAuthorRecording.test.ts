import test from 'node:test';
import assert from 'node:assert/strict';
import {recordingCandidates,generateRecording,recordingSummary} from '../../src/tutorial/author/recordingCandidates';
import {blank,compile} from '../../src/tutorial/author/draft';
import {insertPreset,presetModules} from '../../src/tutorial/author/presets';
import {AuthorRecording,recordingLimits,recordingWarnings,checkRecordingReply,requireSameReview,type RecordedAction,type RecordingFact} from '../../src/tutorial/author/recording';
const owner={draftId:'draft',revision:1,owner:'workbench',session:'author',generation:4};
test('author recording binds the owner, epoch, duplicate action, frozen pages and discard',()=>{
 const r=new AuthorRecording('record',owner,'edit',()=>{});assert.ok(!r.owns({...owner,generation:3}));assert.ok(!r.owns({...owner,revision:2}));
 try{r.resume();const epoch=r.epoch;r.add('edit','edit-window','action',{kind:'tool',before:'select',tool:'line'});r.add('edit','edit-window','action',{kind:'tool',before:'line',tool:'select'});
 assert.equal(r.facts.length,1);r.pause();assert.notEqual(epoch,r.epoch);r.add('edit','edit-window','late',{kind:'tool',before:'line',tool:'select'});assert.equal(r.facts.length,2);
 r.resume();assert.throws(()=>r.page(0));r.stop();r.stop();assert.equal(r.page(0).rows.length,3);assert.throws(()=>r.page(4));r.page(0).rows.pop();assert.equal(r.facts.length,3);
 }finally{r.cancel();}assert.equal(r.facts.length,0);
});
test('author recording stops with a diagnostic at the confirmed fact budget',()=>{
 const r=new AuthorRecording('limited',owner,'edit',()=>{});try{r.resume();for(let i=0;i<=recordingLimits.facts;i++)r.add('edit','edit-window',String(i),{kind:'tool',before:'select',tool:'line'});assert.equal(r.phase,'interrupted');assert.equal(r.facts.length,recordingLimits.facts);assert.throws(()=>r.page(0));}finally{r.cancel();}
});
const src={workspace:'edit' as const,document:'practice',hash:'a'.repeat(64),viewports:['edit-canvas']};
const status={recordId:'record',phase:'review' as const,epoch:2,reason:'',count:2,area:'edit' as const,sources:[src]};
test('审阅拒绝断连、票据失效、同名不同内容的来源以及错页',()=>{
 requireSameReview(status,structuredClone(status));
 for(const change of [{phase:'cancelled' as const},{epoch:3},{recordId:'other'},{count:3},{sources:[]},{sources:[{...src,hash:'b'.repeat(64)}]},{sources:[{...src,viewports:['other']}]}]){
  assert.throws(()=>requireSameReview(status,{...status,...change}));
 }
});
test('录制只在限额中断且有完整记录时允许主动送审，取消或真实故障不能恢复',()=>{
 const r=new AuthorRecording('bounded',owner,'edit',()=>{});
 const oversized:RecordedAction={kind:'selection',members:Array.from({length:512},(_,i)=>'x'.repeat(245)+i)};
 try{
  r.sources.push(src);r.resume();r.add('edit','edit-window','ok',{kind:'observation'});r.add('edit','edit-window','huge',oversized);
  assert.equal(r.status().limit,'item');assert.throws(()=>r.page(0));r.stop();
  assert.deepEqual(r.page(0).rows.map(row=>row.actionId),['ok']);
  const draft=blank(),rows=recordingCandidates(r.page(0).rows,r.sources);
  assert.equal(draft.steps.length,0);generateRecording(draft,rows,r.status(),false);assert.equal(draft.steps.length,1);
  r.cancel();assert.throws(()=>r.stop());assert.throws(()=>r.page(0));
 }finally{r.cancel();}
 const fault=new AuthorRecording('fault',owner,'edit',()=>{});
 try{
  fault.resume();fault.add('edit','edit-window','ok',{kind:'observation'});fault.interrupt('已达到证据容量限制');
  assert.throws(()=>fault.stop());assert.throws(()=>fault.page(0));
 }finally{fault.cancel();}
 const empty=new AuthorRecording('empty',owner,'edit',()=>{});
 try{empty.resume();empty.add('edit','edit-window','huge',oversized);assert.throws(()=>empty.stop());}
 finally{empty.cancel();}
});
test('达到总容量只审阅前段，分页不超过回执预算，条目不会拆半',()=>{
 const r=new AuthorRecording('bytes',owner,'edit',()=>{});
 try{
  r.sources.push(src);r.resume();
  const action:RecordedAction={kind:'selection',members:Array.from({length:350},(_,i)=>'a'.repeat(220)+i)};
  for(let i=0;i<200&&r.phase==='recording';i++)r.add('edit','edit-canvas','s'+i,action);
  assert.equal(r.status().limit,'bytes');assert.ok(r.used<=recordingLimits.bytes);assert.ok(r.facts.length>100);r.stop();
  let cursor=0;while(cursor<r.facts.length){
   const page=r.page(cursor);checkRecordingReply(page,{command:'page',epoch:r.epoch,recordId:r.id,cursor});
   assert.ok(page.next>cursor);for(const item of page.rows)assert.deepEqual(item.action,action);cursor=page.next;
  }
 }finally{r.cancel();}
});
test('录制暂停不计时，超时事件不能挤进冻结记录，暂停边界不能覆盖上限状态',t=>{
 let now=10;t.mock.method(performance,'now',()=>now);
 const r=new AuthorRecording('clock',owner,'edit',()=>{});
 try{
  r.resume();now+=100;r.pause();now+=recordingLimits.activeMs;assert.equal(r.status().activeMs,100);
  r.resume();now+=recordingLimits.activeMs;r.pause();assert.equal(r.status().limit,'time');
  assert.equal(r.phase,'interrupted');r.stop();assert.equal(r.page(0).rows.length,2);
 }finally{r.cancel();}
});
function facts(...actions:RecordedAction[]):RecordingFact[]{return actions.map((action,i)=>({action,seq:i+1,epoch:1,area:'edit',viewport:'edit-canvas',ms:i,actionId:'action-'+i}));}
const draw:RecordedAction={kind:'draw',a:[0,0],b:[300,300],assignment:'V',before:'revision-1',after:'revision-2',members:['left','right'],tolerance:1};
test('三类限额分别在八成提示，回执和可靠前段保留来源与数量校验',()=>{
 const r=new AuthorRecording('warning',owner,'edit',()=>{});
 try{
  r.sources.push(src);r.resume();assert.deepEqual(recordingWarnings(r.status()),[]);
  assert.deepEqual(recordingWarnings({activeMs:1440000,count:1600,usedBytes:7*1048576}),['时长','条数','容量']);
  const input={command:'status',recordId:r.id};
  for(const invalid of [{activeMs:-1},{usedBytes:recordingLimits.bytes+1},{limit:'time'}])assert.throws(()=>checkRecordingReply({...r.status(),...invalid},input));
  for(let i=0;i<recordingLimits.facts;i++)r.add('edit','edit-window','e'+i,{kind:'observation'});
  assert.equal(r.status().limit,'facts');assert.equal(r.phase,'interrupted');r.stop();
  const rows=recordingCandidates(r.facts,r.sources);
  assert.throws(()=>generateRecording(blank(),rows,r.status(),false),/500/);
  const selected=rows.slice(0,2);selected[1].manual=true;selected[1].group=selected[0].key;
  assert.deepEqual(recordingSummary(selected),{chosen:2,steps:1,pending:0,excluded:0});
  assert.throws(()=>generateRecording(blank(),selected,{...r.status(),sources:[]},false),/来源缺失/);
 }finally{r.cancel();}
});
test('records reject unsupported input, phantom state changes and inconsistent solve receipts',()=>{
 const r=new AuthorRecording('record',owner,'edit',()=>{});try{r.resume();
 for(const action of [{kind:'assignment',before:'V',assignment:'V'},{kind:'tool',before:'select',tool:'line',text:'private'},{kind:'diagram-start',style:'crease'},{kind:'selection',members:['external/path']},{...draw,members:['left','left']},{kind:'solve',phase:'after',revision:3,state:'step',solved:true,outcome:'failed'}])r.add('edit','edit-canvas','a',action as RecordedAction);
 assert.equal(r.facts.length,0);}finally{r.cancel();}
});
test('UTF-8 bounded pages have monotone cursors, separate controls, defensive copies and epoch checks',()=>{
 const r=new AuthorRecording('record',owner,'edit',()=>{});try{r.resume();for(let i=0;i<120;i++)r.add('edit','edit-canvas','id'+i,{kind:'selection',members:Array.from({length:100},(_,j)=>'edge-example-'+j)});r.stop();
 let cursor=0,pages=0;while(cursor<r.facts.length){const page=r.page(cursor),input={command:'page',epoch:r.epoch,cursor,recordId:r.id};
 checkRecordingReply(page,input);assert(new TextEncoder().encode(JSON.stringify(page)).length<=recordingLimits.page);
 assert.throws(()=>checkRecordingReply(page,{...input,epoch:0}));assert.throws(()=>checkRecordingReply(page,{...input,command:'stop'}));assert.throws(()=>checkRecordingReply({...page,next:cursor},input));cursor=page.next;pages++;}assert(pages>1);}finally{r.cancel();}
});
test('candidate attribution requires the full actual edge set, honors undo and never infers redo',()=>{
 const f=facts(draw,{kind:'selection',members:['right']},{kind:'selection',members:['right','left']},{kind:'undo',before:'revision-2',after:'revision-1'},{kind:'redo',before:'revision-1',after:'revision-2'},{kind:'selection',members:['right','left']});
 const rows=recordingCandidates(f,[src]);assert.deepEqual(rows,recordingCandidates(structuredClone(f),[src]));assert.deepEqual(rows.map(r=>r.include),[false,false,false,false,false,false]);assert.equal(rows[2].producer,1);assert.equal(rows[5].producer,undefined);
});
test('failed solve and discontinuity stay diagnostic even when followed by an apparently valid receipt',()=>{
 const rows=recordingCandidates(facts({kind:'solve',phase:'after',revision:2,state:'s',solved:false,outcome:'cancelled'},{kind:'boundary',reason:'model-changed'},draw),[src]);assert(rows.every(row=>!row.include&&row.issue));
});
test('dynamic draft generation requires consent, a live producer and ordinary editable registry modules',()=>{
 const rows=recordingCandidates(facts(draw,{kind:'selection',members:['right','left']}),[src]);assert.throws(()=>generateRecording(blank(),rows,status,false),/Schema 3/);
 assert.throws(()=>generateRecording(blank(),rows.slice(1),status,true),/依赖/);const d=blank();generateRecording(d,rows,status,true);assert(d.flow);assert.equal(d.steps.length,2);assert(!JSON.stringify(compile(d)).includes('"left"'));assert.throws(()=>generateRecording(d,rows,status,true),/终点出口/);
});
test('an unsupported recorded tool remains pending after serialization, compilation refuses it',()=>{
 const rows=recordingCandidates(facts({kind:'tool',before:'select',tool:'bisector'}),[src]),d=blank();generateRecording(d,rows,status,false);const reopened=JSON.parse(JSON.stringify(d));assert(reopened.steps[0].authorIssue);assert.throws(()=>compile(reopened));
});
test('two preset instances remap feedback ids and preserve existing compound conditions by default',()=>{
 const a=presetModules('绘制折痕'),b=presetModules('绘制折痕');assert.notEqual(a.detector!.id,b.detector!.id);assert.equal(a.modules.find(m=>m.type==='core.feedback')?.config.sourceModule,a.detector!.id);
 const d=blank();generateRecording(d,recordingCandidates(facts(draw),[src]),status,false);const step=d.steps[0];const first=structuredClone(step.completion);insertPreset(step,'设置山谷折','all');const compound=structuredClone(step.completion);assert.notDeepEqual(first,compound);insertPreset(step,'切换工具');assert.deepEqual(step.completion,compound);
});
