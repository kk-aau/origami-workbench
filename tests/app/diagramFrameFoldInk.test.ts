import test from 'node:test';
import assert from 'node:assert/strict';
import {frameInkSVG,type DiagramFrameArtwork} from '../../src/app/diagramFrameArtwork';
import {frameFoldInkPlans,type FrameLineInk} from '../../src/app/diagramFrameFoldInk';
import {changeGlobalDiagramLineStyle,defaultDiagramLineDefaults} from '../../src/app/diagramLineStyles';

type Piece=DiagramFrameArtwork['pieces'][number];
const line=(points:number[],lineStyle:Piece['lineStyle']='valley'):Piece=>({kind:'line',points,color:'#0000ff',...(lineStyle?{lineStyle}:{})});
const frame=(pieces:Piece[]):DiagramFrameArtwork=>({box:{x:0,y:0,width:300,height:200},pieces:[{kind:'face',color:'#6699cc',points:[0,0,300,0,300,200,0,200]},...pieces]});
const inks=(f:DiagramFrameArtwork)=>new Map(f.pieces.flatMap((p,i):[number,FrameLineInk][]=>p.kind==='line'?[[i,{points:p.points,style:p.lineStyle,color:p.color,width:1,dash:p.lineStyle==='valley'||p.lineStyle==='mountain'?'7 4':undefined}]]:[]));

test('rounded capture with three boundary-covered fragments offsets all four fragments as a single run',()=>{
  // Same .01-pixel rounding and reverse direction as the supplied capture;
  // anonymous translated coordinates, no complete private project fixture.
  const f=frame([
    line([232.49,116.1,175.73,107.48]),line([175.73,107.48,119.69,98.98]),
    line([119.69,98.98,64.36,90.58]),line([64.36,90.58,9.74,82.29]),
    line([9.74,82.29,64.36,90.58],'boundary'),line([64.36,90.58,119.69,98.98],'boundary'),line([119.69,98.98,175.73,107.48],'boundary'),
  ]),before=structuredClone(f),plans=frameFoldInkPlans(f,inks(f));
  assert.equal(plans.size,4);
  for(const plan of plans.values()){assert.equal(plan.offset,true);assert.deepEqual(plan.points,plans.get(1)!.points);assert.ok(plan.clip);}
  assert.ok(plans.get(1)!.points[1]<82.29,'one consistent inset towards the broad upper face');
  const svg=frameInkSVG(f,defaultDiagramLineDefaults());
  assert.equal((svg.match(/data-diagram-frame-fold-offset/g)??[]).length,4);
  assert.match(svg,/<line x1="9.74" y1="82.29" x2="64.36" y2="90.58"/,'boundary geometry is retained');
  assert.deepEqual(f,before);
  assert.deepEqual([...frameFoldInkPlans(JSON.parse(JSON.stringify(f)),inks(f))], [...plans]);
});

test('reversed duplicate dashes use the same complete line and never fill each other’s gaps',()=>{
  const f=frame([line([10,20,47,32]),line([47,32,10,20])]);
  const svg=frameInkSVG(f,defaultDiagramLineDefaults()),tags=svg.match(/<line[^>]+>/g)!;
  assert.equal(tags.length,2);assert.equal(tags[0],tags[1]);assert.match(tags[0],/stroke-dasharray/);
  assert.doesNotMatch(svg,/data-diagram-frame-fold-offset/);
});

test('gaps, bends, different categories, flat creases and legacy fragments do not inherit a neighbour’s offset',()=>{
  const f=frame([line([10,20,30,20]),line([30,20,50,20]),line([55,20,70,20]),line([50,20,60,40]),
    line([10,20,30,20],'mountain'),line([30,20,50,20],'crease'),line([10,60,30,60],undefined),line([10,20,30,20],'boundary')]);
  // Build a truly unclassified legacy fragment (default parameters otherwise select valley).
  delete f.pieces[7].lineStyle;
  const plans=frameFoldInkPlans(f,inks(f));
  assert.equal(plans.get(1)?.offset,true);assert.equal(plans.get(2)?.offset,true);
  assert.equal(plans.get(3)?.offset,false);assert.equal(plans.get(4)?.offset,false);
  assert.notDeepEqual(plans.get(1)?.points,plans.get(5)?.points,'mountain has its own shorter run');
  assert.equal(plans.has(6),false);assert.equal(plans.has(7),false);
});

test('solid overrides remain solid; global width/color still apply; style changes invalidate cached plans',()=>{
  const f=frame([line([10,20,80,20]),line([10,20,50,20],'boundary')]),base=defaultDiagramLineDefaults();
  const dashed=frameInkSVG(f,base);assert.match(dashed,/data-diagram-frame-fold-offset/);
  const solid=changeGlobalDiagramLineStyle(base,'valley',{strokePattern:'solid',color:'#123456',width:1.4});
  const svg=frameInkSVG(f,solid);assert.doesNotMatch(svg,/data-diagram-frame-fold-offset/);
  assert.match(svg,/stroke="#123456" stroke-width="2.7"/);assert.equal(frameInkSVG(f,base),dashed);
});

test('silhouette offset stays on the material side and clips to the actual polygons',()=>{
  const f=frame([line([20,200,100,200]),line([20,200,100,200],'boundary')]),plans=frameFoldInkPlans(f,inks(f));
  assert.equal(plans.get(1)?.points[1],197.4);
  const svg=frameInkSVG(f);assert.match(svg,/<clipPath id="frame-paper-/);assert.match(svg,/points="0 0 300 0 300 200 0 200"/);
});

test('a later occluding face is not moved behind an earlier instruction',()=>{
  const f=frame([line([10,20,80,20]),{kind:'face',color:'#ffffff',points:[0,0,40,0,40,100,0,100]},line([10,20,50,20],'boundary')]);
  const svg=frameInkSVG(f);
  assert.ok(svg.indexOf('<line')<svg.indexOf('fill="#ffffff"'));
});
