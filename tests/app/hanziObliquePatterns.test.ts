import {readRegions,snapVertex} from '../../src/app/hanziGridShape';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankRows,hanziGridSizes,type GridSize} from '../../src/app/hanziGrid';
import {obliquePattern} from '../../src/app/hanziObliquePatterns';
import {mapGridGlyph} from '../../src/app/hanziGridRaster';
import {squareEdgeError} from '../../src/app/hanziSquareRules';
import {shapeArea} from '../../src/app/hanziGridPaint';
import {glyphKey} from '../../src/app/hanziGlyphLibrary';

const chars='人入八大太犬天夫个木本未末米禾火文久千立力女心水';

test('谈和马的 12 格矢量稿只用合法交点，个人修订优先',()=>{
  for(const [char,count] of [['谈',8],['马',2]] as const){
    const glyph=mapGridGlyph(char,12);
    assert.equal(glyph.source,'pattern');
    assert.equal(glyph.regions?.length,count);
    assert.deepEqual(readRegions(glyph.regions,12),glyph.regions);
    for(const [ring] of glyph.regions!)for(const [x,y] of ring)
      assert.deepEqual(snapVertex(x,y,12),[x,y]);
    const rows=blankRows(24);
    rows[0]='f'+'0'.repeat(23);
    const mine=mapGridGlyph(char,12,new Map([[glyphKey(char,12),{char,size:12,rows,updated:1}]]));
    assert.equal(mine.source,'library');
    assert.deepEqual(mine.rows,rows);
    assert.equal(obliquePattern(char,13),undefined);
  }
  const talk=ink('谈',12);
  // 点心在 x=2.75，比竖画中线向右 1/4 格。
  assert.deepEqual(obliquePattern('谈',12)!.regions![0][0],
    [[1.5,1.5],[2,1],[4,3],[3.5,3.5]]);
  assert.ok(talk(2.5,7)&&!talk(3.25,7));
  assert.ok(talk(3.99,9.25)&&!talk(4.01,9.25));
  const [, [lift], ...fire]=obliquePattern('谈',12)!.regions!;
  const foot=fire.slice(3).flat(2);
  assert.equal(Math.max(...lift.map(([x])=>x)),Math.min(...foot.map(([x])=>x)));
  assert.deepEqual(lift.slice(3,5),[[4,8.5],[4,10]]);
  assert.equal(Math.max(...lift.map(([,y])=>y)),11.5);
  assert.equal(Math.max(...foot.map(([,y])=>y)),11.5);
  assert.ok(talk(1.85,11)&&talk(2.25,11.3)&&!talk(3.15,9));
  assert.ok(talk(8.25,1.5)&&!talk(8,4.75)&&talk(8.25,6.5));
  const horse=ink('马',12);
  assert.ok(horse(10.3,1.25)&&!horse(10.3,5));
  assert.ok(horse(8,8.5)&&!horse(9.5,8.5));
});

test('方正谈字只走半格步长，火首平直，两组点关于中竖对称且下点各加长半格',()=>{
  const talk=obliquePattern('谈',12)!;
  const rings=talk.regions!.map(([r])=>r);
  assert.deepEqual(rings.map(r=>r.length),[4,10,13,4,4,13,4,4]);
  assert.equal(shapeArea(talk),40.5);
  for(const [i,r]of rings.entries()){
    for(const [j,a]of r.entries()){
      const b=r[(j+1)%r.length];
      assert.equal(squareEdgeError(a,b),'',i+' 第 '+j+' 边');
      if([0,3,4,6,7].includes(i))assert.equal(Math.abs(a[0]-b[0]),Math.abs(a[1]-b[1]));
    }
  }
  for(const i of [2,5]){
    const [head,left,right]=rings.slice(i,i+3);
    const y=i===2?.5:5.5,split=i===2?2.5:8;
    assert.deepEqual([head.at(-1),...head.slice(0,3)],[[7.5,split],[7.5,y],[8.5,y],[8.5,split]]);
    assert.deepEqual(right,left.map(([x,v])=>[16-x,v]).reverse());
    assert.equal(Math.abs(left[2][0]-left[1][0]),i===2?1:1.5);
    assert.equal(Math.abs(left[1][0]-left[0][0]),.5);
  }
  assert.deepEqual(rings[6],[[5,6.5],[5.5,6],[7,7.5],[6.5,8]]);
  const previous=[[[[1.5,1.5],[2.25,.75],[4,2.5],[3.25,3.25]]]];
  const library=new Map([[glyphKey('谈',12),{char:'谈',size:12 as const,rows:blankRows(24),regions:readRegions(previous,12),updated:1}]]);
  assert.deepEqual(mapGridGlyph('谈',12,library).regions,previous);
});

test('默认斜笔只替换选定字，所有轮廓顺时针且在半格交点内',()=>{
  for(const n of hanziGridSizes){
    for(const char of '明甲主洛依凯福王日口山十')assert.equal(obliquePattern(char,n),undefined);
    const keys=new Set<string>();
    for(const char of chars){
      const shape=obliquePattern(char,n)!;
      assert.deepEqual(shape.rows,blankRows(2*n));
      assert.ok(shape.regions?.length);
      assert.deepEqual(readRegions(shape.regions,n),shape.regions);
      keys.add(JSON.stringify(shape.regions));
      for(const [ring] of shape.regions){
        assert.equal(new Set(ring.map(p=>p.join())).size,ring.length);
        let area=0;
        ring.forEach(([x,y],i)=>{
          const [u,v]=ring[(i+1)%ring.length];
          assert.ok([x,y].every(t=>Number.isInteger(2*t)&&t>=1&&t<=n-1));
          area+=x*v-y*u;
        });
        assert.ok(area>0,char+n);
      }
    }
    assert.equal(keys.size,chars.length);
  }
});

// Scan between grid lines to check the union, including overlapping strokes.
function ink(char:string,n:GridSize){
  const regions=obliquePattern(char,n)!.regions!;
  return (x:number,y:number)=>regions.some(([ring])=>{
    let inside=false;
    ring.forEach(([a,b],i)=>{
      const [u,v]=ring[(i+1)%ring.length];
      if((b>y)!==(v>y)&&x<a+(u-a)*(y-b)/(v-b))inside=!inside;
    });
    return inside;
  });
}

test('人、大、个、木等保留对称的撇捺，人的起笔宽一格，入从左上起笔',()=>{
  for(const n of hanziGridSizes){
    for(const char of '人大天夫个木本未末米'){
      const filled=ink(char,n);
      for(let y=.137;y<n;y+=.25)for(let x=.125;x<n/2;x+=.25){
        assert.equal(filled(x,y),filled(n-x,y),char+n);
      }
    }
    const ren=ink('人',n);
    assert.equal(ren(n/2+.49,1.2),true);
    assert.equal(ren(n/2+.51,1.2),false);
    assert.equal(ink('入',n)(Math.floor(n/2)-2.5,1.1),true);
    assert.equal(ink('八',n)(n/2,n/2),false);
  }
});

test('点和主体之间留白',()=>{
  for(const n of hanziGridSizes){
    for(const char of '犬太文立心'){
      const filled=ink(char,n);
      const [x,y]=char==='犬'?[n/2+2.5,2]:char==='太'?[n/2,n-2]:[n/2,2];
      assert.ok(filled(x,y),char+n);
      for(let dx=-.5;dx<=.5;dx+=.25)assert.ok(!filled(x+dx,y+(char==='太'?-1.5:1.5)),char+n);
    }
  }
});

