import {test} from 'node:test';
import assert from 'node:assert/strict';
import {polygonArea} from '../../src/core/polygonArea';
import type {GridRegions,GridVertex} from '../../src/app/hanziGridShape';
import {convexDrawing} from '../../src/app/reliefLetterPattern/convexDrawing';
import {verifyLetterSurface} from '../../src/app/reliefLetterSurface';
import {letterLayers} from '../../src/app/reliefLetterDepth';
import {reconstruct} from '../../src/app/reliefVerification';

function check(polys:GridVertex[][],size:number,rise:'low'|'high'){
  const regions:GridRegions=polys.map(p=>[p]),original=structuredClone(regions);
  const {doc,g,vertices,footprint,outline,wall}=convexDrawing(regions,size,rise);
  assert.deepEqual(regions,original);
  assert.deepEqual(footprint,{width:(size+2)*12,height:(size+2)*12});
  assert.deepEqual(outline,polys.map(p=>p.map(([x,y])=>[(x+1)*12,(y+1)*12])));
  assert.equal(g.faces.length+g.cp.length-g.graph.edges_vertices.length,1);
  assert(g.maxError<1e-7);
  const rebuilt=reconstruct(doc);
  assert.deepEqual(rebuilt.coords,g.coords);
  assert.deepEqual(rebuilt.faces,g.faces);
  const area=polys.reduce((sum,p)=>sum+polygonArea(p)*144,0);
  const surface=verifyLetterSurface(vertices,g.faces,outline,footprint,wall);
  assert(Math.abs(surface.roofArea-area)<1e-5);
  assert.equal(surface.walls,polys.flat().length);
  const layers=letterLayers(vertices,g.faces,g);
  assert(layers.peak>=layers.roofPeak&&layers.roofPeak>0);
  return {wall,layers};
}

for(const rise of ['low','high'] as const){
  test('自绘斜笔保留原交点、非 45° 边和四边一格空白 · '+rise,()=>{
    const {wall}=check([[[0,0],[16,5],[14.25,7.25],[1.5,4]]],16,rise);
    assert.equal(wall,rise==='low'?2:4);
  });
  test('自绘同向斜笔可分离展开，折后尺寸与位置不变 · '+rise,()=>{
    const {layers}=check([[[1,1],[2,1],[4,4],[3,4]],[[6,1],[7,1],[9,4],[8,4]]],12,rise);
    assert(layers.peak<=20);
  });
  test('自绘对齐三笔共用褶带，重合折线正确合并 · '+rise,()=>{
    const polys=[1,4,7].map((y):GridVertex[]=>[[1,y],[10,y],[10,y+2],[1,y+2]]);
    assert(check(polys,12,rise).layers.peak<=20);
  });
}

test('自绘极尖角自适应凸高，仍保留三条边和相同投影面积',()=>{
  const triangle:GridVertex[]=[[2.5,10.5],[7.5,1],[5.5,5]];
  const low=check([triangle],12,'low'),high=check([triangle],12,'high');
  assert(low.wall>0&&high.wall<4);
  assert.equal(low.wall*2,high.wall);
});

test('自绘轮廓仅去除同向共线冗余点，不移动折点',()=>{
  const r=convexDrawing([[[[2,1],[3,1],[6,1],[7,10],[6,10]]]],12,'high');
  assert.deepEqual(r.outline,[[[36,24],[84,24],[96,132],[84,132]]]);
  verifyLetterSurface(r.vertices,r.g.faces,r.outline,r.footprint,r.wall);
});

test('自绘无法合并的轮廓返回网格逻辑点',()=>{
  const rejects=(regions:GridRegions,point:GridVertex)=>{
    assert.throws(()=>convexDrawing(regions,12,'high'),(e:unknown)=>{
      assert(e instanceof Error&&e.message&&'point' in e);
      assert.deepEqual(e.point,point);
      return true;
    });
  };
  rejects([[[[1,1],[8,1],[8,8],[4.5,3],[1,8]]]],[4.5,3]);
  rejects([[[[1,1],[8,1],[8,8],[1,8]],[[2,2],[2,4],[4,4],[4,2]]]],[2,2]);
  rejects([],[0,0]);
});

test('自绘以实际原纸宽度反求凸高，低于低档或高于高档仍能重建',()=>{
  const shape:GridRegions=[[[[1,1],[11,2],[9.5,5],[1.5,4]]]];
  const low=convexDrawing(shape,12,'low'),high=convexDrawing(shape,12,'high');
  const [min,max]=low.ratioRange;
  assert.deepEqual(high.ratioRange,low.ratioRange);
  assert(min>0&&min<low.wall/low.doc.paper.width&&max>high.wall/high.doc.paper.width);
  for(const ratio of [min,.0045,.0173,.04,max]){
    const {wall,doc,g,vertices,outline,footprint}=convexDrawing(shape,12,'low',ratio);
    assert(Math.abs(wall/doc.paper.width-ratio)<1e-10);
    assert.notEqual(doc.paper.width,low.doc.paper.width);
    assert.notDeepEqual(doc.segments,low.doc.segments);
    assert.deepEqual(footprint,low.footprint);
    assert.deepEqual(outline,low.outline);
    assert.deepEqual(reconstruct(doc).coords,g.coords);
    assert(Math.abs(Math.max(...vertices.map(v=>v[2]))-wall)<1e-7);
    verifyLetterSurface(vertices,g.faces,outline,footprint,wall);
  }
  const same=convexDrawing(shape,12,'high',high.wall/high.doc.paper.width);
  assert.deepEqual(same.doc,high.doc);
});

test('自绘多笔分离褶与极尖角都按给定比例求解，越界时不夹到端点',()=>{
  const pair:GridRegions=[[[[1,1],[2,1],[4,4],[3,4]]],[[[6,1],[7,1],[9,4],[8,4]]]];
  const narrow:GridRegions=[[[[2.5,10.5],[7.5,1],[5.5,5]]]];
  for(const shape of [pair,narrow]){
    const preset=convexDrawing(shape,12,'high');
    const [min,max]=preset.ratioRange;
    for(const ratio of [min,(min+max)/2,max]){
      const {doc,wall,outline,footprint,vertices,g}=convexDrawing(shape,12,'low',ratio);
      assert(Math.abs(wall/doc.paper.width-ratio)<1e-10);
      assert.deepEqual(outline,preset.outline);
      verifyLetterSurface(vertices,g.faces,outline,footprint,wall);
    }
    for(const value of [NaN,Infinity,0,-.01,min/2,max*1.2]){
      assert.throws(()=>convexDrawing(shape,12,'low',value),(e:unknown)=>{
        assert(e instanceof Error&&'point' in e&&Array.isArray(e.point));
        return /凸高/.test(e.message);
      });
    }
  }
});

test('自绘显式比例独立于起始预设，不能把无法安放的高度换成近似值',()=>{
  const shape:GridRegions=[
    [[[0,11.5],[1.5,1],[5,4.5],[5,7.5]]],
    [[[7.5,6],[8,4.5],[9.5,1.5],[10.5,9],[10.5,12]]],
  ];
  const low=convexDrawing(shape,12,'low');
  const manual=convexDrawing(shape,12,'high',low.wall/low.doc.paper.width);
  assert.deepEqual(manual.doc,low.doc);
  assert.deepEqual(manual.ratioRange,low.ratioRange);
  const [min,max]=low.ratioRange;
  // 笔序切换处的展开纸宽有跳变。若以后有新解，也须精确匹配并完整覆盖。
  const target=(min+max)/2;
  let r:ReturnType<typeof convexDrawing>;
  try{r=convexDrawing(shape,12,'low',target);}
  catch(e){
    assert(e instanceof Error&&'point' in e&&/凸高/.test(e.message));
    return;
  }
  assert(Math.abs(r.wall/r.doc.paper.width-target)<1e-10);
  verifyLetterSurface(r.vertices,r.g.faces,r.outline,r.footprint,r.wall);
});
