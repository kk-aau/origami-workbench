import assert from 'node:assert/strict';
import test from 'node:test';
import {readStickFigure,writeStickFigure} from '../../src/app/corigami/inspiration';
import {inspirationExamples,interpretIdea} from '../../src/app/corigami/inspirationIdeas';
import {modelIdea} from '../../src/app/corigami/inspirationModel';

const sample={
  name:'star',category:'test',complexity:1,root:'north',children:[
    {name:'west',start:'L',end:'C',length:2,azimuth_angle:90,width:.5},
    {name:'north',start:'C',end:'N',length:3,azimuth_angle:0},
    {name:'top',start:'C',end:'U',length:1,azimuth_angle:-90,elevation_angle:90},
  ],
};
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-10,a+' ≠ '+b);

test('根枝可以不在首位，反向骨枝、正 Z、仰角和小数宽度可互通',()=>{
  const tree=readStickFigure(sample);
  assert.equal(tree.root,1);
  assert.equal(tree.nodes[tree.root].name,'C');
  close(tree.nodes[0].x,-2);close(tree.nodes[2].z,3);close(tree.nodes[3].y,-1);
  assert.equal(tree.edges[0].width,.5);
  tree.nodes[3].name='L';
  const copy=readStickFigure(writeStickFigure(tree,'测试'));
  assert.equal(copy.nodes.length,4);
  assert.equal(copy.nodes[copy.root!].name,'C');
  assert.equal(copy.edges[0].width,.5);
  close(copy.nodes.find(n=>n.name==='L')!.x,-2);
  close(copy.nodes.find(n=>n.name==='L_2')!.y,-1);
});

test('拒绝缺骨架、重复名、环、断枝、无效网格值与错误的角度',()=>{
  assert.throws(()=>readStickFigure({vertices_coords:[[0,0]]}),/children/);
  assert.throws(()=>readStickFigure({...sample,root:'unknown'}),/根枝/);
  for(const bad of [{name:'west'},{start:'X',end:'Y'},{end:'N'},{length:0},{length:1.5},
    {azimuth_angle:361},{elevation_angle:-91},{width:1.5},{width:null},{length:NaN}]){
    const data=structuredClone(sample);
    Object.assign(data.children[2],bad);
    assert.throws(()=>readStickFigure(data),JSON.stringify(bad));
  }
  const tree=readStickFigure(sample);
  Object.assign(tree.nodes[0],{x:0,z:0});
  assert.throws(()=>writeStickFigure(tree,'坏骨架'),/重合/);
});

test('示例均为独立可编辑树，保留原始方位与上游署名，不带任何旧解',()=>{
  const ideas=inspirationExamples();
  for(const {name,tree} of ideas){
    assert.deepEqual(Object.keys(tree).sort(),['edges','nextId','nodes','root']);
    assert.equal(tree.edges.length,tree.nodes.length-1);
    const copy=readStickFigure(writeStickFigure(tree,name));
    assert.deepEqual(copy.edges,tree.edges);
    tree.nodes.forEach(({x,y,z},i)=>{
      close(copy.nodes[i].x,x);close(copy.nodes[i].y,y);close(copy.nodes[i].z,z);
    });
  }
  const cat=interpretIdea('一只小猫');
  assert.equal(cat.source,'上游示例');
  assert.equal(cat.reference,'CAT_SIMPLE');
  assert.deepEqual(cat.tree.edges.map(e=>e.length),[4,1,3,3,3,3,3]);
  close(cat.tree.nodes[1].z,4);
  close(cat.tree.nodes[7].z,-3*Math.cos(Math.PI/6));
  cat.tree.edges[0].length=123;
  assert.equal(interpretIdea('猫').tree.edges[0].length,4);
  assert.equal(interpretIdea('猫头鹰').reference,'HORNED_OWL');
  assert.equal(interpretIdea('蜘蛛').tree.edges.length,9);
});

test('本机规则支持数字、部位和内枝，改长同步移动子树',()=>{
  const star=interpretIdea('做一个六条分支的基础形，每条长 ３ 格');
  assert.equal(star.source,'本机规则');
  assert.deepEqual(star.tree.edges.map(e=>e.length),[3,3,3,3,3,3]);
  const cat=interpretIdea('小猫，尾巴长五格，前腿长两格');
  assert.equal(cat.reference,'CAT_SIMPLE');
  assert.equal(cat.source,'本机规则');
  assert.deepEqual(cat.tree.edges.map(e=>e.length),[4,1,2,2,3,3,5]);
  const fork=interpretIdea('双分叉，内枝长 7 格').tree;
  close(fork.nodes[1].x,7);close(fork.nodes[3].x,-3/Math.SQRT2);
  close(fork.nodes[4].x,7+3/Math.SQRT2);
  for(const text of ['宇宙飞船','四叉，每枝长 0 格','3 叉，长 0.3 格','一条分支','99999999 叉','三叉，尾巴长 6 格'])
    assert.throws(()=>interpretIdea(text),text);
});

test('本机 AI 仅在模型就绪时启动，使用结束销毁会话',async()=>{
  let opens=0,closed=0;
  const controller=new AbortController();
  const model={
    availability:async()=>'downloadable',
    create:async()=>{
      opens++;
      return {prompt:async()=>JSON.stringify(sample),destroy:()=>{closed++;}};
    },
  };
  await assert.rejects(modelIdea('three branches',controller.signal,model),/未发起下载/);
  assert.equal(opens,0);
  model.availability=async()=>'available';
  const result=await modelIdea('three branches',controller.signal,model);
  assert.equal(result.source,'本机 AI');
  assert.equal(opens,1);assert.equal(closed,1);
  assert.equal(result.tree.edges.length,3);
});

test('模型输出无效或取消后迟到，不会用示例代替，也不保留模型会话',async()=>{
  for(const cancel of [false,true]){
    const controller=new AbortController();
    let closed=false;
    await assert.rejects(modelIdea('something',controller.signal,{
      availability:async()=>'available',
      create:async()=>({
        prompt:async()=>{if(cancel)controller.abort();return cancel?JSON.stringify(sample):'{}';},
        destroy:()=>{closed=true;},
      }),
    }),cancel?/abort/i:/children/);
    assert.ok(closed);
  }
});
