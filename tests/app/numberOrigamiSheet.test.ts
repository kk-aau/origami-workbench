import assert from 'node:assert/strict';
import {test} from 'node:test';
import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {generateNumberOrigami} from '../../src/app/numberOrigami';
import {numberPaperGuide as guide} from '../../src/app/numberOrigamiPaperGuide';
import {numberOrigamiSheet} from '../../src/app/numberOrigamiSheet';

const parse=(source:string)=>new XMLParser({ignoreAttributes:false,parseTagValue:false}).parse(source).svg;

test('横版打线图保留前导零和纸张正反提示，按实算可见三角区显色',()=>{
  const model=generateNumberOrigami('0007'),before=structuredClone(model);
  const source=numberOrigamiSheet(model),svg=parse(source);
  assert.equal(XMLValidator.validate(source),true);
  assert.deepEqual(model,before);
  assert.equal(svg['@_width'],'297mm');
  assert.equal(svg['@_height'],'210mm');
  assert.doesNotMatch(source,/<(?:script|image|foreignObject)\b|href=|url\(/i);
  for(const label of ['0007',guide.instruction,'正面 · '+guide.face,'反面 · '+guide.opposite,
    '山折','谷折',model.doc.paper.width+' mm',model.maxDepth+' 层','未经实折验证']){
    assert.ok(source.includes(label),label);
  }
  const [folded,front,back]=svg.g[1].g;
  assert.equal(front.path[0]['@_fill'],guide.ink);
  assert.equal(back.path[0]['@_fill'],guide.background);
  const visible=new Map<string,string>();
  for(const path of folded.path){
    for(const entry of path['@_d'].split('Z').filter(Boolean)){
      const [x1,y1,x2,y2,cx,cy]=entry.slice(1).split(/[L ]/).map(Number);
      const d=y1===y2?(y1<cy?0:2):(x1>cx?1:3);
      visible.set([cx-.5,cy-.5,d].join(),path['@_fill']);
    }
  }
  assert.equal(visible.size,model.surface.triangles.length);
  for(const {x,y,d,dark} of model.surface.triangles){
    assert.equal(visible.get([x,y,d].join()),dark?guide.ink:guide.background);
  }
});

test('32 等分打线图逐条保留山谷与纸边端点，四边标尺对齐网格',()=>{
  const model=generateNumberOrigami('2026',undefined,undefined,32);
  const {doc,divisions}=model;
  const cp=parse(numberOrigamiSheet(model)).g[0];
  const [rulers,drawing]=cp.g;
  const scale=Number(drawing['@_transform'].match(/^scale\(([^)]+)\)$/)[1]);
  const side=scale*doc.paper.width;
  assert.equal(side,900);
  assert.equal(rulers.text.length,4*(divisions+1));
  for(let i=0;i<=divisions;i++){
    const at:number=i*side/divisions;
    const [top,bottom,left,right]=rulers.text.slice(4*i,4*i+4);
    for(const tick of [top,bottom,left,right])assert.equal(tick['#text'],String(i));
    for(const tick of [top,bottom])assert.equal(Number(tick['@_x']),at);
    for(const tick of [left,right])assert.equal(Number(tick['@_y'])-6,at);
    if(i&&i<divisions)assert.ok(cp.path['@_d'].includes(`M${at} 0V${side}M0 ${at}H${side}`));
  }
  const [mountain,valley,boundary]=drawing.path;
  assert.equal(mountain['@_stroke'],guide.mountain);
  assert.equal(valley['@_stroke'],guide.valley);
  assert.ok(!mountain['@_stroke-dasharray']&&valley['@_stroke-dasharray']);
  for(const [key,path] of [['M',mountain],['V',valley],['B',boundary]]){
    const segments=doc.segments.filter(s=>s.assignment===key);
    assert.equal(path['@_d'],segments.map(({a,b})=>`M${a}L${b}`).join(''));
  }
});
