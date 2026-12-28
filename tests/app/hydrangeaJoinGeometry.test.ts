import test from 'node:test';
import assert from 'node:assert/strict';
import {assembleJoin,joinCenterDistance,joinChanges,validateJoinFrame} from '../../src/app/hydrangeaJoinGeometry';
import {defaultJoinLayout} from '../../src/app/hydrangeaJoinTypes';
import {computeFlatFold} from '../../src/core/flatFold';
import {defaultAngle,type Assignment,type Doc,type Point} from '../../src/core/types';

type Stroke=[Point,Point,Assignment];
function doc(strokes:Stroke[]):Doc {
  return {name:'样例',paper:{width:500,height:400},segments:strokes.map(([a,b,assignment],i)=>({
    id:'s'+i,a,b,assignment,angle:defaultAngle(assignment)
  }))};
}
function sheet(strokes:Stroke[]=[],width=160,height=160):Doc {
  return doc([[[0,0],[width/2,0],'B'],[[width,0],[width/2,0],'B'],[[0,0],[0,height],'B'],
    [[width,height],[width,0],'B'],[[width,height],[0,height],'B'],...strokes]);
}

test('按分段纸边归一化，先顺时针旋转再翻山谷，原图和合并前后互相独立',()=>{
  const unit=sheet([[[0,10],[80,10],'M'],[[-900,700],[900,-700],'A']],80,80);
  unit.segments[5].angle=-75;
  for(const s of unit.segments)for(const p of [s.a,s.b]){p[0]-=70;p[1]+=25;}
  const source=structuredClone(unit),layout=defaultJoinLayout();
  layout.second={turn:1,flip:true};
  const {before,cp,changes}=assembleJoin(unit,unit,layout,'direct');
  assert.deepEqual(cp.paper,{width:320,height:160});
  assert.deepEqual(changes,[{a:[160,0],b:[160,160],before:'B',after:null}]);
  assert.deepEqual(cp.segments.filter(s=>s.assignment!=='B').map(s=>[s.a,s.b,s.assignment,s.angle]),[
    [[0,20],[160,20],'M',-75],[[300,0],[300,160],'V',75]
  ]);
  assert.equal(new Set(cp.segments.map(s=>s.id)).size,cp.segments.length);
  assert.equal(before.segments.filter(s=>s.a[0]===160&&s.b[0]===160).length,1);
  cp.segments[0].a[0]=77;
  assert.equal(before.segments[0].a[0],0);
  assert.deepEqual(unit,source);
});

test('纵向拼接删除两份分段共边，只将原先的一条边替换成山谷山三段',()=>{
  const layout=defaultJoinLayout();
  layout.direction='below';
  const {cp,changes}=assembleJoin(sheet(),sheet(),layout,'hinge');
  assert.deepEqual(cp.paper,{width:160,height:320});
  assert.deepEqual(changes,[
    {a:[0,160],b:[20,160],before:'B',after:'M'},
    {a:[20,160],b:[140,160],before:'B',after:'V'},
    {a:[140,160],b:[160,160],before:'B',after:'M'}
  ]);
  assert.deepEqual(cp.segments.slice(-3).map(s=>s.angle),[-180,180,-180]);
});

// Only the local entrance rays are needed to exercise the two CFW 7 sections.
function section(second:boolean,deep:boolean){
  const x=second?20:140,dx=second?10:-10;
  const strokes:Stroke[]=[[[x,40],[x-2*dx,20],'M']];
  for(const y of [40,50,60,70,90,100,110,120]){
    if(y===50||y===70||y===90||y===110){
      strokes.push([[x+dx,y],[x-dx,y],y===50||y===110?'V':'M']);
    }else if(!deep&&(y===40||y===120))strokes.push([[x, y],[x+dx,y],'V']);
    else{
      const assignments=!deep?'MVM':y===60?'MMV':y===100?'VMM':'VMV';
      for(let i=0;i<3;i++)strokes.push([[x,y],[x+dx,y+10*(i-1)],assignments[i] as Assignment]);
    }
  }
  return sheet(strokes);
}

test('二圈及三圈的截面可以相接，保留带外折线，八条贯通线与布局一起旋转',()=>{
  const first=section(false,false),second=section(true,true);
  for(const below of [false,true]){
    const layout=defaultJoinLayout();
    if(below){layout.direction='below';layout.first.turn=layout.second.turn=1;}
    const {cp,changes}=assembleJoin(first,second,layout,'strip');
    const point=(x:number,y:number)=>below?[y,x]:[x,y];
    const expected=[40,50,60,70,90,100,110,120].map((y,i)=>[point(140,y),point(180,y),'VVMMMMVV'[i]]);
    assert.deepEqual(cp.segments.slice(-8).map(s=>[s.a,s.b,s.assignment]),expected);
    assert.equal(changes.filter(c=>c.before==='B'&&c.after===null).length,1);
    assert.equal(changes.filter(c=>c.before==='M'&&c.after===null).length,2);
    assert.equal(changes.filter(c=>c.before===null).length,8);
    const axis=below?1:0;
    assert.ok(cp.segments.slice(0,-8).every(s=>s.assignment==='B'||Math.max(s.a[axis],s.b[axis])<=140||
      Math.min(s.a[axis],s.b[axis])>=180));
  }
});

test('截面位置、入线角度和山谷都要吻合，不能只计端口数',()=>{
  const first=section(false,false),second=section(true,true),layout=defaultJoinLayout();
  const join=()=>assembleJoin(first,second,layout,'strip');
  layout.second.flip=true;
  assert.throws(join,/第二个单元.*40.*端口/);
  layout.second.flip=false;
  second.segments[6].b[1]++;
  assert.throws(join,/第二个单元.*40.*角度/);
  second.segments[6].b[1]--;
  first.segments[6].a[1]=41;
  assert.throws(join,/第一个单元.*41.*端口/);
});

test('任意斜率折线按实际重合区间比较，反向、重分段与穿越都不增加改动',()=>{
  const before=doc([[[12,8],[0,0],'M'],[[4,8],[4,0],'V']]);
  const after=doc([[[0,0],[3,2],'M'],[[6,4],[3,2],'V'],[[6,4],[9,6],'V'],[[4,0],[4,8],'V'],
    [[15,10],[12,8],'M'],[[3,2],[18,12],'A']]);
  assert.deepEqual(joinChanges(before,after),[
    {a:[3,2],b:[9,6],before:'M',after:'V'},
    {a:[9,6],b:[12,8],before:'M',after:null},
    {a:[12,8],b:[15,10],before:null,after:'M'}
  ]);
  assert.deepEqual(joinChanges(doc([[[2,8],[0,0],'M']]),doc([[[0,0],[1,4],'M'],[[2,8],[1,4],'M']])),[]);
  assert.throws(()=>joinChanges(before,doc([[[0,0],[2,4],'M'],[[1,2],[3,6],'V']])),/重合/);
});

test('按自定义的真实矩形边界归一化，不重复旋转，二次读取结果不变',()=>{
  const custom=sheet([[[100,0],[100,100],'V']],200,100);
  for(const s of custom.segments)for(const p of [s.a,s.b]){p[0]-=20;p[1]+=11;}
  const layout=defaultJoinLayout();
  layout.first.turn=1;
  const join=(cp?:Doc)=>assembleJoin(sheet(),sheet(),layout,'custom',cp);
  const result=join(custom);
  assert.deepEqual(result.changes,[{a:[160,0],b:[160,160],before:'B',after:'V'}]);
  assert.deepEqual(join(result.cp),result);
  assert.throws(()=>join(),/自定义/);
  assert.throws(()=>join(sheet([],100,200)),/横向/);
  layout.direction='below';
  assert.deepEqual(join(sheet([],100,200)).cp.paper,{width:160,height:320});
});

test('拒绝内部纸边、纸边缺口、纸外山谷线和独立材料拓扑',()=>{
  const join=(unit:Doc)=>assembleJoin(unit,sheet(),defaultJoinLayout(),'direct');
  const gap=sheet();
  gap.segments[0].b[0]--;
  assert.throws(()=>join(gap),/缺口/);
  assert.throws(()=>join(sheet([[[80,0],[80,160],'B']])),/内部/);
  assert.throws(()=>join(sheet([[[0,0],[170,160],'V']])),/超出/);
  assert.throws(()=>join({...sheet(),metadata:{materialTopology:null}}),/材料拓扑/);
  assert.throws(()=>join(sheet([[[0,0],[80,160],'U']])),/未指派/);
});

test('用真实材料纸面映射两个中心，支持中心落在折线上，拒绝错位的面索引和手动变形',()=>{
  const layout=defaultJoinLayout();
  for(const [line,expected] of [
    [[[100,0],[100,160],'V'],120],[[[160,0],[160,160],'M'],0],[[[0,80],[320,80],'V'],160]
  ] as [Stroke,number][]){
    const {cp}=assembleJoin(sheet(),sheet(),layout,'custom',sheet([line],320,160));
    const result=computeFlatFold(cp);
    assert.equal(result.geometry.status,'ready');
    assert.equal(joinCenterDistance(result,cp,layout),expected);
    result.geometry.modified=true;
    assert.equal(joinCenterDistance(result,cp,layout),undefined);
    result.geometry.modified=false;
    result.geometry.faces.reverse();
    assert.equal(joinCenterDistance(result,cp,layout),undefined);
  }
});

test('自由定位按实际纸边缩放两种尺寸，错位搭接的同色折线只保留一次，折后按两个局部中心量距',()=>{
  const first=sheet([[[7,0],[7,12],'V']],12,12);
  const second=sheet([[[0,6],[16,6],'M']],16,16);
  const layout=defaultJoinLayout();
  layout.first.turn=1;
  layout.second.flip=true;
  layout.frame={width:16,height:12,first:[0,0,12],second:[8,4,8]};
  const {before,cp,changes}=assembleJoin(first,second,layout,'direct');
  assert.deepEqual(cp.paper,{width:16,height:12});
  assert.deepEqual(changes,[]);
  assert.deepEqual(joinChanges(before,cp),[]);
  assert.deepEqual(joinChanges(cp,sheet([[[0,7],[16,7],'V']],16,12)),[]);
  const length=(ink:Assignment)=>cp.segments.filter(s=>s.assignment===ink).reduce((n,s)=>n+
    Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1]),0);
  assert.equal(length('B'),56);
  assert.equal(length('V'),16);
  const result=computeFlatFold(cp);
  assert.equal(result.layers.status,'solved');
  assert.ok(Math.abs(joinCenterDistance(result,cp,layout)!-6)<1e-10);
});

test('自由搭接将缩放后整数格点的浮点尾差与真实近邻分开处理，不动源图',()=>{
  const source=sheet([[[50,0],[50,162.5000000000001],'M'],
    [[75.000000625,0],[75.000000625,162.5000000000001],'V']],162.5000000000001,162.5000000000001);
  const old=structuredClone(source);
  const layout=defaultJoinLayout();
  layout.frame={width:48,height:26,first:[0,0,26],second:[22,0,26]};
  const result=assembleJoin(source,source,layout,'direct').cp;
  const left=result.segments.find(s=>s.assignment==='M'&&s.a[0]<22)!;
  assert.equal(left.a[0],8);
  assert.equal(left.b[0],8);
  assert.ok(result.segments.some(s=>s.assignment==='V'&&s.a[0]>12+1e-8&&s.a[0]<12+1e-6));
  assert.deepEqual(source,old);
});

test('搭接山谷冲突拒绝直接合并，自定义可保留双方改线及完整的矩形母纸',()=>{
  const first=sheet([[[0,4],[8,4],'M']],8,8);
  const second=sheet([[[0,4],[2,4],'V'],[[2,4],[8,4],'V']],8,8);
  const layout=defaultJoinLayout();
  layout.frame={width:12,height:8,first:[0,0,8],second:[4,0,8]};
  assert.throws(()=>assembleJoin(first,second,layout,'direct'),/两个单元.*山谷冲突/);
  const custom=sheet([[[0,8],[8,8],'M'],[[16,8],[24,8],'V']],24,16);
  const result=assembleJoin(first,second,layout,'custom',custom);
  assert.deepEqual(result.cp.paper,{width:12,height:8});
  assert.deepEqual(result.changes,[
    {a:[4,4],b:[8,4],before:'M',after:null},
    {a:[4,4],b:[8,4],before:'V',after:null}
  ]);
  assert.deepEqual(assembleJoin(first,second,layout,'custom',result.cp),result);
  const resolved=sheet([[[0,4],[8,4],'M'],[[8,4],[12,4],'V']],12,8);
  assert.deepEqual(assembleJoin(first,second,layout,'custom',resolved).changes,
    [{a:[4,4],b:[8,4],before:'V',after:'M'}]);
  assert.throws(()=>assembleJoin(first,second,layout,'custom',sheet()),/12:8.*纸边/);
});

test('自由定位只采用完整有限的纸内方框，不能套用固定共边规则',()=>{
  const layout=defaultJoinLayout();
  const frame=layout.frame={width:0.3,height:0.2,first:[0.1,0,0.2],second:[0,0,0.2]};
  assert.doesNotThrow(()=>validateJoinFrame(frame));
  assert.throws(()=>validateJoinFrame({...frame,width:Infinity}),/母纸/);
  assert.throws(()=>validateJoinFrame({...frame,first:[NaN,0,0.2]}),/第一个单元/);
  assert.throws(()=>validateJoinFrame({...frame,second:[0,0,0]}),/第二个单元/);
  assert.throws(()=>validateJoinFrame({...frame,second:[0,-1,0.1]}),/母纸/);
  assert.throws(()=>validateJoinFrame({...frame,second:[0.11,0,0.2]}),/母纸/);
  for(const rule of ['strip','hinge'] as const)assert.throws(()=>assembleJoin(sheet(),sheet(),layout,rule),/自由定位/);
});
