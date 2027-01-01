import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Catalog22, readManifest22, unpack22, type Part22 } from '../../src/app/explori/catalog';
import { Search22, type QueryReply22, type QueryRequest22 } from '../../src/app/explori/search';
import type { Branch22 } from '../../src/app/explori/protocol';

const file = (name: string) => new URL('../../public/explori/' + name, import.meta.url);
const manifest = async () => readManifest22(JSON.parse(await readFile(file('catalog.json'), 'utf8')));
const inflate = async (part: Part22) => unpack22(new Uint8Array(await readFile(file(part.file))), part);
// 5-none, record 10f8f5dfb24da6944551 on the final (short) page.
const tree: Branch22[] = [[0,3,.050252531694167324],[1,4,.08578643762690508],
  [2,3,.025126265847083662],[3,4,.03553390593273775],[4,5,.7071067811865475]];
const settings = {groups:['5-none'],limit:5,pool:50};

test('ExplOri searches installed vectors, loads only matching pages, and preserves ranked order', async () => {
  const data = await manifest();
  const groups = Object.keys(data.groups);
  assert.equal(groups.length, 12);
  assert.equal(data.size, Object.values(data.groups).reduce((a,b) => a+b, 0));
  const reads: string[] = [];
  const db = await Catalog22.open(data, async part => {
    reads.push(part.file);
    return inflate(part);
  });
  assert.deepEqual(reads, ['vectors.bin']);
  const progress: string[] = [];
  const selected = await db.search(tree,settings,t => progress.push(t));
  assert.equal(selected.count, data.groups['5-none']);
  assert.equal(selected.items.length, settings.limit);
  assert.ok(progress.length > 0);
  assert.equal(selected.items[0].candidate.id, '10f8f5dfb24da6944551');
  assert.deepEqual(selected.items[0].candidate.tree, tree);
  assert.equal(selected.items[0].candidate.cp.length, 21);
  assert.ok(selected.items[0].candidate.tiles.length > 0);
  assert.equal(selected.items[0].quality, 'excellent');
  assert.ok(selected.items[0].distance < 1e-10);
  assert.ok(selected.items.every(({candidate:c}) => c.n === 5 && c.symmetry === 'none'));
  assert.ok(reads.includes(data.chunks.at(-1)!.file));
  assert.ok(reads.length <= 1 + settings.limit);
  const previous = reads.length;
  assert.deepEqual(await db.search(tree,settings),selected);
  assert.equal(reads.length,previous);
  const complete = await db.search(tree,{groups,limit:10,pool:50});
  assert.equal(complete.count,data.size);
  assert.equal(complete.items.length,10);
  assert.equal(new Set(complete.items.map(r => r.candidate.id)).size,10);
  assert.ok(complete.items.every((r,i) => !i || r.score >= complete.items[i-1].score));
  const filtered = await db.search(tree,{groups:['3-book','2-diag'],limit:7,pool:7});
  assert.equal(filtered.count,data.groups['3-book'] + data.groups['2-diag']);
  assert.ok(filtered.items.every(({candidate:c}) => (c.n===3 && c.symmetry==='book') || (c.n===2 && c.symmetry==='diag')));
  assert.ok(filtered.items.every((r,i) => !i || r.distance >= filtered.items[i-1].distance));
  await assert.rejects(db.search(tree,{...settings,groups:[]}));
  await assert.rejects(db.search(tree,{...settings,groups:['5-none','missing']}));
});

test('ExplOri rejects mixed manifests, corrupted compressed pages and invalid index vectors', async () => {
  const data = await manifest();
  const page = data.chunks[0];
  assert.throws(() => readManifest22({...data,size:data.size-1}));
  assert.throws(() => readManifest22({...data,index:{...data.index,file:'../vectors.bin'}}));
  assert.throws(() => readManifest22({...data,chunks:data.chunks.slice(1)}));
  const bytes = new Uint8Array(await readFile(file(page.file)));
  await assert.rejects(unpack22(bytes.subarray(1),page));
  await assert.rejects(unpack22(bytes,{...page,raw:page.raw+1}));
  const damaged = bytes.slice();
  damaged[0] ^= 1;
  await assert.rejects(unpack22(damaged,page));
  if (globalThis.crypto?.subtle) {
    await assert.rejects(unpack22(bytes,{...page,sha256:'0'.repeat(64)}));
  }
  const index = await inflate(data.index);
  await assert.rejects(Catalog22.open(data,async () => index.subarray(0,index.length-1)));
  const view = new DataView(index.buffer,index.byteOffset,index.byteLength);
  view.setFloat32(4+view.getUint32(0,true),NaN,true);
  await assert.rejects(Catalog22.open(data,async () => index));
});

test('ExplOri refuses a missing or incomplete page and can retry without cached partial results', async () => {
  const data = await manifest();
  let attempts = 0;
  const db = await Catalog22.open(data, async part => {
    if (part.file !== data.index.file) {
      if (++attempts === 1) throw new Error('缺少分片');
      if (attempts === 2) return new TextEncoder().encode('[]');
    }
    return inflate(part);
  });
  const one = {...settings,limit:1};
  await assert.rejects(db.search(tree,one),/缺少分片/);
  await assert.rejects(db.search(tree,one));
  assert.deepEqual((await db.search(tree,one)).items[0].candidate.tree,tree);
  assert.equal(attempts,3);
});

test('ExplOri cancels superseded searches, ignores stale replies and discards failed workers', async t => {
  const workers: MockWorker[] = [];
  class MockWorker {
    onmessage: ((e:{data:QueryReply22})=>void)|null = null;
    onmessageerror: (()=>void)|null = null;
    onerror: ((e:{message:string})=>void)|null = null;
    request!: QueryRequest22;
    stopped = 0;
    constructor(){ workers.push(this); }
    postMessage(request: QueryRequest22){ this.request = structuredClone(request); }
    terminate(){ this.stopped++; }
  }
  for (const [name,value] of Object.entries({Worker:MockWorker,document:{baseURI:'https://origami.test/app/'}})) {
    const saved = Object.getOwnPropertyDescriptor(globalThis,name);
    Object.defineProperty(globalThis,name,{configurable:true,value});
    t.after(() => {
      if (saved) Object.defineProperty(globalThis,name,saved);
      else Reflect.deleteProperty(globalThis,name);
    });
  }
  const search = new Search22();
  const messages: string[] = [];
  const start = () => search.search(tree,settings,s => messages.push(s));
  const stale = start(), first = workers[0], late = first.onmessage!;
  const next = start(), current = workers[1];
  await assert.rejects(stale,{name:'AbortError'});
  assert.equal(first.stopped,1);
  assert.equal(current.request.url,'https://origami.test/explori/catalog.json');
  assert.deepEqual(current.request.tree,tree);
  const id = current.request.id;
  late({data:{id:first.request.id,type:'progress',message:'旧线程'}});
  current.onmessage!({data:{id:first.request.id,type:'error',message:'旧请求'}});
  current.onmessage!({data:{id,type:'progress',message:'当前请求'}});
  assert.deepEqual(messages,['当前请求']);
  const answer = {items:[],groups:{},count:0,total:0};
  current.onmessage!({data:{id,type:'done',answer}});
  assert.deepEqual(await next,answer);
  const reused = start();
  assert.equal(workers.length,2);
  current.onmessage!({data:{id,type:'done',answer}});
  current.onmessageerror!();
  await assert.rejects(reused,/读取失败/);
  assert.equal(current.stopped,1);
  const cancelled = start();
  search.stop();
  search.stop();
  await assert.rejects(cancelled,{name:'AbortError'});
  assert.equal(workers[2].stopped,1);
});
