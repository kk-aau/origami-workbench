import assert from 'node:assert/strict';
import {test} from 'node:test';
import {applyDiagramFoldSegments} from '../../src/app/diagramFoldLink';
import {buildDiagramSinkSegments} from '../../src/app/diagramSinkFold';
import {blankDoc} from '../../src/app/state';
import {pointOnSegment} from '../../src/core/geometry';
import type {Point, Segment} from '../../src/core/types';

function segment(id: string, a: Point, b: Point, assignment: Segment['assignment'], angle: number | null): Segment {
  return {id, a, b, assignment, angle};
}
function rim(points: Point[], prefix = 'rim'): Segment[] {
  return points.map((a, i) => segment(`${prefix}-${i}`, a, points[(i + 1) % points.length], 'V', 80));
}
const square: Point[] = [[20, 20], [80, 20], [80, 80], [20, 80]];
const at = (segments: Segment[], p: Point) => segments.filter(s => pointOnSegment(p, s))
  .map(({assignment, angle}) => [assignment, angle]);

test('闭合沉折外圈每穿过一条选线切换一次，保护材料区间并保留折角',()=>{
  const doc=blankDoc('闭合沉折',100,100);
  const seams=[segment('first',[35,0],[35,100],'M',-35),segment('second',[65,0],[65,100],'V',65)];
  doc.segments.push(...seams,segment('inside',[0,45],[100,45],'M',-42),segment('partial',[0,60],[100,60],'V',28));
  const selected=[...seams,{a:[40,60] as Point,b:[60,60] as Point}];
  const strokes=rim(square);
  for(const ink of [strokes,[...strokes].reverse().map(s=>({...s,a:s.b,b:s.a}))]){
    const output=applyDiagramFoldSegments(doc,buildDiagramSinkSegments(doc,ink,undefined,selected));
    for(const y of [20,80]){
      assert.deepEqual(at(output.segments,[30,y]),[['V',80]]);
      assert.deepEqual(at(output.segments,[50,y]),[['M',-80]]);
      assert.deepEqual(at(output.segments,[70,y]),[['V',80]]);
    }
    assert.deepEqual(at(output.segments,[35,42]),[['M',-35]]);
    assert.deepEqual(at(output.segments,[65,42]),[['V',65]]);
    assert.deepEqual(at(output.segments,[45,45]),[['V',42]]);
    assert.deepEqual(at(output.segments,[50,60]),[['V',28]]);
    assert.deepEqual(at(output.segments,[30,60]),[['M',-28]]);
    assert.deepEqual(at(output.segments,[70,60]),[['M',-28]]);
  }
});

test('闭合线的分段共点只算一次，同侧相切和描在边上的区间保留原赋型',()=>{
  const doc=blankDoc('共点闭合沉折',100,100);
  const seams=[segment('out',[50,0],[50,20],'M',-70),segment('in',[50,20],[50,90],'M',-70),
    segment('tangent-a',[58,5],[63,20],'F',0),segment('tangent-b',[63,20],[69,10],'V',40),
    segment('on',[65,80],[72,80],'M',-12)];
  doc.segments.push(...seams);
  const output=applyDiagramFoldSegments(doc,buildDiagramSinkSegments(doc,rim(square),undefined,[...seams,seams[0]]));
  assert.notDeepEqual(at(output.segments,[45,20]),at(output.segments,[55,20]));
  assert.deepEqual(at(output.segments,[55,20]),at(output.segments,[70,20]));
  assert.deepEqual(at(output.segments,[69,80]),[['M',-12]]);
});

test('闭合沉折以真实纸边闭合时，在纸内外圈上允许一次穿越',()=>{
  const doc=blankDoc('沿纸边闭合沉折',100,100);
  const seam=segment('seam',[35,0],[35,60],'M',-32);
  doc.segments.push(seam);
  const contour=rim([[10,0],[10,35],[60,35],[60,0]]).slice(0,3);
  const output=applyDiagramFoldSegments(doc,buildDiagramSinkSegments(doc,contour,undefined,[seam]));
  assert.notDeepEqual(at(output.segments,[25,35]),at(output.segments,[45,35]));
  assert.deepEqual(at(output.segments,[32,0]),[['B',0]]);
  assert.deepEqual(at(output.segments,[35,12]),[['M',-32]]);
});

test('完全由峰谷构成的外圈缺少对应闭合线时，提醒补选且保留原 CP',()=>{
  const doc=blankDoc('未选全的闭合线',100,100);
  const seam=segment('one-strand',[50,0],[50,35],'M',-18);
  doc.segments.push(seam);
  const original=structuredClone(doc);
  assert.throws(()=>buildDiagramSinkSegments(doc,rim(square),undefined,[seam]),/补选/);
  assert.deepEqual(doc,original);
});

test('外圈角点的真实穿越算一次，两条各自贯穿同一点的闭合线算两次',()=>{
  const doc=blankDoc('闭合沉折交点',100,100);
  const diagonal=segment('diagonal',[0,0],[100,100],'V',75);
  doc.segments.push(diagonal);
  const corner=buildDiagramSinkSegments(doc,rim(square),undefined,[diagonal]);
  assert.notDeepEqual(at(corner,[45,20]),at(corner,[20,45]));
  const crossing=[segment('slash',[10,0],[90,40],'M',-45),segment('backslash',[90,0],[10,40],'V',45)];
  doc.segments.push(...crossing);
  const result=buildDiagramSinkSegments(doc,rim(square),undefined,crossing);
  assert.deepEqual(at(result,[30,20]),at(result,[70,20]));
  assert.notDeepEqual(at(result,[30,20]),at(result,[50,80]));
});

test('材料竖边经过反投影舍入后仍从同一侧开始赋型',()=>{
  const doc=blankDoc('投影精度',100,100);
  const seam=segment('horizontal',[0,50],[100,50],'V',32);
  doc.segments.push(seam);
  for(const dx of [0,3e-8,-3e-8]){
    const edges=rim([[20+dx,20],[80,20],[80,80],[20-dx,80]]);
    const output=buildDiagramSinkSegments(doc,edges,undefined,[seam]);
    assert.deepEqual(at(output,[45,20]),[['V',80]]);
    assert.deepEqual(at(output,[45,80]),[['M',-80]]);
  }
});

test('闭合沉折的分面裁片在原材料线上换型，保留原始端点、真实斜率及封口交点',()=>{
  for(const dx of [0,.0137]){
    const doc=blankDoc('重新赋型的材料线',100,100);
    const source=segment('original',[20,20],[20+dx,80],'F',0);
    const seam=segment('seam',[0,50],[100,50],'M',-45);
    doc.segments.push(source,seam);
    const clips=rim([[20+.4e-6,20],[80,20],[80,80],[20+dx-.6e-6,80],[20+dx/3+.2e-6,40]]);
    const output=buildDiagramSinkSegments(doc,clips,undefined,[seam]);
    const left=output.filter(s=>s.a[0]<21&&s.b[0]<21);
    const points=left.flatMap(s=>[s.a,s.b]);
    assert.ok(points.some(p=>p[0]===source.a[0]&&p[1]===source.a[1]));
    assert.ok(points.some(p=>p[0]===source.b[0]&&p[1]===source.b[1]));
    assert.ok(points.some(p=>Math.abs(p[1]-50)<1e-12));
    assert.ok(points.every(p=>pointOnSegment(p,source,1e-12)));
    assert.notDeepEqual(at(left,[20+dx/4,35]),at(left,[20+dx*3/4,65]));
  }
});

test('开放与闭合沉折只借用完整且唯一的源线，保留窄缝和未覆盖的材料延长线',()=>{
  for(const offsets of [[-.8e-6],[3e-6],[]]){
    const doc=blankDoc('源线相近或不完整',100,100);
    const seam=segment('seam',[0,50],[100,50],'V',40);
    doc.segments.push(seam,segment('long',[20+.8e-6,0],[20+.8e-6,90],'F',0));
    offsets.forEach((dx,i)=>doc.segments.push(segment(`candidate-${i}`,[20+dx,20],[20+dx,80],'M',-80)));
    for(const seams of [undefined,[seam]]){
      const output=buildDiagramSinkSegments(doc,rim(square),undefined,seams);
      const left=output.filter(s=>s.id.startsWith(seams?'closed-rim:':'sink:')&&s.a[0]<21&&s.b[0]<21);
      assert.equal(left.length,seams?2:1);
      assert.ok(left.every(s=>s.a[0]===20&&s.b[0]===20));
    }
  }
});

test('开放沉折沿原折痕画外圈时，分面裁片共用材料端点与斜率',()=>{
  for(const dx of [0,.0137]){
    const doc=blankDoc('开放沉折材料线',100,100);
    const source=segment('original',[20,20],[20+dx,80],'M',-28);
    doc.segments.push(source);
    const mapped=rim([[20+.4e-6,20],[80,20],[80,80],[20+dx-.6e-6,80],[20+dx/3+.2e-6,40]]);
    const generated=buildDiagramSinkSegments(doc,mapped);
    const left=generated.filter(edge=>edge.a[0]<21&&edge.b[0]<21);
    const points=left.flatMap(edge=>[edge.a,edge.b]);
    assert.equal(left.length,2);
    assert.ok(left.every(edge=>edge.assignment==='V'&&edge.angle===80));
    for(const end of [source.a,source.b])assert.ok(points.some(p=>p[0]===end[0]&&p[1]===end[1]));
    assert.ok(points.every(p=>pointOnSegment(p,source,1e-12)));
    assert.equal(generated.flatMap(edge=>[edge.a,edge.b]).filter(p=>p[0]===source.a[0]&&p[1]===source.a[1]).length,2);
  }
});

test('沉折内部分段只计算新的裁点，原材料末端在开放与闭合模式下逐值保留',()=>{
  const doc=blankDoc('内部裁切',100,100);
  const crease=segment('cut',[95,48],[20.123456789,48],'V',15);
  const seam=segment('seam',[50,0],[50,100],'M',-32);
  doc.segments.push(crease,seam);
  for(const seams of [undefined,[seam]]){
    const part=buildDiagramSinkSegments(doc,rim(square),undefined,seams).find(edge=>edge.id.startsWith('cut~sink-'))!;
    assert.deepEqual(part.a,[80,48]);
    assert.deepEqual(part.b,crease.b);
    assert.deepEqual([part.assignment,part.angle],['M',-15]);
  }
});

test('开放沉折沿真实纸边收口，原折痕的纸边端点可沿同一条纸边复原',()=>{
  const doc=blankDoc('跨纸边的开放沉折',100,100);
  const source=segment('across',[20,0],[20.0137,100],'M',-28);
  const mapped=segment('mapped',[20+.4e-6,0],[20.0137-.6e-6,100],'V',80);
  doc.segments.push(source);
  const [fold]=buildDiagramSinkSegments(doc,[mapped]);
  assert.deepEqual([fold.a,fold.b],[source.a,source.b]);
  const cp=applyDiagramFoldSegments(doc,[fold]);
  assert.deepEqual(cp.segments.filter(s=>s.assignment==='B'),doc.segments.filter(s=>s.assignment==='B'));
  const offPaper=segment('inset',[20,.3e-6],[20.0137,100-.4e-6],'F',0);
  const [inset]=buildDiagramSinkSegments({...doc,segments:[...doc.segments.filter(s=>s!==source),offPaper]},[mapped]);
  assert.deepEqual([inset.a[1],inset.b[1]],[0,100]);
});

test('闭合沉折二次分割封口交点时仍保留已确认的外圈十进制端点',()=>{
  const doc=blankDoc('闭合沉折原端点',100,100);
  const x=20.123456789;
  const source=segment('left',[x,20],[x,80],'F',0);
  const seam=segment('crossing',[0,50],[100,50],'M',-45);
  doc.segments.push(source,seam);
  const result=buildDiagramSinkSegments(doc,rim([[x,20],[95,20],[95,80],[x,80]]),undefined,[seam]);
  const left=result.filter(edge=>edge.a[0]<21&&edge.b[0]<21);
  assert.equal(left.length,2);
  assert.ok(left.every(edge=>edge.a[0]===x&&edge.b[0]===x));
  const corner=result.filter(edge=>edge.a[1]===80&&edge.b[1]===80).flatMap(edge=>[edge.a,edge.b]);
  assert.ok(corner.some(p=>p[0]===x));
});

test('沉折以映射的分面线型建立闭环，仅互换内部的峰谷折痕并保留折角和纸张信息', () => {
  const doc = blankDoc('四色纸', 100, 100);
  doc.metadata = {paper: 'sample'};
  doc.segments.push(
    {...segment('cross', [0, 45], [100, 45], 'M', -35), displayColor: '#336699'},
    segment('inside', [25, 50], [75, 50], 'V', null),
    segment('flat-angle', [30, 60], [75, 60], 'V', 0),
    segment('old-rim', [0, 20], [100, 20], 'M', -15),
    segment('aux', [35, 30], [35, 62], 'A', 0),
    segment('unknown', [37, 30], [37, 62], 'U', null),
    segment('flat', [39, 30], [39, 62], 'F', 0),
  );
  const saved = structuredClone(doc);
  const [top, right, bottom, left] = rim(square);
  // Reversed, overlapping, subdivided material-bank clips meet at one corner
  // within the CP's existing tolerance; they still describe just one ring.
  const strokes = [left, {...top, b: [60, 20] as Point}, {...top, id: 'top-end', a: [80, 20] as Point, b: [40, 20] as Point},
    {...right, assignment: 'M' as const, angle: -80, a: [80 + 1e-8, 20] as Point}, bottom,
    {...bottom, a: bottom.b, b: bottom.a}];
  const output = applyDiagramFoldSegments(doc, buildDiagramSinkSegments(doc, strokes));
  assert.deepEqual(doc, saved);
  assert.deepEqual(output.metadata, doc.metadata);
  assert.deepEqual(at(output.segments, [50, 45]), [['V', 35]]);
  assert.deepEqual(at(output.segments, [10, 45]), [['M', -35]]);
  assert.deepEqual(at(output.segments, [90, 45]), [['M', -35]]);
  assert.deepEqual(at(output.segments, [45, 20]), [['V', 80]]);
  assert.deepEqual(at(output.segments, [10, 20]), [['M', -15]]);
  assert.deepEqual(at(output.segments, [80, 40]), [['M', -80]]);
  assert.deepEqual(at(output.segments, [52, 50]), [['M', null]]);
  assert.deepEqual(at(output.segments, [52, 60]), [['M', 0]]);
  assert.ok(output.segments.filter(s => s.a[1] === 45 && s.b[1] === 45).every(s => s.displayColor === '#336699'));
  for (const old of saved.segments.filter(s => ['B', 'A', 'U', 'F'].includes(s.assignment))) {
    assert.deepEqual(output.segments.find(s => s.id === old.id), old);
  }
});

test('凹多边形把贯穿折痕裁成多个独立内部区间，擦到角点的折痕保持原样', () => {
  const doc = blankDoc('U 形沉折', 100, 100);
  const concave = rim([[10, 10], [90, 10], [90, 80], [70, 80], [70, 30], [30, 30], [30, 80], [10, 80]]);
  doc.segments.push(segment('through', [0, 50], [100, 50], 'V', 103), segment('touch', [0, 20], [20, 0], 'M', -40));
  const output = applyDiagramFoldSegments(doc, buildDiagramSinkSegments(doc, concave));
  for (const x of [5, 50, 95]) assert.deepEqual(at(output.segments, [x, 50]), [['V', 103]]);
  for (const x of [20, 80]) assert.deepEqual(at(output.segments, [x, 50]), [['M', -103]]);
  assert.deepEqual(output.segments.find(s => s.id === 'touch'), doc.segments.at(-1));
});

test('拒绝残缺、自交、分支、多个轮廓和重合的冲突赋型', () => {
  const doc = blankDoc('无效边界', 100, 100);
  const edges = rim(square);
  const invalid: Segment[][] = [
    [], edges.slice(1), rim([[20, 20], [80, 80], [20, 80], [80, 20]]),
    [...edges, segment('spur', [50, 20], [50, 50], 'M', -90)],
    [...edges, ...rim([[30, 30], [50, 30], [40, 40]], 'inner')],
    [...edges, {...edges[2], id: 'conflict', assignment: 'M', angle: -80}],
    [...edges, {...edges[2], angle: 30}],
    [segment('floating', [0, 10], [40, 20], 'V', 80)],
    [segment('paper-only', [0, 10], [0, 40], 'M', -80)],
    [segment('corner-one', [0, 10], [10, 0], 'V', 80),segment('corner-two', [90, 100], [100, 90], 'V', 80)],
  ];
  for (const strokes of invalid) assert.throws(() => buildDiagramSinkSegments(doc, strokes), /闭合|冲突|纸边/);
});

test('开放沉口沿同一条分段纸边闭合，只反转沉口中的峰谷', () => {
  const doc = blankDoc('折纸边界', 100, 100);
  const top = doc.segments.find(s => s.a[1] === 0 && s.b[1] === 0)!;
  doc.segments = doc.segments.filter(s => s !== top);
  doc.segments.push(segment('b0',[0,0],[25,0],'B',0),segment('b1',[25,0],[40,0],'B',0),segment('b2',[40,0],[100,0],'B',0),
    segment('inside',[0,10],[80,10],'M',-60));
  const contour = rim([[10,0],[10,35],[60,35],[60,0]]);
  for (const strokes of [contour.slice(0,3), contour, [...contour].reverse().map(s => ({...s,a:s.b,b:s.a}))]) {
    const added = buildDiagramSinkSegments(doc,strokes);
    const output = applyDiagramFoldSegments(doc,added);
    assert.deepEqual(output.segments.filter(s=>s.assignment==='B'),doc.segments.filter(s=>s.assignment==='B'));
    assert.deepEqual(at(output.segments,[35,0]),[['B',0]]);
    assert.deepEqual(at(output.segments,[35,10]),[['V',60]]);
    assert.deepEqual(at(output.segments,[70,10]),[['M',-60]]);
    assert.deepEqual(at(output.segments,[35,35]),[['V',80]]);
  }
});

test('显式描出的纸边可指定较大一侧，等分时需要指出要沉折的一侧', () => {
  const doc = blankDoc('左右两侧', 100, 100);
  doc.segments.push(segment('across',[0,50],[100,50],'M',-25));
  const explicit = rim([[25,0],[25,100],[100,100],[100,0]]);
  const output = applyDiagramFoldSegments(doc,buildDiagramSinkSegments(doc,explicit));
  assert.deepEqual(at(output.segments,[10,50]),[['M',-25]]);
  assert.deepEqual(at(output.segments,[70,50]),[['V',25]]);
  const center = [segment('center',[50,0],[50,100],'V',80)];
  assert.throws(()=>buildDiagramSinkSegments(doc,center),/纸边/);
  const selectedPaperEdges = [
    segment('top',[40,0],[100,0],'B',0),segment('bottom',[40,100],[100,100],'B',0),segment('right',[100,0],[100,100],'B',0),
  ];
  const largerRight = applyDiagramFoldSegments(doc,buildDiagramSinkSegments(doc,
    [segment('line',[40,0],[40,100],'V',80)],()=>selectedPaperEdges));
  assert.deepEqual(at(largerRight.segments,[10,50]),[['M',-25]]);
  assert.deepEqual(at(largerRight.segments,[70,50]),[['V',25]]);
});
