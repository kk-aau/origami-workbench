import assert from 'node:assert/strict';
import test from 'node:test';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {readEdgeWidth,readFaceRule,setEdgeWidth,setFaceRules} from '../../src/app/pattern/fieldCommands';
import type {DesignControlsProps,DesignTarget} from '../../src/app/pattern/fieldTypes';
import {changeMethod} from '../../src/app/pattern/methods';
import {blankPattern,type PatternDocument} from '../../src/app/pattern/model';
import {createGrid} from '../../src/app/pattern/operations';
import {beginField,updateField} from '../../src/components/pattern/PatternFieldOverlay';

const face=(index:number):DesignTarget=>({type:'face',index});
const edge=(a:number,b:number):DesignTarget=>({type:'edge',a,b});
const meshFor=(doc:PatternDocument)=>{
  const {mesh,error}=evaluatePattern(doc);
  assert.ok(mesh,error);
  return mesh;
};
function gesture(base:PatternDocument,targets:DesignTarget[],handle:'angle'|'scale'|'width',direct?:string){
  const mesh=meshFor(base),calls:PatternDocument[]=[];
  const capture=(doc?:PatternDocument)=>{if(doc)calls.push(doc);};
  const design:DesignControlsProps={base,doc:base,mesh,values:{},targets,
    pick:()=>{},preview:capture,commit:capture,notice:assert.fail,disabled:false};
  const element={closest:(selector:string)=>direct
    ?selector.includes('field-edge')?{dataset:{fieldEdge:direct}}:null
    :{dataset:{fieldHandle:handle}}} as unknown as Element;
  const edit=beginField(design,element,{scale:100,origin:[100,100]},[400,400],[100,60],false);
  assert.equal(edit.handle,handle);
  return {calls,move:(finish:boolean)=>updateField(edit,[112,68],finish)};
}
function blocked(...args:Parameters<typeof gesture>){
  const before=structuredClone(args[0]);
  const {calls,move}=gesture(...args);
  for(const finish of [false,true])assert.throws(()=>move(finish),/先解除.*公式关联/);
  assert.deepEqual(calls,[]);
  assert.deepEqual(args[0],before);
}

test('母面拖动先检查整组，只保护本次会写入的那一项',()=>{
  const doc=changeMethod(createGrid(2,2),'local'),mesh=meshFor(doc);
  const bound=setFaceRules(doc,mesh,[0],{angle:'30+6'});
  blocked(bound,[face(0)],'angle');
  blocked(bound,[face(0),face(1)],'angle');
  blocked(setFaceRules(doc,mesh,[0],{scale:'3/10'}),[face(0),face(1)],'scale');
  const {move,calls}=gesture(bound,[face(0),face(1)],'scale');
  move(false);move(true);
  assert.equal(calls.length,2);
  for(const next of calls){
    assert.equal(readFaceRule(next,mesh,0).angle,'30+6');
    assert.equal(readFaceRule(next,mesh,1).angle,undefined);
    assert.equal(typeof readFaceRule(next,mesh,0).scale,'number');
  }
});

test('共边、同轴整带和直接拖边不能用解出的数值覆盖任何一项公式',()=>{
  const doc=changeMethod(createGrid(2,2),'local'),mesh=meshFor(doc);
  const local=setEdgeWidth(setEdgeWidth(doc,mesh,1,4,'3/5'),mesh,3,4,.48);
  blocked(local,[edge(1,4),edge(3,4)],'width');
  blocked(local,[],'width','1-4');
  const weave=changeMethod(doc,'weave');
  const grid=setEdgeWidth(weave,mesh,0,3,'2/5');
  blocked(grid,[],'width','3-6');
  blocked(grid,[edge(6,3),edge(0,1)],'width');
  const {move,calls}=gesture(grid,[edge(0,1)],'width');
  move(true);
  assert.equal(calls.length,1);
  assert.equal(readEdgeWidth(calls[0],mesh,6,3),'2/5');
  assert.equal(typeof readEdgeWidth(calls[0],mesh,0,1),'number');
  // Two formerly unrelated segments can align after editing the mesh.
  const duplicate=setEdgeWidth(weave,mesh,6,3,.4);
  duplicate.fold.design!.bands.push(...grid.fold.design!.bands);
  blocked(duplicate,[],'width','3-6');
});

test('风筝格只保护对应的全局角度或缩放公式',()=>{
  const source=blankPattern();
  source.source='spiral';
  source.spiral={arms:12,shift:0,layers:7,turn:15,align:false,subdivide:false};
  const doc=changeMethod(source,'weave');
  doc.fold.angle='70-0.05';
  blocked(doc,[face(12)],'angle');
  const {move,calls}=gesture(doc,[face(12)],'scale');
  move(true);
  assert.equal(calls.length,1);
  assert.equal(calls[0].fold.angle,doc.fold.angle);
  assert.notEqual(calls[0].fold.scale,doc.fold.scale);
  doc.fold.scale='1/2';
  blocked(doc,[face(12)],'scale');
});
