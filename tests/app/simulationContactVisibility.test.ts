import test from 'node:test';
import assert from 'node:assert/strict';
import {visibleContactPieces,polygonSeamWidth} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/contactVisibility';
import type {BspItem,Vec3} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/bsp';
const face=(ref:number,points:number[][]):BspItem=>({kind:0,ref,points:points.map(([x,y])=>[x,y,0])});
const contains=(points:Vec3[],x:number,y:number)=>{
  let yes=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const a=points[i],b=points[j];
    if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])yes=!yes;
  }
  return yes;
};
test('independent overlap cells may form a global cycle without changing each other or a distant sheet',()=>{
  const items=[face(0,[[0,0],[8,0],[8,2],[0,2]]),face(1,[[6,0],[8,0],[8,8],[6,8]]),face(2,[[0,0],[2,0],[8,6],[8,8]]),face(3,[[100,100],[105,100],[100,105]])];
  const snapshot=structuredClone(items),calls:number[][]=[];
  const pieces=visibleContactPieces(items,{owners:item=>[item.ref],compare:(a,b)=>{
    assert.ok(a.ref!==3&&b.ref!==3,'non-overlapping paper must not take part in a contact comparison');calls.push([a.ref,b.ref]);
    return (a.ref+1)%3===b.ref?1:-1;
  }});
  for(const [x,y,expected] of [[7,1,0],[7,6,1],[1,1,2],[101,101,3]]){
    const owners=pieces.filter(p=>contains(p.points,x,y)).map(p=>p.ref);assert.deepEqual(owners,[expected]);
  }
  assert.ok(calls.length);assert.deepEqual(items,snapshot);
});
test('a physically crossing pair is split by depth instead of forcing either whole sheet above the other',()=>{
  const a=face(0,[[0,0],[4,0],[4,4],[0,4]]),b=face(1,[[0,0],[4,0],[4,4],[0,4]]);
  b.points=b.points.map(([x,y])=>[x,y,x-2]);
  const pieces=visibleContactPieces([a,b],{owners:p=>[p.ref],compare:()=>0});
  assert.deepEqual(pieces.filter(p=>contains(p.points,1,2)).map(p=>p.ref),[0]);
  assert.deepEqual(pieces.filter(p=>contains(p.points,3,2)).map(p=>p.ref),[1]);
});
test('fragment seam ink is bounded by fragment width and cannot turn a zero-area boundary into a visible line',()=>{
  assert.equal(polygonSeamWidth([[0,0],[10,0],[20,0]],.5),0);
  assert.equal(polygonSeamWidth([[0,0],[10,0],[10,10],[0,10]],.5),.5);
  const width=polygonSeamWidth([[0,0],[100,0],[100,1e-10]],.5);
  assert.ok(width>0&&width<1e-10);
});

test('a hidden paper edge cannot leak through a contact seam because of stroke depth bias',()=>{
  const front=face(0,[[0,0],[4,0],[4,4],[0,4]]),back=face(1,[[1,0],[3,0],[3,3],[1,3]]);
  const buried:BspItem={kind:1,ref:10,points:[[1,0,1e-6],[3,0,1e-6]]};
  const outline:BspItem={kind:1,ref:11,points:[[0,0,1e-6],[4,0,1e-6]]};
  const pieces=visibleContactPieces([front,back,buried,outline],{
    owners:p=>p.kind===0?[p.ref]:p.ref===10?[1]:[0],
    // The two faces have contact order, but a fold seam has no whole-plane
    // line/face comparison. This was the source of the captured black stroke.
    compare:(a,b)=>a.kind===0&&b.kind===0?b.ref-a.ref:0,
  });
  assert.deepEqual(pieces.filter(p=>p.kind===1),[outline]);
});

test('partially hidden ink is clipped to its own visible sheet without changing exposed ink',()=>{
  const back=face(0,[[0,0],[4,0],[4,4],[0,4]]),front=face(1,[[2,0],[4,0],[4,4],[2,4]]);
  front.points=front.points.map(([x,y])=>[x,y,1e-8]);
  const edge:BspItem={kind:1,ref:10,points:[[0,1,1e-6],[4,1,1e-6]]};
  const snapshot=structuredClone([back,front,edge]);
  const pieces=visibleContactPieces([back,front,edge],{owners:p=>p.kind===0?[p.ref]:[0],compare:()=>0});
  assert.deepEqual(pieces.filter(p=>p.kind===1).map(p=>p.points),[[[0,1,1e-6],[2,1,1e-6]]]);
  assert.deepEqual([back,front,edge],snapshot);
});

test('either visible incident sheet retains a crease, with no doubled ink on a shared boundary',()=>{
  const a=face(0,[[0,0],[4,0],[4,2],[0,2]]),b=face(1,[[0,2],[4,2],[4,4],[0,4]]);
  const edge:BspItem={kind:1,ref:10,points:[[0,2,1e-6],[4,2,1e-6]]};
  const pieces=visibleContactPieces([a,b,edge],{owners:p=>p.kind===0?[p.ref]:[0,1],compare:()=>0});
  assert.deepEqual(pieces.filter(p=>p.kind===1),[edge]);
});

test('edge-on and standalone line drawings keep geometric visibility without an area footprint',()=>{
  const edge:BspItem={kind:1,ref:10,points:[[0,0,0],[4,0,0]]};
  for(const owners of [[],[0]])assert.deepEqual(visibleContactPieces([edge],{owners:()=>owners,compare:()=>0}),[edge]);
});

test('certified common-motion planes remove depth wedges without merging buried edge ownership',()=>{
  const front=face(0,[[100,100],[104,100],[104,104],[100,104]]),back=face(1,[[100,100],[104,100],[104,104],[100,104]]);
  back.points=back.points.map(([x,y])=>[x,y,(x-102)*1e-12]);
  const edge:BspItem={kind:1,ref:10,points:[[100,100,1e-6],[104,100,1e-6]]};
  const options={owners:(p:BspItem)=>p.kind===0?[p.ref]:[1],compare:()=>0};
  const independent=visibleContactPieces([front,back,edge],options);
  assert.deepEqual(independent.filter(p=>p.kind===0&&contains(p.points,103,102)).map(p=>p.ref),[1]);
  const merged=visibleContactPieces([front,back,edge],{...options,planeGroup:()=>0});
  assert.deepEqual(merged.filter(p=>p.kind===0&&contains(p.points,103,102)).map(p=>p.ref),[0]);
  assert.equal(merged.filter(p=>p.kind===1).length,0,'hidden owners do not inherit the visible packet footprint');
});

test('visible boundary survives coordinate subtraction roundoff but a real screen gap remains clipped',()=>{
  const paper=face(0,[[100,100],[200,100],[100,200]]);
  for(const [gap,expected] of [[Number.EPSILON*100,1],[1e-8,0]]){
    const line:BspItem={kind:1,ref:1,points:[[100,100-gap,1e-6],[200,100-gap,1e-6]]};
    const result=visibleContactPieces([paper,line],{owners:()=>[0],compare:()=>0});
    assert.equal(result.filter(p=>p.kind===1).length,expected);
  }
});
