// node --import tsx scripts/pack-pixel-board.mjs
// By default, verify a lossless round trip from public/ alone. To replace the
// assets, pass a directory of verified, full-precision <grid>-<frame>.json files.
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {deflateSync} from 'node:zlib';
import {decodePixelBoard,pixelBoardShapes} from '../src/app/pixelBoardData.ts';

function deltas(rows,stride) {
  return rows.map((row,i)=>row.map((v,j)=>v-(rows[i-stride]?.[j]??0)));
}

function pack(atlas) {
  // Most vertices repeat in groups of four quarter-turns. Keep whole and
  // half-grid values adjacent in the table, even for fractional outlines.
  const half=v=>Number(Number.isInteger(v*2));
  const coords=[...new Set(atlas.verts.flatMap(v=>v.slice(0,4)))].sort((a,b)=>half(b)-half(a)||a-b);
  const indices=new Map(coords.map((v,i)=>[v,i]));
  const verts=atlas.verts.map(v=>v.map((value,i)=>i<4?indices.get(value):value));
  const regions=atlas.regions.map(([cell,polygon,stack,drop,prepend])=>[
    cell,polygon,stack.map((v,i)=>v-(stack[i-1]??0)),drop,prepend,
  ]);
  const encoded={...atlas,verts:deltas(verts,4),faces:deltas(atlas.faces,1),cp:deltas(atlas.cp,1),regions};
  return deflateSync(JSON.stringify({version:1,coords,atlas:encoded}),{level:9});
}

const input=process.argv[2];
const output=join(import.meta.dirname,'../public/pixel-board');
const assets=new Map();
for (const [key,frames] of Object.entries(pixelBoardShapes)) {
  for (const frame of frames) {
    const name=key+'-'+frame;
    const file=join(output,name+'.bin');
    const original=input
      ? JSON.parse(await readFile(join(input,name+'.json'),'utf8'))
      : await decodePixelBoard(new Response(await readFile(file)),Number(key),frame);
    const bytes=pack(original);
    const decoded=await decodePixelBoard(new Response(bytes),Number(key),frame);
    assert.deepEqual(decoded,original,name);
    assets.set(file,bytes);
  }
}
if (input) {
  await mkdir(output,{recursive:true});
  for (const [file,bytes] of assets) await writeFile(file,bytes);
}
console.log({verified:assets.size,written:input?assets.size:0,bytes:[...assets.values()].reduce((sum,b)=>sum+b.length,0)});
