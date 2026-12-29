import {test} from 'node:test';
import assert from 'node:assert/strict';
import {XMLParser} from 'fast-xml-parser';
import {exportDocument,importDocument} from '../../src/core/formats';
import {mazeGridSVG,mazeCPSVG,mazeFoldFile} from '../../src/app/mazeExport';
import {emptyMazeGrid,readMazeGrid,setMazeWall} from '../../src/app/mazeGrid';
import {mazeFold} from '../../src/app/mazeFold';

const digits=readMazeGrid('x-x-!|x|x|!x-x-!||xx|!x-x-'.split('!'));
const blank=emptyMazeGrid(6,5);
const drawn=setMazeWall(setMazeWall(blank,{row:10,column:5},true),{row:9,column:6},true);
const xml=new XMLParser({ignoreAttributes:false,attributeNamePrefix:''});

test('墙线 SVG 对应原站 123 及手绘的末端转角',()=>{
  assert.equal(xml.parse(mazeGridSVG(digits)).svg.line.length,12);
  assert.equal(xml.parse(mazeGridSVG(blank)).svg.line,undefined);
  assert.equal(xml.parse(mazeGridSVG(blank)).svg.path.d.split('M').length-1,13);
  assert.deepEqual(xml.parse(mazeGridSVG(drawn)).svg.line,[
    {x1:'6',y1:'4',x2:'6',y2:'5'},{x1:'5',y1:'5',x2:'6',y2:'5'},
  ]);
});

test('模拟器 SVG 以独立直线编码折角，打印图保留毫米尺寸及线宽',()=>{
  const doc=mazeFold(digits,2,false,250);
  doc.name='<script>alert(1)</script>';
  assert.deepEqual(new Set(doc.segments.map(s=>s.angle)),new Set([-180,-90,null,90,180]));
  for(const sim of [true,false]){
    const svg=mazeCPSVG(doc,sim);
    assert.doesNotMatch(svg,/script|href|image|transform/i);
    const {width,height,line}=xml.parse(svg).svg;
    assert.equal(width,'250mm');
    assert.equal(height,'150mm');
    assert.equal(line.length,doc.segments.length);
    doc.segments.forEach(({angle,assignment,a,b},i)=>{
      const half=Math.abs(angle??0)===90;
      assert.deepEqual(line[i],{x1:String(a[0]),y1:String(a[1]),x2:String(b[0]),y2:String(b[1]),
        stroke:assignment==='B'?'#000000':assignment==='M'?'#ff0000':'#0000ff',
        'stroke-width':half?'0.12':'0.24',opacity:sim&&half?'0.5':'1'});
    });
  }
});

for(const [label,grid] of Object.entries({digits,blank,drawn})){
  test(label+' 的 FOLD 分面覆盖整纸，FOLD 和 CP 均可回读',()=>{
    for(const channel of [1,2.25])for(const lock of [true,false]){
      const doc=mazeFold(grid,channel,lock);
      const text=mazeFoldFile(doc);
      const {vertices_coords:v,faces_vertices:faces}=JSON.parse(text);
      let total=0;
      for(const face of faces){
        let area=0;
        for(let i=0;i<face.length;i++){
          const [x,y]=v[face[i]],[u,w]=v[face[(i+1)%face.length]];
          area+=(x*w-y*u)/2;
        }
        assert.ok(area>0);
        total+=area;
      }
      assert.ok(Math.abs(total-doc.paper.width*doc.paper.height)<1e-6);
      for(const format of ['fold','cp'] as const){
        const restored=importDocument(format==='fold'?text:exportDocument(doc,'cp',{cpCoordinates:'original'}).text,format).doc;
        assert.equal(restored.segments.length,doc.segments.length);
        restored.segments.forEach(({a,b,assignment,angle},i)=>{
          const src=doc.segments[i];
          assert.deepEqual([a,b,assignment],[src.a,src.b,src.assignment]);
          if(format==='fold')assert.equal(angle??0,src.angle??0);
        });
      }
    }
  });
}
