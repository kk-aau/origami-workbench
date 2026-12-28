import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {decodePixelBoard} from '../../src/app/pixelBoardData';
import {pixelBoardModel} from '../../src/app/pixelBoard';
import {boardCell,boardPattern,brushLine,centroid,pointIndex,rotations,tracePaper} from '../../src/app/pixelBoardInteraction';

test('the brush interpolates skipped cells and keeps rotations opt-in',()=>{
  const rows=boardPattern('blank');
  const next=brushLine(rows,0,15,true,false);
  assert.equal(next[0],'1'.repeat(16));
  assert.equal(rows.join(''),'0'.repeat(256));
  assert.equal(brushLine(next,0,15,false,false).join(''),rows.join(''));
  assert.equal(boardCell(50),'C4');
  assert.equal(boardPattern('checker').join('').split('1').length,129);
  assert.equal(boardPattern('motif').join('').split('1').length,117);
  for(let i=0;i<256;i++){
    const four=brushLine(rows,i,i,true,true).join('');
    assert.equal(four.split('1').length,5);
    for(const k of rotations(i))assert.equal(four[k],'1');
  }
});

test('rotated paper traces use the actual folded positions of each independently painted tip',async()=>{
  const bytes=await readFile(new URL('../../public/pixel-board/140-o32.bin',import.meta.url));
  const atlas=await decodePixelBoard(new Response(bytes),140,'o32');
  const model=pixelBoardModel(atlas,{grid:140,frame:'o32',pattern:brushLine(boardPattern('blank'),0,0,true,false)});
  const index=pointIndex(atlas);
  const [x,y]=atlas.tips[0];
  const traces=tracePaper(model,index,[x,y]);
  assert.equal(traces.length,4);
  for(const t of traces){
    const [u,v]=t.source;
    const p=model.vertices[index.get(Math.round(u*1e6)+','+Math.round(v*1e6))!];
    assert.ok(Math.hypot(p[2]-t.target[0],p[3]-t.target[1])<1e-8);
  }
  const special=tracePaper(model,index,centroid(atlas.angle));
  assert.equal(special.length,4);
  for(const t of special)assert.ok(Math.hypot(t.target[0]-centroid(t.projected)[0],t.target[1]-centroid(t.projected)[1])<1e-8);
  assert.deepEqual(tracePaper(model,index,[100,100]),[]);
});
