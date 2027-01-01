import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateObliqueNumber} from '../../src/app/numberOblique';
import {obliqueParts} from '../../src/app/numberObliqueParts';
import {orderNumberFaces} from '../../src/app/numberOrigamiLayers';
import {unpackNumberLayout} from '../../src/app/numberOrigamiLayout';
import {digitTarget,findNumberLayout} from '../../src/app/numberOrigamiSearch';
import {assembleNumberOrigami,compactNumberGrid,type NumberOrigamiModel} from '../../src/app/numberOrigamiPaper';
import {assembleNumberLoad,measureNumberLoad,prepareNumberLoad,type NumberLoad} from '../../src/app/numberOrigamiLoad';

function near(a:number,b:number){
  assert.ok(Math.abs(a-b)<1e-8,`${a} ≠ ${b}`);
}

function grid(){
  const text='2027',layout=findNumberLayout(digitTarget(text).rows,unpackNumberLayout(text,21));
  assert.ok(layout);
  return assembleNumberOrigami(text,layout);
}

function oblique(){
  const [net]=obliqueParts('2027',20),model=generateObliqueNumber('2027',net);
  assert.ok(model);
  return model;
}

function checkCoverage(model:NumberOrigamiModel,load:NumberLoad){
  const lengths=new Float64Array(model.doc.segments.length);
  for(const {cell,flaps,edges,through,ends,length} of load.contacts){
    assert.equal(edges.length*2,flaps.length);
    assert.deepEqual([...flaps,...through,...ends].sort(),load.regions[cell].stack.slice().sort());
    for(const [j,id] of edges.entries()){
      const [a,b]=flaps.slice(j*2,j*2+2);
      assert.ok(load.folds.some(([x,y,e])=>a===x&&b===y&&id===e));
      lengths[id]+=length;
    }
  }
  for(const [id,{assignment,a,b}] of model.doc.segments.entries()){
    near(lengths[id],assignment==='B'?0:Math.hypot(b[0]-a[0],b[1]-a[1])/10);
  }
  const metrics=measureNumberLoad(load);
  assert.equal(metrics.peak,model.maxDepth);
  assert.equal(metrics.visible,model.visibleFaces);
  assert.equal(metrics.repaint,0);
  assert.equal(metrics.M+metrics.V,metrics.creases);
  near(load.regions.reduce((s,r)=>s+r.area,0),75);
  near(load.regions.reduce((s,r)=>s+r.area*r.stack.length,0),load.n**2);
  near(metrics.length,lengths.reduce((s,d)=>s+d,0));
  near(metrics.weighted2,Object.entries(metrics.insideLength).reduce((s,[k,d])=>s+(+k)**2*d,0));
}

test('网格版只按材料面计层，折翼相同的各段保留独立 CP 编号',()=>{
  const model=grid(),load=prepareNumberLoad(model);
  assert.equal(load.version,2);
  checkCoverage(model,load);
  const {mesh,orders}=load.layout;
  assert.equal(load.front.length,mesh.faces);
  for(const [i,pile] of load.orders.entries()){
    assert.deepEqual(pile,orders[i].map(t=>mesh.face[t]));
  }
  const m=measureNumberLoad(load);
  assert.deepEqual([m.faces,m.creases,m.lines,m.sections,m.high],[136,525,189,525,11]);
  assert.deepEqual([m.same,m.near,m.closePairs],[2,2,7]);
  near(m.closeLength,3+2*Math.SQRT2);
  assert.ok(new Set(load.folds.map(([a,b])=>[a,b].sort().join())).size<load.folds.length);
});

test('合并对角线后折口仍分段，纸层和连续折线不变，格心不再计作交点',()=>{
  const raw=grid(),model=compactNumberGrid(raw),load=prepareNumberLoad(model);
  checkCoverage(model,load);
  const before=measureNumberLoad(prepareNumberLoad(raw)),after=measureNumberLoad(load);
  const removed=raw.doc.segments.length-model.doc.segments.length;
  assert.ok(removed>0);
  assert.equal(before.junctions-after.junctions,removed);
  assert.equal(before.creases-after.creases,removed);
  assert.deepEqual(after.insideLength,before.insideLength);
  for(const item of ['lines','high','sections','near','same','closeLength','weighted','nest'] as const){
    near(after[item],before[item]);
  }
  const assembled=assembleNumberLoad(load,load.orders);
  assert.deepEqual(compactNumberGrid(assembled).doc,model.doc);
});

test('斜折按同侧投影开段算夹层和嵌套，正面积分区计厚，允许格内拼色',()=>{
  const model=oblique(),load=prepareNumberLoad(model);
  assert.equal(load.version,3);
  checkCoverage(model,load);
  const m=measureNumberLoad(load);
  assert.ok(load.regions.length>300);
  assert.ok(load.regions.some(({x,y},i)=>load.regions.some((r,j)=>
    r.x===x&&r.y===y&&load.orders[i][0]!==load.orders[j][0])));
  assert.deepEqual([m.contacts,m.sections,m.maxInside,m.nest],[391,534,4,3]);
  assert.deepEqual([m.samePairs,m.closePairs,m.lines],[8,2,147]);
  near(m.peakArea,3/7);
  near(m.insideLength[2],29.200058016357424);
  near(m.insideLength[4],8.357388321059434);
  near(m.weighted,91.82966931695258);
  near(m.weighted2,250.51844520238063);
  const {ranks}=model.doc.metadata!.numberOrigami as {ranks:string};
  assert.deepEqual(measureNumberLoad(load,ranks),m);
  assert.throws(()=>measureNumberLoad(load,ranks.slice(1)));
  assert.throws(()=>measureNumberLoad(load,ranks+'A'));
});

test('斜折同一对纸面中途拆线后，两段均可由独立的接触边找回',()=>{
  const [net]=obliqueParts('2027',20);
  const i=net.edges.findIndex(([a,b])=>{
    const p=net.points[a],q=net.points[b];
    return [0,1].every(d=>p[d]!==q[d]||p[d]>0&&p[d]<net.side)&&p.every(Number.isInteger)&&q.every(Number.isInteger);
  });
  assert.ok(i>=0);
  const [a,b]=net.edges[i],t=net.points.length;
  const midpoint=net.points[a].map((v,d)=>(v+net.points[b][d])/2);
  net.points.push(midpoint as [number,number,number,number]);
  net.edges[i]=[a,t];
  const j=net.edges.push([t,b])-1;
  const model=generateObliqueNumber('2027',net);
  assert.ok(model);
  const load=prepareNumberLoad(model);
  checkCoverage(model,load);
  const pair=(id:number)=>load.folds.find(f=>f[2]===id)!.slice(0,2).sort();
  assert.deepEqual(pair(i),pair(j));
  assert.ok(load.adjacent.some(([x,y])=>x===i&&y===j));
});

for(const [label,make] of [['网格版',grid],['斜折版',oblique]] as const)test(label+'换层后回填保留真实面序、重新配山谷且不改原件',()=>{
  const model=make(),before=structuredClone(model.doc),load=prepareNumberLoad(model);
  const {front,regions,contacts,rows}=load;
  // Reverse only the solver's visitation order to obtain a second valid
  // assignment on the identical material geometry and colour mask.
  const orders=orderNumberFaces(Int32Array.from(front,(_,i)=>i),front.length,Uint8Array.from(front),
    regions.slice().reverse(),rows,visit=>contacts.every(c=>visit(c.flaps,c.through)));
  assert.ok(Array.isArray(orders));
  orders.reverse();
  const {repaint,...score}=measureNumberLoad(load,orders);
  assert.ok(repaint>0);
  const candidate=assembleNumberLoad(load,orders),again=prepareNumberLoad(candidate);
  assert.deepEqual(again.orders,orders);
  assert.deepEqual(measureNumberLoad(again),{...score,repaint:0});
  assert.deepEqual(assembleNumberLoad(load,load.orders).doc,before);
  assert.deepEqual(model.doc,before);
  const broken=orders.map(p=>p.slice());
  broken.find(p=>p.length>1)!.pop();
  assert.throws(()=>measureNumberLoad(load,broken));
  assert.throws(()=>assembleNumberLoad(load,broken));
});

test('夹层中允许原纸边终止，拒绝贯穿和两折口交错，拒绝沿用被改写的 CP',()=>{
  const model=grid(),load=prepareNumberLoad(model);
  const two=load.contacts.find(c=>c.flaps.length>=4)!;
  const [a,b,c,d]=load.orders[two.cell].filter(f=>two.flaps.includes(f));
  const crossed={...two,flaps:[a,c,b,d,...two.flaps.filter(f=>![a,b,c,d].includes(f))]};
  assert.throws(()=>measureNumberLoad({...load,contacts:[crossed]}));
  const open=load.contacts.find(c=>c.ends.some(f=>{
    const pile=load.orders[c.cell],pos=pile.indexOf(f);
    return c.edges.some((_,i)=>(pile.indexOf(c.flaps[2*i])-pos)*(pile.indexOf(c.flaps[2*i+1])-pos)<0);
  }))!;
  assert.ok(open);
  const blocked={...open,through:[...open.through,...open.ends],ends:[]};
  assert.throws(()=>measureNumberLoad({...load,contacts:[blocked]}));
  const crease=model.doc.segments.find(e=>e.assignment==='M')!;
  crease.assignment='V';crease.angle=180;
  assert.throws(()=>prepareNumberLoad(model));
});
