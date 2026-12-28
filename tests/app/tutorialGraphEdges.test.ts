import test from 'node:test';
import assert from 'node:assert/strict';
import {Position} from '@xyflow/react';
import {makeModule,makeStep,blank} from '../../src/tutorial/author/draft';
import {project,type Wire} from '../../src/tutorial/author/graph';
import {routeGraph,type RoutingNode} from '../../src/components/tutorialAuthor/graphRouting';

function card(id:string,x:number,y:number,height=110):RoutingNode{
  return {id,x,y,height,width:202,ports:[
    {id:'in',direction:'in',signal:'control'},{id:'out',direction:'out',signal:'control'}
  ]};
}
function wire(id:string,a='a',b='b'):Wire{
  return {id,from:{node:a,port:'out'},to:{node:b,port:'in'},kind:'order',label:'顺序'};
}
const {Left,Right,Top,Bottom}=Position;
test('拖动中四边按相对位置切换，折叠后使用新的实测高度',()=>{
  const a=card('a',0,0);
  for(const [x,y,from,to] of [[0,340,Bottom,Top],[0,-320,Top,Bottom],[307,0,Right,Left],[-310,0,Left,Right]] as const){
    const {routes}=routeGraph([a,card('b',x,y)],[wire('w')]);
    const edge=routes.get('w')!;
    assert.deepEqual([edge.source.position,edge.target.position],[from,to]);
    assert.match(edge.path,/C/);
  }
  for(const height of [196,76]){
    const edge=routeGraph([card('a',0,0,height),card('b',0,400)],[wire('w')]).routes.get('w')!;
    assert.equal(edge.source.y+edge.source.height/2,height);
    assert.equal(edge.source.x+edge.source.width/2,101);
  }
});

test('主流程平行边、回边、同节点回环和未连接端口都保留真实可用的命中区',()=>{
  const nodes=[card('a',0,0,170),card('b',440,0,170)];
  const wires=[wire('one'),wire('two'),wire('back','b','a'),wire('loop','a','a')];
  const {handles,routes}=routeGraph(nodes,wires);
  assert.equal(routes.size,wires.length);
  for(const n of nodes){
    const list=handles.get(n.id)!;
    assert.equal(new Set(list.map(h=>h.id)).size,list.length);
    assert.deepEqual(new Set(list.map(h=>h.port.id)),new Set(['in','out']));
    assert.equal(new Set(list.map(h=>[h.x,h.y].join())).size,list.length);
  }
  const one=routes.get('one')!,two=routes.get('two')!,back=routes.get('back')!,loop=routes.get('loop')!;
  assert.notEqual(one.path,two.path);
  assert.ok(Math.abs(one.source.y-two.source.y)>=18);
  assert.ok((one.source.y-two.source.y)*(one.target.y-two.target.y)>0);
  assert.ok((one.source.y-back.target.y)*(one.target.y-back.source.y)>0);
  assert.equal(loop.source.position,loop.target.position);
  assert.notDeepEqual([loop.source.x,loop.source.y],[loop.target.x,loop.target.y]);
  const filtered=routeGraph(nodes,[]);
  assert.equal(filtered.routes.size,0);
  assert.deepEqual(filtered.handles.get('a')!.map(h=>h.id).sort(),['in','out']);
});

test('步骤内部同一目标的引用按对端顺序错开，保留业务端口和原始投影',()=>{
  const d=blank(),view={workspaceId:'diagram',documentRef:'sample',viewportId:'main'},s=makeStep(view);
  d.steps=[s];d.targets=[{...view,id:'corner',kind:'point',locator:{vertexId:'v1'}}];d.names.corner='角点';
  s.modules=['core.highlight','core.text','core.mouseGuide'].map(type=>({...makeModule(type),targetIds:['corner']}));
  const graph=project(d,s.id),prior=structuredClone(graph);
  const boxes=graph.nodes.map(n=>({...n,width:202,height:128,x:n.moduleId?[300,0,600][s.modules.findIndex(m=>m.id===n.moduleId)]:n.targetId?300:-400,y:n.targetId?620:0}));
  const {routes,handles}=routeGraph(boxes,graph.edges.map(w=>({...w,label:'目标引用'})));
  const anchors=handles.get(graph.nodes.find(n=>n.targetId)!.id)!;
  assert.equal(anchors.length,3);
  assert.equal(anchors.filter(a=>a.id==='target.out').length,1);
  assert.ok(anchors.every(a=>a.position===Top&&a.port.id==='target.out'&&a.type==='source'));
  const [center,left,right]=graph.edges.map(w=>routes.get(w.id)!);
  assert.ok(left.source.x<center.source.x&&center.source.x<right.source.x);
  for(const edge of [center,left,right]){
    assert.equal(edge.target.position,Bottom);
    assert.equal(edge.target.port.id,'target.in');
    assert.equal(edge.target.type,'target');
  }
  assert.deepEqual(graph,prior);
});

test('中间有模块时曲线绕开卡片及标签，短横线保留完整路由和调试文字',()=>{
  const middle=card('middle',300,-25,160);
  const edge=routeGraph([card('a',0,0),middle,card('b',600,0)],[wire('e')]).routes.get('e')!;
  assert.ok(edge.source.position===Top||edge.source.position===Bottom);
  assert.equal(edge.source.position,edge.target.position);
  assert.ok(edge.label.y+edge.label.height/2<middle.y||edge.label.y-edge.label.height/2>middle.y+middle.height);
  const label='完成 · 优先级 2 · 经过 3 次';
  const short=routeGraph([card('a',0,0),card('b',290,0)],[{...wire('e'),label}]).routes.get('e')!;
  assert.equal(short.label.lines.join(' · '),label);
  assert.ok(short.label.width<88);
});

test('自动排列后一个目标分给四个模块，邻接曲线不压住其他引用的标签',()=>{
  const source=card('a',64,271,105);
  source.ports.shift();
  const modules=[64,289,478,667].map((y,i)=>{
    const n=card('module'+i,356,y,i===0?163:127);
    n.ports.unshift({id:'activation.in',direction:'in',signal:'activation'});
    return n;
  });
  const nodes=[source,...modules,card('upper',64,64,145),card('lower',64,442,105)];
  const {routes}=routeGraph(nodes,modules.map(n=>({...wire(n.id,'a',n.id),label:'目标引用'})));
  assert.equal(routes.size,4);
  for(const r of routes.values()){
    const [x0,y0,x1,y1,x2,y2,x3,y3]=r.path.slice(1).split(/ C| /).map(Number);
    for(let i=0;i<=100;i++){
      const t=i/100,s=1-t;
      const x=s**3*x0+3*s*s*t*x1+3*s*t*t*x2+t**3*x3;
      const y=s**3*y0+3*s*s*t*y1+3*s*t*t*y2+t**3*y3;
      for(const other of routes.values()){
        if(other===r)continue;
        const label=other.label;
        assert.ok(Math.abs(x-label.x)>label.width/2||Math.abs(y-label.y)>label.height/2);
      }
    }
  }
});
