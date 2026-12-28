import {Repository,parseIndex} from '../../src/tutorial/library/repository';
import test from 'node:test';
import assert from 'node:assert/strict';
import {blank,makeModule,makeStep,compile} from '../../src/tutorial/author/draft';
import {findTrialBake,saveTrialBake} from '../../src/tutorial/library/trialBake';
import {sha} from '../../src/tutorial/library/identity';

function fixture(){
  const draft=blank(),step=makeStep({workspaceId:'diagram',documentRef:'doc',viewportId:'diagram-main'});
  step.modules.push(makeModule('core.text'));
  draft.steps.push(step);
  const sources=[{workspace:'diagram' as const,document:'doc',hash:'a'.repeat(64),viewports:['diagram-main','diagram-window']}];
  const rows=new Map<string,string>();
  const open=()=>({
    async head(k:string){return rows.get(k)??null;},
    async cas(k:string,expected:string|null,t:string){
      assert.match(k,/^attempt-[a-f0-9]{64}$/);
      if((rows.get(k)??null)!==expected)return false;
      rows.set(k,t);return true;
    },
    async put(t:string){const h=await sha(t);rows.set('blob-'+h,t);return h;},
    async raw(h:string){const t=rows.get('blob-'+h)!;assert.equal(await sha(t),h);return t;}
  });
  return {open,rows,sources,draft,doc:compile(draft)};
}
test('试播成果跨窗口复用，分类和视口顺序不影响，来源、视口和业务变化失效',async()=>{
  const {open,rows,sources,doc}=fixture();
  assert.equal(await findTrialBake(open(),doc,sources),undefined);
  const h=await saveTrialBake(open(),doc,sources,'{"frame":1}');
  assert.equal(await findTrialBake(open(),{...doc,metadata:{guideTopics:['x']}},[{...sources[0],viewports:[...sources[0].viewports].reverse()}]),h);
  assert.equal(await findTrialBake(open(),doc,[{...sources[0],hash:'b'.repeat(64)}]),undefined);
  assert.equal(await findTrialBake(open(),doc,[{...sources[0],viewports:['diagram-main']}]),undefined);
  assert.equal(await findTrialBake(open(),{...doc,title:'new'},sources),undefined);
  assert.equal(await findTrialBake(open(),{...doc,steps:doc.steps.map(s=>({...s,name:'changed'}))},sources),undefined);
  assert.equal(rows.size,2);
  rows.set('blob-'+h,'{}');
  assert.equal(await findTrialBake(open(),doc,sources),undefined);
});
test('试播写入冲突不能覆盖已确认指针，替换后旧内容仍可读',async()=>{
  const {open,sources,doc}=fixture();
  const h=await saveTrialBake(open(),doc,sources,'{}');
  await assert.rejects(saveTrialBake({...open(),cas:async()=>false},doc,sources,'[]'));
  assert.equal(await findTrialBake(open(),doc,sources),h);
  const next=await saveTrialBake(open(),doc,sources,'[]');
  assert.equal(await findTrialBake(open(),doc,sources),next);
  assert.equal(await open().raw(h),'{}');
});


test('同稿新增绑定保留旧正式版本，重开目录校验摘要',async()=>{
  const {sources,rows,draft}=fixture();
  const repo:Repository=Object.create(Repository.prototype);
  repo.head=async k=>rows.get(k)??null;
  repo.cas=async(k,old,text)=>{
    if((rows.get(k)??null)!==old)return false;
    rows.set(k,text);return true;
  };
  const first=await repo.publish(await repo.save(draft),draft,sources[0].hash,sources);
  const h=await saveTrialBake(repo,compile(draft),sources,'{}');
  await repo.publish(first,draft,sources[0].hash,sources,h);
  const releases=(await repo.list())[0].releases;
  assert.deepEqual(releases[0],first.releases[0]);
  assert.equal(releases[0].baked,undefined);
  assert.equal(releases[1].baked,h);
  assert.equal(releases[1].number,2);
  releases[1].baked='invalid';
  assert.throws(()=>parseIndex(JSON.stringify({version:1,revision:1,entries:[{...first,releases}]})));
});
