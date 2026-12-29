import {test} from 'node:test';
import assert from 'node:assert/strict';
import {union} from 'polyclip-ts';
import {shapeArea,shapeStats} from '../../src/app/hanziGridPaint';
import {
  blankRows,brushFilled,brushStroke,expandGrid,gridBits,gridInkPath,gridPoint,gridSheet,gridStats,gridText,hanziGridSizes,maskAt,readHanziGrid,shapePath,slopeBitmap,
} from '../../src/app/hanziGrid';
import {mapGridGlyph,mapGridText,oneCellBitmap} from '../../src/app/hanziGridRaster';
import {hanziGridPatterns} from '../../src/app/hanziGridPatterns';
import {centerBitmap,measuredBox,structuralChars,structuralGrid} from '../../src/app/hanziGridCenter';
import {strokeChars} from '../../src/app/hanziGridStrokes';
import {traceGridSlopes} from '../../src/app/hanziGridDiagonal';
import {gridCatalog,sampleCount,sampleGroups} from '../../src/app/hanziGridCatalog';
import {glyphKey} from '../../src/app/hanziGlyphLibrary';

test('凯以用户的 46 格手绘稿为准，左侧己开口，右侧几的短脚向右',()=>{
  const draft=[
    '000000000000','000f000fff00','0f0f0f0f0f00','0fffff0f0f00',
    '0000000f0f00','0fffff0f0f00','00000f0f0f00','0fffff0f0f00',
    '0f00000f0f00','0fffff0f0ff0','000000000000','000000000000',
  ];
  const glyph=mapGridGlyph('凯',12);
  assert.deepEqual(glyph.rows,expandGrid(draft));
  assert.equal(gridStats(glyph.rows).ink/16,46);
});
test('自定义修字优先于模板，输入同字使用副本，保留文稿内的手动修改',()=>{
  const entry={char:'甲',size:12 as const,updated:2,rows:blankRows(24)};
  const library=new Map([[glyphKey('甲',12),entry]]);
  const doc=mapGridText('甲甲',12,undefined,library);
  assert.equal(doc.glyphs[0].source,'library');
  doc.glyphs[0].rows[0]='f'.repeat(24);
  doc.glyphs[0].source='manual';
  assert.deepEqual(doc.glyphs[1].rows,blankRows(24));
  assert.deepEqual(entry.rows,blankRows(24));
  const changed=mapGridText('甲甲甲',12,doc,library);
  assert.equal(changed.glyphs[0].rows[0],'f'.repeat(24));
  assert.deepEqual(changed.glyphs[2].rows,entry.rows);
  assert.equal(mapGridGlyph('甲',13,library).source,'pattern');
  assert.deepEqual(readHanziGrid(JSON.stringify(changed)),changed);
});
test('细修能单独增删原格的每个十六分之一区域',()=>{
  const grid=blankRows(24);
  for(let x=0;x<2;x++)for(let y=0;y<2;y++)for(let d=0;d<4;d++){
    const p={x,y,d};
    const rows=brushStroke(grid,p,p,'detail');
    assert.equal(gridStats(rows).ink,1);
    assert.ok(brushFilled(rows,p,'detail'));
    assert.deepEqual(brushStroke(rows,p,p,'detail',true),grid);
  }
});

test('「明」日月分别成形，保留两侧字腔、间距、斜撇和右钩',()=>{
  const {rows}=mapGridGlyph('明',12);
  assert.equal(gridStats(rows).thick,0);
  assert.deepEqual(rows,expandGrid(['000000000000','000000fffff0','0ffff0f000f0','0f00f0f000f0',
    '0f00f0fffff0','0ffff0f000f0','0f00f0f000f0','0f00f0fffff0','0ffff0f000f0','000000f000f0','000006900ff0','000000000000']));
  assert.ok(rows.slice(0,20).every(row=>row.slice(10,12)==='00'));
  assert.equal(gridStats(rows).ink/16,50);
});
test('一格字形不出现 2×2 实心粗块，所有字形往返保留四三角',()=>{
  const labels=[...Object.keys(hanziGridPatterns),...structuralChars,...strokeChars];
  assert.ok(labels.length>=13);
  const all=mapGridText(labels.join(''),12);
  assert.equal(new Set(all.glyphs.map(shapePath)).size,labels.length);
  for(const g of all.glyphs){
    const stats=shapeStats(g);
    assert.ok(stats.area>0,g.char);
    assert.equal(stats.thick,0,g.char);
    assert.ok(g.rows.length===24&&g.rows.every(r=>/^[0-9a-f]{24}$/.test(r)),g.char);
  }
  assert.deepEqual(readHanziGrid(JSON.stringify(all)),all);
  assert.equal(gridStats(mapGridGlyph('洛',12).rows).ink/4,116);
  assert.equal(gridStats(mapGridGlyph('依',12).rows).ink/4,134);
});
test('相同文字逐个编辑，插字、切换与保存不会把别的字覆盖过来',()=>{
  const before=mapGridText('明明',12);
  const original=before.glyphs[1].rows.slice();
  const first=before.glyphs[0];
  first.rows=brushStroke(first.rows,gridPoint(.2,.3,12),gridPoint(.2,.3,12),'triangle');
  first.source='manual';
  const more=mapGridText('洛 明 依明',12,before);
  assert.equal(gridText(more),'洛明依明');
  assert.equal(gridStats(more.glyphs[1].rows).ink/4,201);
  assert.deepEqual(more.glyphs[3].rows,original);
  assert.deepEqual(more.glyphs[2].rows,expandGrid(hanziGridPatterns['依']));
  assert.deepEqual(readHanziGrid(JSON.stringify(more)),more);
});
test('四区按上、右、下、左编码。每笔可独立增加或擦除，不改变原图',()=>{
  const blank=blankRows(24);
  let rows=blank;
  for(const [i,[x,y]] of [[.5,.2],[.9,.5],[.5,.8],[.1,.5]].entries()){
    const p=gridPoint(x,y,12);
    assert.equal(p.d,i);
    rows=brushStroke(rows,p,p,'triangle');
    assert.ok(brushFilled(rows,p,'triangle'));
    assert.equal(gridStats(rows).ink,(i+1)*4);
  }
  const p=gridPoint(.1,.5,12);
  assert.equal(gridStats(brushStroke(rows,p,p,'triangle',true)).ink,12);
  assert.equal(maskAt(blank,0,0),0);
});
test('一格笔的拖动方向不改变横竖与两种 45° 斜带',()=>{
  const a={x:2,y:2,d:2},blank=blankRows(24);
  for(const [x,y,area] of [[6,2,20],[2,6,20],[6,6,18],[0,4,10]]){
    const b={x,y,d:2},s=brushStroke(blank,a,b,'stroke');
    assert.deepEqual(s,brushStroke(blank,b,a,'stroke'));
    assert.equal(gridStats(s).ink/4,area);
    assert.equal(gridStats(s).thick,0);
  }
  assert.deepEqual(slopeBitmap(['f00','0f0','00f']),['c00','3c0','03c']);
  assert.deepEqual(slopeBitmap(['00f','0f0','f00']),['006','069','690']);
  const square=['fff','f0f','fff'];
  assert.deepEqual(slopeBitmap(square),square);
});
test('自动细化保留单格横竖、孔洞与连通端点',()=>{
  const n=7;
  const shape=['0000000','0fffff0','0f000f0','0fffff0','0f000f0','0fffff0','0000000'];
  const values=Array.from(shape.join(''),b=>Number(b==='f'));
  assert.deepEqual(oneCellBitmap({n,values},.5),shape);
  const withPatch=values.slice();
  withPatch[2*n+2]=.51;
  assert.deepEqual(oneCellBitmap({n,values:withPatch},.5),shape);
});
test('SVG 使用实际编辑后的路径。JSON 拒绝错版本、空序列、错误尺寸及非法掩码',()=>{
  const doc=mapGridText('明洛',12);
  const svg=gridSheet(doc);
  assert.ok(svg.includes(gridInkPath(doc.glyphs[0].rows)));
  assert.equal(svg.split('<title>').length,3);
  assert.doesNotMatch(gridSheet(doc,false),/stroke=/);
  const g=doc.glyphs[0];
  for(const task of [{...doc,version:3},{...doc,glyphs:[]},{...doc,size:16},{...doc,format:'hanzi-lab-v1'},
    {...doc,glyphs:[{...g,char:'<script>'}]},{...doc,glyphs:[{...g,rows:Array(12).fill('00000000000g')}]}])
      assert.throws(()=>readHanziGrid(JSON.stringify(task)));
  assert.throws(()=>mapGridText(' ',12));
  assert.throws(()=>mapGridText('明?',12));
});
test('12～16 格的中线，两侧等宽。偶数格跨两格，奇数格占一格',()=>{
  for(const n of hanziGridSizes){
    for(const char of '甲主王田申由中日十丰土工干三山'){
      const {rows}=mapGridGlyph(char,n);
      assert.ok(rows.every(r=>r===[...r].reverse().join('')),char+n);
      assert.equal(gridStats(rows).thick,0,char+n);
    }
    const {rows}=mapGridGlyph('十',n);
    const centre='0'.repeat(n-1)+'ff'+'0'.repeat(n-1);
    assert.equal(rows[4],centre);
    assert.equal(rows.map(r=>r[4]).join(''),centre);
    assert.equal(gridStats(rows).ink/16,2*(n-2)-1);
    assert.equal(mapGridGlyph('主',n).rows[2],centre);
    assert.equal(mapGridGlyph('甲',n).rows[2*n-3],centre);
  }
});
test('甲的田框默认 8×7，竖尾三格。缩放仍居中且不会把笔画加粗',()=>{
  const g=mapGridGlyph('甲',12);
  assert.equal(measuredBox(g,12)?.width,8);
  assert.equal(measuredBox(g,12)?.height,7);
  assert.equal(g.rows.slice(16,22).every(row=>row==='00000000000ff00000000000'),true);
  for(const char of '甲由申田中日目口')for(const n of hanziGridSizes){
    const range=measuredBox(mapGridGlyph(char,n),n)!;
    for(const width of [range.minWidth,range.maxWidth])for(const height of [range.minHeight,range.maxHeight]){
      const rows=structuralGrid(char,n,{width,height})!;
      const box=measuredBox({rows,char,source:'pattern'},n)!;
      assert.equal(box.width,width);assert.equal(box.height,height);
      assert.ok(rows.every(r=>r===[...r].reverse().join('')));
      assert.equal(gridStats(rows).thick,0);
    }
  }
});
test('半格增删和一格笔沿中线画十字，面积按并集计算',()=>{
  const empty=blankRows(24),left=gridPoint(5.85,4.5,12),right=gridPoint(6.15,4.5,12);
  const half=brushStroke(empty,left,left,'half');
  assert.equal(gridStats(half).ink,8);
  assert.deepEqual(brushStroke(half,left,left,'half',true),empty);
  const pair=brushStroke(half,right,right,'half');
  assert.equal(pair[8].slice(10,14),'0ff0');
  assert.equal(pair[9].slice(10,14),'0ff0');
  const vertical=brushStroke(empty,gridPoint(6,1.5,12),gridPoint(6,10.5,12),'stroke');
  const cross=brushStroke(vertical,gridPoint(1.5,6,12),gridPoint(10.5,6,12),'stroke');
  assert.deepEqual(cross,mapGridGlyph('十',12).rows);
  assert.equal(gridStats(cross).ink/16,19);
  assert.deepEqual([cross[10][10],cross[10][11],cross[11][10],cross[11][11]],['0','f','f','f']);
});
test('旧版 16 种三角掩码按几何无损细分，不按新字形重绘旧方案',()=>{
  const rows=Array.from({length:12},(_,y)=>Array.from({length:12},(_,x)=>((x+12*y)%16).toString(16)).join(''));
  const old={format:'hanzi-grid',version:1,size:12,glyphs:[{char:'甲',source:'manual',rows}]};
  const doc=readHanziGrid(JSON.stringify(old)),expanded=doc.glyphs[0].rows;
  assert.equal(doc.version,2);
  for(let y=0;y<12;y++)for(let x=0;x<12;x++){
    const m=maskAt(rows,x,y);
    for(let d=0;d<4;d++)assert.equal(brushFilled(expanded,{x,y,d},'triangle'),!!(m&(1<<d)));
    assert.equal([0,1,2,3].reduce((s,q)=>s+gridBits[maskAt(expanded,x*2+q%2,y*2+(q>>1))],0),4*gridBits[m]);
  }
  assert.deepEqual(readHanziGrid(JSON.stringify(doc)),doc);
});
test('点阵自动识别对称轴和三横中点，保留偏旁字的结构',()=>{
  const grid=['000000000000','0fffffffffff','0f0000f0000f','0f0000f0000f','0fffffffffff',
    '0f0000f0000f','0f0000f0000f','0f0000f0000f','0fffffffffff','000000f00000','000000f00000','000000000000'];
  const aligned=centerBitmap(grid);
  assert.ok(aligned.every(row=>row===[...row].reverse().join('')));
  assert.equal(aligned.map(r=>r[5]).join(''),'00ff00000ff00000ff000000');
  const unbalanced=hanziGridPatterns['洛'].map(r=>r.replace(/[1-9a-e]/g,'f'));
  assert.deepEqual(centerBitmap(unbalanced),expandGrid(slopeBitmap(unbalanced)));
});

// A corner contact does not connect two parts of a stroke. Walk only positive
// length edges and compare the connected components of actual triangle masks.
function pieces(rows:string[]){
  const side=rows.length,bits=Array.from(rows.join(''),s=>parseInt(s,16));
  const sizes:number[]=[],todo:number[]=[];
  function visit(i:number,d:number){
    if(bits[i]&(1<<d)){bits[i]^=1<<d;todo.push(i*4+d);}
  }
  for(let i=0;i<bits.length;i++)for(let d=0;d<4;d++){
    visit(i,d);
    if(!todo.length)continue;
    let area=0;
    while(todo.length){
      area++;
      const t=todo.pop()!,j=t>>2,k=t&3;
      visit(j,(k+1)%4);visit(j,(k+3)%4);
      if(k===1&&j%side===side-1||k===3&&j%side===0)continue;
      visit(j+[-side,1,side,-1][k],(k+2)%4);
    }
    sizes.push(area/16);
  }
  return sizes;
}
test('新版斜笔保留入的连通、八的间距和太犬的独立点，真斜线在各尺寸下不退化成 45°',()=>{
  for(const size of hanziGridSizes){
    const doc=mapGridText('人入八大太犬',size);
    assert.deepEqual(readHanziGrid(JSON.stringify(doc)),doc);
    const [ren,ru,ba,da,tai,quan]=doc.glyphs;
    assert.notEqual(shapePath(ren),shapePath(ru));
    for(const [i,count] of [1,1,2,1,2,2].entries()){
      const g=doc.glyphs[i];
      assert.equal(union(g.regions!).length,count,g.char+size);
      assert.equal(shapeStats(g).thick,0,g.char+size);
      assert.ok(g.regions!.some(([ring])=>ring.some(([x,y],j)=>{
        const [u,v]=ring[(j+1)%ring.length];
        return x!==u&&y!==v&&Math.abs(x-u)!==Math.abs(y-v);
      })));
    }
    assert.ok(ba.regions!.every(([ring])=>ring.every(([x])=>Math.abs(x-size/2)>=.5)));
    for(const dotted of [tai,quan]){
      assert.deepEqual(dotted.regions!.slice(0,-1),da.regions);
      assert.ok(Math.abs(shapeArea(dotted)-shapeArea(da)-1.5)<1e-8);
    }
  }
});
test('旧版 45° 模板保持连通和点画分离，保留旧文稿的三角细分',()=>{
  for(const n of hanziGridSizes){
    const [ren,ru,ba,da,tai,quan]=Array.from('人入八大太犬',c=>structuralGrid(c,n)!);
    assert.notDeepEqual(ren,ru);
    assert.equal(pieces(ru).length,1);
    assert.equal(pieces(ba).length,2);
    assert.ok(ba.every(row=>row.slice(n-1,n+1)==='00'));
    assert.equal(pieces(da).length,1);
    assert.deepEqual(pieces(tai).sort((a,b)=>a-b),[1.5,...pieces(da)]);
    assert.deepEqual(pieces(quan).sort((a,b)=>a-b),[1.5,...pieces(da)]);
    for(const glyph of [ru,ba,tai,quan]){
      assert.ok(glyph.filter(row=>row.includes('6')&&row.includes('c')).length>=n-5);
      assert.equal(gridStats(glyph).thick,0);
    }
    assert.deepEqual(tai.slice(0,n),da.slice(0,n));
    assert.deepEqual(quan.slice(n),da.slice(n));
    for(const c of strokeChars){
      const glyph=mapGridGlyph(c,n);
      assert.ok(glyph.rows.every(row=>row.length===2*n));
      assert.equal(shapeStats(glyph).thick,0,c+n);
    }
  }
});
test('横竖错位沿半格接斜带，保持面积，两条平行笔画之间不增桥',()=>{
  const vert=['0f000','0f000','00f00','00f00','00f00'];
  for(const shape of [vert,vert.map(r=>[...r].reverse().join('')),vert.map((_,i)=>vert.map(r=>r[i]).join(''))]){
    const before=expandGrid(slopeBitmap(shape)),after=traceGridSlopes(shape);
    assert.equal(pieces(before).length,2);
    assert.equal(pieces(after).length,1);
    assert.equal(gridStats(after).ink,gridStats(before).ink);
  }
  const parallel=['0f0f0','0f0f0','0f0f0','0f0f0','0f0f0'];
  assert.deepEqual(traceGridSlopes(parallel),expandGrid(parallel));
});
test('总表 360 个样字互不重复，字库 6763 字无替换字符',()=>{
  const all=gridCatalog();
  const examples=sampleGroups.map(([,s])=>s).join('');
  assert.equal(sampleCount,360);
  assert.equal(new Set(examples).size,360);
  assert.ok(sampleGroups.every(([,s])=>[...s].length===30));
  assert.equal(all.length,6763);
  assert.equal(new Set(all).size,6763);
  assert.ok(all.every(c=>/^\p{Script=Han}$/u.test(c)));
});
