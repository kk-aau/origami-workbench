import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {decodePixelBoard,loadPixelBoard,pixelBoardShapes} from '../../src/app/pixelBoardData';

const readAsset=(path:string)=>readFile(new URL('../../public'+path,import.meta.url));

test('按等分与轮廓单独加载，26 套还原数据与验收页面的完整 JSON 一致',async t=>{
  const digest=createHash('sha256');
  const requested:string[]=[];
  const signal=new AbortController().signal;
  t.mock.method(globalThis,'fetch',async (path:string,init:RequestInit)=>{
    assert.equal(init.signal,signal);
    requested.push(path);
    return new Response(await readAsset(path));
  });
  for (const [grid,frames] of Object.entries(pixelBoardShapes)) {
    for (const frame of frames) {
      const count=requested.length;
      const data=await loadPixelBoard(Number(grid),frame,signal);
      assert.deepEqual(requested.slice(count),[`/pixel-board/${grid}-${frame}.bin`]);
      assert.equal(data.verts.filter(v=>v.length===5).length,256);
      assert.equal(data.cp.filter(edge=>edge.length===5).length,1024);
      assert.ok(data.proof.states.every(state=>state.adjacentPixels===480));
      digest.update(JSON.stringify(data));
    }
  }
  assert.equal(new Set(requested).size,26);
  // SHA-256 of the concatenated, decompressed originals in selector order.
  assert.equal(digest.digest('hex'),'1c35c05f5d48c7f98713696be4a393eb0e7dc3bfbe5cc261b483e98a9471f20b');
});

test('未知组合、路径穿越和已取消的请求均不读取资源',async t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('意外读取资源');});
  await assert.rejects(loadPixelBoard(132,'o32'),/轮廓/);
  await assert.rejects(loadPixelBoard(160,'s32'),/轮廓/);
  await assert.rejects(loadPixelBoard(144,'../s32'),/轮廓/);
  await assert.rejects(loadPixelBoard(140,'s32',AbortSignal.abort()),{name:'AbortError'});
  assert.equal(fetch.mock.callCount(),0);
});

test('拒绝缺失、截断和错配的数据，取消后不交付迟到的纸面',async t=>{
  const bytes=await readAsset('/pixel-board/140-o32.bin');
  await assert.rejects(decodePixelBoard(new Response(null,{status:404}),140,'o32'),/404/);
  await assert.rejects(decodePixelBoard(new Response(bytes.subarray(0,-4)),140,'o32'));
  await assert.rejects(decodePixelBoard(new Response(bytes),144,'o32'),/轮廓/);
  await assert.rejects(decodePixelBoard(new Response(bytes),140,'t32'),/轮廓/);
  const controller=new AbortController();
  t.mock.method(globalThis,'fetch',async ()=>{
    controller.abort();
    return new Response(bytes);
  });
  await assert.rejects(loadPixelBoard(140,'o32',controller.signal),{name:'AbortError'});
});
