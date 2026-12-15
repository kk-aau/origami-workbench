import test from 'node:test';
import assert from 'node:assert/strict';
import {LEFT_MAIN_GROUPS,LEFT_EXTRA_GROUPS} from '../../src/app/orieditaToolLayout';
import {denseDockLayout,legacyLeftGroups as groups} from '../fixtures/legacyDenseDockLayout';

const currentGroups=[...LEFT_MAIN_GROUPS,{name:'扩展',tools:LEFT_EXTRA_GROUPS.flatMap(g=>g.tools)}];
test('all 66 legacy left tools fit the dock at desktop and narrow viewport sizes',()=>{
  for(const [width,height] of [[388,450],[368,395],[388,330],[180,270]])for(const requested of [0,6,7,8]){
    const layout=denseDockLayout(groups,width,height,requested);
    const rows=groups.reduce((n,g)=>n+Math.ceil(g.tools.length/layout.columns),0);
    const used=rows*(layout.rowHeight+2)+groups.length*(layout.showHeadings?20:2);
    assert.ok(used<=height,`${width} × ${height}, ${layout.columns} columns needs ${used}`);
    assert.equal(groups.flatMap(g=>g.tools).length,66);
  }
});
test('normal desktop fits eight columns with text labels; narrow docks retain named icon buttons',()=>{
  const normal=denseDockLayout(groups,388,450);
  assert.equal(normal.columns,8);
  assert.equal(normal.showLabels,true);
  assert.equal(normal.showHeadings,true);
  assert.equal(denseDockLayout(groups,180,270).showLabels,false);
});

test('current side assignment preserves all 66 tools and adds only local CP and flat crease',()=>{
  const tools=currentGroups.flatMap(g=>g.tools);
  assert.equal(tools.length,68);
  assert.equal(new Set(tools).size,68);
  const added=new Set(['localcp','makecrease']);
  assert.deepEqual(currentGroups.map(g=>({...g,tools:g.tools.filter(t=>!added.has(t))})),groups);
  assert.deepEqual(currentGroups.map(g=>g.tools.filter(t=>added.has(t))),[[],['localcp'],[],['makecrease']]);
  for(const [width,height] of [[388,450],[368,395],[388,330],[180,270]])for(const requested of [0,6,7,8]){
    const layout=denseDockLayout(currentGroups,width,height,requested);
    const rows=currentGroups.reduce((n,g)=>n+Math.ceil(g.tools.length/layout.columns),0);
    assert.ok(rows*(layout.rowHeight+2)+currentGroups.length*(layout.showHeadings?20:2)<=height);
  }
});
