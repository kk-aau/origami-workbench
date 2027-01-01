/**
 * node --import tsx scripts/verify-number-variants.ts [--all] [2026 8888 ...]
 * Without --all, check alternate angle choices and shared CP states only.
 * With --all also check every ordinary catalogue entry for the targets.
 * Output is JSONL. Diagnostics on stderr are not records.
 */
import assert from 'node:assert/strict';
import {generateAngleNumber,generateNumberOrigami,parseNumberOrigami,type NumberOrigamiModel} from '../src/app/numberOrigami';
import {generateNumberFamily,identifyNumberFamily} from '../src/app/numberOrigamiFamily';
import {numberFamilies,numberFamilyCells} from '../src/app/numberOrigamiFamilyIndex';
import {numberDivisionChoices,numberAngleOptions,numberDivisionFactors,recommendNumberSide,usesNumberBisector} from '../src/app/numberOrigamiDivisions';
import {numberShortcutGuide} from '../src/app/numberOrigamiShortcutGuide';
import {exportDocument} from '../src/core/formats';
import {replayNumberDesign} from './number-proof/replay';

const args=process.argv.slice(2),all=args.includes('--all');
const inputs=args.filter(q=>q!=='--all').map(q=>parseNumberOrigami(q).text);
const include=new Set(inputs.length?inputs:Array.from({length:10000},(_,i)=>String(i).padStart(4,'0')));
let main=0,angles=0,groups=0,states=0;
function verify(m:NumberOrigamiModel,angle=false){
  const bytes=Buffer.from(exportDocument(m.doc,'json').text);
  const {orders,strips,...evidence}=replayNumberDesign(bytes,angle);
  assert.equal(evidence.target,m.text);
  assert.equal(evidence.n,m.divisions);
  assert.equal(evidence.peak,m.maxDepth);
  return {orders,strips,evidence};
}
for(const text of include){
  const {verified,recommended,previous,depths,optimized,originalDepths,options}=numberDivisionChoices(text);
  assert.ok(verified.includes(recommended)&&verified.includes(24),text);
  for(const [n,v] of Object.entries(previous.depths)){
    assert.ok(verified.includes(+n)&&depths[+n]<=v,text+'-'+n);
  }
  for(const f of [0,...numberDivisionFactors]){
    const sides=options.filter(n=>!f||n%f===0);
    const old=recommendNumberSide(sides,previous.depths,previous.optimized,originalDepths);
    const next=recommendNumberSide(sides,depths,optimized,originalDepths,previous);
    if(old)assert.ok(next&&next<=old&&depths[next]<=previous.depths[old],text+' 倍数 '+f);
  }
  const alternatives=numberAngleOptions(text);
  // A preferred division can have two materials, with the automatic
  // request selecting the bisector one. Identify it by the actual CP and
  // order, not simply by matching the two side lengths.
  let automatic:string|undefined,matches=0;
  function recommendedDesign(m:NumberOrigamiModel){
    if(m.divisions!==recommended)return false;
    if(alternatives.some(a=>a.side===recommended)){
      automatic??=exportDocument(generateNumberOrigami(text).doc,'json').text;
      if(automatic!==exportDocument(m.doc,'json').text)return false;
    }
    matches++;
    return true;
  }
  assert.ok(depths[24]<=14,text+' 24 等分峰值');
  assert.ok(alternatives.some(a=>a.side===24)||usesNumberBisector(text,24),text+' 24 等分缺角平分线');
  for(const n of verified){
    if(!all&&!usesNumberBisector(text,n))continue;
    const m=generateNumberOrigami(text,undefined,undefined,n);
    assert.equal(m.maxDepth,depths[n],text+'-'+n);
    const {evidence}=verify(m);
    assert.equal(evidence.bisectors>0,usesNumberBisector(text,n),text+'-'+n);
    console.log(JSON.stringify({kind:'main',recommended:recommendedDesign(m),...evidence,shortcut:numberShortcutGuide(m)}));
    main++;
  }
  for(const {side,peak} of alternatives){
    assert.ok(!usesNumberBisector(text,side));
    assert.ok(verified.includes(side)&&peak<=depths[side]&&peak<=20);
    const m=generateAngleNumber(text,side);
    assert.equal(m.maxDepth,peak);
    const {evidence}=verify(m,true);
    console.log(JSON.stringify({kind:'angle',recommended:recommendedDesign(m),...evidence,shortcut:numberShortcutGuide(m)}));
    angles++;
  }
  if(all)assert.equal(matches,1,text+' 默认生成与目录不一致');
}
// A group may have several targets in the supplied list. Visit it only once.
// The first state defines the references for the CP, orientation and material.
for(const f of numberFamilies()){
  if(!f.states.some(t=>include.has(t)))continue;
  const pins=new Set<string>();
  let first:ReturnType<typeof verify>|undefined;
  for(const text of f.states){
    const m=generateNumberFamily(f.id,text);
    assert.equal(identifyNumberFamily(m.doc),f.id);
    const now=verify(m),{orders,strips,evidence}=now;
    first??=now;
    for(const key of ['cpSha256','geometryHash','pairs','peak'] as const)assert.equal(evidence[key],first.evidence[key]);
    assert.deepEqual(evidence.exactDepthArea,first.evidence.exactDepthArea);
    const pairs=new Set(first.orders.map(([a,b])=>a+','+b));
    const reversed=orders.filter(([a,b])=>pairs.has(b+','+a)).map(([a,b])=>[b,a]);
    assert.equal(reversed.length+orders.filter(([a,b])=>pairs.has(a+','+b)).length,pairs.size);
    assert.equal(strips.length,first.strips.length);
    const changed=new Set<string>();
    for(const [i,[x,y,,dark,size]] of strips.entries()){
      const [u,v,,base,area]=first.strips[i];
      assert.ok(x===u&&y===v&&area===size);
      if(dark!==base){pins.add([x,y].join());changed.add([x,y].join());}
    }
    assert.deepEqual(changed,new Set(numberFamilyCells([f.states[0],text]).map(p=>[p.x,p.y].join())));
    assert.equal(reversed.length>0,text!==f.states[0]);
    console.log(JSON.stringify({kind:f.id,reference:f.states[0],...evidence,changed:[...changed],reversed}));
    states++;
  }
  assert.deepEqual(pins,new Set(numberFamilyCells(f.states).map(p=>[p.x,p.y].join())));
  groups++;
}
console.error(JSON.stringify({targets:include.size,main,angles,groups,states}));
