import {strict as assert} from 'node:assert';
import {test} from 'node:test';
import type {CoMesh} from '../../src/app/corigami/protocol';
import {meshDoc} from '../../src/app/corigami/mesh';
import {runVerification,verifyBase,type VerifyReply,type VerifyRequest} from '../../src/app/corigami/verify';
import {gridCopy,mergedCopy} from '../../src/app/corigami/verifyCopies';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold,computeVerifiedFirst} from '../../src/core/flatFold';
import {flatExactProof} from '../../src/core/flatExactProof';
import {completeExactSurface} from '../../src/app/completeExactSurface';

function cross():CoMesh {
  const xy:CoMesh['xy']=[[0,0],[.5,0],[1,0],[1,.5],[1,1],[.5,1],[0,1],[0,.5],[.5,.5]];
  return {
    xy,xyz:xy.map(([x,y])=>[x,1-y,0]),grid:2,regions:[],faceRegions:[null,null,null,null],
    faces:[[0,1,8,7],[1,2,3,8],[3,4,5,8],[5,6,7,8]],
    edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,0],[1,8],[3,8],[5,8],[7,8]],
    assignments:['B','B','B','B','B','B','B','B','M','M','M','V'],
    angles:[0,0,0,0,0,0,0,0,-180,-180,-180,180],
  };
}

test('COrigami 基形独立验证按原纸重算，不采信外部姿态或层序标记',()=>{
  const mesh=cross(),before=structuredClone(mesh);
  const checked=verifyBase(mesh,240);
  assert.equal(checked.variant,'original');
  assert.equal(checked.original.geometry,'ready');
  assert.equal(checked.original.layers,'solved');
  assert.equal(checked.faces,4);
  assert.equal(checked.preview?.maxDepth,4);
  assert.equal(checked.preview?.verifiedCells,1);
  assert.equal(checked.preview?.paths.length,1);
  assert.match(checked.preview!.paths[0].d,/^M/);
  assert.deepEqual(checked.doc.segments[8].a,[120,0]);
  assert.deepEqual(mesh,before);
});

test('单证书验证返回合法候选，保留编辑器的四种编号层序和精确双面覆盖',()=>{
  const doc=blankDoc('五条纸带',100,100);
  for(let x=20;x<100;x+=20)doc.segments.push({id:'v'+x,a:[x,0],b:[x,100],assignment:'V',angle:180});
  const original=structuredClone(doc);
  let sourceFaces=0;
  const first=computeVerifiedFirst(doc,graph=>{sourceFaces=graph.faces_vertices!.length;});
  assert.equal(sourceFaces,5);
  assert.equal(first.layers.status,'solved');
  assert.equal(first.layers.solutionCountExact,undefined);
  assert.equal(first.layers.solutionIndex,undefined);
  assert.equal(first.layers.selfDiagnosis?.status,'verified');
  const proof=flatExactProof(first);
  assert.ok(proof);
  const surface=completeExactSurface(first,proof,{bothSides:true,shadows:false});
  assert.equal(surface.exactAnalysis.maxDepth,5);
  assert.equal(surface.exactAnalysis.verifiedCells,1);
  assert.equal(surface.exact.faceIds[0],first.layers.faceOrder!.at(-1));
  assert.equal(surface.opposite!.exact.faceIds[0],first.layers.faceOrder![0]);
  const choices=new Set<string>();
  for(let i=0;i<4;i++){
    const numbered=computeFlatFold(doc,undefined,{solutionIndex:i});
    assert.equal(numbered.layers.solutionCountExact,'4');
    assert.equal(numbered.layers.solutionIndex,i);
    assert.deepEqual(numbered.geometry.vertices,first.geometry.vertices);
    choices.add(numbered.layers.faceOrder!.join(','));
  }
  assert.equal(choices.size,4);
  assert.ok(choices.has(first.layers.faceOrder!.join(',')));
  assert.deepEqual(doc,original);
});

test('单证书入口保留原图诊断和来源检查，不能对拒绝或冲突的图发证书',()=>{
  const mesh=cross();
  const rejected=computeVerifiedFirst(meshDoc(mesh,300,'校验'),()=>{throw Error('来源不一致');});
  assert.equal(rejected.geometry.status,'error');
  assert.match(rejected.geometry.message,/来源不一致/);
  assert.equal(flatExactProof(rejected),undefined);
  mesh.angles[11]=-180;
  mesh.assignments[11]='M';
  const doc=meshDoc(mesh,300,'前川冲突');
  const old=computeFlatFold(doc),first=computeVerifiedFirst(doc);
  assert.equal(first.layers.status,'no-solution');
  assert.equal(first.layers.conflicts?.[0].kind,'maekawa');
  assert.deepEqual(first.layers.conflicts,old.layers.conflicts);
  assert.equal(flatExactProof(first),undefined);
});

test('完全折角、山谷未知、几何闭合而层序矛盾分开报告，均不生成认证纸面',()=>{
  const mesh=cross();
  mesh.angles[11]=40;
  const partial=verifyBase(mesh,300);
  assert.equal(partial.geometry,'unsupported');
  assert.equal(partial.doc.segments[11].angle,40);
  assert.equal(partial.preview,undefined);
  mesh.assignments[11]='U';
  mesh.angles[11]=0;
  const unknown=verifyBase(mesh,300);
  assert.equal(unknown.geometry,'ready');
  assert.equal(unknown.layers,'unknown');
  assert.equal(unknown.preview,undefined);
  mesh.assignments[11]='M';
  mesh.angles[11]=-180;
  const conflict=verifyBase(mesh,300);
  assert.equal(conflict.geometry,'ready');
  assert.equal(conflict.layers,'no-solution');
  assert.equal(conflict.preview,undefined);
  assert.match(conflict.message,/前川/);
});

test('格线复原只验证独立副本，原始 CP 的错误、坐标和分段仍可追溯',()=>{
  const mesh=cross();
  mesh.xy[1][0]+=.0002;
  const before=structuredClone(mesh),checked=verifyBase(mesh,300);
  assert.equal(checked.original.geometry,'invalid');
  assert.equal(checked.original.layers,'unknown');
  assert.match(checked.message,/原图几何未通过.*格线复原副本/);
  assert.equal(checked.variant,'grid');
  assert.equal(checked.layers,'solved');
  assert.equal(checked.merged,0);
  assert.ok(Math.abs(checked.maxMove-.06)<1e-10);
  assert.equal(checked.doc.segments[8].a[0],150);
  assert.equal(checked.doc.segments.length,mesh.edges.length);
  assert.deepEqual(checked.doc.segments.map(s=>s.assignment),mesh.assignments);
  assert.equal(computeFlatFold(checked.doc).layers.status,'solved');
  assert.equal(computeFlatFold(meshDoc(mesh,300,'原图')).geometry.status,'invalid');
  assert.deepEqual(mesh,before);
  mesh.xy[1][0]=.6;
  const invalid=verifyBase(mesh,300);
  assert.equal(invalid.variant,'original');
  assert.equal(invalid.geometry,'invalid');
  assert.equal(invalid.preview,undefined);
});

test('展平标记在原图中保留，只有格线推断副本允许单列略去数量',()=>{
  const mesh=cross();
  mesh.edges.push([0,8]);
  mesh.assignments.push('F');
  mesh.angles.push(0);
  mesh.faces.splice(0,1,[0,1,8],[0,8,7]);
  mesh.faceRegions.push(null);
  const first=verifyBase(mesh,300);
  assert.equal(first.variant,'original');
  assert.equal(first.layers,'solved');
  assert.equal(first.doc.segments.at(-1)?.assignment,'F');
  assert.equal(first.preview?.maxDepth,4);
  mesh.xy[1][0]+=.0002;
  const trials:string[]=[];
  const copy=verifyBase(mesh,300,name=>trials.push(name));
  assert.equal(copy.variant,'grid');
  assert.equal(copy.omittedFlat,1);
  assert.equal(copy.layers,'solved');
  assert.equal(trials[0],'原始基形');
  assert.equal(trials[1],copy.doc.name);
  assert.match(copy.message,/略去 1 条展平标记/);
  assert.equal(mesh.assignments.at(-1),'F');
});

test('格线推断拒绝支撑不唯一、顶点合并，合段保留分叉与真实折角',()=>{
  const doc=meshDoc(cross(),300,'原图');
  assert.equal(mergedCopy(doc),undefined);
  const mid={id:'mid',assignment:'M' as const,angle:-180,a:[150,60] as [number,number],b:doc.segments[8].b};
  doc.segments[8].b=mid.a;
  doc.segments.push(mid);
  const merged=mergedCopy(doc)!;
  assert.equal(merged.segments.length,12);
  assert.equal(computeFlatFold(merged).layers.status,'solved');
  assert.equal(doc.segments.length,13);
  mid.angle=-100;
  assert.equal(mergedCopy(doc),undefined);
  mid.angle=-180;
  mid.a[0]+=.00001;
  assert.equal(mergedCopy(doc),undefined);
  const tiny={...doc,segments:[{...mid,a:[0,0] as [number,number],b:[1,0] as [number,number]}]};
  tiny.segments.push({...mid,a:[1,0],b:[1,150]});
  assert.equal(gridCopy(tiny,2),undefined);
  tiny.segments[0].b=[1,Math.SQRT2-1];
  assert.equal(gridCopy(tiny,2),undefined);
});

test('独立 Worker 可立即中止并重新计算，迟到的消息不覆盖新请求',async t=>{
  const workers:Fake[]=[];
  class Fake {
    request!:VerifyRequest;
    terminated=false;
    onmessage:((event:{data:VerifyReply})=>void)|null=null;
    constructor(){workers.push(this);}
    postMessage(data:VerifyRequest){this.request=data;}
    terminate(){this.terminated=true;}
  }
  const saved=Object.getOwnPropertyDescriptor(globalThis,'Worker');
  Object.defineProperty(globalThis,'Worker',{value:Fake,configurable:true});
  t.after(()=>{if(saved)Object.defineProperty(globalThis,'Worker',saved);else Reflect.deleteProperty(globalThis,'Worker');});
  const mesh=cross(),stop=new AbortController(),pending=runVerification(mesh,300,stop.signal);
  stop.abort();
  await assert.rejects(pending,{name:'AbortError'});
  await assert.rejects(runVerification(mesh,300,stop.signal),{name:'AbortError'});
  assert.equal(workers.length,1);
  assert.equal(workers[0].terminated,true);
  assert.equal(workers[0].onmessage,null);
  const stages:string[]=[],retry=runVerification(mesh,300,new AbortController().signal,s=>stages.push(s));
  const worker=workers[1],id=worker.request.id;
  worker.onmessage!({data:{id:workers[0].request.id,type:'error',message:'迟到'}});
  worker.onmessage!({data:{id,type:'progress',stage:'计算折后位置'}});
  worker.onmessage!({data:{id,type:'result',result:verifyBase(worker.request.input.mesh,300)}});
  assert.equal((await retry).layers,'solved');
  assert.deepEqual(stages,['计算折后位置']);
  assert.equal(worker.terminated,true);
});
