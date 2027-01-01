import assert from 'node:assert/strict';
import test from 'node:test';
import {matchesManualLines,rebuildManual,runManual,type ManualRequest} from '../../src/app/corigami/manual';
import {meshFold,meshLines} from '../../src/app/corigami/mesh';
import type {CoLine,CoMesh} from '../../src/app/corigami/protocol';
import {checkSource,readStudioAsset} from '../../src/app/corigami/transfer';

function paper():CoMesh{
  return {
    xy:[[0,0],[.5,0],[1,0],[1,1],[.5,1],[0,1]],
    xyz:[[0,1,0],[.5,1,0],[1,1,0],[1,0,0],[.5,0,0],[0,0,0]],
    edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,0],[1,4]],
    angles:[0,0,0,0,0,0,0],assignments:['B','B','B','B','B','B','F'],
    baseAngles:[0,0,0,0,0,0,180],shaping:[false,false,false,false,false,false,true],
    faces:[[0,5,4,1],[1,4,3,2]],faceRegions:[0,1],grid:2,
    regions:[{kind:'flap',sticks:['s1_2'],rects:[[0,0,1,2]]},{kind:'river',sticks:['s2_3'],rects:[[1,0,1,2]]}],
  };
}
const across=(angle:number):CoLine=>({a:[0,.5],b:[1,.5],angle,border:false});

test('只有空间角的双帧 FOLD 经手改和再次导入也不能冒充基形角',()=>{
  const source:CoMesh={
    xy:[[0,0],[1,0],[1,1],[0,1]],
    xyz:[[0,1,0],[1,1,0],[1,0,0],[.5,.5,Math.SQRT1_2]],
    edges:[[0,1],[1,2],[2,3],[3,0],[0,2]],faces:[[0,2,1],[0,3,2]],
    angles:[0,0,0,0,90],assignments:['B','B','B','B','V'],
    faceRegions:[null,null],regions:[],grid:1,
  };
  const before=readStudioAsset(meshFold(source,'仅姿态'),'pose.fold').doc;
  assert.equal(checkSource(before),undefined);
  const original=before.solution!.base,lines=meshLines(original);
  lines[4].angle=45;
  const result=rebuildManual(original,lines);
  assert.equal(result.angles[4],45);
  const file=meshFold(result,'手改');
  const after=readStudioAsset(JSON.parse(JSON.stringify(file)),'manual.fold').doc;
  assert.equal(checkSource(after),undefined);
  assert.ok(!Object.hasOwn(result,'baseAngles'));
  assert.ok(!Object.hasOwn(file,'edges_bp:baseFoldAngle'));
  assert.equal(after.solution!.base.angles[4],45);
  assert.equal(original.angles[4],90);
});

test('删除或截短原非零基形边后仍能折叠，但不导出残缺基形',()=>{
  const source=paper(),rim=meshLines(source).slice(0,6);
  const half:CoLine={a:[.5,0],b:[.5,.5],angle:0,border:false};
  const gap:CoLine[]=[
    {...half,b:[.5,.25]},{...half,a:[.5,1],b:[.5,.75]},
    {...across(0),a:[0,.25],b:[1,.25]},{...across(0),a:[0,.75],b:[1,.75]},
  ];
  for(const lines of [rim,[...rim,across(90),half],[...rim,...gap]]){
    const result=rebuildManual(source,lines);
    const file=meshFold(result,'手改');
    assert.ok(!Object.hasOwn(file,'edges_bp:baseFoldAngle'));
    assert.equal(checkSource(readStudioAsset(file,'manual.fold').doc),undefined);
    assert.ok(matchesManualLines(result,lines));
  }
  assert.equal(source.baseAngles![6],180);
  source.baseAngles![6]=0;
  assert.deepEqual(rebuildManual(source,rim).baseAngles,[0,0,0,0,0,0]);
});

test('只改第二道平行折痕，第一道未改角的 U、M、V 在原线和拆段后都保留',()=>{
  for(const original of ['U','M','V'] as const){
    const source:CoMesh={
      xy:[[0,0],[.3,0],[.7,0],[1,0],[1,1],[.7,1],[.3,1],[0,1]],
      xyz:[[0,1,0],[.3,1,0],[.7,1,0],[1,1,0],[1,0,0],[.7,0,0],[.3,0,0],[0,0,0]],
      edges:[[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,0],[1,6],[2,5]],
      faces:[[0,7,6,1],[1,6,5,2],[2,5,4,3]],faceRegions:[null,null,null],regions:[],grid:10,
      angles:Array(10).fill(0),assignments:['B','B','B','B','B','B','B','B',original,'F'],
    };
    const lines=meshLines(source);
    lines[9].angle=45;
    const result=rebuildManual(source,lines);
    assert.deepEqual(result.assignments.slice(-2),[original,'V']);
    const split=rebuildManual(source,[...lines,across(0)]);
    const retained=split.edges.flatMap(([i,j],e)=>
      split.xy[i][0]===.3&&split.xy[j][0]===.3?[split.assignments[e]]:[]);
    assert.deepEqual(retained,[original,original]);
    assert.ok(!Object.hasOwn(split,'baseAngles'));
    lines[8].angle=-45;
    assert.deepEqual(rebuildManual(source,lines).assignments.slice(-2),['M','V']);
  }
});

test('同拓扑按绝对折角重新折叠，保留原基形和区域，不沿用旧姿态',()=>{
  const source=paper();
  source.xyz[3]=[17,3,27];
  const before=structuredClone(source);
  for(const angle of [90,-90,0,180,-180]){
    const lines=meshLines(source);
    lines[6].angle=angle;
    [lines[6].a,lines[6].b]=[lines[6].b,lines[6].a];
    const result=rebuildManual(source,lines);
    assert.equal(result.assignments[6],angle===0?'F':angle>0?'V':'M');
    assert.equal(result.baseAngles?.[6],180);
    assert.equal(result.shaping?.[6],true);
    assert.deepEqual(result.faceRegions,[0,1]);
    assert.deepEqual(result.faces,source.faces);
    assert.deepEqual(result.xyz[1],[.5,1,0]);
    assert.deepEqual(result.xyz[4],[.5,0,0]);
    const [x,y,z]=result.xyz[3],rad=angle*Math.PI/180;
    assert.ok(Math.hypot(x-.5-.5*Math.cos(rad),y,z-.5*Math.sin(rad))<1e-12);
    result.regions[0].sticks.length=0;
    assert.deepEqual(source,before);
  }
});

test('整形产生的纸边浮点尾差使用与网格相同的判据，保留原坐标',()=>{
  const source=paper();
  source.xy[1][1]=Number.EPSILON;
  const lines=meshLines(source);
  lines[6].angle=45;
  assert.deepEqual(rebuildManual(source,lines).xy,source.xy);
  lines[1].border=false;
  assert.throws(()=>rebuildManual(source,lines));
});

test('交叉折痕自动拆段，子面和子边追溯原纸，分段前后都能核验',()=>{
  const source=paper(),lines=[...meshLines(source),across(90)];
  const result=rebuildManual(source,lines);
  assert.equal(result.faces.length,4);
  assert.equal(result.edges.length,12);
  assert.equal(result.xy.length,9);
  assert.equal(result.angles.filter(a=>a===90).length,2);
  assert.equal(result.baseAngles?.filter(a=>a===180).length,2);
  const roundTrip=readStudioAsset(meshFold(result,'拆分'),'split.fold').doc;
  assert.deepEqual(checkSource(roundTrip)?.angles,result.baseAngles);
  assert.equal(result.shaping?.filter(Boolean).length,2);
  assert.equal(Math.max(...result.xyz.map(p=>p[2])),.5);
  result.faces.forEach((face,f)=>{
    const left=face.some(v=>result.xy[v][0]===0);
    assert.equal(result.faceRegions[f],left?0:1);
  });
  assert.ok(matchesManualLines(result,lines));
  assert.ok(matchesManualLines(result,meshLines(result)));
  assert.ok(!matchesManualLines(result,lines.slice(1)));
  assert.ok(!matchesManualLines(result,[...lines,lines[0]]));
  assert.ok(!matchesManualLines(result,[...lines.slice(0,-1),across(-90)]));
  lines[7].b=[.9,.5];
  assert.ok(!matchesManualLines(result,lines));
});

test('新线切过斜分区时原纸两侧共用同一交点，不产生跨区薄片',()=>{
  const source=paper();
  source.xy[1][0]=.3;
  source.xy[4][0]=.7;
  const lines=meshLines(source);
  lines.push({a:[0,.292422],b:[1,.292422],angle:0,border:false});
  const result=rebuildManual(source,lines);
  assert.equal(result.faces.length,4);
  result.faces.forEach((face,f)=>{
    const left=face.some(v=>result.xy[v][0]===0);
    assert.equal(result.faceRegions[f],left?0:1);
  });
});

test('删除折痕合并面只继承一致的原区域，不能用质心给跨区面指定纸瓣',()=>{
  const source=paper(),rim=meshLines(source).slice(0,6);
  const merged=rebuildManual(source,rim);
  assert.deepEqual(merged.faceRegions,[null]);
  assert.equal(merged.faces[0].length,6);
  source.faceRegions=[1,1];
  assert.deepEqual(rebuildManual(source,rim).faceRegions,[1]);
});

test('不闭合、悬空、重复、越界或非法角度均不发布姿态，也不改原稿',()=>{
  const source=paper(),before=structuredClone(source),lines=meshLines(source);
  lines[6].angle=90;
  assert.throws(()=>rebuildManual(source,[...lines,across(90)]),/闭合|冲突/);
  assert.throws(()=>rebuildManual(source,[...lines,{...across(90),b:[.2,.5]}]));
  assert.throws(()=>rebuildManual(source,[...lines,lines[6]]));
  assert.throws(()=>rebuildManual(source,lines.slice(1)));
  assert.throws(()=>rebuildManual(source,[...lines,{...across(0),a:[-1,0]}]));
  for(const angle of [NaN,Infinity,181,-181])assert.throws(()=>rebuildManual(source,[...lines,across(angle)]));
  lines[0].angle=90;
  assert.throws(()=>rebuildManual(source,lines),/纸边/);
  assert.deepEqual(source,before);
});

test('预先取消、计算中终止、迟到消息及再次发起任务互不干扰',async t=>{
  const source=paper(),lines=meshLines(source),controller=new AbortController();
  const jobs:FakeWorker[]=[];
  class FakeWorker{
    onmessage?:Worker['onmessage'];
    request!:ManualRequest;
    stopped=false;
    constructor(){jobs.push(this);}
    postMessage(input:ManualRequest){this.request=input;}
    terminate(){this.stopped=true;}
    send(id:number){this.onmessage?.call(this as unknown as Worker,new MessageEvent('message',{data:{id,type:'result',result:source}}));}
  }
  const original=Object.getOwnPropertyDescriptor(globalThis,'Worker');
  t.after(()=>{
    if(original)Object.defineProperty(globalThis,'Worker',original);
    else Reflect.deleteProperty(globalThis,'Worker');
  });
  Object.defineProperty(globalThis,'Worker',{value:FakeWorker,configurable:true});
  await assert.rejects(runManual(source,lines,AbortSignal.abort()),{name:'AbortError'});
  assert.equal(jobs.length,0);
  const first=runManual(source,lines,controller.signal);
  controller.abort();
  await assert.rejects(first,{name:'AbortError'});
  assert.ok(jobs[0].stopped);
  const next=runManual(source,lines,new AbortController().signal);
  jobs[0].send(jobs[0].request.id);
  jobs[1].send(jobs[0].request.id);
  assert.ok(!jobs[1].stopped);
  jobs[1].send(jobs[1].request.id);
  assert.equal(await next,source);
  assert.ok(jobs[1].stopped);
});
