import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {initSync,cp_detect_decode_pixel_evidence as decode,cp_detect_measure_source_image as measure,
  cp_detect_solve_exact_to_fold as solve} from '../../src/wasm/cpdetect/oristudio_cp_detect_wasm.js';
import {measureSolveInput,solveCandidate,detectorContent} from '../../src/app/cpDetectPipeline';
import {preservesGraph} from '../../src/app/cpDetectSolve';

initSync({module:readFileSync(new URL('../../src/wasm/cpdetect/oristudio_cp_detect_wasm_bg.wasm',import.meta.url))});

// Controlled subpixel experiment: keep the red stroke fixed, displace only
// the detector peak, and let the actual decoder and solver decide what to use.
function stripe(peak:number){
  const size=1024,ink=401;
  const data=new Uint8ClampedArray(4*size*size).fill(255),crease=new Float32Array(size*size);
  for(let y=32;y<=992;y++)for(let x=32;x<=992;x++){
    const i=y*size+x;
    if(x===32||x===992||y===32||y===992)data.fill(0,i*4,i*4+3);
    if(Math.abs(x-ink)<=1)data.fill(0,i*4+1,i*4+3);
    if(Math.abs(x-peak)<=1)crease[i]=1;
  }
  const vertices=['top','bottom'].map((side,i)=>({x:peak,y:i?992:32,kind:'boundary_contact',boundary_side:side,
    side_coordinate:(peak-32)/960,score:1}));
  const result=decode(new Uint8Array(data.buffer),crease,new Float32Array(crease.length),size,JSON.stringify(vertices),true,null);
  const input=result.report.quality_report.compiler_report.exact_solve_input;
  return {image:{data,width:size,height:size} as ImageData,input,raw:JSON.stringify(input)};
}

test('真实测量定位 32 像素内框，调整峰值偏差，兼容 JSON 字符串与对象',()=>{
  const {image,input,raw}=stripe(403);
  const observed=measureSolveInput(input,image,(text,bytes,w,h,quad,last,prev)=>{
    assert.equal(text,raw);assert.equal(w,1024);assert.equal(h,1024);
    assert.deepEqual(JSON.parse(quad),[[32,32],[992,32],[992,992],[32,992]]);
    assert.equal(last,null);assert.equal(prev,null);
    return measure(text,bytes,w,h,quad,last,prev);
  });
  assert.equal(observed.measuredLines,1);
  assert.equal(observed.solveInput,measureSolveInput(raw,image).solveInput);
  assert.ok(observed.solveInput);
  const augmented=JSON.parse(observed.solveInput);
  // JSON normalizes a negative zero in some axis normals on the WASM boundary.
  const submitted=JSON.parse(raw);
  assert.deepEqual(augmented.vertices,submitted.vertices);
  assert.deepEqual(augmented.selected_spans,submitted.selected_spans);
  assert.equal(augmented.image_evidence.fitted_vertices.length,input.vertices.length);
  const direct=solveCandidate(raw,'manual'),fit=solveCandidate(observed.solveInput,'manual');
  assert(direct.exact&&fit.exact&&fit.imageRefined&&!direct.imageRefined);
  assert(fit.foldJson&&direct.foldJson);
  const a=JSON.parse(direct.foldJson),b=JSON.parse(fit.foldJson);
  assert(preservesGraph(a,b,.01));
  assert.equal(b.cp_detector.exact_solve.movement_report.termination,'source_image_recovery');
  const ink=(401-32)/960;
  assert(Math.abs(b.vertices_coords[4][0]-ink)<Math.abs(a.vertices_coords[4][0]-ink));
});

test('原图与预测已吻合时不得冒称图像精修，测量失败保留原始候选并反馈',()=>{
  const {image,input,raw}=stripe(401);
  const out=measureSolveInput(raw,image);
  assert(out.solveInput && out.measuredLines===1);
  const accepted=solveCandidate(out.solveInput,'manual');
  assert(accepted.ok&&accepted.exact&&!accepted.imageRefined);
  assert.deepEqual(JSON.parse(accepted.foldJson!).vertices_coords,JSON.parse(solveCandidate(raw,'manual').foldJson!).vertices_coords);
  for(const fail of [()=>{throw new Error('测量异常')},()=>'{',()=>'{}']){
    const failed=measureSolveInput(input,image,fail);
    assert.equal(failed.solveInput,raw);assert.match(failed.measurementWarning!,/保留原识别结果/);
  }
  assert.equal(measureSolveInput(raw,{...image,width:1} as ImageData).solveInput,raw);
  assert.deepEqual(measureSolveInput(null,image),{solveInput:null});
});

test('退化输入保持拒绝，触发全量主求解但不调用位移复算',()=>{
  const {input}=stripe(401);
  input.vertices[4].point={...input.vertices[0].point};
  const options:Record<string,unknown>[]=[];
  const rejected=solveCandidate(JSON.stringify(input),'manual',(payload,config)=>{
    options.push(JSON.parse(config));return solve(payload,config);
  });
  assert.equal(rejected.ok,false);assert.equal(rejected.foldJson,undefined);
  assert(options.length>0 && options.every(o=>!('movement_sigma' in o)&&!('max_vertex_movement' in o)));
  assert(rejected.rejected?.includes('preflight_degenerate_edges'));
});

test('只有纸边及青色参考线时不把纸框求解当作识别完成',()=>{
  const size=1024,data=new Uint8ClampedArray(4*size*size).fill(255);
  const aux=new Float32Array(size*size);
  for(let y=32;y<=992;y++)for(let x=32;x<=992;x++){
    const i=y*size+x;
    if(x===32||x===992||y===32||y===992)data.fill(0,4*i,4*i+3);
    if(y>=510&&y<=512&&x>=101&&x<=899){data.set([100,200,200,255],4*i);aux[i]=1;}
  }
  const actual=decode(new Uint8Array(data.buffer),new Float32Array(size*size),aux,size,'[]',true,null);
  const assignments=JSON.parse(actual.fold_json).edges_assignment;
  assert.deepEqual(assignments,['B','B','B','B','F']);
  assert.equal(actual.report.quality_report.compiler_report.exact_solve_input.selected_spans.length,4);
  const edges=assignments.map((assignment:string)=>({assignment}));
  assert.deepEqual(detectorContent(edges),{paperOnly:false,auxiliaryOnly:true});
  assert(!detectorContent([...edges,{assignment:'U'}]).auxiliaryOnly);
  assert(!detectorContent([...edges,{assignment:'V'}]).auxiliaryOnly);
});

test('复算校验拒绝换型、少边、位移超限、改角或坏坐标',()=>{
  const {raw}=stripe(401);
  const graph=JSON.parse(solveCandidate(raw,'manual').foldJson!);
  assert(preservesGraph(graph,graph,.01));
  const recompiled=structuredClone(graph),moved=structuredClone(graph);
  recompiled.vertices_coords[4][0]+=.0008;
  moved.vertices_coords[4][0]+=.0102;
  assert(preservesGraph(recompiled,moved,.01));
  assert(!preservesGraph(recompiled,moved,.01,graph),'补线与求解不得叠加两次位移预算');
  for(const mutate of [
    (g:typeof graph)=>g.edges_vertices.pop(),
    (g:typeof graph)=>{g.edges_assignment[0]='M'},
    (g:typeof graph)=>{g.edges_foldAngle[0]=45},
    (g:typeof graph)=>{g.vertices_coords[4][0]+=.011},
    (g:typeof graph)=>{g.vertices_coords[4][0]=NaN},
    (g:typeof graph)=>{g.edges_vertices[0]=[0,0]},
  ]){
    const changed=structuredClone(graph);mutate(changed);
    assert.equal(preservesGraph(graph,changed,.01),false);
  }
});

