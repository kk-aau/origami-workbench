import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reliefLayerStats} from '../../src/app/reliefLayerStats';
import {generateRelief} from '../../src/app/reliefFold';
import {readReliefGrid,reliefSample} from '../../src/app/reliefGrid';

const shot=readReliefGrid([[0,0,1,1,0],[0,1,2,2,1],[0,1,2,2,1],[0,0,1,1,0]]);
const car=reliefSample('car');
const cell=readReliefGrid([[1]]);
type V=[number,number,number];
function mesh(...polys:V[][]){
  const vertices:V[]=[];
  const faces=polys.map(poly=>poly.map(p=>vertices.push(p)-1));
  return {vertices,faces,unit:1};
}

test('两层平台和小车从折角回算整纸峰值、车顶峰值、面片数及并集面积',()=>{
  for(const [grid,mode,peak,roofPeak,roofFaces,roofArea] of [
    [shot,'auto',6,1,1,4],[shot,'side',9,1,1,4],
    [shot,'terrain',10,1,2,4],[shot,'pleat',9,1,4,4],
    [car,'auto',11,1,1,9],[car,'side',12,3,3,9],
    [car,'terrain',22,1,3,9],[car,'pleat',21,1,9,9],
  ] as const){
    const {verified}=generateRelief({grid,paperWidth:300,forceTerrain:mode==='terrain',
      strategy:mode==='pleat'||mode==='side'?mode:undefined});
    assert.deepEqual(reliefLayerStats(verified,grid),{peak,roofPeak,roofFaces,roofArea},mode);
  }
});

test('共边、异面重投影和零面积线接触不增加厚度，反向斜面按真实重合累计',()=>{
  const a:V[]=[[0,0,1],[1,0,1],[1,1,1]];
  const b:V[]=[[0,0,1],[0,1,1],[1,1,1]];
  const c:V[]=[[0,0,0],[1,0,0],[1,1,0],[0,1,0]];
  const slant:V[]=[[0,0,0],[1,0,1],[1,1,1],[0,1,0]];
  const wall:V[]=[[0,0,0],[0,0,1],[0,1,1],[0,1,0]];
  const stats={roofPeak:1,roofFaces:2,roofArea:1};
  assert.deepEqual(reliefLayerStats(mesh(a,b,c,slant,wall),cell),{peak:1,...stats});
  assert.deepEqual(reliefLayerStats(mesh(a,b,c,slant,wall,[...slant].reverse()),cell),{peak:2,...stats});
});

test('两条窄带的相交区域完全位于顶点横坐标之间，解析积分扣除重叠',()=>{
  const a:V[]=[[0,0,1],[1,1,1],[1,1.0025,1],[0,.0025,1]];
  const b:V[]=[[0,1,1],[1,0,1],[1,.0025,1],[0,1.0025,1]];
  assert.deepEqual(reliefLayerStats(mesh(a,b),cell),{
    peak:2,roofPeak:2,roofFaces:2,roofArea:1599/320000,
  });
});

test('凹面与其缺口中的方形只有边界接触',()=>{
  const concave:V[]=[[0,0,1],[1,0,1],[1,.5,1],[.5,.5,1],[.5,1,1],[0,1,1]];
  const patch:V[]=[[.5,.5,1],[1,.5,1],[1,1,1],[.5,1,1]];
  assert.deepEqual(reliefLayerStats(mesh(concave,patch),cell),{peak:1,roofPeak:1,roofFaces:2,roofArea:1});
});

test('不支持的精度、失去等距的原纸、扭曲面或过重计算仅跳过统计',()=>{
  const a:V[]=[[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const flat=mesh(a);
  for(const z of [NaN,1-1e-13,.75]){
    const invalid=mesh(a);
    invalid.vertices[0]=[0,0,z];
    assert.equal(reliefLayerStats(invalid,cell),undefined);
  }
  assert.equal(reliefLayerStats({...flat,faces:Array(4001).fill(flat.faces[0])},cell),undefined);
  assert.equal(reliefLayerStats({...flat,unit:0},cell),undefined);
  const {verified}=generateRelief({grid:car,paperWidth:413,forceTerrain:false});
  assert.equal(reliefLayerStats(verified,car)?.peak,11);
  const first=verified.faces[0][0];
  verified.graph.vertices_coords[first][0]+=verified.unit/400;
  assert.equal(reliefLayerStats(verified,car),undefined);
});
