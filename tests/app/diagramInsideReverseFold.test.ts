import assert from 'node:assert/strict';
import test from 'node:test';
import {blankDoc,line} from '../../src/app/state';
import {createDiagramProject,appendDiagramStep,updateDiagramCP,adoptDiagramPose} from '../../src/app/diagramProject';
import {applyDiagramFoldSegments} from '../../src/app/diagramFoldLink';
import {buildDiagramStepAnimation} from '../../src/app/diagramStepAnimation';
import {buildDiagramFold,epsilonFor} from '../../src/core/geometry';
import {computeFlatGeometry} from '../../src/core/flatFold';
import type {Point} from '../../src/core/types';
import {prepareSimulationDocument} from '../../src/engine/simmodel';
import {planDiagramStepPlayback} from '../../src/engine/simStepPlanning';
import {createSimulationStepDynamicEvaluator} from '../../src/engine/simStepDynamic';
import {simulationStepLayerOrderAt} from '../../src/engine/simStepLayerTimeline';
import {OrigamiModel} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/model';

const sub=(a:number[],b:number[])=>a.map((value,k)=>value-b[k]);
const dot=(a:number[],b:number[])=>a.reduce((sum,value,k)=>sum+value*b[k],0);
const cross=(a:number[],b:number[])=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const point=(positions:Float32Array,i:number)=>Array.from(positions.subarray(3*i,3*i+3));

for(const reversed of [false,true])for(const closed of [false,true])test(`diagonal inside reverse opens a pocket with two temporary hinges (rotated and M/V inverted: ${reversed}, spine stays closed: ${closed})`,()=>{
  const cp=(x:number,y:number):Point=>reversed?[100-y,x]:[x,y];
  const old=reversed?'V':'M',turn=reversed?'M':'V';
  const flat=blankDoc('内翻',100,100);
  const before={...flat,segments:[...flat.segments,line(cp(0,100),cp(100,0),old)]};
  const after=applyDiagramFoldSegments(before,[
    line(cp(75,25),cp(100,0),turn),line(cp(75,25),cp(100,25),old),line(cp(75,25),cp(75,0),old),
  ]);
  let project=createDiagramProject(flat);
  project=appendDiagramStep(updateDiagramCP(project,project.steps[0].afterId,before));
  const step=project.steps[1];
  project=updateDiagramCP(project,step.afterId,after);
  project=adoptDiagramPose(project,step.id,step.beforeId,computeFlatGeometry(buildDiagramFold(before).graph,epsilonFor(before)));
  if(closed)project.steps[1].insideReverseSpine='closed';
  const authored=structuredClone(project);
  const clip=buildDiagramStepAnimation(project,step.id);
  const plan=planDiagramStepPlayback(clip.fold,clip.animation,undefined,clip);
  const {prepared}=prepareSimulationDocument(plan.fold??clip.fold);
  const {animation}=plan;
  assert.equal(plan.method,'inside-reverse');
  assert.ok(animation.dynamic);
  const path=createSimulationStepDynamicEvaluator(prepared,animation,animation.dynamic);
  const model=new OrigamiModel(prepared);
  const vertex=(x:number,y:number)=>{
    const [cx,cy]=cp(x,y);
    const index=prepared.fold.vertices_coords.findIndex(p=>Math.hypot(p[0]-cx,-p[2]-cy)<1e-6);
    assert.ok(index>=0,`missing material point (${cx}, ${cy})`);
    return index;
  };
  const pivot=vertex(75,25),tip=vertex(100,0),wings=[vertex(50,0),vertex(100,50)];
  const creaseTo=(v:number)=>{
    const crease=prepared.creaseParams.find(c=>{const ends=prepared.edgesVertices[c.edge];return ends.includes(pivot)&&ends.includes(v);});
    assert.ok(crease);
    return crease;
  };
  const spine=creaseTo(vertex(0,100)),nose=creaseTo(tip);
  const helpers=wings.map(creaseTo),sides=[creaseTo(vertex(75,0)),creaseTo(vertex(100,25))];
  assert.deepEqual(new Set(animation.temporaryCreases),new Set(helpers.map(c=>c.edge)));
  const timeline=animation.layerTimeline!;
  const source=(triangle:number)=>prepared.triangleSourceFaces![triangle];
  const rowFor=(rows:typeof timeline[number]['faceOrders'],a:number,b:number)=>
    rows.find(row=>row[0]===a&&row[1]===b||row[0]===b&&row[1]===a);
  const lockedPair=rowFor(timeline[0].faceOrders,source(spine.face1),source(spine.face2));
  if(closed)assert.ok(lockedPair,'the starting long spine has an authored layer order');
  // Determine each wing/tip contact from the last separated geometry. A
  // positive gap means the first sheet is on the normal side of the second.
  const approach=path.evaluate(.49),approachNormals=model.computeFaceNormals(approach);
  const wingContacts=sides.map(({face1,face2})=>{
    const [first,second]=source(face1)<source(face2)?[face1,face2]:[face2,face1];
    const n=point(approachNormals,second);
    const t=prepared.facesVertices[first].map(v=>point(approach,v));
    const center=t[0].map((v,k)=>(v+t[1][k]+t[2][k])/3);
    const signedGap=dot(n,sub(center,point(approach,prepared.facesVertices[second][0])));
    if(closed)assert.ok(Math.abs(signedGap)>1e-5,'tip and wing still have a measurable gap before the handoff');
    return [source(first),source(second),Math.sign(signedGap)];
  });
  let peakStretch=0;
  const peakGuide=[0,0];
  for(let sample=0;sample<=128;sample++){
    const progress=sample/128,pose=path.evaluate(progress);
    const normals=model.computeFaceNormals(pose);
    function offset(a:number,b:number){
      return [0,1,2].map(k=>pose[3*b+k]-pose[3*a+k]);
    }
    // Signed dihedrals measured from the actual played triangles, including
    // intermediate poses between stored keyframes.
    function angle({edge,face1,face2}:typeof spine){
      const [a,b]=prepared.edgesVertices[edge],axis=offset(a,b),length=Math.hypot(...axis);
      const [x,y,z]=axis.map(n=>n/length);
      const [ax,ay,az]=normals.subarray(3*face1,3*face1+3),[bx,by,bz]=normals.subarray(3*face2,3*face2+3);
      return Math.atan2((ay*z-az*y)*bx+(az*x-ax*z)*by+(ax*y-ay*x)*bz,ax*bx+ay*by+az*bz)*180/Math.PI;
    }
    for(const [edge,[a,b]] of prepared.edgesVertices.entries()){
      peakStretch=Math.max(peakStretch,Math.abs(Math.hypot(...offset(a,b))/model.edgeRestLength(edge)-1));
    }
    if(closed){
      assert.ok(Math.abs(angle(spine))>179.999,'central hinge must remain closed at every sampled pose');
      assert.ok(Math.hypot(...offset(wings[0],wings[1]))<1e-5,'both wings of the locked spine remain in contact');
      const rows=simulationStepLayerOrderAt(prepared,animation,timeline,progress,pose);
      assert.deepEqual(rowFor(rows,source(spine.face1),source(spine.face2)),lockedPair,`the two base panels retain the initial stacking order at ${progress}`);
      for(const [wing,flap,sign] of wingContacts){
        const row=rowFor(rows,wing,flap);
        if(progress<.5)assert.equal(row,undefined,'layer order starts when the two surfaces meet');
        else assert.deepEqual(row,[wing,flap,sign],'the wing/tip contact retains the approach side from first contact to the very end');
      }
    }
    helpers.forEach((c,i)=>{peakGuide[i]=Math.max(peakGuide[i],Math.abs(angle(c)));});
    if(progress===0||progress===1){
      assert.ok(helpers.every(c=>Math.abs(angle(c))<.001),'both relief hinges return to the plane of their panel');
      assert.ok(Math.abs(angle(spine))>179.999);
    }
    if(!closed&&progress===.5){
      const stemAngle=angle(spine)*(old==='M'?-1:1);
      assert.ok(stemAngle>1&&stemAngle<175,'open the old folded edge without flattening the whole sheet');
      assert.ok(helpers.every(c=>Math.abs(angle(c))>5),'both relief creases must actually bend');
    }
    if(!closed&&progress===.75){
      assert.ok(angle(nose)*(turn==='M'?-1:1)>1,'tip turns over along the requested valley or mountain');
      assert.ok(sides.every(c=>angle(c)*(old==='M'?-1:1)>1),'the two wing creases fold toward the pocket');
    }
    if(progress===1){
      for(const wing of wings)assert.ok(Math.hypot(...offset(tip,wing))<1e-5,'turned-in tip coincides with the two material endpoints in CP2');
    }
  }
  assert.ok(peakStretch<.001,`maximum relative mesh edge stretch: ${peakStretch}`);
  assert.ok(peakGuide.every(angle=>angle>5),'both temporary guide hinges must bend during the step');
  // Intersect a line through the interior of one turning triangle with the
  // four approaching layers. A tip folding over the outside fails this test.
  const closing=path.evaluate(.96875),faceNormals=model.computeFaceNormals(closing);
  const inner=prepared.facesVertices.findIndex(triangle=>triangle.includes(tip));
  assert.ok(inner>=0);
  const ray=point(faceNormals,inner);
  const [a,b,c]=prepared.facesVertices[inner].map(v=>point(closing,v));
  const center=a.map((n,k)=>(n+b[k]+c[k])/3);
  const hits=prepared.facesVertices.flatMap((triangle,i)=>{
    const [a,b,c]=triangle.map(v=>point(closing,v)),ab=sub(b,a),ac=sub(c,a);
    const normal=cross(ray,ac),det=dot(ab,normal);
    if(Math.abs(det)<1e-10)return [];
    const delta=sub(center,a),side=cross(delta,ab);
    const u=dot(delta,normal)/det,v=dot(ray,side)/det;
    if(Math.min(u,v,1-u-v)<1e-5)return [];
    return [{depth:dot(ac,side)/det,triangle:i,source:prepared.triangleSourceFaces![i],turns:triangle.includes(tip)}];
  }).sort((a,b)=>a.depth-b.depth);
  assert.equal(hits.length,4);
  const finalNormals=model.computeFaceNormals(path.evaluate(1));
  const orders=animation.layerTimeline?.at(-1)?.faceOrders??[];
  // Closing a locked spine makes each tip face coincide with a wing before the
  // two packets meet. Recover the order of a coincident pair from its certified
  // contact, and independently check the physically separated pairs below.
  if(closed)hits.sort((left,right)=>{
    if(Math.abs(left.depth-right.depth)>1e-5)return left.depth-right.depth;
    const row=orders.find(([a,b])=>a===left.source&&b===right.source||a===right.source&&b===left.source);
    assert.ok(row,'a previously formed tip/wing packet must retain its internal contact');
    const second=row[1]===right.source?right:left;
    return (second===right?1:-1)*row[2]*Math.sign(dot(ray,point(finalNormals,second.triangle)));
  });
  assert.deepEqual(hits.map(hit=>hit.turns),[false,true,true,false]);
  for(let i=0;i<hits.length;i++)for(const right of hits.slice(i+1)){
    const left=hits[i];
    const gapMeasured=right.depth-left.depth>1e-5;
    assert.ok(gapMeasured||closed&&Math.abs(right.depth-left.depth)<=1e-5);
    const row=orders.find(([a,b])=>a===left.source&&b===right.source||a===right.source&&b===left.source);
    assert.ok(row,'expect an endpoint contact order for every overlapping pair');
    const second=row[1]===right.source?right:left;
    const gap=second===right?left.depth-right.depth:right.depth-left.depth;
    if(gapMeasured)assert.equal(row[2],Math.sign(gap*dot(ray,point(finalNormals,second.triangle))),'CP2 draw order must match the side from which both layers arrived');
  }
  assert.deepEqual(project,authored,'the temporary crease geometry must never be saved into the source CP');
});
