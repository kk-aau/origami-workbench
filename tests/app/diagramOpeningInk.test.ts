import assert from 'node:assert/strict';
import test from 'node:test';
import type {Point} from '../../src/core/types';
import type {DiagramBoundaryFoldOffset} from '../../src/app/diagramBoundaryOverlay';
import {diagramOpeningInkParts} from '../../src/app/diagramOpeningInk';
type Segment=Parameters<typeof diagramOpeningInkParts>[0][number];

const offset=(paper:string,usesRimPaper?:boolean):DiagramBoundaryFoldOffset=>({paper,normal:[0,-1],...(usesRimPaper?{usesRimPaper}:{})});
const line=(a:number,b:number,face:number,visibility:Segment['visibility']='visible',extra:Partial<Segment>={}):Segment=>({
  a:[a,100],b:[b,100],face,visibility,style:'valley',strokePattern:'dashed',width:.7,color:'#293D35',openingActionId:'open-1',...extra,
});

test('one authored opening across several paper layers retains one offset ink on each covered interval',()=>{
  const first=offset('<path id="one"/>'),second=offset('<path id="two"/>'),right=offset('<path id="right"/>');
  const lines=[line(0,8,8),line(8,0,11),line(8,16,10),line(16,8,11,'hidden'),...Array.from({length:16},(_,f)=>line(8,9,f+20,'hidden'))];
  const offsets=new Map([[0,first],[1,second],[2,right]]),original=structuredClone(lines);
  const plan=diagramOpeningInkParts(lines,offsets,1e-6);
  assert.deepEqual(plan.get(0),[{lo:0,hi:1,offset:{normal:[0,-1],paper:first.paper+second.paper,usesRimPaper:true}}]);
  assert.deepEqual(plan.get(1),[]);
  assert.equal(plan.has(2),false);
  for(let k=3;k<lines.length;k++)assert.deepEqual(plan.get(k),[]);
  assert.deepEqual(lines,original);
});
test('partial overlap trims the hidden segment in its own direction and preserves unrepresented parts',()=>{
  const panel=offset('<path/>');
  const lines=[line(0,4,1),line(12,4,2,'hidden'),line(6,9,3),line(20,24,4,'hidden')];
  const plan=diagramOpeningInkParts(lines,new Map([[0,panel],[2,panel]]));
  assert.deepEqual(plan.get(1),[{lo:0,hi:3/8},{lo:6/8,hi:1}]);
  assert.equal(plan.has(0),false);assert.equal(plan.has(2),false);assert.equal(plan.has(3),false);
});
test('overlapping visible representatives union only the coincident interval and deduplicate equal clip markup',()=>{
  const p=offset('<path id="a"/>'),q=offset('<path id="b"/>');
  const plan=diagramOpeningInkParts([line(0,8,1),line(3,5,2),line(5,3,3)],new Map([[0,p],[1,q],[2,q]]));
  assert.deepEqual(plan.get(0),[{lo:0,hi:3/8,offset:p},{lo:3/8,hi:5/8,offset:offset(p.paper+q.paper,true)},{lo:5/8,hi:1,offset:p}]);
  assert.deepEqual(plan.get(1),[]);assert.deepEqual(plan.get(2),[]);
  const same=diagramOpeningInkParts([line(0,8,1),line(0,8,1)],new Map([[0,p],[1,p]]));
  assert.equal(same.has(0),false);assert.deepEqual(same.get(1),[]);
});
test('separate actions, paint, neighbours and x-ray or uncertain visibility do not share ink',()=>{
  const p=offset('<path/>'),base=line(0,8,8);
  const others:Segment[]=[
    line(0,8,4,'hidden',{openingActionId:'open-2'}),line(0,8,4,'hidden',{openingActionId:undefined}),
    line(0,8,4,'hidden',{color:'#331122'}),line(0,8,4,'hidden',{width:.8}),line(0,8,4,'hidden',{strokePattern:'dash-dot'}),
    line(0,8,4,'hidden',{style:'mountain'}),line(0,8,4,'hidden',{existing:true}),line(0,8,4,'unknown'),
    line(0,8,4,'hidden',{a:[0,100.0002],b:[8,100.0002]}),line(0,8,4,'hidden',{a:[3,99],b:[3,101]}),
    line(8,12,4,'hidden'),line(9,12,4,'hidden'),
  ];
  assert.equal(diagramOpeningInkParts([base,...others],new Map([[0,p]]),1e-6).size,0);
  const same=[base,line(8,0,7,'hidden')];
  assert.equal(diagramOpeningInkParts(same,new Map()).size,0);
  assert.equal(diagramOpeningInkParts(same,new Map([[1,p]])).size,0);
  assert.equal(diagramOpeningInkParts(same,new Map([[0,offset('')]])).size,0);
  assert.deepEqual(diagramOpeningInkParts([base,{...same[1],color:'#293d35'}],new Map([[0,p]])).get(1),[]);
});
test('visible candidates with incompatible offset sides remain independent',()=>{
  const p=offset('<path/>');
  const lines=[line(0,8,1),line(0,8,2),line(8,0,3,'hidden')];
  const q={...p,normal:[0,1] as Point};
  assert.equal(diagramOpeningInkParts(lines,new Map([[0,p],[1,q]])).size,0);
});

test('a reversed copy offset by floating-point seam noise leaves no original-track round cap',()=>{
  const p=offset('<path/>'),drift=1e-9;
  const lines=[line(0,5,1),line(5+drift,10,2),line(10+drift,-drift,3,'hidden')];
  const plan=diagramOpeningInkParts(lines,new Map([[0,p],[1,p]]),1e-6);
  assert.deepEqual(plan.get(2),[]);assert.equal(plan.has(0),false);assert.equal(plan.has(1),false);
  const realGap=diagramOpeningInkParts([line(0,4,1),line(4.00001,8,2),line(8,0,3,'hidden')],new Map([[0,p],[1,p]]),1e-6);
  assert.deepEqual(realGap.get(2),[{lo:(8-4.00001)/8,hi:.5}]);
});
