/** Verify stored starting geometries through the actual editor's contact and
 * visibility engines. Usage: node --import tsx scripts/verify-number-origami.ts 2026 2027
 * Omit the arguments for all four-digit inputs. The CSV is written to stdout.
 * --depth-index rebuilds only the base table, preserving its original side
 * ordering. The full CSV always verifies the active catalogue. */
import assert from 'node:assert/strict';
import {generateNumberBase,generateNumberOrigami} from '../src/app/numberOrigami';
import {numberDivisionChoices} from '../src/app/numberOrigamiDivisions';
import {analyzeNumberOrigami} from '../src/app/numberOrigamiAnalysis';
import {flatFoldPublication} from '../src/app/flatFoldPublication';
import {exportDocument,importDocument} from '../src/core/formats';
import {flatExactProof} from '../src/core/flatExactProof';
import {walkExactCoverage} from '../src/core/modelExactTopology';
import {solveConcaveLayerCandidate} from '../src/core/concaveLayerCandidate';

const args=process.argv.slice(2);
const rebuild=args.length===1&&args[0]==='--depth-index';
if(rebuild)args.pop();
const index:number[][]=[];
const targets=args.length?args:Array.from({length:10000},(_,i)=>String(i).padStart(4,'0'));
// This table covers explicit ordinary divisions. An automatic request may
// prefer a different material at the same division (see verify-number-variants).
if(!rebuild)console.log('数字,方纸等分,最厚层数,线段数含边界,正面可见面,实际纸面,重叠纸面对,认证区域,非45度斜折段,最厚区格数,折痕总长格数,22.5度与67.5度段,推荐等分');
for(const text of targets){
  const {verified,recommended,depths,previous}=numberDivisionChoices(text);
  const measured:number[]=[];
  if(!rebuild)assert.ok(verified.includes(recommended),text);
  for(const side of rebuild?Object.keys(previous.depths).map(Number):verified){
    const model=rebuild?generateNumberBase(text,side):generateNumberOrigami(text,undefined,undefined,side);
    assert.equal(model.text,text);
    assert.equal(model.divisions,side);
    measured.push(model.maxDepth);
    if(!rebuild)assert.equal(model.maxDepth,depths[side],text+'-'+side+' 等分菜单峰值');
    assert.equal(model.doc.paper.width,model.doc.paper.height);
    assert.equal(model.surface.width,15);
    assert.equal(model.surface.height,5);
    assert.equal(model.surface.triangles.length,300);
    assert.equal(model.over20,0);
    const regions=model.oblique?.regions??model.surface.triangles.map(t=>({...t,area:.25}));
    assert.ok(regions.every(r=>r.area>0&&Number.isInteger(r.depth)&&r.depth>=1&&r.depth<=20));
    assert.ok(Math.abs(regions.reduce((total,r)=>total+r.area,0)-75)<1e-8);
    assert.ok(Math.abs(regions.reduce((total,r)=>total+r.depth*r.area,0)-side*side)<1e-8);
    const peakArea=regions.reduce((sum,r)=>sum+(r.depth===model.maxDepth?r.area:0),0);
    const length=model.doc.segments.reduce((sum,s)=>sum+(s.assignment==='B'?0:Math.hypot(s.a[0]-s.b[0],s.a[1]-s.b[1])),0)
      *side/model.doc.paper.width;
    const cp=exportDocument(model.doc,'cp',{cpCoordinates:'original'}).text;
    const raw=importDocument(cp,'cp').doc;
    const bisectors=raw.segments.filter(({a,b,assignment})=>{
      const x=Math.abs(a[0]-b[0]),y=Math.abs(a[1]-b[1]);
      return assignment!=='B'&&Math.abs(Math.atan2(Math.min(x,y),Math.max(x,y))-Math.PI/8)<1e-9;
    }).length;
    const doc=importDocument(exportDocument(model.doc,'json').text,'json').doc;
    // CP contains no layer order. Preserve only the fold geometry from CP
    // and attach the starting face and layer witness from the design.
    const result=analyzeNumberOrigami({doc:{...doc,segments:raw.segments}});
    assert.ok(result?.layers.status==='solved'&&result.layers.faceOrders&&result.geometry.graph,text);
    const proof=flatExactProof(result);
    assert.ok(proof,text);
    const {topology,certificate}=proof;
    assert.equal(certificate.verifiedCells,topology.cellCount);
    assert.equal(Math.max(...certificate.depth),model.maxDepth);
    assert.equal(new Set([...certificate.top].filter(i=>i>=0)).size,model.visibleFaces);
    const independent=solveConcaveLayerCandidate(result.geometry.graph,1e-6,{
      coverage:{faceCount:topology.faceCount,cellCount:topology.cellCount,walk:v=>walkExactCoverage(topology,v)},
      fixedOrders:result.layers.faceOrders
    });
    assert.deepEqual(independent?.coverageCertificate?.top,certificate.top,text);
    const publication=flatFoldPublication(result);
    assert.equal(publication.surface?.status,'complete');
    if(!rebuild)console.log([text,side,model.maxDepth,raw.segments.length,model.visibleFaces,
      result.geometry.faces.length,result.layers.faceOrders.length,certificate.verifiedCells,model.oblique?.count??0,
      peakArea.toFixed(8),length.toFixed(6),bisectors,Number(side===recommended)].join(','));
  }
  if(rebuild)index.push(measured);
}
if(rebuild)console.log(JSON.stringify(index));
