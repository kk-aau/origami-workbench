import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkedJunctions,EditedJunctionCheck,graphJunctions} from '../../src/core/editedJunctions';
import type {Doc,Point,Segment} from '../../src/core/types';
const cp=(...segments:Segment[]):Doc=>({name:'局部检查',paper:{width:100,height:100},segments});
const line=(id:string,a:Point,b:Point,assignment:Segment['assignment']='M',angle:number|null=null):Segment=>({id,a,b,assignment,angle});
const at=(doc:Doc,p:Point,spatial=false)=>checkedJunctions(doc,spatial).find(w=>Math.hypot(w.point[0]-p[0],w.point[1]-p[1])<1e-6);
const bar=line('bar',[0,2],[8,2]),stem=line('stem',[4,2],[4,7]);
test('两端分别检查，辅助线不能连接悬空端，纸边允许结束',()=>{
  const lone=line('l',[0,0],[3,0]);
  assert.equal(checkedJunctions(cp(lone)).length,2);
  const doc=cp(lone,line('edge',[0,-2],[0,3],'B'),line('aux',[3,-1],[3,5],'A'));
  assert.deepEqual(checkedJunctions(doc),[{kind:'loose',point:[3,0]}]);
});
test('T 型包含已自动切开的横线，十字交点不会误报 T',()=>{
  assert.equal(at(cp(bar,stem),[4,2])?.kind,'t');
  assert.equal(at(cp({...bar,b:[4,2]},line('rest',[4,2],[8,2]),stem),[4,2])?.kind,'t');
  assert.equal(at(cp(bar,{...stem,a:[4,-4]}),[4,2]),undefined);
});
test('检查交替扇区角，空间结构仅豁免角度检查',()=>{
  const skew=line('skew',[2,0],[6,4],'V');
  const doc=cp(bar,skew,stem);
  const cross=cp(bar,skew);
  const issue=at(cross,[4,2]);
  assert.equal(issue?.kind,'angle');
  assert.ok(Math.abs((issue?.degrees??0)-180)>1);
  assert.equal(at(cross,[4,2],true),undefined);
  assert.equal(at(cross,[2,0],true)?.kind,'loose');
  assert.equal(at(cp(bar,{...skew,angle:90}),[4,2]),undefined);
  assert.ok(checkedJunctions(doc).length);
  assert.equal(at(cp(bar,stem),[4,2],true)?.kind,'t');
});
test('局部新增、移动、删除、撤销都和首次检查一致，远处结果保留',()=>{
  const remote=line('far',[21,22],[25,27]),base=cp(remote,bar);
  const checker=new EditedJunctionCheck();
  const far=at(base,remote.a);
  let prior=base;
  for(const s of [[remote,bar,stem],[remote,bar,{...stem,a:[2,0] as Point}], [remote,bar], [remote,bar,stem]]){
    const next=cp(...s),actual=checkedJunctions(next,false,prior,checker);
    assert.strictEqual(actual.find(w=>w.point[0]===21),far);
    const ordered=(values:typeof actual)=>values.map(v=>JSON.stringify(v)).sort();
    assert.deepEqual(ordered(actual),ordered(checkedJunctions(cp(...s))));
    prior=next;
  }
});
test('材料图上坐标相同的切口两岸保持独立',()=>{
  const issues=graphJunctions({vertices_coords:[[0,0],[1,0],[0,0],[0,1]],edges_vertices:[[0,1],[2,3]],edges_assignment:['M','V'],edges_foldAngle:[-180,180]});
  assert.equal(issues.filter(w=>w.point[0]===0&&w.point[1]===0&&w.kind==='loose').length,2);
});

test('奇数条非 T 形折线也无法围成交替的两组角',()=>{
  const center:Point=[5,5];
  const doc=cp(line('a',center,[9,5]),line('b',center,[3,9]),line('c',center,[3,1]));
  assert.equal(at(doc,center)?.rayCount,3);
  assert.equal(at(doc,center,true),undefined);
});

test('盒角的自适应折痕和部分折角只豁免相关顶点的平折夹角检查',()=>{
  const center:Point=[100,100],ends:Point[]=[[0,200],[100,200],[200,200],[200,0],[0,0]];
  const box=ends.map((p,i)=>line('box'+i,center,p,i===1?'V':'M',i===0?-180:i===1?180:null));
  const horizontal=line('水平已有痕',[0,100],[200,100],'F',0);
  const remote:Point=[230,100],flatEnds:Point[]=[[238,100],[222,108],[222,92]];
  const flat=flatEnds.map((p,i)=>line('flat'+i,remote,p,'M',-180));
  for(const angle of [null,-90]){
    const hinges=box.map((s,i)=>i>=2?{...s,angle}:s);
    const doc=cp(...hinges,horizontal,...flat);
    assert.equal(at(doc,center),undefined);
    assert.equal(at(doc,remote)?.rayCount,3);
    const graph:Parameters<typeof graphJunctions>[0]={
      vertices_coords:[center,...ends,remote,...flatEnds],
      edges_vertices:[[0,1],[0,2],[0,3],[0,4],[0,5],[6,7],[6,8],[6,9]],
      edges_assignment:[...hinges,...flat].map(s=>s.assignment),edges_foldAngle:[...hinges,...flat].map(s=>s.angle),
    };
    const angles=graphJunctions(graph).filter(w=>w.kind==='angle');
    assert.deepEqual(angles.map(w=>w.point),[remote]);
  }
  const fullyFlat=cp(...box.map(s=>({...s,angle:s.assignment==='M'?-180:180})),horizontal);
  assert.equal(at(fullyFlat,center)?.rayCount,5);
});

test('增删远处唯一驱动后重新判定自适应顶点，未赋型线仍可做平折检查',()=>{
  const center:Point=[5,5],tips:Point[]=[[9,5],[3,9],[3,1]];
  const allUnknown=cp(...tips.map((p,i)=>line('u'+i,center,p)));
  assert.equal(at(allUnknown,center)?.rayCount,3);
  const driver=line('driver',[31,32],[37,42],'V',120);
  const driven=cp(...allUnknown.segments,driver),checker=new EditedJunctionCheck();
  assert.equal(checkedJunctions(driven,false,allUnknown,checker).find(w=>w.kind==='angle'),undefined);
  const again=cp(...allUnknown.segments);
  assert.equal(checkedJunctions(again,false,driven,checker).find(w=>w.kind==='angle')?.rayCount,3);
  assert.equal(at(cp(...allUnknown.segments.map(s=>({...s,assignment:'U' as const})),driver),center)?.rayCount,3);
});
