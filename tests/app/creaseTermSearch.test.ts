import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DIAGRAM_COMMANDS} from '../../src/app/diagramCommands';
import {matchesCreaseTerm} from '../../src/app/creaseTermSearch';
import {resolveToolCommand,searchToolCommands,TOOL_COMMANDS} from '../../src/app/toolCommands';

const edit=(q:string)=>searchToolCommands(q).map(c=>c.tool);
const diagram=(q:string)=>searchToolCommands(q,6,DIAGRAM_COMMANDS).map(c=>c.tool);

test('快捷键列表的已有线赋型和新线预设可分别查找，保留语义 ID',()=>{
 const items=['tool:makemountain','tool:makevalley','tool:makecrease','preset:M','preset:V','preset:B','preset:A'];
 const filter=(q:string)=>items.filter(id=>matchesCreaseTerm(id,q));
 assert.deepEqual(filter('峰线'),['tool:makemountain','preset:M']);
 assert.deepEqual(filter('新线：峰折'),['preset:M']);
 assert.deepEqual(filter('赋谷线'),['tool:makevalley']);
 assert.deepEqual(filter('新线:谷折线'),['preset:V']);
 for(const q of ['','预折','谷折箭头','F','M','V','线'])assert.deepEqual(filter(q),[]);
});

test('跨区同义词只查询方向对应的赋型工具和画线工具，保留原名称',()=>{
 for(const q of ['峰线',' 山折线 ','峰折线','山线']){
  assert.deepEqual(edit(q),['makemountain']);
  assert.deepEqual(diagram(q),['line:mountain']);
 }
 for(const q of ['谷线','谷折线']){
  assert.deepEqual(edit(q),['makevalley']);
  assert.deepEqual(diagram(q),['line:valley']);
 }
 assert.deepEqual(edit('改为峰折'),['makemountain']);
 assert.deepEqual(edit('峰折'),edit('山折'));
 assert.deepEqual(diagram('峰折'),diagram('山折'));
 assert.equal(searchToolCommands('峰线')[0].name,'改为山折');
 assert.equal(searchToolCommands('峰线',1,DIAGRAM_COMMANDS)[0].name,'峰折线');
});

test('箭头、已有折痕和预折动作互不替换',()=>{
 assert.deepEqual(diagram('峰折箭头'),['symbol:mountainFold']);
 assert.deepEqual(diagram('谷线箭头'),['symbol:fold','symbol:foldSmall']);
 assert.deepEqual(diagram('简式谷线箭头'),['symbol:foldSmall']);
 assert.deepEqual(edit('峰折箭头'),[]);
 assert.deepEqual(diagram('预折'),['action:precrease','symbol:unfold','symbol:unfoldDouble']);
 assert.deepEqual(diagram('已有折痕'),['line:crease']);
 assert.deepEqual(edit('已有折痕'),['makecrease']);
 assert.equal(resolveToolCommand('MF',DIAGRAM_COMMANDS)?.tool,'line:crease');
 assert.equal(resolveToolCommand('PFC',DIAGRAM_COMMANDS)?.tool,'action:precrease');
});

test('搜索词不占用精确命令，自定义别名优先且隔离工作区',()=>{
 for(const q of ['峰线','谷线','峰折箭头']){
  assert.equal(resolveToolCommand(q),null);assert.equal(resolveToolCommand(q,DIAGRAM_COMMANDS),null);
 }
 const custom=TOOL_COMMANDS.map(c=>c.tool==='circle'?{...c,aliases:['峰线',...c.aliases]}:c);
 assert.equal(resolveToolCommand('峰线',custom)?.tool,'circle');
 assert.deepEqual(searchToolCommands('峰线',2,custom).map(c=>c.tool),['circle','makemountain']);
 assert.deepEqual(diagram('峰线'),['line:mountain']);
 assert.equal(resolveToolCommand('MV')?.tool,'makevalley');
 assert.equal(resolveToolCommand('MV',DIAGRAM_COMMANDS)?.tool,'line:valley');
});
