import test from 'node:test';
import assert from 'node:assert/strict';
import {gardenBasis} from '../../src/app/hydrangeaGardenBasis';
import {gardenPair,gardenPlanner,gardenPresets,gardenTarget,resizeGarden,sameGarden} from '../../src/app/hydrangeaGarden';
import {assembleJoin,joinCenterDistance,joinChanges} from '../../src/app/hydrangeaJoinGeometry';
import {defaultJoinLayout,type HydrangeaJoin} from '../../src/app/hydrangeaJoinTypes';
import {decodeCatalog,encodeCatalog,type HydrangeaUnit} from '../../src/app/hydrangeaLibrary';
import {flatFoldPublication} from '../../src/app/flatFoldPublication';
import {checkGarden} from '../../src/app/hydrangeaGardenCheck';
import {computeFlatFold} from '../../src/core/flatFold';

function unit(n:number,id='u'+n):HydrangeaUnit {
  return {name:'单元 '+id,depth:n,cp:gardenBasis(n),family:'',notes:'',side:'front',updated:'2026-12-28T01:00:00.000Z',revision:1,id};
}
const blank={categories:[],entries:[]};

test('花位按山谷几何选源，忽略伪造的圈数，保留原比例、上级与对应单元编号',()=>{
  const parent=unit(2),child={...unit(3),parentId:parent.id,depth:6};
  const fake={...unit(4),name:'三圈',depth:3,referenceId:'cfw-7'};
  for(const {a,b} of child.cp.segments)for(const point of [a,b]){
    point[0]=point[0]*2+1;point[1]=point[1]*2-3;
  }
  const input=structuredClone(child);
  const plan=gardenPlanner({...blank,entries:[fake,child,parent]});
  const {sources,units,cp,plan:garden}=plan({rings:[[2,3,3]],gapX:1,gapY:2});
  assert.deepEqual(sources.map(s=>[s.from,s.count,s.unit.id]),[['单元库',1,'u2'],['单元库',2,'u3']]);
  assert.equal(units[1].source?.parentName,parent.name);
  assert.deepEqual(units[1].cp.segments,input.cp.segments);
  assert.deepEqual(child,input);
  const work={...unit(3,'work'),cp,work:{units,author:'',garden}};
  assert.doesNotThrow(()=>encodeCatalog({...blank,entries:[work]},'work'));
});

test('没有库时按规则补齐单元，不改已有作品来源，也不丢失额外的关联单元',()=>{
  const plan=gardenPlanner(blank);
  const initial=plan({rings:[[2,0],[2,10]],gapX:1,gapY:0});
  assert.deepEqual(initial.sources.map(s=>s.rings),[0,2,10]);
  assert.ok(initial.sources.every(s=>s.from==='内置构造'));
  const extra=unit(3,'extra'),snapshot={author:'',garden:initial.plan,units:[...initial.units,extra]};
  const different=unit(4,initial.units[1].id);
  const reopen=gardenPlanner({...blank,entries:[different,unit(10)]},snapshot);
  const revived=reopen(gardenTarget(initial.plan));
  assert.deepEqual(revived.units,snapshot.units);
  assert.deepEqual(revived.cp,initial.cp);
  assert.ok(revived.sources.every(s=>s.from==='作品快照'));
  const edit=reopen({rings:[[2,4]],gapX:0,gapY:1});
  assert.equal(edit.sources[1].from,'内置构造');
  assert.ok(edit.units.some(u=>u.id===extra.id));
  assert.equal(new Set(edit.units.map(u=>u.id)).size,edit.units.length);
  const entry={...unit(3,'work'),cp:edit.cp,work:{author:'',garden:edit.plan,units:edit.units}};
  const file=encodeCatalog({...blank,entries:[entry]},'work');
  assert.deepEqual(decodeCatalog(file,'work').entries[0].work?.garden,edit.plan);
});

test('双拼记录只匹配有同向、同间距、同折线的已核验连接，不套用其层序',()=>{
  const a=unit(2),b=unit(3),layout=defaultJoinLayout();
  const {cp,changes}=assembleJoin(a.cp,b.cp,layout,'strip');
  const join:HydrangeaJoin={name:'吻合',id:'j',revision:1,updated:a.updated,
    first:{unitId:a.id,revision:1,name:a.name,cp:a.cp},second:{unitId:b.id,revision:1,name:b.name,cp:b.cp},
    rule:'strip',cp,changes,layout,centerDistance:80,notes:'',message:'',status:'verified'};
  const make=(...joins:HydrangeaJoin[])=>gardenPlanner({...blank,entries:[a,b],joins});
  const goal={rings:[[2,3],[3,2]],gapX:2,gapY:2};
  const bad={...join,name:'错误',cp:{...cp,segments:cp.segments.slice(1)}};
  const planner=make(bad,{...join,name:'失败',status:'failed'},join);
  assert.deepEqual(planner(goal).seams.map(s=>s.record),['吻合',undefined,undefined,undefined]);
  for(const gapX of [1,0,2,0,1,2]){
    const again=planner({...goal,gapX});
    assert.equal(again.seams[0].record,gapX===2?'吻合':undefined);
    assert.ok(again.seams.slice(1).every(s=>!s.record));
  }
  assert.deepEqual(make()(goal).cp,planner(goal).cp);
});

test('五个预设都用整张原纸完成层序、双面、花位及尺寸验证',()=>{
  const design=gardenPlanner(blank);
  for(const {name,target} of gardenPresets){
    const {cp,centers,outputWidth,outputHeight,plan,rows,cols,seams}=design(target);
    assert.ok(sameGarden(target,gardenTarget(plan)));
    assert.equal(seams.length,rows*(cols-1)+cols*(rows-1));
    const {result,surface}=flatFoldPublication(computeFlatFold(cp));
    assert.ok(surface?.status==='complete'&&surface.exact&&surface.opposite?.exact,name);
    assert.equal(surface.exactAnalysis.verifiedCells,surface.exactAnalysis.cellCount);
    const check=checkGarden(result,cp,centers,target.gapX,target.gapY);
    assert.ok(check.ok,name+check.message);
    assert.ok(Math.abs(check.width-outputWidth)<1e-6&&Math.abs(check.height-outputHeight)<1e-6);
  }
});

test('扩展画板保留原坐标和留白格，截短不改原对象，拒绝空白、混接和越界',()=>{
  const source={rings:[[2,0],[0,3]],gapX:0,gapY:1},larger=resizeGarden(source,3,3,4);
  assert.deepEqual(larger.rings,[[2,0,4],[0,3,4],[4,4,4]]);
  assert.deepEqual(resizeGarden(larger,2,2,0),source);
  assert.throws(()=>resizeGarden(source,0,2,3));
  const plan=gardenPlanner(blank);
  for(const rings of [[],[[]],[[0]],[[1,2]],[[1,0]],[[2],[2,2]],[[3.5]],[[-1]],[[11]]])
    assert.throws(()=>plan({...source,rings}));
  assert.throws(()=>plan({...source,gapY:3}));
});

test('单条接缝独立展开、改线对照与折后格距和整阵一致，密排不留虚假的外框',()=>{
  const planner=gardenPlanner(blank);
  for(const [a,b] of [[1,1],[2,3],[3,0],[0,0]])for(const gap of [0,1,2]){
    const chosen=a||b?[[a,b],[b,a]]:[[0,0],[0,2]];
    const design=planner({rings:chosen,gapX:gap,gapY:gap});
    for(const seam of design.seams.slice(0,2)){
      const {first,second,layout,custom,rule}=gardenPair(design,seam);
      const {before,cp,changes}=assembleJoin(first.cp,second.cp,layout,rule,custom);
      assert.equal(layout.direction,seam.vertical?'below':'right');
      assert.deepEqual(before.paper,cp.paper);
      assert.equal(cp.paper[seam.vertical?'height':'width'],280+gap*20);
      if(a||b){
        const only=planner({rings:seam.vertical?[[a],[b]]:[[a,b]],gapX:gap,gapY:gap});
        assert.deepEqual(joinChanges(cp,only.cp),[]);
      }
      if(a===2&&gap===2)assert.equal(rule,'strip');
      if(gap!==2)assert.ok(layout.frame);
      if(gap===2)assert.ok(changes.length);
      const {result,surface}=flatFoldPublication(computeFlatFold(cp));
      assert.equal(result.layers.status,'solved');
      assert.equal(surface?.status,'complete');
      const distance=joinCenterDistance(result,cp,layout);
      assert.ok(distance&&Math.abs(distance-(40+20*gap))<1e-6);
    }
  }
});
