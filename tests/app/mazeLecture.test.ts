import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mazeFold} from '../../src/app/mazeFold';
import {readMazeGrid} from '../../src/app/mazeGrid';
import type {Doc,Point} from '../../src/core/types';

// Compose rotations around the outgoing rays in cyclic order. The local
// frame must return to itself (unit quaternion ±1) on every interior loop.
function checkClosure(doc:Doc){
  const vertices=new Map<string,{bearing:number;half:number}[]>();
  for(const {a,b,angle} of doc.segments){
    if(!angle) continue;
    for(const [p,q] of [[a,b],[b,a]]){
      if(p[0]===0||p[1]===0||p[0]===doc.paper.width||p[1]===doc.paper.height) continue;
      const key=p.join(',');
      if(!vertices.has(key)) vertices.set(key,[]);
      vertices.get(key)!.push({bearing:Math.atan2(q[1]-p[1],q[0]-p[0]),half:angle*Math.PI/360});
    }
  }
  assert.ok(vertices.size>0);
  for(const [key,rays] of vertices){
    let w=1,x=0,y=0,z=0;
    for(const {bearing,half} of rays.sort((a,b)=>a.bearing-b.bearing)){
      const a=Math.cos(half),b=Math.sin(half)*Math.cos(bearing),c=Math.sin(half)*Math.sin(bearing);
      [w,x,y,z]=[w*a-x*b-y*c,w*b+x*a-z*c,w*c+y*a+z*b,x*c-y*b+z*a];
    }
    assert.ok(Math.hypot(x,y,z)<1e-9,'rotation failed to close at '+key);
  }
}

test('lecture T has crossing valleys and preserves each wall interface in all four rotations',()=>{
  for(const [turn,mask] of [13,11,7,14].entries()) for(const ratio of [1,1.5,3]){
    const grid=readMazeGrid(['xx',mask&1?'x|x':'xxx',(mask&8?'-':'x')+(mask&2?'-':'x'),mask&4?'x|x':'xxx','xx']);
    const r=ratio+2,width=6*r;
    const doc=mazeFold(grid,ratio,false,width,true);
    const site=mazeFold(grid,ratio,false,width);
    assert.deepEqual(site,mazeFold(grid,ratio,false,width,false));
    function rotate([x,y]:Point){
      for(let i=0;i<turn;i++) [x,y]=[-y,x];
      return [3*r+x,3*r+y].join();
    }
    function signature(d:Doc){
      return new Map(d.segments.map(s=>[[s.a.join(),s.b.join()].sort().join('/'),s.angle]));
    }
    const lines=signature(doc),original=signature(site);
    assert.equal(lines.size,doc.segments.length);
    function angle(a:Point,b:Point){
      return lines.get([rotate(a),rotate(b)].sort().join('/'));
    }
    for(const s of [-1,1]){
      assert.equal(angle([-1,s],[0,0]),180);
      assert.equal(angle([1,s],[0,0]),180);
      assert.equal(angle([-1,s],[0,2*s]),180);
      assert.equal(angle([1,s],[0,2*s]),180);
      assert.equal(angle([0,s*2],[0,s*r]),-180);
      assert.equal(angle([-2,s*2],[-r,s*2]),90);
      assert.equal(angle([-2,s*2],[-2,s*r]),90);
      assert.equal(angle([2,s*2],[2,s*r]),90);
      assert.equal(angle([2,s*2],[r,s*2]),-180);
    }
    assert.equal(angle([1,-1],[1,1]),-180);
    assert.equal(angle([-2,0],[-r,0]),-180);
    for(const {a,b} of doc.segments){
      if([...a,...b].some(t=>Math.abs(t-3*r)>2)){
        const key=[a.join(),b.join()].sort().join('/');
        assert.equal(lines.get(key),original.get(key));
      }
    }
    checkClosure(doc);
  }
});

test('MIT Lecture 05 pages 9 and 10 have closed fold angles throughout the CP',()=>{
  for(const [spec,count] of [
    ['xx!|||!--!x|x!--',451],
    ['-----!|xx|||!-x-xx!||||x|!xxxx-!||xxx|!x-x--!|xxxx|!-----',1317]
  ] as const){
    const grid=readMazeGrid(spec.split('!'));
    const doc=mazeFold(grid,1,false,300,true);
    assert.equal(doc.segments.length,count);
    checkClosure(doc);
  }
});
