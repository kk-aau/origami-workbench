import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {Catalog22,readManifest22,unpack22} from '../../src/app/explori/catalog';
import {assignment22,example22,name22,output22,sameCandidate22} from '../../src/app/explori/design';
import {newDesign22,readDesign22} from '../../src/app/explori/document';
import {branches22} from '../../src/app/explori/sketch';
import {inspect22} from '../../src/app/explori/flat';
import {importDocument} from '../../src/core/formats';

const file=(name:string)=>new URL('../../public/explori/'+name,import.meta.url);
async function setup(){
  const design={...newDesign22(),tree:example22('four')};
  const meta=readManifest22(JSON.parse(await readFile(file('catalog.json'),'utf-8')));
  const library=await Catalog22.open(meta,async part=>unpack22(new Uint8Array(await readFile(file(part.file))),part));
  const {items}=await library.search(branches22(design.tree),design.query);
  return {design,choice:items[0].candidate};
}

test('候选快照不能借相同编号复用不同原纸、骨架或排布的匹配分',async()=>{
  const {choice}=await setup();
  assert(sameCandidate22(choice,structuredClone(choice)));
  for(const field of ['tree','cp','tiles'] as const){
    const other=structuredClone(choice);
    other[field][0][2]+=.01;
    assert(!sameCandidate22(choice,other));
  }
  assert(!sameCandidate22(choice,{...choice,n:choice.n+1}));
  assert(!sameCandidate22(choice,{...choice,id:choice.id+'2'}));
});

test('未定线原样导出，核验后的可见上下表面独立，重开不能跳过复核',async()=>{
  const {design,choice}=await setup();
  const draft=output22('design',design,choice);
  assert.equal(draft.name,name22(design.tree)+'.explori.json');
  const opened=readDesign22(draft.text);
  assert(sameCandidate22(opened.choice,choice));
  assert.throws(()=>output22('cp',opened,choice),/不支持/);
  const fold=JSON.parse(output22('fold',opened,choice).text);
  assert.equal(fold.edges_assignment.filter((k:string)=>k==='U').length,3);
  const raw=inspect22(choice,300,'original');
  assert(!raw.visible);
  assert.throws(()=>assignment22(choice,raw));
  const verified=inspect22(choice,300,'repair');
  assert.equal(verified.layers,'solved',verified.message);
  const {front,back}=verified.visible!;
  assert(front.length>0&&back.length>0);
  assert.notDeepEqual(front,back);
  for(const surface of [front,back]) for(const {d,face} of surface){
    assert(d.includes('L')&&!/NaN|Infinity/.test(d)&&face>=0);
  }
  const assigned=assignment22(choice,verified);
  const saved=output22('design',{...opened,assigned},choice);
  const reopened=readDesign22(saved.text);
  assert.deepEqual(reopened.assigned,assigned);
  assert.deepEqual(reopened.choice,choice);
  assert(!Object.hasOwn(reopened,'visible'));
  const checked=inspect22({...choice,cp:assigned},300,'original');
  assert.deepEqual(checked.visible,verified.visible);
  const cp=importDocument(output22('cp',reopened,choice).text,'cp').doc;
  assert.deepEqual(cp.segments.map(s=>[s.assignment,s.a,s.b]),verified.doc.segments.map(s=>[s.assignment,s.a,s.b]));
  assert.match(output22('svg',reopened,choice).text,/width="300mm"/);
  const changed=structuredClone(checked);
  changed.doc.segments[0].a[0]+=.1;
  assert.throws(()=>assignment22(choice,changed),/未保持/);
});

