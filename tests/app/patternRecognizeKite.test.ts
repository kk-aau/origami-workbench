import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {arrayMesh} from '../../src/app/pattern/array';
import {decodePattern} from '../../src/app/pattern/document';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {blankPattern,type PatternDocument,type XY} from '../../src/app/pattern/model';
import {recognizeKite} from '../../src/app/pattern/recognizeKite';

const coords=(doc:PatternDocument):Record<string,XY>=>Object.fromEntries(
  doc.points.map(({id,x,y})=>[id,[Number(x),Number(y)]]));
const lines='docs/镶嵌练习/平纹与十二臂编织/06-十二臂母网线稿.pattern.json';
const readLines=()=>decodePattern(readFileSync(lines,'utf8'));

// Independent polar construction. A single arm contains only the corners
// needed for that arm and its two neighbors' seams.
function sketch(m:number,n:number,mode:'arm'|'open'|'closed'){
  const doc=blankPattern(),t=Math.PI/m,s=Math.tan((Math.PI/2-t)/2);
  const id=(j:number,a:number)=>'p'+j+'-'+(a+m)%m;
  const sides=new Set<string>();
  function add(points:string[]){
    doc.faces.push({id:'f'+doc.faces.length,points});
    points.forEach((a,i)=>{
      const b=points[(i+1)%points.length],key=[a,b].sort().join('/');
      if(sides.has(key))return;
      sides.add(key);
      doc.edges.push({id:'e'+doc.edges.length,kind:'segment',a,b});
    });
  }
  for(let j=0;j<n;j++)for(let k=0;k<(mode==='arm'?1:m);k++){
    add([id(j+1,k),id(j+2,k+1),id(j+1,k+1),id(j,k)]);
  }
  if(mode==='closed'){
    for(let k=0;k<m;k++)add([id(n,k),id(n+1,k),id(n+1,k+1)]);
    add(Array.from({length:m},(_,i)=>id(n+1,-i)));
  }
  const required=new Set(doc.faces.flatMap(f=>f.points));
  for(let j=n+1;j>=0;j--)for(let k=0;k<m;k++){
    const a=.47+(j-2*k)*t,r=3.1*s**j;
    if(required.has(id(j,k)))doc.points.push({id:id(j,k),x:4+r*Math.cos(a),y:-2+r*Math.sin(a)});
  }
  if(mode==='arm'){
    doc.variables.push({name:'arms',value:m});
    Object.assign(doc.array,{kind:'radial',count:'arms',turn:'360/arms',cx:4,cy:-2});
  }
  return doc;
}

test('06 线稿由原始端点、全部线段和半径递推识别，原稿保持不变',()=>{
  const doc=readLines();
  doc.name='另存的手绘线稿';
  doc.points.reverse();
  doc.edges.reverse();
  const before=structuredClone(doc);
  assert.deepEqual(recognizeKite(doc,evaluatePattern(doc).coords),{arms:12,layers:7,turn:15,withCap:false});
  assert.deepEqual(doc,before);
});

test('单臂面阵列、单臂线阵列、完整补心与无补心均按实测几何和连边识别',()=>{
  for(const [arms,layers] of [[12,7],[10,6],[9,4]]){
    const result={arms,layers,turn:180/arms,withCap:false};
    for(const mode of ['arm','open','closed'] as const){
      const doc=sketch(arms,layers,mode),xy=coords(doc),expected={...result,withCap:mode==='closed'};
      assert.deepEqual(recognizeKite(doc,xy),expected);
      if(mode==='arm'){
        const {mesh}=evaluatePattern(doc);
        assert.ok(mesh);
        assert.deepEqual(recognizeKite(doc,xy,mesh),expected);
      }
      doc.faces=[];
      assert.deepEqual(recognizeKite(doc,xy),expected);
    }
  }
});

test('缺边、错接、部分补心、重复线段和已脱离相似关系的点均拒绝',()=>{
  const raw=readLines();
  const p=coords(raw);
  const missing=readLines();
  missing.edges.pop();
  assert.throws(()=>recognizeKite(missing,p),/缺边/);
  const cross=readLines();
  cross.edges[0].b=cross.points[17].id;
  assert.throws(()=>recognizeKite(cross,p),/母边/);
  const cap=sketch(10,5,'closed');
  cap.faces=[];cap.edges.pop();
  assert.throws(()=>recognizeKite(cap,coords(cap)),/补心/);
  const duplicate=readLines();
  duplicate.edges.push({...duplicate.edges[0],id:'new'});
  assert.throws(()=>recognizeKite(duplicate,p),/重复/);
  p[raw.points[50].id][0]+=.0001;
  assert.throws(()=>recognizeKite(raw,p),/圆心|递推/);
  delete p[raw.points[50].id];
  assert.throws(()=>recognizeKite(raw,p),/坐标/);
});

test('不采用旧预览、残缺面组或带有额外悬边的阵列',()=>{
  const arm=sketch(12,7,'arm'),p=coords(arm);
  arm.array.count=12;arm.array.turn=30;
  const mesh=arrayMesh(arm,p,Number);
  mesh.vertices[2][0]+=.01;
  assert.throws(()=>recognizeKite(arm,p,mesh),/预览/);
  arm.edges.push({id:'extra',a:arm.faces[0].points[0],b:arm.faces[0].points[2],kind:'segment'});
  assert.throws(()=>recognizeKite(arm,p),/未参与/);
  const full=sketch(10,5,'closed');
  full.faces.pop();
  assert.throws(()=>recognizeKite(full,coords(full)),/缺面/);
  const partial=sketch(10,5,'arm');
  partial.array.count=9;
  assert.throws(()=>recognizeKite(partial,coords(partial)));
});

