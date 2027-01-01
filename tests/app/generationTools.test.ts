import test from 'node:test';
import assert from 'node:assert/strict';
import {generationDropName,generationFileTool,generationState,type GenerationState} from '../../src/app/generationTools';

const item=(id:GenerationState['id'],count=0,busy=false):GenerationState=>({
  id,status:{name:id,present:true,busy,dirty:count>0},pending:{count,canSaveOnClose:count===1&&!busy},
});
test('the picker has no default file or hidden export target',()=>{
  assert.deepEqual(generationState([]).status,{name:'创作工具',dirty:false,busy:false,present:false});
  assert.equal(generationState([item('digits')]).status.present,false);
});
test('returning to the picker retains the actual dirty owner on close',()=>{
  const row=item('pixel-board',1);
  for(const id of [undefined,'digits','pixel-board'] as const){
    const state=generationState([item('digits'),row],id);
    assert.equal(state.status.dirty,true);assert.equal(state.status.present,!!id);
    assert.equal(state.pending.canSaveOnClose,true);assert.equal(state.saveTool,row.id);
    assert.equal(state.pending.ownerName,row.status.name);
  }
});
test('one click never pretends to save unrelated drafts or an unfinished task',()=>{
  const drafts=[item('hanzi-grid',1),item('digits',2),item('pixel-board',1)];
  assert.equal(generationState(drafts).pending.count,4);
  assert.equal(generationState(drafts,'pixel-board').saveTool,undefined);
  assert.equal(generationState([item('digits',1),item('hanzi-grid',0,true)]).pending.canSaveOnClose,false);
  const invalid=item('pixel-board',1);invalid.pending.canSaveOnClose=false;
  assert.equal(generationState([invalid]).saveTool,undefined);
});
test('picker recognizes editable designs by content including original board JSON',()=>{
  assert.equal(generationFileTool('\uFEFF{"format":"oripixel-1"}'),'pixel-board');
  assert.equal(generationFileTool('{"format":"hanzi-grid"}'),'hanzi-grid');
  assert.equal(generationFileTool('{"format":"origami-relief"}'),'relief');
  assert.equal(generationFileTool('{"metadata":{"numberOrigami":{}}}'),'digits');
  for(const input of ['{}','{"paper":{},"segments":[]}','null','{'])assert.equal(generationFileTool(input),null);
});
test('ExplOri accepts its design or the named tree interchange file without claiming other JSON',()=>{
  const original='explori_tree.json';
  const tree={nodes:[{id:1,x:0,y:0},{id:3,x:0,y:60}],edges:[{u:1,v:3,length:1}]};
  assert.equal(generationFileTool('\uFEFF{"format":"origami-explori","version":1}'),'explori');
  assert.equal(generationFileTool(JSON.stringify(tree),original),'explori');
  assert.equal(generationFileTool(JSON.stringify(tree),'graph.json'),null);
  for(const other of [{...tree,format:'another-tool'},{...tree,nodes:[{id:1,pos:[0,0]}]},{...tree,edges:[]},
    {...tree,edges:[{u:1,v:1,length:1}]},{...tree,edges:[{u:1,v:8,length:1}]},
    {...tree,edges:[{source:1,target:3}]},{...tree,edges:[{u:1,v:3,length:-1}]},{...tree,extra:true}])
    assert.equal(generationFileTool(JSON.stringify(other),original),null);
  for(const name of [original,'纸鹤.explori.json','旧稿.MAZE.JSON','立方体.relief.json'])assert.ok(generationDropName(name));
  for(const name of ['graph.json','my_explori_tree.json','tree.explori.json.svg','treeexplori.json'])assert.ok(!generationDropName(name));
});
test('only the dirty tree may be saved on close even when another tool is visible',()=>{
  const tree=item('explori',1);
  assert.equal(generationState([tree,item('relief')],'relief').saveTool,'explori');
  assert.equal(generationState([tree,item('maze',1)],'explori').saveTool,undefined);
  assert.equal(generationState([item('explori',1,true)]).pending.canSaveOnClose,false);
});
