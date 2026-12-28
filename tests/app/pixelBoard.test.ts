import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {pixelBoardFactors,pixelBoardFile,pixelBoardFrameLabel,pixelBoardModel,readPixelBoard,type PixelBoardModel} from '../../src/app/pixelBoard';
import {decodePixelBoard,pixelBoardShapes} from '../../src/app/pixelBoardData';

async function load(grid:number,frame:string){
  const bytes=await readFile(new URL(`../../public/pixel-board/${grid}-${frame}.bin`,import.meta.url));
  return decodePixelBoard(new Response(bytes),grid,frame);
}
function rows(tone:(x:number,y:number)=>boolean){
  return Array.from({length:16},(_,y)=>Array.from({length:16},(_,x)=>tone(x,y)?'1':'0').join(''));
}
function area(points:readonly (readonly [number,number])[]){
  let sum=0;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    sum+=points[j][0]*points[i][1]-points[j][1]*points[i][0];
  }
  return sum/2;
}

function checkLayers(model:PixelBoardModel){
  const {design,regions,atlas,vertices}=model;
  const coverage=Array<number>(256).fill(0),local=Array<number>(256).fill(0);
  let total=0,display=0,outer=0;
  for(const {cell,polygon,stack} of regions){
    assert.ok(stack.length>0&&stack.every(face=>face>=0&&face<atlas.faces.length));
    const size=Math.abs(area(polygon));
    total+=size*stack.length;
    outer+=size;
    if(cell<0)continue;
    display+=size*stack.length;
    coverage[cell]+=size;
    local[cell]=Math.max(local[cell],stack.length);
    // 原纸面按相同绕向保存。折后顶层的负有向面积对应显色面。
    const top=atlas.faces[stack[0]].map((i):[number,number]=>[vertices[i][2],vertices[i][3]]);
    assert.equal(Math.sign(area(top)),design.pattern[cell>>4][cell%16]==='1'?-1:1);
  }
  assert.ok(coverage.every(a=>Math.abs(a-1)<1e-6));
  assert.ok(Math.abs(total-design.grid**2)<1e-5);
  assert.ok(Math.abs(outer-atlas.proof.outerArea)<1e-5);
  assert.equal(model.displayMean,Number((display/256).toFixed(2)));
  assert.deepEqual(model.local,local);
  assert.equal(model.displayPeak,Math.max(...local));
  assert.equal(model.peak,Math.max(...regions.map(r=>r.stack.length)));
  assert.equal(model.heaviest,regions.findIndex(r=>r.stack.length===model.peak));
}

test('26 套向心翻色板均能按全显色、全白和两种棋盘状态恢复整纸与显色区',async()=>{
  const patterns=[rows(()=>true),rows(()=>false),rows((x,y)=>(x+y)%2===1),rows((x,y)=>(x+y)%2===0)];
  let count=0;
  for(const [key,frames] of Object.entries(pixelBoardShapes))for(const frame of frames){
    const grid=Number(key),atlas=await load(grid,frame);
    for(const report of atlas.proof.states){
      const model=pixelBoardModel(atlas,{grid,frame,pattern:patterns[report.state]});
      assert.equal(model.peak,report.peak);
      assert.equal(model.displayPeak,report.pixel);
      assert.equal(model.creases.length,report.segments);
      assert.equal(model.edgeTypes.length,atlas.cp.length);
      assert.equal(model.edgeTypes.filter(Boolean).length,report.segments);
      if(pixelBoardFrameLabel(frame).includes('半格'))assert.equal(model.fractional,false);
      checkLayers(model);
    }
    count++;
  }
  assert.equal(count,26);
});

test('翻动一个格子只改变对应尖端、折线和纸层，不修改共用数据及先前设计',async()=>{
  const grid=140,frame='o32',atlas=await load(grid,frame);
  const before=JSON.stringify(atlas);
  const pattern=rows(()=>false),blank=pixelBoardModel(atlas,{grid,frame,pattern});
  pattern[10]='0000001000000000';
  const changed=pixelBoardModel(atlas,{grid,frame,pattern});
  assert.equal(JSON.stringify(atlas)===before,true);
  assert.equal(blank.design.pattern[10],'0'.repeat(16));
  const moved=changed.vertices.filter((p,i)=>p[2]!==blank.vertices[i][2]||p[3]!==blank.vertices[i][3]);
  const [x,y,,u,v]=atlas.tips[166];
  assert.deepEqual(moved,[[x,y,u,v]]);
  assert.ok(changed.edgeTypes.some((t,i)=>t!==blank.edgeTypes[i]));
  changed.edgeTypes.forEach((t,i)=>{if(t!==blank.edgeTypes[i])assert.equal(atlas.cp[i][3],166);});
  changed.regions.forEach(({cell,stack},i)=>{if(cell!==166)assert.deepEqual(stack,blank.regions[i].stack);});
  checkLayers(changed);
  assert.throws(()=>pixelBoardModel(atlas,{grid:144,frame,pattern}));
});

test('向心翻色板 CP、SVG 和 oripixel-1 导出与重开，忽略外部层序和折痕',async()=>{
  const design={grid:144,frame:'t32',pattern:rows((x,y)=>(7*x+y*y)%13<5)};
  const atlas=await load(design.grid,design.frame),model=pixelBoardModel(atlas,design);
  const cp=pixelBoardFile(model,'cp',0),svg=pixelBoardFile(model,'svg',36),json=pixelBoardFile(model,'json',0);
  assert.equal(cp.name,'向心翻色板-144等分-十二边形-32格.cp');
  assert.deepEqual(cp.text.trim().split('\n').map(line=>line.split(' ').map(Number)),model.creases);
  assert.match(svg.text,/白面朝上打线/);
  assert.match(svg.text,/正面白色，背面为像素色/);
  assert.match(svg.text,/#cf3439" font-weight="600">山折 M/);
  assert.match(svg.text,/#1e62bf" font-weight="600">谷折 V/);
  assert.match(svg.text,/灰线为 36 等分定位线/);
  assert.deepEqual([132,140,144].map(pixelBoardFactors),[[11,33,132],[7,35,140],[9,36,144]]);
  assert.throws(()=>pixelBoardFile(model,'svg',35));
  assert.ok(json.name.endsWith('.oripixel.json'));
  const saved=JSON.parse(json.text);
  assert.equal(saved.format,'oripixel-1');
  assert.equal(saved.paper.front,'白色');
  assert.equal(saved.paper.back,'像素色');
  assert.deepEqual(saved.vertices,model.vertices);
  assert.deepEqual(saved.faces,atlas.faces);
  assert.deepEqual(saved.creases,model.creases);
  assert.deepEqual(saved.regions,model.regions.map(r=>[r.polygon,r.stack]));
  const reopened=readPixelBoard('\uFEFF'+json.text);
  assert.deepEqual(reopened,design);
  const forged=JSON.stringify({...saved,vertices:[],creases:[],regions:[],verification:{peak:99}});
  const restored=pixelBoardModel(atlas,readPixelBoard(forged));
  assert.ok(pixelBoardFile(restored,'json',0).text===json.text);
});

test('拒绝非翻色板文件、不匹配的纸张轮廓和非法图案',()=>{
  const pattern=rows(()=>false);
  const original={format:'oripixel-1',paper:{grid:140},frame:'s32',pattern};
  for(const invalid of [{format:'oripixel-2'},{paper:{grid:'140'}},{paper:{grid:141}},{frame:'s16'},
    {frame:'toString'},{pattern:pattern.slice(1)},{pattern:[...pattern.slice(1),'2'.repeat(16)]},
    {pattern:[...pattern.slice(1),1234567890123456]}]){
    assert.throws(()=>readPixelBoard(JSON.stringify({...original,...invalid})));
  }
  for(const text of ['{','null','[]'])assert.throws(()=>readPixelBoard(text));
});
