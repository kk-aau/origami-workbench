import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inflateSync} from 'node:zlib';
import test from 'node:test';
import * as ort from 'onnxruntime-web/wasm';
import {initSync, cp_detect_auto_rectify_rgba, cp_detect_decode_pixel_evidence,
  cp_detect_solve_exact_to_fold} from '../../src/wasm/cpdetect/oristudio_cp_detect_wasm.js';
import {runPixelInference,type PixelSession} from '../../src/app/cpDetectPixelInference';
import {measureSolveInput,solveCandidate} from '../../src/app/cpDetectPipeline';
import {preservesGraph} from '../../src/app/cpDetectSolve';

const size=1024;
const read=(s:string)=>readFileSync(new URL('../../'+s,import.meta.url));
const sha=(a:Uint8Array)=>createHash('sha256').update(a).digest('hex');

// Decode the checked-in RGB fixture directly. The prediction and the measured
// vertices are always recomputed; this test does not use a reference FOLD.
function fixture(){
  const png=read('vendor/cp-detect/ori-studio/crates/oristudio-cp-detect/tests/fixtures/cp-detect-oracle/clean-smoke.input.png');
  assert.equal(sha(png),'d59da664832a42012cace772d768cf15fa54d317d9f884bc71721afee6098112');
  assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20),png[24],png[25]],[size,size,8,2]);
  const chunks:Buffer[]=[];
  for(let p=8;p<png.length;p+=png.readUInt32BE(p)+12){
    if(png.toString('ascii',p+4,p+8)==='IDAT')chunks.push(png.subarray(p+8,p+8+png.readUInt32BE(p)));
  }
  const pixels=new Uint8Array(4*size*size).fill(255);
  const packed=inflateSync(Buffer.concat(chunks));
  for(let y=0;y<size;y++){
    const row=y*(size*3+1),filter=packed[row];
    assert(filter<=4);
    for(let x=0;x<size;x++)for(let c=0;c<3;c++){
      const i=(size*y+x)*4+c;
      const a=x?pixels[i-4]:0,b=y?pixels[i-size*4]:0,u=x&&y?pixels[i-size*4-4]:0;
      const p=a+b-u,da=Math.abs(p-a),db=Math.abs(p-b),du=Math.abs(p-u);
      const predict=[0,a,b,(a+b)>>1,da<=db&&da<=du?a:db<=du?b:u][filter];
      pixels[i]=packed[row+1+x*3+c]+predict;
    }
  }
  return pixels;
}

function rotate(data:Uint8Array) {
  const output=new Uint8Array(data.length);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    output.set(data.subarray(i,i+4),(x*size+size-1-y)*4);
  }
  return output;
}

test('密图四向独立识别、图像测量和手动复算保持原图的每个端点索引、线型和位移上限',async t=>{
  initSync({module:read('src/wasm/cpdetect/oristudio_cp_detect_wasm_bg.wasm')});
  const base='public/models/cp-detector/workbench-synthetic-v1/';
  const model=read(base+'model.onnx'),manifest=JSON.parse(read(base+'manifest.json').toString());
  assert.equal(sha(model),manifest.model.sha256);
  ort.env.wasm.numThreads=1;
  const session=await ort.InferenceSession.create(new Uint8Array(model),{executionProviders:['wasm']});
  let pixels=fixture();
  try{
    for(let turn=0;turn<4;turn++){
      if(turn)pixels=rotate(pixels);
      const rect=cp_detect_auto_rectify_rgba(pixels,size,size,size);
      const data=new Uint8ClampedArray(rect.rgba());rect.free();
      const image={data,width:size,height:size} as ImageData;
      const ev=await runPixelInference(session as unknown as PixelSession,
        (d,s)=>new ort.Tensor('float32',d,s),image,manifest.inference.threshold,'vertices',undefined,()=>{});
      const recognition=cp_detect_decode_pixel_evidence(new Uint8Array(data.buffer),ev.crease,ev.auxiliary,
        size,JSON.stringify(ev.vertices),true,null);
      const source=JSON.parse(recognition.fold_json);
      assert(source.edges_vertices.length>90);
      const measured=measureSolveInput(recognition.report.quality_report.compiler_report.exact_solve_input,image);
      assert(!measured.measurementWarning && (measured.measuredLines ?? 0)>0 && measured.solveInput);
      const calls:{sigma?:number;accepted:boolean;reason:string[]}[]=[];
      const result=solveCandidate(measured.solveInput,'manual',(payload,config)=>{
        assert.equal(payload,measured.solveInput);
        const options=JSON.parse(config);
        assert.equal(options.timeout_seconds,-1);
        assert.equal(options.work_budget,null);
        assert.equal(options.max_vertex_movement,undefined);
        assert.equal(options.exempt_vertex_ids,undefined);
        assert.equal(options.solved_kawasaki_epsilon_degrees,undefined);
        assert.equal(options.solved_carrier_epsilon,undefined);
        const output=cp_detect_solve_exact_to_fold(payload,config);
        const m=output.solved.movement_report;
        calls.push({sigma:options.movement_sigma,accepted:m.accepted,reason:m.rejection_reasons});
        return output;
      },undefined,recognition.fold_json);
      assert(result.ok&&result.foldJson&&!result.exact,JSON.stringify({turn,calls}));
      assert.equal(result.movementLimit,.01);
      const fold=JSON.parse(result.foldJson);
      assert(preservesGraph(source,fold,.01));
      const {movement_report:m,theorem_residual_report:diag}=fold.cp_detector.exact_solve;
      assert(m.accepted&&!m.timed_out&&diag.accepted);
      assert.deepEqual(m.rejection_reasons,[]);
      assert(diag.after.max_carrier_residual<=diag.before.max_carrier_residual);
      assert(diag.after.max_kawasaki_residual_degrees<=diag.before.max_kawasaki_residual_degrees);
      assert.deepEqual(diag.after.unmodeled_crossings,[]);
      assert.deepEqual(diag.after.degenerate_edges,[]);
      assert.deepEqual(diag.after.boundary_failures,[]);
      if(turn===0){
        assert.equal(source.edges_vertices.length,100);
        assert.equal(measured.measuredLines,76);
        assert(calls.slice(0,2).every(e=>!e.accepted&&e.reason.includes('movement_budget_exceeded')));
        assert(result.refitted && (calls[2].sigma ?? Infinity)<.003);
        // A separate guide contributes two extra exported endpoints but no
        // physical constraint. Both graphs must survive the refit intact.
        const withGuide=JSON.parse(measured.solveInput);
        withGuide.auxiliary_segments=[{endpoints:[[.05,.2],[.4,.2]]}];
        const expected=structuredClone(source);
        const n=expected.vertices_coords.length;
        expected.vertices_coords.push(...withGuide.auxiliary_segments[0].endpoints);
        expected.edges_vertices.push([n,n+1]);
        expected.edges_assignment.push('F');
        expected.edges_foldAngle.push(0);
        const guided=solveCandidate(JSON.stringify(withGuide),'manual',undefined,undefined,JSON.stringify(expected));
        assert(guided.ok&&guided.refitted&&guided.foldJson);
        const output=JSON.parse(guided.foldJson);
        assert(preservesGraph(expected,output,.01));
        assert.deepEqual(output.vertices_coords.slice(n),withGuide.auxiliary_segments[0].endpoints);
        const missingGuide=solveCandidate(JSON.stringify(withGuide),'manual',undefined,undefined,recognition.fold_json);
        assert(!missingGuide.ok&&!missingGuide.foldJson);
      }
      t.diagnostic(JSON.stringify({degrees:turn*90,edges:fold.edges_vertices.length,lines:measured.measuredLines,
        peak:result.maxMovement,exact:result.exact,tries:calls.length}));
    }
  }finally{await session.release();}
});

