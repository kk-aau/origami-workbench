import {test} from 'node:test';
import assert from 'node:assert/strict';
import type {Doc,Point,Segment} from '../../src/core/types';
import {preparePlacementSource} from '../../src/app/cpPlacement';
import {stageBoundaryNodes} from '../../src/app/cpStageBoundary';

const line=(id:string,a:Point,b:Point,assignment:Segment['assignment']='M'):Segment=>
  ({id,a,b,assignment,angle:assignment==='M'?-90:null});
const doc=(...segments:Segment[]):Doc=>({name:'框',paper:{width:100,height:100},segments});

test('非零原点外框保留细分点和穿越交点，辅助线和圆按开关参与',()=>{
  const input=doc(line('a',[-8,-4],[-3,-4],'B'),line('b',[-3,-4],[2,-4],'B'),
    line('c',[2,-4],[2,6],'B'),line('d',[-10,1],[4,1]),line('e',[-3,-4],[-3,1]),
    line('f',[-6,0],[-6,7],'A'),line('g',[-9,-5],[3,7]));
  input.objects=[{kind:'circle',id:'circle',center:[-2,6],radius:2,color:'#123456'}];
  const source=preparePlacementSource(input);
  const nodes=stageBoundaryNodes(source,false);
  assert.deepEqual(nodes.slice(0,4).map(n=>n.id),['nw','ne','se','sw']);
  assert.deepEqual(nodes.map(n=>n.point),[[-8,-4],[2,-4],[2,6],[-8,6],[-3,-4],[2,1],[-8,1]]);
  const all=stageBoundaryNodes(source,true);
  assert.deepEqual(all.filter(n=>!nodes.some(m=>m.id===n.id)).map(n=>n.point),[[-6,6],[-4,6],[0,6]]);
});

test('退化单线保留四角，重叠边只取一次中间点',()=>{
  const source=preparePlacementSource(doc(line('a',[4,-3],[4,2]),line('b',[4,2],[4,9])));
  assert.deepEqual(stageBoundaryNodes(source,false).map(n=>n.point),[[4,-3],[4,-3],[4,9],[4,9],[4,2]]);
});

test('小数圆自带外框只出现四个切点',()=>{
  const input=doc();
  input.objects=[{kind:'circle',id:'c',center:[100.1,-30.2],radius:0.3,color:'#123456'}];
  assert.equal(stageBoundaryNodes(preparePlacementSource(input),true).length,8);
});

test('密集边上保留近邻点并消除共享端点',()=>{
  const lines=Array.from({length:10000},(_,i)=>line(String(i),[i*1e-8,0],[(i+1)*1e-8,0]));
  const input=doc(line('b',[0,0],[100,0],'B'),...lines);
  const nodes=stageBoundaryNodes(preparePlacementSource(input),false);
  assert.equal(nodes.length,10004);
  assert.equal(new Set(nodes.map(n=>n.id)).size,nodes.length);
});
