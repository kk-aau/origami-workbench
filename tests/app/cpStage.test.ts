import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Doc,Point} from '../../src/core/types';
import {alignCPPlacement,placementGeometry,preparePlacementSource,type CPPlacement} from '../../src/app/cpPlacement';
import {beginStageDrag,corners,dragStage,fitStage,stageFrame,stageHit,stageNodeAt,stagePoint,unstagePoint,type StagePointer} from '../../src/app/cpStage';
import {stageBoundaryNodes} from '../../src/app/cpStageBoundary';

const drawing=(a:Point,b:Point):Doc=>({
  name:'预放',paper:{width:400,height:400},segments:[{id:'m',a,b,assignment:'M',angle:-45}]
});
const source=preparePlacementSource(drawing([-20,-10],[80,50]));
const pose:CPPlacement={at:[-120,-70],anchor:[-20,-10],scale:1,rotation:0,swap:false,boundary:'omit',includeAuxiliary:true};
const pointer=(raw:Point,options:Partial<StagePointer>={}):StagePointer=>({
  raw,units:1,touch:false,alt:false,shift:false,snap:p=>p,...options
});
test('中键平移邻近边点时保留整张图的比例，远端不随目标坐标相消而漂移',()=>{
  const input=drawing([0,0],[400000,0]);
  input.segments.push({id:'k',a:[.002,0],b:[.002,100],angle:90,assignment:'V'});
  const source=preparePlacementSource(input);
  const start:CPPlacement={...pose,anchor:[0,0],at:[500000,0]};
  const nodes=stageBoundaryNodes(source,true);
  const e=pointer([500000.002,0],{units:.0001,middle:true});
  const node=stageNodeAt(nodes,source,start,e.raw,e.units)!;
  assert.deepEqual(node.point,[.002,0]);
  const drag=beginStageDrag(source,start,e,node,nodes[0]);
  const target:Point=[500000.012,0];
  const moved=dragStage(drag,{...e,raw:target}).pose;
  const lines=placementGeometry(source,moved).segments;
  assert.deepEqual(lines[1].a,target);
  assert.deepEqual(lines[0].b,[900000.01,0]);
  assert.deepEqual(stagePoint(moved,[400000,0]),[900000.01,0]);
});
function near(actual:Point,expected:Point){
  assert.ok(Math.hypot(actual[0]-expected[0],actual[1]-expected[1])<1e-9,actual+' ≠ '+expected);
}
function around([x,y]:Point,[a,b]:Point,k:number,degrees=0):Point{
  const t=degrees*Math.PI/180,c=k*Math.cos(t),s=k*Math.sin(t);
  return [a+c*(x-a)-s*(y-b),b+s*(x-a)+c*(y-b)];
}

test('旋转件以图形中心进入视窗，超大件缩小、微小件放大、适中件保持原尺寸，预放不改源图或目标图',()=>{
  const base=drawing([0,0],[400,400]);
  const view={x:20,y:30,w:120,h:100};
  for(const [size,expected] of [[1000,52],[1,24],[30,30]]){
    const input=drawing([-20,-10],[size-20,size/2-10]);
    const part=preparePlacementSource(input),start={...pose,rotation:90};
    const before=structuredClone({input,base,part,start});
    const fitted=fitStage(base,part,start,view);
    near(stagePoint(fitted,part.center),[80,80]);
    const {a,b}=placementGeometry(part,fitted).segments[0];
    near(a,[80+expected/4,80-expected/2]);
    near(b,[80-expected/4,80+expected/2]);
    assert.deepEqual({input,base,part,start},before);
  }
});

test('负坐标视窗移出纸面时仍在屏幕中央预放',()=>{
  const fitted=fitStage(source.doc,source,pose,{x:-900,y:-700,w:300,h:200});
  near(stagePoint(fitted,source.center),[-750,-600]);
});

test('绕非中心 A 旋转，允许自由角度、近直角吸附及 Shift 15° 步进，再拖角缩放',()=>{
  const handle=stageFrame(source,pose,1).handles.rotate;
  const drag=beginStageDrag(source,pose,pointer(handle));
  for(const [degrees,shift,expected] of [[37,false,37],[-89,false,-90],[37,true,30],[-38,true,-45]] as const){
    const rotated=dragStage(drag,pointer(around(handle,pose.at,1,degrees),{shift})).pose;
    assert.ok(Math.abs(rotated.rotation-expected)<1e-9);
    const corner=stageFrame(source,rotated,1).handles.se;
    const target=around(corner,pose.at,1.75);
    const scaled=dragStage(beginStageDrag(source,rotated,pointer(corner)),pointer(target)).pose;
    assert.deepEqual(scaled.at,pose.at);
    assert.equal(scaled.rotation,rotated.rotation);
    assert.ok(Math.abs(scaled.scale-1.75)<1e-9);
    near(placementGeometry(source,scaled).segments[0].b,target);
    near(unstagePoint(scaled,target),[80,50]);
  }
});

test('Alt 拖动已旋转图形的四角时各自对角保持不动，拖 A 所在角也可自动改用对角',()=>{
  const start={...pose,rotation:33};
  const {handles}=stageFrame(source,start,1);
  for(const [i,key] of corners.entries()){
    const opposite=corners[(i+2)%4],fixed=handles[opposite];
    const target=around(handles[key],fixed,1.5);
    const drag=beginStageDrag(source,start,pointer(handles[key],{alt:key!=='nw'}));
    const next=dragStage(drag,pointer(target)).pose;
    const after=stageFrame(source,next,1).handles;
    near(after[opposite],fixed);
    near(after[key],target);
    near(next.at,around(start.at,fixed,1.5));
  }
});

test('单线和小型件在不同缩放级别有可独立触控的四角、中心与旋转柄',()=>{
  for(const end of [[100,0],[0,100],[.1,.2]] as Point[]){
    const part=preparePlacementSource(drawing([0,0],end));
    const start={...pose,anchor:part.center,rotation:-42};
    for(const units of [.1,2]){
      const {handles,center}=stageFrame(part,start,units);
      assert.equal(stageHit(part,start,center,units,true),'move');
      for(const key of [...corners,'rotate'] as const)
        assert.equal(stageHit(part,start,handles[key],units,true),key);
      const e=pointer(handles.se,{units,touch:true});
      const [x,y]=stagePoint(start,end);
      const raw:Point=[handles.se[0]+x-center[0],handles.se[1]+y-center[1]];
      const next=dragStage(beginStageDrag(part,start,e),{...e,raw}).pose;
      near(stagePoint(next,end),around(stagePoint(start,end),center,2));
      near(stagePoint(next,part.center),center);
    }
  }
});

test('缩放只接受同射线吸附，偏离或反向时按原指针投影，越过 A 不翻转',()=>{
  const drag=beginStageDrag(source,pose,pointer([-20,-10]));
  const exact=dragStage(drag,pointer([29,19],{snap:()=>[30,20]}));
  assert.deepEqual(exact.target,[30,20]);
  near(stagePoint(exact.pose,[80,50]),[30,20]);
  for(const snap of [[31,20],[-220,-130]] as Point[]){
    const result=dragStage(drag,pointer([11,-5],{snap:()=>snap}));
    assert.equal(result.target,undefined);
    assert.equal(result.pose.rotation,0);
    near(stagePoint(result.pose,[80,50]),[5,5]);
  }
  assert.deepEqual(dragStage(drag,pointer([-220,-130])).pose,pose);
});

test('两点对齐后从图形中心平移，精确保留两端，继续拖角缩放解除原对齐',()=>{
  const aligned=alignCPPlacement(pose,[80,50],[-100,-20],[7,63]);
  const frame=stageFrame(source,aligned,1);
  const move=beginStageDrag(source,aligned,pointer(frame.center));
  const moved=dragStage(move,pointer([frame.center[0]-50,frame.center[1]+7])).pose;
  const segment=placementGeometry(source,moved).segments[0];
  assert.deepEqual(segment.a,[-150,-13]);
  assert.deepEqual(segment.b,[-43,70]);
  assert.deepEqual(aligned.match?.end,[7,63]);
  const se=stageFrame(source,moved,1).handles.se;
  const scaled=dragStage(beginStageDrag(source,moved,pointer(se)),pointer(around(se,moved.at,2))).pose;
  assert.equal(scaled.match,undefined);
  const resized=placementGeometry(source,scaled).segments[0];
  assert.deepEqual(resized.a,segment.a);
  near(resized.b,[64,153]);
});

test('Alt 拖动扩边后的单线和小型件，固定真实对角并扣除控柄偏移',()=>{
  for(const [end,press,release] of [
    [[100,0],[100,18],[200,18]],
    [[0,100],[18,100],[18,200]],
    [[4,6],[20,21],[24,27]]
  ] as [Point,Point,Point][]){
    const part=preparePlacementSource(drawing([0,0],end));
    const start={...pose,anchor:part.center,at:part.center};
    const drag=beginStageDrag(part,start,pointer(press,{alt:true}));
    assert.equal(drag.kind,'se');
    const next=dragStage(drag,pointer(release,{alt:true})).pose;
    const line=placementGeometry(part,next).segments[0];
    near(line.a,[0,0]);
    near(line.b,[2*end[0],2*end[1]]);
  }
});
