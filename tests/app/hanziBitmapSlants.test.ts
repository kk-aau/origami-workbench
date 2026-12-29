import {test} from 'node:test';
import assert from 'node:assert/strict';
import {centerBitmap} from '../../src/app/hanziGridCenter';
import {bitmapSlants} from '../../src/app/hanziBitmapSlants';

function bitmap(xs:number[],transpose=false){
  return Array.from({length:10},(_,y)=>Array.from({length:10},(_,x)=>
    (transpose?xs[x]===y:xs[y]===x)?'f':'0').join(''));
}
for(const transpose of [false,true])for(const direction of [-1,1]){
  test(`isolated slant transpose=${transpose} direction=${direction}`,()=>{
    const input=bitmap([3,3,3,3+direction,3+direction,3+2*direction,3+2*direction,3+2*direction],transpose);
    const rows=centerBitmap(input);
    const shape=bitmapSlants(input,rows);
    const last=3+2*direction;
    const ring=[[3,0],[4,0],[last+1,8],[last,8]];
    assert.deepEqual(shape.regions,[[transpose?ring.map(([x,y])=>[y,x]):ring]]);
    assert.ok(shape.rows.every(row=>/^0+$/.test(row)));
    assert.deepEqual(rows,centerBitmap(input));
  });
}
test('ignore single jogs, hooks, forks and shifted masks',()=>{
  const fork=bitmap([2,2,3,3,4,4]);
  fork[3]='000ffff000';
  for(const input of [fork,bitmap([1,1,1,2,2,2]),bitmap([2,2,2,2,2,2,3,3,4,4])]){
    const rows=centerBitmap(input);
    assert.deepEqual(bitmapSlants(input,rows),{rows});
  }
  const input=bitmap([2,2,3,3,4,4]);
  const rows=centerBitmap(input).map(row=>'0'+row.slice(0,-1));
  assert.deepEqual(bitmapSlants(input,rows),{rows});
});
test('a closed counter keeps both joins and the opposite wall',()=>{
  const input=bitmap([-1,1,1,2,2,3,3]);
  input[0]='0ffffffff0';
  input[7]='000ffffff0';
  for(let i=1;i<7;i++)input[i]=input[i].slice(0,8)+'f0';
  const rows=centerBitmap(input);
  const shape=bitmapSlants(input,rows);
  assert.deepEqual(shape.regions,[[[[1,1],[2,1],[4,7],[3,7]]]]);
  for(let i=0;i<rows.length;i++){
    assert.equal(shape.rows[i],i<2||i>=14?rows[i]:'0'.repeat(16)+'ff00');
  }
});
test('two close parallel strokes remain separate',()=>{
  const input=bitmap([1,1,2,2,3,3]).map(row=>row.replace('f00','f0f'));
  const rows=centerBitmap(input);
  assert.deepEqual(bitmapSlants(input,rows),{rows});
});
