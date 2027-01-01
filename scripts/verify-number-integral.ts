/**
 * node --import tsx scripts/verify-number-integral.ts [--native|--local] [2027 0287 ...]
 * Use --all instead of a target list to verify the entire catalogue.
 * Each JSONL line describes a reconstructed design, never an index entry.
 * --print-local-index emits only the compact menu counts after a full
 * successful local pass. It never edits the application's data.
 */
import assert from 'node:assert/strict';
import {numberDivisionChoices,numberSheetSide} from '../src/app/numberOrigamiDivisions';
import {generateIntegralNumber} from '../src/app/numberOrigamiIntegral';
import {numberMarkingGuide,numberSubdivisionGuides} from '../src/app/numberOrigamiMarking';
import {numberOrigamiSheet} from '../src/app/numberOrigamiSheet';
import {digitTarget} from '../src/app/numberOrigamiSearch';
import {openNumberDesign} from '../src/app/numberOrigamiWorkspace';
import {analyzeNumberOrigami} from '../src/app/numberOrigamiAnalysis';
import {flatFoldPublication} from '../src/app/flatFoldPublication';
import {flatExactProof} from '../src/core/flatExactProof';
import {exportDocument,importDocument} from '../src/core/formats';
import {replayNumberDesign} from './number-proof/replay';
import localCounts from '../src/app/numberOrigamiLocalCounts.json';

const args=process.argv.slice(2);
const indexOnly=args.includes('--print-local-index');
const all=indexOnly||args.includes('--all'),native=args.includes('--native'),local=indexOnly||args.includes('--local');
const items=args.filter(v=>!['--all','--native','--local','--print-local-index'].includes(v)).map(t=>digitTarget(t).text);
if((all&&items.length)||(native&&local))throw Error('请指定数字或 --all，并只选一种定位筛选。');
const targets=new Set(all?Array.from({length:10000},(_,i)=>String(i).padStart(4,'0')):
  items.length?items:['2027','0287','0284','3597','4411','4446','1260']);
let full=0,partial=0;
const counts:[number,number][][]=[];
for(const text of targets){
  const menu=numberDivisionChoices(text,true);
  const row:[number,number][]=[];
  assert.ok(menu.verified.includes(25)&&menu.depths[25]<=18,text);
  for(const key of menu.verified){
    const side=numberSheetSide(key),whole=key===side;
    if(native&&!whole||local&&whole)continue;
    const m=generateIntegralNumber(text,key);
    const id=text+' / '+side+(whole?' 整格':' 局部对半');
    assert.equal(m.divisions,side,id);
    assert.equal(m.markingDivisions,key,id);
    assert.equal(m.maxDepth,menu.depths[key],id);
    assert.equal(m.doc.paper.height,m.doc.paper.width,id);
    const pitch=m.doc.paper.width/key;
    for(const s of m.doc.segments){
      assert.ok(['B','M','V'].includes(s.assignment),id);
      assert.ok([...s.a,...s.b].every(v=>Number.isInteger(v/pitch)),id);
    }
    const guide=numberMarkingGuide(m);
    const pins=guide.points.filter(p=>!p.straight);
    const marks=numberSubdivisionGuides(m);
    const sheet=numberOrigamiSheet(m);
    assert.ok(sheet.includes('每边 '+side+' 等分'),id);
    assert.equal(marks.length,new Set(marks.map(g=>g.join())).size,id);
    const covers=(p:number[],axis:number)=>marks.some(([x,y,u,v])=>axis===0?
      p[0]===x&&p[0]===u&&p[1]>=Math.min(y,v)&&p[1]<=Math.max(y,v):
      p[1]===y&&p[1]===v&&p[0]>=Math.min(x,u)&&p[0]<=Math.max(x,u));
    if(whole){
      assert.equal(guide.points.length+marks.length+guide.subdividedCells,0,id);
      assert.ok(!sheet.includes('id="subdivisions"')&&!sheet.includes('id="local-cells"'),id);
    }else{
      assert.ok(pins.length>0&&guide.subdividedCells>0,id);
      if(!indexOnly)assert.equal(localCounts[Number(text)].find(([n])=>n===side)?.[1],guide.subdividedCells,id);
      assert.ok(!sheet.includes(key+' 等分'),id);
      const printed=sheet.split('id="local-cells"')[1];
      assert.ok(printed?.length,id);
      assert.equal(guide.cells.reduce((k,c)=>k+Number(c.horizontal)+Number(c.vertical),0),marks.length,id);
      for(const c of guide.cells){
        assert.ok(c.ids.length&&c.ids.every(s=>pins.some(p=>p.id===s)),id);
        assert.ok(printed.includes('>('+c.x+','+c.y+')</text>'),id);
      }
      for(const {point:p,how}of pins){
        assert.ok(how,id);
        for(const axis of [0,1])if(!Number.isInteger(p[axis]))assert.ok(covers(p,axis),id);
      }
      for(const [x,y,u,v]of marks){
        assert.ok([x,y,u,v].every(p=>p>=0&&p<=side),id);
        assert.equal(Math.abs(x-u)+Math.abs(y-v),1,id);
        assert.ok(pins.some(({point:[a,b]})=>x===u?a===x&&b>=Math.min(y,v)&&b<=Math.max(y,v):
          y===v&&b===y&&a>=Math.min(x,u)&&a<=Math.max(x,u)),id);
      }
    }
    const json=exportDocument(m.doc,'json').text,doc=importDocument(json,'json').doc;
    const saved=openNumberDesign(doc);
    assert.equal(saved.markingDivisions,key,id);
    assert.deepEqual(numberSubdivisionGuides(saved),marks,id);
    const cp=exportDocument(doc,'cp',{cpCoordinates:'original'}).text;
    const raw=importDocument(cp,'cp').doc;
    // CP has no layer order. Supply only the saved starting face and the
    // layer witness, using the actual imported CP geometry for this pass.
    const result=analyzeNumberOrigami({doc:{...doc,segments:raw.segments}});
    assert.ok(result?.layers.status==='solved',id);
    const proof=flatExactProof(result);
    assert.ok(proof&&proof.certificate.verifiedCells===proof.topology.cellCount,id);
    assert.equal(Math.max(...proof.certificate.depth),m.maxDepth,id);
    assert.equal(flatFoldPublication(result).surface?.status,'complete',id);
    const replay=replayNumberDesign(Buffer.from(json),false);
    assert.equal(replay.target,text,id);
    assert.equal(replay.peak,m.maxDepth,id);
    if(indexOnly)row.push([side,guide.subdividedCells]);
    else console.log(JSON.stringify({text,side,whole,points:pins.length,subdividedCells:guide.subdividedCells,
      shortLines:marks.length,oneDirection:guide.cells.filter(c=>!c.horizontal||!c.vertical).length,
      peak:m.maxDepth,faces:replay.faces,pairs:replay.pairs,
      cells:proof.certificate.verifiedCells,sha256:replay.sha256,cpSha256:replay.cpSha256}));
    if(whole)full++;else partial++;
  }
  if(indexOnly){
    assert.equal(Number(text),counts.length);
    assert.ok(row.length&&row.some(([side])=>side===24),text);
    counts.push(row);
  }
}
if(indexOnly){assert.equal(counts.length,10000);console.log(JSON.stringify(counts));}
console.error(JSON.stringify({targets:targets.size,full,partial}));
