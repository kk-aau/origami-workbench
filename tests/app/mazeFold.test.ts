import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mazeFold} from '../../src/app/mazeFold';
import type {MazeGrid} from '../../src/app/mazeGrid';

function junction(mask:number): MazeGrid {
  return {width:2,height:2,rows:[
    'xx', mask&1 ? 'x|x':'xxx', (mask&8 ? '-':'x')+(mask&2 ? '-':'x'),
    mask&4 ? 'x|x':'xxx', 'xx'
  ]};
}

test('all junction orientations have split creases, signed angles and a complete boundary',()=>{
  for (const channel of [1,1.25,3]) for(let mask=0;mask<16;mask++){
    const {segments,paper}=mazeFold(junction(mask),channel,mask%2===0);
    assert.equal(paper.width,300);
    assert.equal(paper.height,300);
    const unique=new Set<string>();
    let perimeter=0;
    for(const {a,b,assignment,angle} of segments){
      const key=[a.join(','),b.join(',')].sort().join('/');
      assert.ok(!unique.has(key),key);
      unique.add(key);
      const dx=b[0]-a[0],dy=b[1]-a[1],length=Math.hypot(dx,dy);
      assert.ok(length>1e-8);
      if(assignment==='B') perimeter+=length;
      else assert.ok(assignment==='M' ? angle===-90||angle===-180 :
        assignment==='V' && (angle===90||angle===180));
      for(const [x,y] of [a,b]){
        assert.ok(x>=0 && y>=0 && x<=300 && y<=300);
      }
      for(const other of segments) for(const [x,y] of [other.a,other.b]){
        const t=((x-a[0])*dx+(y-a[1])*dy)/(length*length);
        if(t>1e-8 && t<1-1e-8)
          assert.ok(Math.abs((x-a[0])*dy-(y-a[1])*dx)>1e-7,key);
      }
    }
    assert.ok(Math.abs(perimeter-1200)<1e-8);
  }
});

test('123 and the blank 6×5 grid match the reference crease lengths by signed angle',()=>{
  // Length in half-wall grid steps, counting a 45° diagonal as one step per square.
  function lengths(rows:string[]){
    const width=rows[0].length,height=(rows.length-1)/2;
    const doc=mazeFold({width,height,rows},1,false,(width+1)*6);
    assert.equal(doc.paper.height,(height+1)*6);
    const counts:Record<number,number>={};
    for(const {a,b,angle} of doc.segments) if(angle)
      counts[angle]=(counts[angle]||0)+Math.max(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
    return counts;
  }
  assert.deepEqual(lengths('x-x-!|x|x|!x-x-!||xx|!x-x-'.split('!')),
    {'-180':306,'180':296,'-90':82,'90':110});
  assert.deepEqual(lengths(Array.from({length:11},(_,i)=>'x'.repeat(6+i%2))),
    {'-180':1008,'180':1008});
});

test('locking alters only isolated vertices, including a single point and single-column grids',()=>{
  const point={width:0,height:0,rows:['']};
  const column={width:0,height:1,rows:['','|','']};
  assert.notDeepEqual(mazeFold(point,2,true),mazeFold(point,2,false));
  assert.deepEqual(mazeFold(column,1.5,true,70),mazeFold(column,1.5,false,70));
  assert.deepEqual(mazeFold(column,1.5,true,70).paper,{width:70,height:140});
  assert.deepEqual(mazeFold({width:1,height:0,rows:['-']},1,true,70).paper,{width:70,height:35});
  for(const n of [NaN,0,0.9,Infinity]) assert.throws(()=>mazeFold(point,n,false));
  assert.throws(()=>mazeFold(column,1,true,-5));
  assert.throws(()=>mazeFold({...column,width:1},1,false));
});
