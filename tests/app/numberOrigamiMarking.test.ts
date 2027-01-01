import assert from 'node:assert/strict';
import {test} from 'node:test';
import type {Assignment,Point} from '../../src/core/types';
import {generateAngleNumber,generateNumberBase,generateNumberOrigami,type NumberOrigamiModel} from '../../src/app/numberOrigami';
import {allNumberPointsIntegral,numberMarkingGuide,numberSubdivisionGuides,type NumberMark} from '../../src/app/numberOrigamiMarking';
import {numberFoldGuide,numberFoldPositions,numberTurnPins} from '../../src/app/numberOrigamiDisplay';
import {radicalValue,type TurnCoord} from '../../src/app/numberObliqueRadical';

function fixture(edges:[Assignment,Point,Point][],turns:[TurnCoord,TurnCoord][]=[]):NumberOrigamiModel{
  const scale=([x,y]:Point):Point=>[x*10,y*10];
  const points=turns.map(([x,y])=>[radicalValue(x),radicalValue(y),1,2]);
  const metadata={numberOrigami:{version:3,points,turns:turns.map(([x,y],i)=>[i,[x,y,[2,0],[4,0]]])}};
  return {
    text:'0000',rows:[],divisions:24,maxDepth:1,over20:0,visibleFaces:1,
    surface:{width:1,height:1,triangles:[],seams:[]},
    doc:{name:'定位',paper:{width:240,height:240},metadata,
      segments:edges.map(([assignment,a,b],i)=>({id:String(i),a:scale(a),b:scale(b),assignment,angle:null}))},
  };
}

function verify(model:NumberOrigamiModel){
  const before=structuredClone(model.doc);
  const result=numberMarkingGuide(model),{points}=result;
  assert.deepEqual(model.doc,before);
  const side=model.divisions;
  const expected=new Set<string>(),unit=model.doc.paper.width/side;
  for(const {a,b,assignment} of model.doc.segments){
    if(assignment==='A')continue;
    for(const [x,y] of [a,b]){
      if(x%unit!==0||y%unit!==0)expected.add([x/unit,y/unit].join());
    }
  }
  const step=model.doc.paper.width/(model.markingDivisions??side);
  const eligible=model.doc.segments.every(s=>s.assignment==='A'||[...s.a,...s.b].every(v=>v%step===0));
  assert.equal(allNumberPointsIntegral(model),eligible);
  assert.equal(result.integer,!expected.size);
  assert.deepEqual(new Set(points.map(m=>m.point.join())),expected);
  assert.equal(points.length,expected.size);
  assert.equal(new Set(points.map(m=>m.id)).size,points.length);
  for(const m of points){
    assert.ok((m.guides.length||m.straight)&&m.how&&m.formula);
    for(const [x,y,u,v] of m.guides){
      assert.ok([x,y,u,v].every(t=>t>=0&&t<=side));
      assert.ok(x!==u||y!==v);
    }
    if(m.kind==='bisector')verifyBisector(m);
  }
  return result;
}

function verifyBisector({guides,point}:NumberMark){
  const [axis,diagonal,ray,[x,y,u,v]]=guides;
  const direction=([a,b,c,d]:number[])=>Math.atan2(d-b,c-a);
  for(const side of [axis,diagonal]){
    assert.deepEqual(side.slice(0,2),ray.slice(0,2));
    const delta=Math.acos(Math.cos(direction(side)-direction(ray)));
    assert.ok(Math.abs(delta-Math.PI/8)<1e-10);
  }
  assert.deepEqual(ray.slice(2),point);
  const [a,b]=point;
  assert.ok(Math.abs((a-x)*(v-y)-(b-y)*(u-x))<1e-10);
  assert.ok((a-x)*(a-u)<=0&&(b-y)*(b-v)<=0);
}

test('全格点按纸边及所有折痕端点判定，忽略辅助线、折后坐标和斜率',()=>{
  const model=fixture([['M',[0,0],[2,1]],['B',[0,0],[0,24]],['A',[2.1,3.7],[1.5,1.5]]]);
  assert.equal(verify(model).integer,true);
  for(const assignment of ['B','M','V','U','F'] as const){
    const model=fixture([[assignment,[0,0],[0,2.5]]]);
    const {points:[m]}=verify(model);
    assert.equal(m.kind,'half');
    assert.match(m.how,/\(0,2\).*\(0,3\).*中点/);
    assert.deepEqual(m.guides[0],[0,2,0,3]);
  }
});

test('纸边中点、格心和其他分数点去重。特殊点排在前面，超过 Z 仍有独立编号',()=>{
  const model=fixture([
    ['B',[0,0],[.5,0]],['M',[.5,0],[.5,.5]],['V',[.5,.5],[3.25,4.3]],
    ...Array.from({length:26},(_,i):[Assignment,Point,Point]=>['M',[1,1],[i%20+.5,1.5+Math.floor(i/20)]]),
  ]);
  const {points}=verify(model);
  assert.equal(points.length,29);
  assert.equal(points[0].formula,'(3.25,4.3)');
  assert.match(points[0].how,/1\/4.*3\/10/);
  assert.deepEqual(points.slice(0,3).map(m=>m.kind),['other','half','center']);
  assert.deepEqual(points[2].guides,[[0,0,1,1],[1,0,0,1]]);
  assert.deepEqual(points.slice(25).map(m=>m.id),['Z','AA','AB','AC']);
  model.doc.segments.reverse();
  assert.deepEqual(numberMarkingGuide(model).points,points);
});

test('同一纸边格点可向两个方向取角平分线，分别交方格对角线和竖线',()=>{
  const a:Point=[radicalValue([10,-1]),radicalValue([2,-1])],b:Point=[4,radicalValue([2,2])];
  const model=fixture([['M',[5,0],a],['V',[5,0],b],['V',a,b],['M',a,[3.5,.5]]],
    [[[10,-1],[2,-1]],[[8,0],[2,2]],[[2,1],[3,2]]]);
  const {points}=verify(model);
  assert.deepEqual(points.map(m=>m.formula),['(5−√2/2,1−√2/2)','(4,1+√2)','(3.5,0.5)']);
  assert.match(points[0].how,/\(5,0\).*向左.*左下.*对角线/);
  assert.match(points[1].how,/\(5,0\).*向下.*左下.*x=4/);
  assert.deepEqual(points[0].guides[3],[4,0,5,1]);
  assert.deepEqual(points[1].guides[3],[4,2,4,3]);
});

test('翻转、换轴及不同对角线长度下，角平分线优先从相邻的真实折痕端点出发',()=>{
  const samples:[TurnCoord,TurnCoord,Point][]=[
    [[10,-1],[2,-1],[5,0]],[[0,0],[10,2],[1,6]],[[0,0],[20,4],[2,12]],
  ];
  for(const [x,y,anchor] of samples)for(const flipX of [false,true])for(const flipY of [false,true]){
    const mirror=([c,d]:TurnCoord,flip:boolean):TurnCoord=>flip?[48-c,-d]:[c,d];
    for(const swap of [false,true]){
      const coords:[TurnCoord,TurnCoord]=[mirror(x,flipX),mirror(y,flipY)];
      const origin:Point=[flipX?24-anchor[0]:anchor[0],flipY?24-anchor[1]:anchor[1]];
      if(swap){coords.reverse();origin.reverse();}
      const target:Point=[radicalValue(coords[0]),radicalValue(coords[1])];
      const {points:[mark]}=verify(fixture([['M',origin,target]],[coords]));
      assert.equal(mark.kind,'bisector');
      assert.deepEqual(mark.guides[2].slice(0,2),origin);
      assert.match(mark.formula,/√2/);
    }
  }
});

test('纸角外的起点用对角线长回量，孤立点无需其他折点或近似小数',()=>{
  const p:Point=[radicalValue([-8,6]),24];
  const {points:[m]}=verify(fixture([['B',[0,24],p]],[[[-8,6],[48,0]]]));
  assert.equal(m.kind,'other');
  assert.match(m.how,/\(0,24\).*向右.*3×3.*对角线.*向左.*4 格/);
  assert.ok(m.formula.includes('3√2'));
  assert.ok(!m.how.includes('≈'));
});

test('根式横纵分量不同，分别量取半格与整格对角线长再作垂线',()=>{
  const point:Point=[radicalValue([8,-1]),radicalValue([9,2])];
  const {points:[mark]}=verify(fixture([['M',[0,0],point]],[[[8,-1],[9,2]]]));
  assert.equal(mark.formula,'(4−√2/2,4.5+√2)');
  assert.match(mark.how,/向左.*0\.5×0\.5.*向下.*1×1.*交点/);
  assert.deepEqual(mark.guides[2],[point[0],0,...point]);
  assert.deepEqual(mark.guides[5],[0,point[1],...point]);
});

test('局部对半仅改变可取点的间距，坐标提示沿用原等分，不把近似点当整点',()=>{
  const model=fixture([['B',[0,0],[.5,0]],['V',[.5,0],[3.5,1.5]],['M',[1,3],[1.5,1]]]);
  model.oblique={count:2,regions:[]};
  const original=structuredClone(model);
  assert.equal(verify(model).points.length,3);
  assert.equal(numberFoldPositions(model).half,3);
  model.markingDivisions=48;
  const {integer,points,summary}=verify(model);
  assert.equal(allNumberPointsIntegral(model),true);
  assert.equal(integer,false);
  assert.equal(points.length,3);
  assert.equal(summary,'局部对半 · 半格 2 · 格心 1');
  assert.match(points[2].how,/中线/);
  assert.deepEqual(points[2].guides,[[3,1.5,4,1.5],[3.5,1,3.5,2]]);
  const display=numberFoldPositions(model);
  assert.equal(display.half,3);
  assert.equal(display.whole,1);
  assert.match(display.lines[0].hint,/\(0.5,0\) → \(3.5,1.5\)/);
  assert.equal(numberFoldGuide(model)?.detail,'端点含半格点');
  delete model.markingDivisions;
  assert.deepEqual(model,original);
  model.markingDivisions=48;
  model.doc.segments[0].b=[5+1e-12,0];
  assert.equal(allNumberPointsIntegral(model),false);
});

test('局部对半不能把根式点当作整格，坐标与引导始终使用原网格',()=>{
  const p:Point=[0,radicalValue([46,-2])];
  const model=fixture([['M',[1,24],p],['V',[1,1],[1.5,1.5]]],[[[0,0],[46,-2]]]);
  const original=structuredClone(model.doc);
  assert.equal(verify(model).points.length,2);
  model.markingDivisions=48;
  const {integer,points}=verify(model);
  assert.equal(integer,false);
  assert.equal(allNumberPointsIntegral(model),false);
  assert.equal(points.length,2);
  assert.equal(points[0].formula,'(0,23−√2)');
  assert.match(points[0].how,/\(1,24\).*左纸边/);
  assert.deepEqual(numberTurnPins(model),[{x:'0',y:'23−√2',at:[0,p[1],1,2]}]);
  assert.deepEqual(numberSubdivisionGuides(model),[[1,1.5,2,1.5],[1.5,1,1.5,2]]);
  assert.deepEqual(model.doc,original);
});

test('半格横竖线只画在所需单元，纸边朝内，中心和相邻中点共用一段',()=>{
  const model=fixture([
    ['M',[0,0],[.5,.5]],['M',[.5,.5],[1,0]],['V',[.5,0],[.5,.5]],
    ['M',[0,.5],[1,.5]],['M',[23.5,24],[24,23.5]],
    ['M',[4.5,3],[4.5,4]],['A',[1.5,2],[5.5,2]],['V',[7,3],[9,5]],
  ]);
  model.markingDivisions=48;
  const lines=numberSubdivisionGuides(model);
  assert.deepEqual(lines,[
    [0,.5,1,.5],[.5,0,.5,1],[4.5,3,4.5,4],[23,23.5,24,23.5],[23.5,23,23.5,24],
  ]);
  const {points,subdividedCells,cells}=verify(model);
  assert.equal(subdividedCells,3);
  assert.deepEqual(cells.map(c=>[c.x,c.y,c.horizontal,c.vertical]),[
    [0,0,true,true],[4,3,false,true],[23,23,true,true],
  ]);
  assert.ok(cells.every(c=>c.ids.length));
  assert.ok(points.every(p=>cells.some(c=>c.ids.includes(p.id))));
  for(const p of points)assert.ok(p.guides.some(l=>lines.some(g=>g.join()===l.join())));
  model.doc.segments.reverse();
  assert.deepEqual(numberSubdivisionGuides(model),lines);
});

test('同折角的直线分段无需再对半，山谷切换、折角改变和分叉仍须定位',()=>{
  const model=fixture([
    ['M',[2,2],[2.5,2.5]],['M',[2.5,2.5],[3,3]],
    ['B',[0,3],[0,3.5]],['B',[0,3.5],[0,4]],
  ]);
  model.markingDivisions=48;
  assert.deepEqual(numberSubdivisionGuides(model),[]);
  const result=verify(model);
  assert.ok(result.points.every(m=>m.straight&&!m.guides.length));
  assert.match(result.summary,/直线中途 2 个免取/);
  assert.match(result.summary,/无需对半/);
  assert.equal(result.subdividedCells,0);
  model.doc.segments[1].assignment='V';
  assert.equal(numberSubdivisionGuides(model).length,2);
  assert.equal(verify(model).points.at(-1)?.straight,true);
  model.doc.segments[1].assignment='M';
  model.doc.segments[1].angle=-90;
  assert.equal(numberSubdivisionGuides(model).length,2);
  model.doc.segments.push({id:'junction',a:[0,35],b:[10,30],assignment:'V',angle:180});
  assert.equal(numberSubdivisionGuides(model).length,3);
});

test('实际内方形、纸边和相邻纸角均给出可复算的角平分线，折后根式不计入',()=>{
  const inner=verify(generateNumberOrigami('0284',undefined,undefined,27)).points;
  assert.equal(inner.filter(m=>m.kind==='bisector').length,4);
  for(const m of inner.slice(0,4))assert.match(m.how,/对角线/);
  const edge=verify(generateNumberBase('0287',24)).points[0];
  assert.equal(edge.formula,'(0,23−√2)');
  assert.match(edge.how,/\(1,24\).*左纸边/);
  for(const [text,side] of [['0224',22],['0652',24]] as const){
    const {points:[a,b]}=verify(generateAngleNumber(text,side));
    assert.equal(a.id,'A');
    assert.equal(b.id,'B');
    assert.match(b.how,/从 A .*交下纸边/);
    assert.deepEqual(b.guides[2].slice(0,2),a.point);
  }
});
