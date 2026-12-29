import {readRegions} from '../../src/app/hanziGridShape';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankRows,hanziGridSizes,type GridSize} from '../../src/app/hanziGrid';
import {obliquePattern} from '../../src/app/hanziObliquePatterns';

const chars='人入八大太犬天夫个木本未末米禾火文久千立力女心水';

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

