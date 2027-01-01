import assert from 'node:assert/strict';
import {test} from 'node:test';
import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {generateAngleNumber,generateNumberOrigami} from '../../src/app/numberOrigami';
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

test('根式端点按原纸位置标圈，纸外列出精确取点和编号，真实折痕画在标记上方',()=>{
  const model=generateAngleNumber('2027',20),source=numberOrigamiSheet(model),svg=parse(source);
  assert.equal(XMLValidator.validate(source),true);
  const cp=svg.g[0];
  assert.equal(cp.circle.length,2);
  const expected=[[5-Math.SQRT1_2,1-Math.SQRT1_2],[4,1+Math.SQRT2]];
  for(const [i,[x,y]] of expected.entries()){
    const ring=cp.circle[i];
    assert.ok(Math.abs(Number(ring['@_cx'])-x*45)<1e-9);
    assert.ok(Math.abs(Number(ring['@_cy'])-y*45)<1e-9);
    assert.equal(ring['@_fill'],'none');
    assert.ok(ring.title.startsWith(i?'B ':'A '));
  }
  assert.ok(source.indexOf('<circle')<source.indexOf('id="mountain"'));
  assert.match(source,/平分/);
  assert.match(source,/格心.*对角线/);
  assert.match(source,/紫圈/);
  assert.equal(cp.g.length,2);
  assert.deepEqual(cp.g[1].path.map((p:Record<string,string>)=>p['@_id']),['mountain','valley','boundary']);
  const printed=source.replace(/<(desc|title)>[^]*?<\/\1>/g,'').replace(/<[^>]+>|\s/g,'');
  assert.ok(printed.includes('A(5−√2/2,1−√2/2)')&&printed.includes('B(4,1+√2)'));
  assert.ok(printed.includes('从(5,0)')&&printed.includes('(4,0)到(5,1)')&&printed.includes('竖线x=4'));
});

test('网格密集时只示范一个格心，完整索引仍保留每个点，整格方案无额外圆圈',()=>{
  const model=generateNumberOrigami('0287',undefined,undefined,24);
  const centers=new Set<string>();
  for(const {a,b,assignment} of model.doc.segments){
    if(assignment!=='M'&&assignment!=='V')continue;
    for(const [x,y] of [a,b])if(x%10===5&&y%10===5)centers.add([x/10,y/10].join());
  }
  assert.ok(centers.size>100);
  const svg=parse(numberOrigamiSheet(model));
  assert.ok(svg.g[0].circle.title.includes('对角线'));
  const index=svg.desc.replaceAll(' ','');
  for(const point of centers)assert.ok(index.includes('('+point+')'),point);
  model.doc.segments=[{id:'a',assignment:'M',angle:-180,a:[20,10],b:[40,20]}];
  const whole=numberOrigamiSheet(model);
  assert.match(whole,/全部.*整格点/);
  assert.equal(parse(whole).g[0].circle,undefined);
  assert.doesNotMatch(whole,/半格|格心|紫圈/);
});

test('无定位元数据的旧图按实际格边中点和格心分别指引，不导出文件附注',()=>{
  const model=generateNumberOrigami('0007');
  model.doc.metadata={privateNote:'private-note'};
  model.doc.name='private-name';
  model.doc.segments=[{id:'private-segment',assignment:'M',angle:-180,a:[10,15],b:[15,15]}];
  (model.doc.segments[0].a as unknown[]).push('private-extra" /><script/>');
  delete model.oblique;
  const source=numberOrigamiSheet(model);
  assert.equal(XMLValidator.validate(source),true);
  assert.doesNotMatch(source,/private-|<script|href=|url\(/i);
  assert.match(source,/格心/);
  assert.match(source,/中点/);
  assert.equal(parse(source).g[0].g[1].path[0]['@_d'],'M10,15L15,15');
});

test('局部对半仅在目标格画辅助线，原格标尺、纸边、格距和山谷均保持原样',()=>{
  const model=generateNumberOrigami('0287',undefined,undefined,24);
  model.doc.segments=[{id:'m',assignment:'M',angle:-180,a:[10,10],b:[15,15]},
    {id:'v',assignment:'V',angle:180,a:[15,15],b:[20,10]}];
  const before=parse(numberOrigamiSheet(model)).g[0];
  const source=numberOrigamiSheet({...model,markingDivisions:48}),cp=parse(source).g[0];
  assert.equal(XMLValidator.validate(source),true);
  for(const label of ['原 24 格','仅标记处对半','设计边长 240 mm','边长 180 mm','每格 7.5 mm','虚线']){
    assert.ok(source.includes(label),label);
  }
  assert.ok(!source.includes('48 等分'));
  assert.deepEqual(cp.g,before.g);
  assert.equal(cp.path.length,2);
  assert.deepEqual(cp.path[0],before.path);
  assert.ok(cp.path[1]['@_stroke-dasharray']);
  assert.deepEqual(cp.path[1]['@_d'].split('M').filter(Boolean).sort(),['37.5 56.25L75 56.25','56.25 37.5L56.25 75']);
  assert.ok(source.indexOf('id="subdivisions"')<source.indexOf('id="mountain"'));
});

test('同一条直线只在山谷切换处标记局部对半，直线中途的分段点免取',()=>{
  const model={...generateNumberOrigami('0007'),markingDivisions:42};
  model.divisions=21;
  model.doc.paper.width=model.doc.paper.height=210;
  delete model.oblique;
  model.doc.segments=[{id:'m1',assignment:'M',angle:-180,a:[0,0],b:[5,0]},
    {id:'m2',assignment:'M',angle:-180,a:[5,0],b:[10,0]}];
  const straight=numberOrigamiSheet(model);
  assert.ok(!straight.includes('id="subdivisions"'));
  assert.equal(parse(straight).g[0].circle,undefined);
  assert.ok(straight.includes('无需'));
  model.doc.segments[1]={...model.doc.segments[1],assignment:'V',angle:180};
  const changed=parse(numberOrigamiSheet(model)).g[0];
  assert.equal(changed.path[1]['@_d'],`M${450/21} 0L${450/21} ${900/21}`);
  assert.equal(changed.circle['@_cy'],'0');
});
