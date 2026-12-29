import {test} from 'node:test';
import assert from 'node:assert/strict';
import {XMLParser} from 'fast-xml-parser';
import {importDocument} from '../../src/core/formats';
import {cubeExtrusion,cubeTopFaces} from '../../src/app/cubeExtrusion';
import {terrainTopFaces,orthogonalTerrain} from '../../src/app/orthogonalTerrain';
import {reliefSample,reliefStats} from '../../src/app/reliefGrid';
import {verifyRelief} from '../../src/app/reliefVerification';
import {reliefCreaseSVG,reliefFoldFile,reliefOBJ,reliefStroke} from '../../src/app/reliefExport';

const xml=new XMLParser({ignoreAttributes:false,attributeNamePrefix:''});
for(const mode of ['single','stair','pyramid'] as const){
  const grid=reliefSample(mode);
  const doc=(mode==='single'?cubeExtrusion:orthogonalTerrain)(grid,240);
  const tops=(mode==='single'?cubeTopFaces:terrainTopFaces)(grid,240);
  test(mode+' 的 FOLD 回读后可重建原始高度和纸面',()=>{
    const result=verifyRelief(doc,grid,tops);
    for(const text of [reliefFoldFile(doc),reliefFoldFile(doc,result.graph)]){
      const graph=JSON.parse(text);
      assert.equal(graph.frame_unit,'mm');
      assert.equal(graph.faces_vertices.length,result.faces.length);
      assert.equal(graph.faces_edges.length,result.faces.length);
      const restored=importDocument(text,'fold').doc;
      assert.deepEqual(restored.paper,doc.paper);
      assert.deepEqual(restored.segments.map(s=>s.angle??0),graph.edges_foldAngle);
      assert.deepEqual(restored.segments.map(s=>s.assignment),graph.edges_assignment);
      assert.deepEqual(verifyRelief(restored,grid,tops).heightMap,grid.cells);
    }
  });
  test(mode+' 的 OBJ 保留重合纸层、毫米坐标与原面绕序',()=>{
    const result=verifyRelief(doc,grid,tops);
    const lines=reliefOBJ(result).trim().split('\n');
    const values=(prefix:string)=>lines.filter(l=>l.startsWith(prefix)).map(l=>l.slice(2).split(' ').map(Number));
    assert.deepEqual(values('v '),result.vertices);
    assert.deepEqual(values('f '),result.faces.map(face=>face.map(i=>i+1)));
  });
  test(mode+' 仅着色非零顶面，模拟器可从透明度还原真实角度',()=>{
    const options={extended:true,color:'#cedeff'};
    const svg=xml.parse(reliefCreaseSVG(doc,tops,grid,options)).svg;
    assert.equal(svg.width,'240mm');
    assert.equal(svg.height,doc.paper.height+'mm');
    assert.equal(svg.polygon.length,reliefStats(grid).filled);
    const sim=xml.parse(reliefCreaseSVG(doc,tops,grid,{...options,simulator:true})).svg;
    assert.equal(sim.polygon,undefined);
    assert.equal(sim.line.length,doc.segments.length);
    doc.segments.forEach(({angle,assignment},i)=>{
      assert.equal(svg.line[i].stroke,reliefStroke(angle??0,true));
      assert.equal(sim.line[i].stroke,assignment==='M'?'#ff0000':assignment==='V'?'#0000ff':'#000000');
      assert.ok(Math.abs(Number(sim.line[i].opacity)*180-Math.abs(angle||180))<1e-8);
    });
    assert.throws(()=>reliefCreaseSVG(doc,tops,grid,{...options,color:'"/><script/>'}));
  });
}
test('打印图例区分六种折角及纸边，OBJ 拒绝越界面',()=>{
  assert.equal(new Set([-180,-90,0,90,109.47,131.81,180].map(a=>reliefStroke(a,true))).size,7);
  assert.throws(()=>reliefOBJ({vertices:[[0,0,0]],faces:[[0,1,2]]}));
  const mesh=reliefOBJ({vertices:[[0,-0,0],[1,0,0],[0,1,0]],faces:[[0,1,2]]});
  assert.match(mesh,/^v 0 -0 0$/m);
});
