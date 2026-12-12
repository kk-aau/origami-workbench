import assert from 'node:assert/strict';
import test from 'node:test';
import {buildSeamLayers,coincidentSeamEdges,seamHingeDirection} from '../../src/app/diagramSeamLayers';

type Vec=[number,number,number];
const rectangle=(left:number,right:number,bottom=0,top=1,z=0):Vec[] =>
  [[left,bottom,z],[right,bottom,z],[right,top,z],[left,top,z]];
const face=(face:number,...rings:Vec[][])=>({face,rings});
const bank=(face:number,edge:number,a:Vec,b:Vec,materialSide:1|-1=1)=>({face,edge,a,b,materialSide});

test('whole and partial coplanar overlaps form transitive operation layers with original face IDs',()=>{
  const layers=buildSeamLayers([
    face(9,rectangle(0,1)), face(3,rectangle(0,1).reverse()), face(11,rectangle(.5,1.5)),
    face(17,rectangle(1.25,2.25)), face(22,rectangle(2.25,3.25)), face(23,rectangle(3.25,4.25,1,2)),
  ]);
  assert.deepEqual(layers.groups,[[3,9,11,17],[22],[23]]);
  assert.equal(layers.layerOf.get(3),layers.layerOf.get(17));
  assert.equal(layers.directOverlaps.get(3)?.has(17),false);
});

test('a parallel gap, a tilted panel and point-only touches stay distinct in three dimensions',()=>{
  const rectangle3=rectangle(0,1);
  const layers=buildSeamLayers([face(0,rectangle3),face(1,rectangle(0,1,0,1,1e-8)),
    face(2,rectangle3.map(([x,y])=>[x,y,0.0001*x])),face(3,rectangle(1,2,1,2))]);
  assert.deepEqual(layers.groups,[[0],[1],[2],[3]]);
});

test('intersection tests use the material footprint including holes, also on a vertical plane',()=>{
  const rotate=(ring:Vec[])=>ring.map(([x,y]):Vec=>[10,y,x+10]);
  const layers=buildSeamLayers([face(10,rotate(rectangle(0,10,0,10)),rotate(rectangle(2,8,2,8).reverse())),
    face(30,rotate(rectangle(3,7,3,7))),face(42,rotate(rectangle(1.5,2.5,2.5,3.5)))]);
  assert.deepEqual(layers.groups,[[10,42],[30]]);
});

test('crease selection links actual overlapping material edges without joining the two banks of a cut',()=>{
  const layers=buildSeamLayers([face(1,rectangle(0,4)),face(2,rectangle(0,4).reverse()),
    face(3,rectangle(1,2)),face(4,rectangle(0,4,1,2)),face(5,rectangle(0,4,0,1,.5))]);
  const a=bank(1,0,[0,0,0],[4,0,0]);
  const b=bank(2,1,[4,0,0],[0,0,0]);
  const banks=[a,b,bank(2,0,[0,0,0],[4,0,0]),bank(3,2,[1,0,0],[2,0,0]),
    bank(4,3,[0,1,0],[4,1,0]),bank(2,4,[0,1,0],[4,1,0]),bank(5,5,[0,0,.5],[4,0,.5])];
  assert.deepEqual(coincidentSeamEdges(layers,a,banks).map(b=>b.edge),[0,1]);
  assert.deepEqual(coincidentSeamEdges(layers,a,banks,'hinge').map(b=>b.edge),[0,1,2]);
  assert.equal(seamHingeDirection(a,b),-1);
  assert.equal(seamHingeDirection(a,{...b,materialSide:-1}),1);
});

test('concave faces overlapping elsewhere do not link opposite material sides along a shared segment',()=>{
  const u:Vec[]=[[0,0,0],[4,0,0],[4,4,0],[3,4,0],[3,1,0],[1,1,0],[1,4,0],[0,4,0]];
  const layers=buildSeamLayers([face(0,u),face(1,rectangle(1,4,1,4))]);
  assert.deepEqual(layers.groups,[[0,1]]);
  const bottom=bank(0,0,[1,1,0],[3,1,0]);
  const other=bank(1,1,[1,1,0],[4,1,0]);
  assert.deepEqual(coincidentSeamEdges(layers,bottom,[other],'hinge'),[bottom]);
});

test('a merged layer turns its connected chain of overlapping collinear hinges from either end',()=>{
  const faces=[face(0,rectangle(0,2)),face(1,rectangle(1,3)),face(2,rectangle(2.5,4.5)),face(3,rectangle(4,6))];
  const layers=buildSeamLayers(faces);
  const hinges=[
    bank(0,10,[0,0,0],[2,0,0]),bank(1,11,[3,0,0],[1,0,0]),
    bank(2,12,[2.5,0,0],[4.5,0,0]),bank(3,13,[4,1,0],[6,1,0]),
  ];
  assert.deepEqual(layers.groups,[[0,1,2,3]]);
  for(const index of [0,1,2]){
    const picked=coincidentSeamEdges(layers,hinges[index],hinges,'hinge');
    assert.deepEqual(picked.map(side=>side.edge).sort((a,b)=>a-b),[10,11,12]);
    assert.deepEqual(coincidentSeamEdges(layers,hinges[index],hinges),[hinges[index]]);
  }
});
