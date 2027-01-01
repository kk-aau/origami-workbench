import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blankRows,brushStroke,gridDocument,gridPoint,gridSheet,hanziGridSizes,readHanziGrid,shapePath} from '../../src/app/hanziGrid';
import {copyShape,readRegions,sameShape,segmentError,snapVertex,type GridVertex} from '../../src/app/hanziGridShape';
import {flipShape,shiftShape} from '../../src/app/hanziGridTransform';
import {addPolygon,applyMask,shapeArea,shapeFilled,shapeStats} from '../../src/app/hanziGridPaint';
import {mapGridGlyph,mapGridText} from '../../src/app/hanziGridRaster';

const empty={rows:blankRows(24)},tri:GridVertex[]=[[1,1],[8,4],[1,6]];
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-8,a+' ≠ '+b);
test('12 格细分只取半格角和小格斜交点，边缘保持在网格内',()=>{
  const nodes:GridVertex[]=[];
  for(let i=0;i<=48;i++)for(let j=i%2;j<=48;j+=2)nodes.push([i/4,j/4]);
  assert.equal(nodes.length,1201);
  for(const [x,y] of nodes)assert.deepEqual(snapVertex(x,y,12),[x,y]);
  assert.deepEqual(snapVertex(3.24,4.78,12),[3.25,4.75]);
  assert.deepEqual(snapVertex(2.25,0,12),[2.5,0]);
  assert.deepEqual(snapVertex(12.1,11.49,12),[12,11.5]);
  assert.deepEqual(snapVertex(.125,.125,12),[0,0]);
  assert.deepEqual(snapVertex(.3,.3,12,'half'),[.5,.5]);
  assert.deepEqual(snapVertex(.3,.3,12,'grid'),[0,0]);
  for(const n of hanziGridSizes.slice(1))assert.deepEqual(snapVertex(.3,.3,n),[0,0]);
  for(const [x,y] of [[.03,.26],[7.31,3.17],[5.64,11.84],[11.79,11.64],[.75,.5]]){
    const p=snapVertex(x,y,12);
    assert.ok(nodes.some(([a,b])=>p[0]===a&&p[1]===b));
    assert.equal(Math.hypot(x-p[0],y-p[1]),Math.min(...nodes.map(([a,b])=>Math.hypot(x-a,y-b))));
  }
});
test('原格吸附包含四边，合法首尾与连续斜边，拒绝回折、自交和零面积',()=>{
  for(const n of hanziGridSizes){
    assert.deepEqual(snapVertex(-1,n+.3,n),[0,n]);
    assert.deepEqual(snapVertex(n-.13,.49,n,'grid'),[n,0]);
    assert.deepEqual(snapVertex(3.1,2.86,n),[3,3]);
  }
  assert.ok(segmentError([[0,0],[2,2]],[0,0]));
  assert.ok(segmentError([[0,0],[2,2],[4,4]],[0,0]));
  assert.ok(segmentError([[0,0],[4,4],[4,0]],[0,4]));
  assert.ok(segmentError([[0,0],[4,4]],[3,3]));
  assert.ok(segmentError([[0,0],[4,4],[5,2]],[2,2]));
  assert.equal(segmentError(tri,tri[0]),'');
  assert.equal(segmentError([[0,0],[1,1]],[2,2]),'');
  assert.ok(segmentError([[0,0],[4,0],[4,4],[2,4],[2,2],[6,5]],[0,0]));
});
test('从半格、斜交点和边界连线后，文稿重开、镜像及 SVG 保留所选顶点',()=>{
  const points:GridVertex[]=[[0,.5],[2.25,.75],[2,3.5],[.75,2.25]];
  const shape=addPolygon(empty,points.map(([x,y])=>snapVertex(x,y,12)),'x');
  const doc=gridDocument(12,[{char:'入',source:'manual',...shape}]);
  const saved=readHanziGrid(JSON.stringify(doc));
  assert.deepEqual(saved.glyphs[0].regions?.[0][0],points);
  assert.ok(saved.glyphs[0].regions?.[1][0].some(([x,y])=>x===9.75&&y===.75));
  assert.match(gridSheet(saved,false),/4\.5 1\.5/);
  assert.equal(shapeArea(saved.glyphs[0]),shapeArea(shape));
});
test('保留跨 7 列 3 行的真实斜线，包含外框、凹多边形、不同绕向、重叠不重复计数',()=>{
  const a=addPolygon(empty,tri,'none');
  close(shapeArea(a),17.5);
  assert.match(shapePath(a),/M2 2L16 8L2 12Z/);
  assert.equal(addPolygon(a,tri.slice().reverse(),'none'),a);
  const b=addPolygon(empty,[[0,0],[12,0],[12,12],[6,7],[0,12]],'none');
  close(shapeArea(b),114);
  const c=addPolygon(a,[[1,1],[8,1],[8,6],[1,6]],'none');
  close(shapeArea(c),35);
  assert.ok(shapeStats(c).thick>0);
  assert.equal(shapeStats(addPolygon(empty,[[0,1],[1,1],[4,11],[3,11]],'none')).thick,0);
  assert.equal(shapeArea(empty),0);
});
test('镜像合成按并集计算，移动半格整笔越界拒绝，翻转再翻回形状不变',()=>{
  const p:GridVertex[]=[[1,1],[3,2],[1,4]];
  for(const [i,mode]of (['none','x','y','xy'] as const).entries()){
    const g=addPolygon(empty,p,mode);
    close(shapeArea(g),[3,6,6,12][i]);
    assert.deepEqual(flipShape(flipShape(g,'vertical'),'vertical'),g);
    assert.deepEqual(shiftShape(shiftShape(g,1,0)!,-1,0),g);
    assert.equal(shiftShape(g,-3,0),null);
  }
  const cover=addPolygon(empty,[[2,1],[8,1],[8,11],[2,11]],'xy');
  close(shapeArea(cover),80);
});
test('原有整格、半格、三角和细修同斜线混合，擦除只扣命中区，可横跨整张纸',()=>{
  const a=addPolygon(empty,tri,'none');
  for(const [brush,area] of [['cell',1],['half',.5],['triangle',.25],['detail',.0625]] as const){
    const p=brush==='detail'?gridPoint(5,6.3,24):gridPoint(2.3,3.1,12);
    const mask=brushStroke(empty.rows,p,p,brush);
    assert.ok(shapeFilled(a,p,brush));
    const b=applyMask(a,mask,true,'none');
    close(shapeArea(b),17.5-area);
    close(shapeArea(applyMask(b,mask,false,'none')),17.5);
    assert.ok(!shapeFilled(b,p,brush));
    assert.deepEqual(readRegions(b.regions,12),b.regions);
  }
  const pt=gridPoint(1.1,1.2,12);
  const erase=brushStroke(empty.rows,pt,pt,'cell');
  const cut=applyMask(a,erase,true,'none');
  close(shapeArea(cut),17.5-(1-3/14));
  const mixed=addPolygon({rows:erase},tri,'none');
  close(shapeArea(mixed),17.5+3/14);
  close(shapeArea(applyMask(mixed,erase,true,'none')),shapeArea(cut));
  assert.ok(sameShape(applyMask(a,blankRows(24).map(()=>'f'.repeat(24)),true,'none'),empty));
});
test('网格 v3 和 SVG 保留轮廓，旧网格不升级，非法输入不覆盖原稿',()=>{
  const a=addPolygon(empty,tri,'none');
  const doc=gridDocument(12,[{char:'入',source:'manual',...a}]);
  assert.equal(doc.version,3);
  assert.deepEqual(readHanziGrid(JSON.stringify(doc)),doc);
  assert.ok(gridSheet(doc,false).includes(shapePath(a)));
  assert.doesNotMatch(gridSheet(doc,false),/stroke=|临摹/);
  assert.equal(mapGridText('明',12).version,2);
  assert.throws(()=>readHanziGrid(JSON.stringify({...doc,version:2})));
  for(const bad of [null,[],[[]],[[[[1,2],[2,3],[4,5]]]],[[[[0,0],[5,4],[0,4],[5,0]]]],[[[[1,1],[13,1],[3,7]]]],[[[[1,1],[3,1],[3,NaN]]]]]){
    assert.throws(()=>readRegions(bad,12));
  }
});
test('默认更新跳过我的字形，12 到 16 格及文稿中的重复字独立',()=>{
  const user={char:'入',updated:1234,size:12 as const,rows:blankRows(24)};
  const library=new Map([['12:入',user]]);
  assert.equal(mapGridGlyph('入',12,library).source,'library');
  assert.equal(mapGridGlyph('入',12,library).regions,undefined);
  assert.ok(mapGridGlyph('入',13,library).regions);
  const g=addPolygon(empty,tri,'none');
  const previous=mapGridText('入入',12,undefined,new Map([['12:入',{...user,...copyShape(g)}]]));
  previous.glyphs[0].regions![0][0][0][0]=5;
  assert.equal(previous.glyphs[1].regions![0][0][0][0],1);
  const next=mapGridText('入入入',12,previous,library);
  assert.deepEqual(next.glyphs.slice(0,2),previous.glyphs);
  assert.equal(next.glyphs[2].regions,undefined);
  assert.equal(user.updated,1234);
});

test('填充与挖空跨越旧格子和轮廓，反复翻转仍可读取孔边和分数交点',()=>{
  const solid={rows:blankRows(24).map(r=>r.replaceAll('0','f'))};
  const ring=addPolygon(solid,tri,'none',true);
  close(shapeArea(ring),144-17.5);
  assert.equal(ring.regions![0].length,2);
  assert.equal(addPolygon(ring,tri,'none',true),ring);
  const p=gridPoint(3.2,1.7,12);
  const cut=applyMask(ring,brushStroke(empty.rows,p,p,'cell'),true,'none');
  const value=shapeArea(cut);
  assert.ok(value>125.5&&value<126.5);
  let flipped=cut;
  for(let i=0;i<8;i++){
    flipped=flipShape(flipped,i%2?'horizontal':'vertical');
    const doc=gridDocument(12,[{char:'八',...flipped,source:'manual'}]);
    close(shapeArea(readHanziGrid(JSON.stringify(doc)).glyphs[0]),value);
  }
  close(shapeArea(addPolygon(ring,tri,'none')),144);
});

test('空处按下橡皮不应删除镜像位置已有的旧掩码笔画',()=>{
  const a=gridPoint(.2,.2,12),b=gridPoint(11.2,.2,12);
  const ink={rows:brushStroke(empty.rows,b,b,'cell')};
  const mask=brushStroke(empty.rows,a,a,'cell');
  assert.deepEqual(applyMask(ink,mask,true,'x'),ink);
});

test('按编辑光标区分重复字的增删，保留未选中那一份的手画轮廓',()=>{
  const a=addPolygon(empty,tri,'none');
  const old=gridDocument(12,[mapGridGlyph('明',12),{...a,char:'明',source:'manual'}]);
  const tail=mapGridText('明',12,old,undefined,0);
  const head=mapGridText('明',12,old,undefined,1);
  assert.equal(tail.glyphs[0],old.glyphs[1]);
  assert.equal(head.glyphs[0],old.glyphs[0]);
  const three=mapGridText('明 明明',12,old,undefined,3);
  assert.equal(three.glyphs[2],old.glyphs[1]);
  assert.equal(three.glyphs[1].source,'pattern');
  assert.equal(three.glyphs[0],old.glyphs[0]);
  const ext=gridDocument(12,old.glyphs.map(g=>({...g,char:'𠮷'})));
  assert.equal(mapGridText('𠮷',12,ext,undefined,0).glyphs[0],ext.glyphs[1]);
  assert.equal(mapGridText('𠮷',12,ext,undefined,2).glyphs[0],ext.glyphs[0]);
});
