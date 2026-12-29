import {test} from 'node:test';
import assert from 'node:assert/strict';
import {emptyMazeGrid} from '../../src/app/mazeGrid';
import {mazeHit,extendMazeStroke,type MazeStroke} from '../../src/app/mazeHit';

test('horizontal and vertical fast paths stay filled on reversal, auto erases in a new stroke',()=>{
  const grid=emptyMazeGrid(12,9);
  const s:MazeStroke={grid,last:{x:0,y:0},wall:undefined};
  for(const p of [[12,.08],[12,9],[12,0],[0,0]])extendMazeStroke(s,{x:p[0],y:p[1]});
  assert.equal(s.grid.rows[0],'-'.repeat(12));
  for(let i=1;i<19;i++)assert.equal(s.grid.rows[i],i%2?'x'.repeat(12)+'|':grid.rows[i]);
  s.wall=undefined;
  extendMazeStroke(s,{x:12,y:0});
  assert.equal(s.grid.rows[0],grid.rows[0]);
});
test('degenerate dimensions and offboard capture',()=>{
  for(const [width,height] of [[0,7],[7,0],[0,0]]){
    const s:MazeStroke={grid:emptyMazeGrid(width,height),last:{x:0,y:0},wall:true};
    extendMazeStroke(s,{x:width*1e6,y:height*1e6});
    assert.equal(s.grid.rows.join(''),width?'-'.repeat(width):'|'.repeat(height));
  }
  const grid=emptyMazeGrid(6,5);
  for(const [x,y] of [[.5,.5],[0,0],[6.5,0],[0,5.5]])assert.equal(mazeHit(grid,{x,y}),null);
});
