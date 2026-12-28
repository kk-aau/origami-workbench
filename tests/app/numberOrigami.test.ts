import assert from 'node:assert/strict';
import {test} from 'node:test';
import {generateNumberOrigami,parseNumberOrigami,type NumberOrigamiModel} from '../../src/app/numberOrigami';
import {analyzeNumberOrigami} from '../../src/app/numberOrigamiAnalysis';
import {assembleNumberOrigami,readNumberDesign} from '../../src/app/numberOrigamiPaper';
import {unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {numberDivisionChoices,hasNumberLayout} from '../../src/app/numberOrigamiDivisions';
import {findNumberLayout} from '../../src/app/numberOrigamiSearch';
import {modelExactArrangement} from '../../src/app/modelExactArrangement';
import {diagnose} from '../../src/core/diagnostics';
import {computeFlatGeometry} from '../../src/core/flatFold';
import {epsilonFor,polygonArea} from '../../src/core/geometry';
import {resolveStartingFace} from '../../src/core/startingFace';
import {exportDocument,importDocument} from '../../src/core/formats';
import {solveConcaveLayerCandidate} from '../../src/core/concaveLayerCandidate';
import {buildExactModelTopology,walkExactCoverage} from '../../src/core/modelExactTopology';
import {coveragePairMembership,type RegionCoverage} from '../../src/core/regionTournament';
import type {Doc,FlatFoldResult,FoldGraph,Point,Segment} from '../../src/core/types';

function gridModel(text:string){
 const side=numberDivisionChoices(text).verified.find(n=>hasNumberLayout(text,n));
 assert.ok(side);
 const layout=findNumberLayout(parseNumberOrigami(text).rows,unpackNumberLayout(text,side));
 assert.ok(layout);
 const model=assembleNumberOrigami(text,layout);
 assert.equal((model.doc.metadata?.numberOrigami as {version:number}).version,2);
 return model;
}

function obliqueModel(text:string,side:number){
 const model=generateNumberOrigami(text,undefined,undefined,side);
 assert.ok(model?.oblique);
 assert.equal((model.doc.metadata?.numberOrigami as {version:number}).version,3);
 return model;
}

test('四位数字保留前导零，接受全角数字和首尾空白，拒绝非四位数字',()=>{
 assert.equal(parseNumberOrigami(' ０0０１ ').text,'0001');
 assert.deepEqual(parseNumberOrigami('２０２６'),parseNumberOrigami('2026'));
 for(const invalid of ['', '  ', '123','12345','1+1=2','2 26','1a23','三二一零','+123','12.3']){
  assert.throws(()=>parseNumberOrigami(invalid));
  assert.throws(()=>generateNumberOrigami(invalid));
 }
});

test('每字三列、间距一列排成 15×5，包含数字 1',()=>{
 for(const text of ['0123','4567','8901','1111']){
  const {rows}=parseNumberOrigami(text);
  assert.equal(rows.length,5);
  for(const row of rows){
   assert.match(row,/^[.#]{15}$/);
   for(const x of [3,7,11])assert.equal(row[x],'.');
  }
  for(const x of [0,4,8,12])assert.ok(rows.some(row=>row.slice(x,x+3)!=='...'));
 }
});

function checkSquare(doc:Doc){
 const size=doc.paper.width;
 assert.equal(size,doc.paper.height);
 const edges=doc.segments.filter(s=>s.assignment==='B');
 let used=0;
 for(const fixed of [0,1])for(const value of [0,size]){
  const intervals=edges.filter(({a,b})=>a[fixed]===value&&b[fixed]===value)
   .map(({a,b})=>[a[1-fixed],b[1-fixed]].sort((a,b)=>a-b)).sort(([a],[b])=>a-b);
  let end=0;
  for(const [a,b] of intervals){
   assert.equal(a,end,'边界存在间隙或重叠');
   assert.ok(b>a);
   end=b;used++;
  }
  assert.equal(end,size);
 }
 assert.equal(used,edges.length,'纸张内部不应出现裁切边');
}
function contains(polygon:Point[],x:number,y:number){
 let inside=false;
 for(let i=0,j=polygon.length-1;i<polygon.length;j=i++){
  const [a,b]=polygon[i],[c,d]=polygon[j];
  if((b>y)!==(d>y)&&x<a+(c-a)*(y-b)/(d-b))inside=!inside;
 }
 return inside;
}

function checkPreview(model:NumberOrigamiModel,text:string){
 const {rows,divisions,surface,maxDepth,over20}=model;
 assert.equal(model.text,text);
 assert.deepEqual(rows,parseNumberOrigami(text).rows);
 assert.equal(surface.width,15);
 assert.equal(surface.height,5);
 assert.equal(surface.triangles.length,300);
 assert.equal(over20,0);
 if(model.oblique){
  const {count,regions}=model.oblique;
  const tilted=model.doc.segments.filter(({a,b,assignment})=>{
   const dx=Math.abs(a[0]-b[0]),dy=Math.abs(a[1]-b[1]);
   return assignment!=='B'&&dx>0&&dy>0&&dx!==dy;
  });
  assert.ok(count>0);
  assert.equal(tilted.length,count);
  let area=0,material=0;
  for(const r of regions){
   const measured=Math.abs(polygonArea(r.polygon))-r.holes.reduce((s,h)=>s+Math.abs(polygonArea(h)),0);
   assert.ok(r.area>0&&Math.abs(measured-r.area)<1e-9);
   assert.ok(Number.isInteger(r.depth)&&r.depth>=1&&r.depth<=20);
   area+=r.area;material+=r.depth*r.area;
  }
  assert.ok(Math.abs(area-75)<1e-8);
  assert.ok(Math.abs(material-divisions**2)<1e-8);
  assert.equal(maxDepth,Math.max(...regions.map(r=>r.depth)));
  return;
 }
 const keys=new Set<number>();
 let layers=0;
 for(const {x,y,d,depth,dark} of surface.triangles){
  assert.ok([x,y,d,depth].every(Number.isInteger));
  assert.ok(x>=0&&x<15&&y>=0&&y<5&&d>=0&&d<4);
  keys.add(4*(15*y+x)+d);
  assert.equal(dark,rows[y][x]==='#','目标字形 '+[x,y,d]);
  assert.ok(depth>=1&&depth<=20,'叠层超限或空洞 '+[x,y,d,depth]);
  layers+=depth;
 }
 assert.equal(keys.size,300);
 assert.equal(layers,4*divisions*divisions,'所有三角区域的纸张面积必须守恒');
 assert.equal(maxDepth,Math.max(...surface.triangles.map(t=>t.depth)));
}

// 固定随机抽样，便于复现首尾零和不同数字组合。
for(const text of ['2026','2027','0007','8888','0000','3297','6209','9119']){
 test('v2 方纸 '+text+' 的局部平折条件、反射范围与逐三角厚度',()=>{
  const model=gridModel(text);
  checkPreview(model,text);
  const {doc,divisions,surface}=model;
  const step=doc.paper.width/divisions,eps=epsilonFor(doc);
  checkSquare(doc);
  for(const s of doc.segments){
   assert.ok(s.assignment==='B'||s.assignment==='M'||s.assignment==='V');
   if(s.assignment!=='B')assert.equal(s.angle,s.assignment==='M'?-180:180);
  }
  let graph:FoldGraph|undefined;
  const report=diagnose(doc,fold=>{graph=fold.graph;});
  assert.deepEqual(report.issues.filter(i=>i.severity==='error').slice(0,3),[]);
  assert.ok(report.summary.checkedVertices>0);
  assert.ok(graph&&doc.flatFold);
  const {face:startingFace,stale}=resolveStartingFace(doc,graph);
  assert.equal(stale,false);
  const {geometry}=computeFlatGeometry(graph,eps,{startingFace});
  assert.equal(geometry.status,'ready',geometry.message);
  const xs=geometry.vertices.map(p=>p[0]),ys=geometry.vertices.map(p=>p[1]);
  const left=Math.min(...xs),top=Math.min(...ys);
  assert.ok(Math.abs(Math.max(...xs)-left-15*step)<eps);
  assert.ok(Math.abs(Math.max(...ys)-top-5*step)<eps);
  const polygons=geometry.faces.map(face=>face.map(i=>geometry.vertices[i]));
  for(const {x,y,d,depth} of surface.triangles){
   const px=left+(x+.5+[0,1,0,-1][d]/3)*step;
   const py=top+(y+.5+[-1,0,1,0][d]/3)*step;
   assert.equal(polygons.filter(p=>contains(p,px,py)).length,depth,'实际厚度 '+[x,y,d]);
  }
 });
}

test('2026 局部改成 2027 保留材料和真实共用折痕，原工程不变',()=>{
 const source=generateNumberOrigami('2026'),before=structuredClone(source.doc);
 const edited=generateNumberOrigami('2027',undefined,source.doc);
 assert.ok(source.oblique&&edited.oblique);
 assert.deepEqual(source.doc,before);
 assert.equal(edited.divisions,source.divisions);
 checkPreview(edited,'2027');
 const {reuse}=edited;
 assert.ok(reuse);
 assert.equal(reuse.source,'2026');
 const key=(s:Segment)=>[s.a.join(),s.b.join()].sort().join('|');
 const folds=(doc:Doc)=>doc.segments.filter(s=>s.assignment!=='B');
 const old=new Map(folds(before).map(s=>[key(s),s]));
 const current=folds(edited.doc),keys=new Set(current.map(key));
 const unchanged=current.filter(s=>old.get(key(s))?.assignment===s.assignment);
 assert.ok(unchanged.length>0&&unchanged.length<current.length);
 assert.equal(reuse.total,old.size);
 assert.equal(reuse.kept,current.filter(s=>old.has(key(s))).length);
 assert.equal(reuse.same,unchanged.length);
 assert.deepEqual(reuse.unchangedIds,unchanged.map(s=>s.id));
 assert.deepEqual(reuse.removed,folds(before).filter(s=>!keys.has(key(s))));
});

// 按实际折后面与 75 个独立像素正方形的交集复核。预览中同一三角
// 可能横跨多个深度，不能用该三角的面积平均值代替实际层数。
function checkObliqueSurface(model:NumberOrigamiModel,result:FlatFoldResult,above:Set<number>,normals:number[]){
 assert.ok(model.oblique);
 const {geometry}=result,count=geometry.faces.length;
 const left=Math.min(...geometry.vertices.map(p=>p[0])),top=Math.min(...geometry.vertices.map(p=>p[1]));
 const step=model.doc.paper.width/model.divisions;
 const faces=geometry.faces.slice(),vertices=geometry.vertices.slice();
 for(let y=0;y<5;y++)for(let x=0;x<15;x++){
  const i=vertices.length,a=left+x*step,b=top+y*step;
  vertices.push([a,b],[a+step,b],[a+step,b+step],[a,b+step]);
  faces.push([i,i+1,i+2,i+3]);
 }
 const map=modelExactArrangement({...result,geometry:{...geometry,graph:undefined,vertices,faces}});
 const expected=new Float64Array(75*21),actual=new Float64Array(75*21);
 for(const {polygon,depth,dark,area} of model.oblique.regions){
  const x=Math.floor(polygon.reduce((s,p)=>s+p[0],0)/polygon.length);
  const y=Math.floor(polygon.reduce((s,p)=>s+p[1],0)/polygon.length);
  assert.ok(x>=0&&x<15&&y>=0&&y<5);
  assert.ok(polygon.every(([u,v])=>u>=x&&u<=x+1&&v>=y&&v<=y+1));
  assert.equal(dark,model.rows[y][x]==='#');
  expected[(15*y+x)*21+depth]+=area;
 }
 const visible=new Set<number>();
 for(const cell of map.cells){
  const masks=cell.faces.filter(f=>f>=count),stack=cell.faces.filter(f=>f<count);
  assert.equal(masks.length,1,'每个纸面区域必须落在唯一的数字像素内');
  assert.ok(stack.length>=1&&stack.length<=20);
  const pixel=masks[0]-count;
  const upper=stack.filter(a=>stack.every(b=>a===b||above.has(a*count+b)));
  assert.equal(upper.length,1);
  assert.equal(normals[upper[0]]>0,model.rows[Math.floor(pixel/15)][pixel%15]==='#');
  visible.add(upper[0]);
  actual[pixel*21+stack.length]+=cell.area/(step*step);
 }
 for(let i=0;i<actual.length;i++)assert.ok(Math.abs(actual[i]-expected[i])<1e-8,'像素与层数 '+[Math.floor(i/21),i%21]);
 assert.equal(visible.size,model.visibleFaces);
}

for(const [text,side] of [['2026',0],['0007',0],['2026',24],['2027',20]] as const){
 test((side?'v3 ':'v2 ')+text+' 原坐标 CP 重新导入后核验所有接触、可见颜色和恢复条件',()=>{
  const model=side?obliqueModel(text,side):gridModel(text);
  checkPreview(model,text);
  checkSquare(model.doc);
  // CP 本身不含设计记录或起始面。默认居中缩放也会改变几何身份。
  const cp=exportDocument(model.doc,'cp',{cpCoordinates:'original'}).text;
  const {doc}=importDocument(cp,'cp');
  assert.equal(analyzeNumberOrigami({doc}),undefined);
  doc.metadata=structuredClone(model.doc.metadata);
  doc.flatFold=structuredClone(model.doc.flatFold);
  const result=analyzeNumberOrigami({doc});
  assert.ok(result);
  const {geometry,layers}=result;
  assert.equal(geometry.status,'ready',geometry.message);
  assert.equal(layers.status,'solved',layers.message);
  assert.equal(layers.selfDiagnosis?.status,'verified');
  const fixedOrders=layers.faceOrders;
  assert.ok(fixedOrders?.length&&geometry.graph);
  const topology=buildExactModelTopology(result);
  const coverage:RegionCoverage={faceCount:topology.faceCount,cellCount:topology.cellCount,walk:v=>walkExactCoverage(topology,v)};
  const touches=coveragePairMembership(coverage);
  assert.equal(fixedOrders.length,touches.count);
  assert.ok(fixedOrders.every(([a,b])=>touches(a,b)));
  // 用通用接触引擎独立检查铰链、嵌套、穿层和局部传递性。
  const candidate=solveConcaveLayerCandidate(geometry.graph,epsilonFor(doc),{coverage,fixedOrders});
  assert.ok(candidate?.coverageCertificate);
  const polys=geometry.faces.map(face=>face.map(v=>geometry.vertices[v]));
  const normals=polys.map(p=>Math.sign(polygonArea(p)));
  const count=polys.length,above=new Set<number>();
  for(const [a,b,sign] of fixedOrders)above.add(sign===normals[b]?a*count+b:b*count+a);
  assert.equal(above.size,touches.count);
  const certificate=candidate.coverageCertificate;
  const exposed=new Set<number>();
  coverage.walk({onCell:(cell,faces)=>{
   const top=certificate.top[cell];
   assert.equal(certificate.depth[cell],faces.size);
   assert.ok(faces.has(top));
   for(const f of faces)if(f!==top)assert.ok(above.has(top*count+f));
   exposed.add(top);
  }});
  assert.equal(exposed.size,model.visibleFaces);
  if(model.oblique)checkObliqueSurface(model,result,above,normals);
  else{
   const step=doc.paper.width/model.divisions;
   const left=Math.min(...geometry.vertices.map(p=>p[0])),top=Math.min(...geometry.vertices.map(p=>p[1]));
   const visible=new Set<number>();
   for(const {x,y,d,depth} of model.surface.triangles){
    const px=left+(x+.5+[0,1,0,-1][d]/3)*step,py=top+(y+.5+[-1,0,1,0][d]/3)*step;
    const stack=polys.flatMap((p,i)=>contains(p,px,py)?[i]:[]);
    assert.equal(stack.length,depth);
    const upper=stack.filter(a=>stack.every(b=>a===b||above.has(a*count+b)));
    assert.equal(upper.length,1);
    assert.equal(normals[upper[0]]>0,model.rows[y][x]==='#','实际显色 '+[x,y,d]);
    visible.add(upper[0]);
  }
   assert.equal(visible.size,model.visibleFaces);
  }
  const edited=structuredClone(doc);
  const line=edited.segments.find(s=>s.assignment==='M')!;
  line.assignment='V';line.angle=180;
  assert.equal(analyzeNumberOrigami({doc:edited}),undefined);
  const moved=structuredClone(doc);
  moved.segments.find(s=>s.assignment==='V')!.a[0]+=.25;
  assert.equal(analyzeNumberOrigami({doc:moved}),undefined);
 });
}

test('v3 拒绝损坏的层序、投影坐标或折边连接证据',()=>{
 const {doc}=obliqueModel('2026',24);
 type Proof={ranks:string;points:number[][];edges:number[][]};
 const corruptions:((proof:Proof)=>void)[]=[
  p=>{p.ranks='Z'+p.ranks.slice(1);},
  p=>{p.ranks=p.ranks.slice(0,-1);},
  p=>{p.points[0][2]+=.5;},
  p=>{p.edges[0][1]=p.edges[0][0];},
 ];
 for(const corrupt of corruptions){
  const edited=structuredClone(doc);
  corrupt(edited.metadata!.numberOrigami as Proof);
  assert.equal(readNumberDesign(edited),undefined);
  assert.equal(analyzeNumberOrigami({doc:edited}),undefined);
 }
 assert.ok(readNumberDesign(doc)?.oblique);
});
