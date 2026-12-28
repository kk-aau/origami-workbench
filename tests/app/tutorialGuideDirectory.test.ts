import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,readdirSync} from 'node:fs';
import {DIAGRAM_LESSONS} from '../fixtures/legacyDiagramLessons';
import {decodeDraft} from '../../src/tutorial/author/storage';
import {compile} from '../../src/tutorial/author/draft';
import type {GuideAsset} from '../../src/tutorial/library/builtins';
import type {Entry,Release} from '../../src/tutorial/library/repository';
import {filterGuides,listTopics,localGuide,systemGuides,type GuideFilter} from '../../src/components/tutorialAuthor/guideCatalog';
import {readDirectory} from '../../src/components/tutorialAuthor/guideReadings';

const folder='tests/fixtures/legacy-tutorial-guides/';
test('正式目录保留第一课，第二课对比全部纸层和只折表层',()=>{
 const path='src/tutorial/library/guides/';
 const installed=systemGuides(readdirSync(path).filter(f=>f.endsWith('.manifest.json')).map(f=>JSON.parse(readFileSync(path+f,'utf8'))),[]);
 assert.deepEqual(installed.map(row=>row.title).sort(),['认识折叠和预折的区别','两层一起折，还是只折表层？','看懂纸层，调整遮挡顺序','一条谷线折起右侧两层纸'].sort());
 assert.equal(filterGuides(installed,{...all,area:'diagram',topic:'选面与纸层',query:'表层'}).length,1);
 assert.equal(filterGuides(installed,{...all,area:'diagram',topic:'基础操作',query:'折叠 预折'}).length,1);
});
const guides:GuideAsset[]=readdirSync(folder).filter(f=>f.endsWith('.manifest.json')).map(f=>JSON.parse(readFileSync(folder+f,'utf8')));
const rows=systemGuides(guides,DIAGRAM_LESSONS);
const all:GuideFilter={area:'',topic:'',section:'all',query:''};
const source=guides.find(g=>g.workspace==='edit')!;
const doc=compile(decodeDraft(readFileSync(folder+source.draft,'utf8')));
const release:Release={id:source.releaseId,digest:source.digest,draft:source.draftHash,steps:source.steps,number:1,created:'2026-12-25'};
const entry:Entry={id:crypto.randomUUID(),workspaces:['diagram'],title:'未启用的过程图教程',draft:'f'.repeat(64),steps:9,
  rev:1,updated:'',tags:['仅供作者的草稿标签'],archived:false,releases:[release]};

test('历史兼容 · 目录不改动内置内容，旧版可用的三份教程各有独立入口',()=>{
  assert.equal(rows.length,guides.length+DIAGRAM_LESSONS.filter(l=>!l.withdrawn).length);
  assert.equal(new Set(rows.map(r=>r.id)).size,rows.length);
  assert.deepEqual(rows.filter(r=>r.kind==='classic').map(r=>r.id).sort(),['cp','fold','symbols']);
  assert.deepEqual(rows.filter(row=>row.kind==='builtin').map(row=>row.title).sort(),guides.map(g=>g.title).sort());
  assert.equal(rows[0].id,'fold');
});
test('按工作区与操作主题求交集，支持多词、同义词与全角 CP 搜索',()=>{
  const filter={...all,area:'diagram',topic:'折线绘制'};
  const strokes=filterGuides(rows,filter);
  assert(strokes.length>1&&strokes.every(r=>r.areas.includes('diagram')&&r.topics.includes(filter.topic)));
  assert.deepEqual(filterGuides(rows,{...filter,query:' 画线   山折 '}).map(r=>r.title),['03 从右上向左下画山折线']);
  assert.deepEqual(filterGuides(rows,{...all,query:'ＣＰ 视图变换'}).map(r=>r.id),['cp']);
  assert.equal(filterGuides(rows,{...all,area:'edit',query:'折序绘图'}).length,0);
  assert.equal(filterGuides(rows,{...all,query:'固定纸面'})[0].id,'fold');
  assert.equal(filterGuides(rows,{...all,area:'sim'}).length,0);
});
test('未提供的教案主题可以为空，启用真实本地内容后按版本自动分类',()=>{
  const topic='过程图编排';
  assert.equal(listTopics('diagram',rows).find(t=>t.name===topic)?.count,0);
  const guide=localGuide(entry,release,doc);
  assert.deepEqual(guide.areas,['edit']);assert.equal(guide.title,doc.title);
  assert.equal(guide.count,doc.steps.length);
  assert.equal(filterGuides([guide],{...all,query:'草稿标签'}).length,0);
  const both=localGuide(entry,release,{...doc,title:'插入过程图',steps:[...doc.steps,{...doc.steps[0],workspaceId:'diagram'}]});
  assert.equal(listTopics('diagram',[both]).find(t=>t.name===topic)?.count,1);
  assert.equal(filterGuides([both],{...all,section:'local',area:'edit'}).length,1);
  assert.equal(filterGuides([both],{...all,section:'started'}).length,0);
});
test('草稿、存档和兼容记录不进入可学习列表，单条损坏不阻塞其余教程',async()=>{
  const entries=[{...entry,releases:[]},{...entry,archived:true},{...entry,compatibility:'v1'},
    {...entry,id:crypto.randomUUID(),releases:[{...release,digest:'0'.repeat(64)}]},entry];
  const result=await readDirectory({index:async()=>({entries,revision:1,version:1}),
    definition:async r=>{if(r.digest!==release.digest)throw Error('missing');return doc;},
    head:async()=>null},[],new AbortController().signal);
  assert.deepEqual(result.rows.map(r=>r.id),[entry.id]);
  assert(result.warnings.some(s=>s.includes('1 份')));
});
test('已启用版本的显式主题优先，忽略重复、未知和其他工作区的主题',()=>{
  const draft=decodeDraft(readFileSync(folder+source.draft,'utf8'));
  draft.metadata={...draft.metadata,guideTopics:['网格与吸附','网格与吸附','视图变换','过程图编排','未知']};
  const row=localGuide(entry,release,compile(draft));
  assert.deepEqual(row.topics,['网格与吸附','视图变换']);
  assert.equal(filterGuides([row],{...all,area:'edit',topic:'基础操作'}).length,0);
  assert.equal(filterGuides([row],{...all,area:'edit',topic:'视图变换'}).length,1);
});
