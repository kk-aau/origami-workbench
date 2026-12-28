import assert from 'node:assert/strict';
import test from 'node:test';
import {changeMethod} from '../../src/app/pattern/methods';
import {createGrid} from '../../src/app/pattern/operations';
import {evaluatePattern} from '../../src/app/pattern/evaluate';
import {commitHistory,openHistory,travelHistory} from '../../src/app/pattern/history';
import {drawPrimitive} from '../../src/app/pattern/viewport';
import {recognizeFaces} from '../../src/app/pattern/topology';
import {blankPattern} from '../../src/app/pattern/model';
import {editSpiral,halfPitch,listDesignRules,pendingSegments,removeDesignRule} from '../../src/app/pattern/fieldEditing';
import {readEdgeWidth,setEdgeWidth,setFaceRules,designRules} from '../../src/app/pattern/fieldCommands';

test('未切分草图提示只计新线，穿过多个已切分格的原线仍然算已使用',()=>{
  let doc=createGrid(2,2);
  let p=evaluatePattern(doc).coords;
  const line=(a:number,b:number)=>{
    const sites=[a,b].map(i=>doc.points[i].id).map(id=>({id,xy:p[id]}));
    doc=drawPrimitive(doc,p,'segment',sites).doc;
  };
  line(0,4);line(4,8);
  assert.equal(pendingSegments(doc,p),2);
  doc=recognizeFaces(doc,p);
  p=evaluatePattern(doc).coords;
  assert.equal(pendingSegments(doc,p),0);
  doc=createGrid(2,2);
  p=evaluatePattern(doc).coords;
  doc.edges=[];
  for(const [a,b] of [[0,2],[3,5],[6,8],[0,6],[1,7],[2,8]])line(a,b);
  assert.equal(pendingSegments(doc,p),0);
});

test('一条失效的局部锁可以单独移除，其他面及撤销仍保留',()=>{
  const start=changeMethod(createGrid(2,2),'local');
  const {mesh,coords}=evaluatePattern(start);
  const locked=setFaceRules(start,mesh!,[0,3],{angle:26});
  const sub=drawPrimitive(locked,coords,'segment',[0,4].map(i=>{
    const id=locked.points[i].id;return {xy:coords[id],id};
  }));
  const split=recognizeFaces(sub.doc,coords);
  const broken=evaluatePattern(split);
  assert.match(broken.error!,/失效/);
  const rules=listDesignRules(split,broken.mesh!);
  assert.equal(rules.length,2);
  const stale=rules.filter(item=>!item.target);
  assert.equal(stale.length,1);
  const rebuilt=removeDesignRule(split,stale[0]);
  const result=evaluatePattern(rebuilt);
  assert.ok(result.params);
  assert.deepEqual(Object.keys(designRules(rebuilt).faces),[start.faces[3].id]);
  const history=commitHistory(openHistory(split),rebuilt);
  assert.deepEqual(travelHistory(history,'undo').present.doc,split);
});

test('半臂联动只调整已匹配的风筝步进角，公式和普通螺旋不被改写',()=>{
  const draft=changeMethod(blankPattern(),'weave');
  draft.source='spiral';
  const matched=editSpiral(draft,{}, {arms:12,layers:7});
  assert.equal(matched.spiral.turn,15);
  assert.equal(halfPitch(matched.spiral,{}),true);
  assert.equal(editSpiral(matched,{},{arms:10}).spiral.turn,18);
  const expression=editSpiral(matched,{}, {turn:'180 / n'});
  assert.equal(editSpiral(expression,{n:12},{arms:8}).spiral.turn,'180 / n');
  const manual=editSpiral(matched,{}, {turn:12});
  assert.equal(editSpiral(manual,{},{arms:10}).spiral.turn,12);
  assert.equal(editSpiral(changeMethod(matched,'dual'),{},{arms:8}).spiral.turn,15);
});

test('同一轴上有等值公式时，任一段读取都保留公式保护',()=>{
  let d=changeMethod(createGrid(4,4),'weave');
  d.variables=[{name:'w',value:.28}];
  const mesh=evaluatePattern(d).mesh!;
  d=setEdgeWidth(d,mesh,0,5,.28);
  const [a,b]=[5,10].map(i=>mesh.vertexIds![i]);
  d.fold.design!.bands.push({a,b,width:'w'});
  assert.ok(evaluatePattern(d).params);
  assert.equal(readEdgeWidth(d,mesh,15,20),'w');
  const pair=listDesignRules(d,mesh);
  assert.equal(pair.length,2);
  const next=removeDesignRule(d,pair[0]);
  assert.equal(readEdgeWidth(next,mesh,0,5),'w');
});
