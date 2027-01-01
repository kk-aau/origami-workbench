import assert from 'node:assert/strict';
import {test} from 'node:test';
import {blankRows} from '../../src/app/hanziGrid';
import {gridShapeRegions} from '../../src/app/hanziGridPaint';
import {readRegions,snapVertex,type GridVertex} from '../../src/app/hanziGridShape';
import {latinGlyph} from '../../src/app/reliefAlphabet';
import {generateReliefLetter} from '../../src/app/reliefLetter';
import {polygonArea} from '../../src/core/polygonArea';

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// 单纸连续斜笔定稿保留半格槽口和切角。按整环核对这些字的每条边，
// 其余字仍要求边长至少一格。W 随整张 M 的折痕图旋转半周。
const m:GridVertex[]=[
  [1.5,1],[3.5,1],[5.5,4.5],[6.5,4.5],[8.5,1],[10.5,1],[10,11],
  [8.5,11],[8.5,6],[8,6],[8,6.5],[6.5,8],[5.5,8],[4,6.5],[4,6],[3.5,6],[3.5,11],[2,11],
];
const drafts:Partial<Record<string,GridVertex[][]>>={
  M:[m],
  W:[m.map(([x,y])=>[12-x,12-y])],
  N:[[
    [1.5,1],[3.5,1],[3.5,3],[4.5,3],[8,6.5],[8,7],[8.5,7],[8.5,1],[10.5,1],
    [10.5,11],[8.5,11],[8.5,9],[7.5,9],[4,5.5],[4,5],[3.5,5],[3.5,11],[1.5,11],
  ]],
  Q:[
    [[2.5,1],[7.5,1],[8.5,2],[8.5,7.5],[9,7.5],[10.5,9],[10.5,11],[8,11],[7,10],[7,9.5],[2.5,9.5],[1.5,8.5],[1.5,2]],
    [[3.5,3],[3.5,7],[7,7],[7,3]],
  ],
  R:[
    [[2,1],[9,1],[10,2],[10,5],[8,7],[7.5,7],[7.5,7.5],[8,7.5],[10,9.5],[10,10.5],[7,10.5],[5,8.5],[5,7],[4,7],[4,11],[2,11]],
    [[4,2.5],[4,4.5],[7.5,4.5],[7.5,2.5]],
  ],
  Z:[[
    [10,1],[10,3],[9.5,3],[9.5,4],[5,8.5],[4.5,8.5],[4.5,9],[10,9],[10,11],
    [2,11],[2,9],[2.5,9],[2.5,8],[7,3.5],[7.5,3.5],[7.5,3],[2,3],[2,1],
  ]],
};

test('A–Z 在 12 格内居中，轮廓可直接读回，合并后仍是带原孔洞的单块',()=>{
  const drawings=new Set<string>();
  for(const letter of alphabet){
    const regions=latinGlyph(letter),[rings]=regions;
    assert.deepEqual(readRegions(regions,12),regions,letter);
    assert.equal(regions.length,1,letter);
    const holes=letter==='B'?2:'ADOPQR'.includes(letter)?1:0;
    assert.equal(rings.length,1+holes,letter);
    const xs=rings[0].map(p=>p[0]),ys=rings[0].map(p=>p[1]);
    const margin=letter==='X'?1:'MNQW'.includes(letter)?1.5:2;
    assert.deepEqual([Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)],[margin,12-margin,1,11],letter);
    const draft=drafts[letter];
    if(draft)assert.deepEqual(rings,draft,letter);
    rings.forEach((ring,i)=>{
      assert.equal(Math.sign(polygonArea(ring)),i===0?1:-1,letter);
      ring.forEach(([x,y],j)=>{
        assert.deepEqual(snapVertex(x,y,12),[x,y],letter);
        const [u,v]=ring[(j+1)%ring.length];
        const length=Math.hypot(x-u,y-v);
        if(length<1)assert.ok(draft&&length===.5,letter);
      });
    });
    const merged=gridShapeRegions({rows:blankRows(24),regions});
    assert.equal(merged.length,1,letter);
    assert.deepEqual(merged[0].map(polygonArea).sort(),rings.map(polygonArea).sort(),letter);
    drawings.add(JSON.stringify(merged));
  }
  assert.equal(drawings.size,26);
});

// 按每格 12 mm 的试算原纸尺寸生成，凸高分别为 2 和 4 mm。
for(const [text,low,high,area,walls,peak] of [
  ['M',[197,193],[225,217],7956,18,15],
  ['W',[197,193],[225,217],7956,18,15],
  ['N',[180,180],[192,192],7740,18,9],
  ['Z',[180,180],[192,192],7020,18,9],
  ['Q',[178,180],[188,192],7434,17,9],
  ['R',[180,182],[192,196],8460,20,9],
] as const)test(text+' · 半格转角的单纸浮雕在两档凸高下保持完整',()=>{
  for(const [rise,[paperWidth,height],wall] of [['low',low,2],['high',high,4]] as const){
    const fold=generateReliefLetter({kind:'letter',text,rise,paperWidth});
    assert.deepEqual(fold.doc.paper,{width:paperWidth,height});
    assert.equal(fold.wall,wall);
    assert.equal(fold.walls,walls);
    assert.ok(Math.abs(fold.roofArea-area)<1e-6);
    assert.equal(fold.peak,peak);
    assert.ok(fold.verified.maxError<1e-7);
    assert.equal(fold.verified.faces.length+fold.verified.vertices.length-fold.doc.segments.length,1);
    if(text==='M'||text==='W'){
      assert.deepEqual(fold.outline,[drafts[text]![0].map(([x,y])=>[12*(1+x),12*(1+y)])]);
    }
  }
});

test('LOVE 保留整笔横竖、四处切角、方孔和直达底部的长斜边',()=>{
  const [l,o,v,e]=Array.from('LOVE',letter=>latinGlyph(letter)[0]);
  assert.deepEqual(o,[
    [[3,1],[9,1],[10,2],[10,10],[9,11],[3,11],[2,10],[2,2]],
    [[4,3],[4,9],[8,9],[8,3]],
  ]);
  assert.deepEqual(v,[[[2,1],[4,1],[5.5,8.5],[6.5,8.5],[8,1],[10,1],[7,11],[5,11]]]);
  assert.deepEqual([l[0].length,e[0].length],[6,12]);
  for(const [ring] of [l,e]){
    ring.forEach(([x,y],i)=>{
      const [u,v]=ring[(i+1)%ring.length];
      assert.ok(x===u||y===v);
    });
  }
});

test('字稿可独立编辑，拒绝非单个大写字母',()=>{
  const draft=latinGlyph('B'),original=latinGlyph('B');
  draft[0][0][0][0]=0;
  draft[0][1][0][1]=1;
  draft[0].pop();
  assert.deepEqual(latinGlyph('B'),original);
  assert.equal(original[0][0][0][0],2);
  assert.equal(original[0][1][0][1],3);
  assert.equal(original[0].length,3);
  for(const input of ['','A ','z','AB','0','爱'])assert.throws(()=>latinGlyph(input),RangeError);
});
