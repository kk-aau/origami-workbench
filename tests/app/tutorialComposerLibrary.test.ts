import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {builtinCopy,importLibraryDraft,libraryContents,openLibraryDraft} from '../../src/components/tutorialAuthor/composerLibraryData';
import {compile} from '../../src/tutorial/author/draft';
import {decodeDraft,fileLimit} from '../../src/tutorial/author/storage';
import type {GuideAsset} from '../../src/tutorial/library/builtins';
import type {Entry} from '../../src/tutorial/library/repository';

const directory='tests/fixtures/legacy-tutorial-guides/';
const guides:GuideAsset[]=readdirSync(directory).filter(name=>name.endsWith('.manifest.json'))
  .map(name=>JSON.parse(readFileSync(directory+name,'utf8')));
const guide=guides.find(g=>g.workspace==='edit')!;
const raw=readFileSync(directory+guide.draft,'utf8');
function entry(fields:Partial<Entry>={}):Entry{
  return {id:crypto.randomUUID(),title:'我的练习',updated:'2026-12-22T10:24:17.002Z',archived:false,
    rev:1,steps:3,draft:guide.draftHash,workspaces:['diagram'],tags:[],releases:[],...fields};
}

test('首次浏览显示全部内置和最近修改的个人教程，归档只计数，原目录顺序不变',()=>{
  const saved=entry(),latest=entry({title:'最新',updated:'2026-12-24T10:24:17.002Z',workspaces:[]});
  const archived=entry({archived:true}),older=entry({compatibility:'旧版',updated:'2026-12-18T12:31:00Z'});
  const source=[saved,archived,latest,older],before=structuredClone(source);
  const result=libraryContents(source,guides,'','');
  assert.deepEqual(source,before);
  assert.deepEqual(result.local,[latest,saved,older]);
  assert.equal(result.archived,1);
  assert.deepEqual(result.builtin.map(g=>g.id).sort(),guides.map(g=>g.id).sort());
  assert.equal(libraryContents([],guides,'','').local.length,0);
});

test('搜索教程名、标签、简介和真实工作区，多工作区与空结果可区分',()=>{
  const both=entry({title:'CP 练习',workspaces:['edit','diagram'],tags:['两次对折']});
  const source=[both,entry(),entry({archived:true,tags:both.tags})];
  for(const query of [' cp ','两次对折','折痕编辑']){
    assert.deepEqual(libraryContents(source,guides,query,'edit').local,[both]);
  }
  assert.deepEqual(libraryContents(source,guides,guide.summary,'edit').builtin,[guide]);
  assert.deepEqual(libraryContents(source,guides,guide.title,'diagram').builtin,[]);
  assert.deepEqual(libraryContents(source,guides,'不存在的名称','').local,[]);
});

test('历史内置教程的副本可独立编辑，草稿身份不同且可编译，无仓库写入',()=>{
  for(const asset of guides){
    const draft=decodeDraft(readFileSync(directory+asset.draft,'utf8'));
    const original=structuredClone(draft),copy=builtinCopy(draft);
    assert.notEqual(copy.id,draft.id);
    assert.equal(copy.title,draft.title+' 副本');
    assert.equal(compile(copy).steps.length,asset.steps);
    copy.steps[0].name='我的修改';
    assert.deepEqual(draft,original);
  }
});

test('继续编辑复用工作草稿和验证记录，损坏、只读及归档不退回空草稿',async()=>{
  const source={hash:guide.projectHash,viewports:['edit-line-tool'],workspace:'edit',document:'practice'};
  const metadata={step1:{signature:'a'.repeat(64),source}};
  const current=entry({releases:[{id:guide.releaseId,number:1,steps:2,created:guide.revision,draft:'b'.repeat(64),digest:guide.digest}],authorSources:'c'.repeat(64)});
  const repo={draft:async(e:Entry)=>{assert.equal(e.draft,guide.draftHash);return decodeDraft(raw);},
    raw:async(hash:string)=>{assert.equal(hash,current.authorSources);return JSON.stringify(metadata);}};
  const loaded=await openLibraryDraft(repo,current);
  assert.deepEqual(loaded.draft,decodeDraft(raw));
  assert.deepEqual(loaded.verified,metadata);
  await assert.rejects(openLibraryDraft(repo,entry({archived:true})),/管理/);
  await assert.rejects(openLibraryDraft(repo,entry({compatibility:'旧版'})),/管理/);
  for(const text of ['null','[]','{"id":{}}','{invalid']){
    await assert.rejects(openLibraryDraft({...repo,raw:async()=>text},current));
  }
});

test('导入只解析有效草稿，保留文档和布局，损坏、非法编码和超限均拒绝',async()=>{
  const loaded=await importLibraryDraft(new File(['\uFEFF'+raw],'草稿.json'));
  assert.deepEqual(loaded,decodeDraft(raw));
  for(const invalid of ['{','{}','{"version":1,"format":"zhezhi-tutorial-package"}',new Uint8Array([255])]){
    await assert.rejects(importLibraryDraft(new File([invalid],'错误.json')));
  }
  await assert.rejects(importLibraryDraft(new File([new Uint8Array(fileLimit+1)],'过大.json')),/8 MiB/);
});
