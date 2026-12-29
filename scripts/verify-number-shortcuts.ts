/** 检查原有的折棱替边库、恢复设计和色界追踪。无需试验目录。
 * node --import tsx scripts/verify-number-shortcuts.ts
 * 全部等分的接触、覆盖认证另见 verify-number-origami.ts。 */
import assert from 'node:assert/strict';
import {generateNumberBase,parseNumberOrigami} from '../src/app/numberOrigami';
import {numberDivisionChoices,recommendNumberSide,shortcutRecipe} from '../src/app/numberOrigamiDivisions';
import {openNumberDesign} from '../src/app/numberOrigamiWorkspace';
import {numberShortcutGuide} from '../src/app/numberOrigamiShortcutGuide';
import {exportDocument,importDocument} from '../src/core/formats';
import shortcuts from '../src/app/numberOrigamiShortcuts.json';
import geometry from '../src/app/numberOrigamiShortcutGeometry.json';

const stats={inputs:0,total:0,targets:0,layouts:0,added:0,replaced:0,grid:0,band:0,individual:0,
  improved:0,smaller:0,thinner:0,both:0,withEdges:0,edges:0,folds:0};
const local=new Set(Object.keys(geometry));
for(let i=0;i<10000;i++){
  const text=String(i).padStart(4,'0');
  const {previous:{depths,optimized},originalDepths}=numberDivisionChoices(text);
  const verified=Object.keys(depths).map(Number);
  const recommended=recommendNumberSide(verified,depths,optimized,originalDepths)!;
  const original=recommendNumberSide(verified,originalDepths);
  assert.ok(original!==undefined&&verified.includes(recommended),text);
  assert.ok(recommended<=original&&depths[recommended]<=originalDepths[original],text);
  stats.inputs++;stats.total+=verified.length;
  const smaller=recommended<original,thinner=depths[recommended]<originalDepths[original];
  if(smaller||thinner)stats.improved++;
  if(smaller)stats.smaller++;
  if(thinner)stats.thinner++;
  if(smaller&&thinner)stats.both++;
  if(optimized.length)stats.targets++;
  for(const n of optimized){
    const r=shortcutRecipe(text,n),key=text+'-'+n;
    assert.ok(r&&r[0]===n,key);
    assert.ok(Number.isInteger(r[1])&&r[1]>=0&&r[1]<=20,key);
    if(r[1]){stats.replaced++;assert.ok(depths[n]<r[1],key);}
    else {stats.added++;assert.ok(n<Math.min(...verified.filter(k=>originalDepths[k])),key);}
    if(r[2]==='s'){stats.individual++;assert.ok(local.delete(key),key);}
    else{
      assert.ok(Number.isInteger(r[3])&&r[3]>=0&&r[3]<=9999&&[0,1,2,3].includes(r[4]),key);
      if(r[2]==='b')stats.band++;
      else {assert.equal(r[2],'g');stats.grid++;}
    }
    const m=generateNumberBase(text,n);
    const {rows}=parseNumberOrigami(text);
    assert.equal(m.maxDepth,depths[n],key);
    assert.equal(m.surface.triangles.length,300,key);
    for(const {x,y,dark} of m.surface.triangles)assert.equal(dark,rows[y][x]==='#',key);
    const saved=exportDocument(m.doc,'json').text;
    assert.ok(!saved.includes('"shortcutGuide"'),key);
    const restored=openNumberDesign(importDocument(saved,'json').doc);
    const guide=numberShortcutGuide(m);
    assert.deepEqual(numberShortcutGuide(restored),guide,key);
    assert.equal(restored.maxDepth,depths[n],key);
    if(guide.length)stats.withEdges++;
    stats.edges+=guide.length;
    const seen=new Set<string>();
    for(const {edge,folds} of guide){
      const [x,y,u,v]=edge;
      assert.ok(!seen.has(edge.join(','))&&folds.length>0,key);
      seen.add(edge.join(','));
      assert.ok((u===x+1&&v===y&&y>0&&y<5)||(v===y+1&&u===x&&x>0&&x<15),key);
      assert.notEqual(rows[y][x],rows[y-(u-x)][x-(v-y)],key);
      for(const [assignment,...points] of folds){
        assert.ok((assignment==='M'||assignment==='V')&&points.every(p=>p>=0&&p<=n),key);
        stats.folds++;
      }
    }
    stats.layouts++;
  }
}
assert.equal(local.size,0);
assert.equal(stats.targets,Object.keys(shortcuts).length);
assert.equal(stats.layouts,Object.values(shortcuts).reduce((sum,list)=>sum+list.length,0));
console.log(JSON.stringify(stats,null,2));
