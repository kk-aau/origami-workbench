import test from 'node:test';
import assert from 'node:assert/strict';
import {blankDoc,line} from '../../src/app/state';
import type {Assignment,Point} from '../../src/core/types';
import {prepareSeamAssembly,seamPose,solveSeamJoins,finishSeamAssembly,initializeSeamAngles,type SeamJoin} from '../../src/app/diagramSeamAssembly';
import {seamAxisInput,setSeamAxisInput,seamResultKinds} from '../../src/app/diagramSeamAngles';
import {buildSeamLayers,coincidentSeamEdges,seamHingeDirection} from '../../src/app/diagramSeamLayers';
import {setStartingFace} from '../../src/app/flatFoldSettings';
import {buildDiagramFold,buildFold} from '../../src/core/geometry';
import {materialFaceInside} from '../../src/core/materialRings';
import {createMaterialTopology} from '../../src/core/materialTopology';
import {materialDoc,materialSlitFixture} from '../fixtures/materialModel';

function box(){
  const before=blankDoc('盒角',120,80);
  const contour:Point[]=[[0,0],[120,0],[120,40],[80,40],[80,80],[40,80],[40,40],[0,40]];
  before.segments=contour.map((p,i)=>line(p,contour[(i+1)%contour.length],'B'));
  let after={...before,segments:[...before.segments,line([40,0],[40,40],'F',0),line([80,0],[80,40],'V',0),line([40,40],[80,40],'V',0)]};
  const g=buildDiagramFold(after).graph;
  const root=g.faces_vertices!.findIndex(vs=>vs.every(v=>g.vertices_coords[v][1]<=40&&g.vertices_coords[v][0]<=80)&&vs.some(v=>g.vertices_coords[v][0]===80));
  after=setStartingFace(after,root,g);
  const model=prepareSeamAssembly(after,before);
  const edge=(a:Point,b:Point)=>model.graph.edges_vertices.findIndex(([v,w])=>[a,b].every(p=>[v,w].some(i=>model.graph.vertices_coords[i].every((x,k)=>x===p[k]))));
  const east=edge([80,0],[80,40]),south=edge([40,40],[80,40]),cuts=[edge([40,0],[40,40])];
  const a=edge([80,40],[120,40]),b=edge([80,40],[80,80]);
  const j:SeamJoin={a:{edge:a,face:model.owners[a][0]},b:{edge:b,face:model.owners[b][0]},reverse:model.graph.edges_vertices[a][0]!==model.graph.edges_vertices[b][0]};
  return {before,after,model,cuts,east,south,j};
}

test('two material hinges close a square box corner from flat; the temporary F cut is restored',()=>{
  const {model,cuts,east,south,j,after}=box(),original=structuredClone(after);
  const base=initializeSeamAngles(model,cuts),pose=seamPose(model,cuts,base);
  assert.equal(pose.banks.filter(b=>b.edge===cuts[0]).length,2);
  const angles=solveSeamJoins(model,cuts,base,[east,south],[j]);
  assert.equal(angles[east],90);assert.equal(angles[south],90);
  const scene=seamPose(model,cuts,angles);
  const [a,b]=[j.a,j.b].map(v=>scene.banks.find(p=>p.face===v.face&&p.edge===v.edge)!);
  assert(Math.hypot(...a.a.map((v,i)=>v-(j.reverse?b.b:b.a)[i]))<1e-8);
  assert(Math.hypot(...a.b.map((v,i)=>v-(j.reverse?b.a:b.b)[i]))<1e-8);
  const doc=finishSeamAssembly(model,cuts,angles,[j]);
  assert.deepEqual(doc.segments.filter(s=>s.assignment==='V').map(s=>s.angle),[90,90]);
  assert.equal(doc.segments.filter(s=>s.assignment==='F').length,1);
  assert.deepEqual(after,original);
});

test('one mobile wall cannot join another still-flat wall; no scene or CP is moved to force closure',()=>{
  const {model,cuts,east,j,after}=box(),original=structuredClone(after);
  assert.throws(()=>solveSeamJoins(model,cuts,model.initialAngles,[east],[j]),/转轴.*对齐/);
  assert.throws(()=>finishSeamAssembly(model,cuts,model.initialAngles,[j]),/对齐/);
  assert.deepEqual(after,original);
});

test('disconnected components inherit prior world frames and recover a cut adaptive angle from their banks',()=>{
  const before=blankDoc('已折过的纸',100,100);
  before.segments.push(line([50,0],[50,100],'M',-55));
  const after={...before,segments:before.segments.map(s=>s.assignment==='M'?{...s,angle:null}:s)};
  const model=prepareSeamAssembly(after,before),e=model.graph.edges_assignment.indexOf('M'),cuts=[e];
  const initial=initializeSeamAngles(model,cuts),scene=seamPose(model,cuts,initial);
  assert(scene.faces.some(f=>f.rings[0].some(p=>Math.abs(p[2])>20)));
  const doc=finishSeamAssembly(model,cuts,initial,[]);
  assert(Math.abs(doc.segments.find(s=>s.assignment==='M')!.angle!+55)<1e-8);
  const inconsistent={...after,segments:after.segments.map(s=>s.assignment==='M'?{...s,angle:-90}:s)};
  const bad=prepareSeamAssembly(inconsistent,before);
  assert.throws(()=>finishSeamAssembly(bad,cuts,bad.initialAngles,[]),/切缝.*已知折角/);
});

test('an open virtual seam cannot be applied even when another requested pair already meets',()=>{
  const before=blankDoc('四个面',80,80);
  const after={...before,segments:[...before.segments,line([0,40],[80,40],'F',0),line([40,0],[40,80],'V',0)]};
  const model=prepareSeamAssembly(after,before),cuts=model.graph.edges_assignment.flatMap((v,e)=>v==='F'?[e]:[]),axes=model.graph.edges_assignment.flatMap((v,e)=>v==='V'?[e]:[]);
  assert.equal(axes.length,2);
  const rotated=[...model.initialAngles];rotated[axes[0]]=45;
  const pair=(e:number):SeamJoin=>({a:{edge:e,face:model.owners[e][0]},b:{edge:e,face:model.owners[e][1]},reverse:false});
  const byX=[...cuts].sort((a,b)=>Math.min(...model.graph.edges_vertices[a].map(v=>model.graph.vertices_coords[v][0]))-Math.min(...model.graph.edges_vertices[b].map(v=>model.graph.vertices_coords[v][0])));
  assert.throws(()=>finishSeamAssembly(model,cuts,rotated,[pair(byX[0])]),/切缝.*张开/);
  const target=pair(byX[1]);
  assert.throws(()=>solveSeamJoins(model,cuts,rotated,[axes[1]],[{...target,reverse:true}]),/原端点/);
  const joined=solveSeamJoins(model,cuts,rotated,[axes[1]],[target]);
  assert(Math.abs(joined[axes[1]]-45)<1e-8);
  // Equal rotations on both parts of the source stroke survive writeback.
  const written=finishSeamAssembly(model,cuts,joined,[target]);
  assert.deepEqual(written.segments.filter(s=>s.assignment==='V').map(s=>s.angle),[45]);
});

test('fixed faces match ordinary step anchoring when an F mark subdivides a face',()=>{
  const before=blankDoc('固定侧',100,100);
  const after={...before,segments:[...before.segments,line([15,0],[15,100],'V',42),line([0,40],[100,40],'F',0)]};
  for(const anchor of [undefined,{point:[80,40] as Point,matrix:[1,0,0,1,10,20] as [number,number,number,number,number,number]}]){
    const model=prepareSeamAssembly(after,before,undefined,anchor);
    const ring=model.graph.faces_vertices![model.root].map(i=>model.graph.vertices_coords[i]);
    assert(ring.every(p=>anchor?p[0]>=15:p[0]<=15));
    const generated=initializeSeamAngles(model,[]);
    const face=seamPose(model,[],generated).faces[model.root].rings[0];
    assert(face.every((p,i)=>p[0]===ring[i][0]+(anchor?10:0)&&p[1]===ring[i][1]+(anchor?20:0)&&p[2]===0));
    assert.doesNotThrow(()=>finishSeamAssembly(model,[],generated,[]));
  }
  assert.throws(()=>prepareSeamAssembly(after,before,undefined,{point:[15,30],matrix:[1,0,0,1,0,0]}),/固定点/);
});

test('indexed material keeps its starting face, slit bank identities and unchanged saved folded placement',()=>{
  const {graph,banks}=materialSlitFixture(),doc=materialDoc(graph,graph.vertices_coords,7);
  const model=prepareSeamAssembly(doc),angles=initializeSeamAngles(model,[]);
  assert.equal(model.root,7);
  const scene=seamPose(model,[],angles);
  assert.equal(scene.banks.filter(b=>banks.includes(b.edge)).length,2);
  assert.equal(finishSeamAssembly(model,[],angles,[]),doc);
});

test('a hole and a dangling F mark preserve the material side of every real boundary',()=>{
  const before=blankDoc('环形纸',100,100);
  const hole:Point[]=[[30,30],[70,30],[70,70],[30,70]];
  before.segments.push(...hole.map((a,i)=>line(a,hole[(i+1)%hole.length],'B')));
  const after={...before,segments:[...before.segments,line([0,50],[30,50],'F',0)]};
  const model=prepareSeamAssembly(after,before),pose=seamPose(model,[],model.initialAngles);
  assert.equal(pose.faces.length,1);assert.equal(pose.faces[0].rings.length,2);
  assert.equal(pose.banks.length,model.graph.edges_assignment.filter(v=>v==='B').length);
  for(const b of pose.banks){
    const dx=b.b[0]-b.a[0],dy=b.b[1]-b.a[1],len=Math.hypot(dx,dy);
    const towardMaterial:Point=[(b.a[0]+b.b[0])/2-dy/len*b.materialSide,(b.a[1]+b.b[1])/2+dx/len*b.materialSide];
    assert(materialFaceInside(model.graph,b.face,towardMaterial));
  }
  assert.equal(finishSeamAssembly(model,[],model.initialAngles,[]),after);
});

test('pending F marks remain in the CP and active hinges without two owners report the offending edge',()=>{
  const before=blankDoc('未分面',80,80),mark=line([0,0],[20,20],'F',0);
  const after={...before,segments:[...before.segments,mark]};
  const model=prepareSeamAssembly(after,before);
  const e=model.graph.edges_assignment.indexOf('F');
  assert.equal(model.owners[e].length,0);
  assert.equal(finishSeamAssembly(model,[],model.initialAngles,[]),after);
  assert.throws(()=>initializeSeamAngles(model,[e]),/内部边/);
  for(const invalid of [line([10,10],[20,20],'M',-90),line([0,0],[20,20],'M',-90)])
    assert.throws(()=>prepareSeamAssembly({...before,segments:[...before.segments,invalid]}),/未分成独立纸面/);
  assert.throws(()=>prepareSeamAssembly({...before,segments:[...before.segments,line([10,10],[10,10],'M',-90)]}),/退化线段/);
});

test('initial generation solves remaining adaptive hinges on uncut loops from known targets',()=>{
  const base=blankDoc('连续转轴',80,80);
  const after={...base,segments:[...base.segments,line([0,40],[80,40],'F',0),line([40,0],[40,40],'V',55),{...line([40,40],[40,80],'V',0),angle:null}]};
  const model=prepareSeamAssembly(after,base),generated=initializeSeamAngles(model,[]);
  const e=buildFold(after).graph.edges_foldAngle.findIndex((angle,i)=>angle===null&&model.graph.edges_assignment[i]==='V');
  assert(Math.abs(generated[e]-55)<1e-8);
  assert.doesNotThrow(()=>seamPose(model,[],generated));
});

test('a verified fixed loop survives initialization and edge joining even when numerical refinement plateaus',()=>{
  const before=blankDoc('保留已核验的闭环',120,80);
  const make=(offset:number,adaptive:boolean)=>prepareSeamAssembly({...before,segments:[...before.segments,
    line([0,40],[80,40],'F',0),line([40,0],[40,40],'V',180),line([40,40],[40+offset,80],'V',180),
    {...line([80,0],[80,80],'M',0),angle:adaptive?null:0}]},before);
  for(const adaptive of [false,true]){
    const model=make(1e-9,adaptive);
    const expected=seamPose(model,[],model.initialAngles);
    const initialized=initializeSeamAngles(model,[]);
    assert.deepEqual(seamPose(model,[],initialized),expected);
    const atBottom=expected.banks.filter(({a,b,edge})=>model.graph.edges_assignment[edge]==='B'&&
      Math.abs(a[1])+Math.abs(b[1])<1e-10&&model.graph.edges_vertices[edge].every(v=>model.graph.vertices_coords[v][0]<=80));
    assert.equal(atBottom.length,2);
    const [a,b]=atBottom;
    const join={a,b,reverse:true};
    assert(a.a.every((v,i)=>Math.abs(v-b.b[i])<1e-10)&&a.b.every((v,i)=>Math.abs(v-b.a[i])<1e-10));
    const result=solveSeamJoins(model,[],initialized,[],[join]);
    assert.deepEqual(result,initialized);
    const saved=finishSeamAssembly(model,[],result,[join]);
    assert.deepEqual(saved.segments.filter(s=>s.assignment==='V').map(s=>s.angle),[180,180]);
  }
  const incompatible=make(.5,false);
  assert.throws(()=>initializeSeamAngles(incompatible,[]),/闭环/);
  assert.throws(()=>seamPose(incompatible,[],incompatible.initialAngles),/闭环/);
});

test('the same magnitude on M and V folds opposite sides of the CP plane and retains its assignment at both endpoints',()=>{
  for(const kind of ['M','V'] as const)for(const reverse of [false,true])for(const fixedX of [20,80]){
    const cp=blankDoc('单根转轴',100,80);
    const axis:Point[]=[[50,0],[50,80]];if(reverse)axis.reverse();
    const s=kind==='M'?-1:1;
    const crease=line(axis[0],axis[1],kind,s*25);
    cp.segments.push(crease);
    const model=prepareSeamAssembly(cp,undefined,undefined,{point:[fixedX,30],matrix:[1,0,0,1,0,0]});
    const kinds=model.graph.edges_assignment,e=kinds.indexOf(kind);
    const initial=initializeSeamAngles(model,[]);
    assert.deepEqual(seamAxisInput(kinds,initial,e,[]),{min:0,max:180,value:25});
    for(const value of [0,60.5,180]){
      const changed=setSeamAxisInput(kinds,initial,e,[],value);
      assert.equal(changed[e],value?s*value:0);
      const scene=seamPose(model,[],changed);
      const outer=scene.faces.find(f=>f.face!==model.root)!.rings[0];
      const tip=outer.reduce((best,p)=>Math.abs(p[2])>Math.abs(best[2])?p:best);
      assert(Math.abs(tip[2]-s*50*Math.sin(value*Math.PI/180))<1e-8);
      const saved=finishSeamAssembly(model,[],changed,[]).segments.find(v=>v.id===crease.id)!;
      assert.equal(saved.assignment,kind);assert.equal(saved.angle,value?s*value:0);
    }
    const wrong=[...initial];wrong[e]=-s*20;
    assert.doesNotThrow(()=>seamPose(model,[],wrong));
    assert.throws(()=>finishSeamAssembly(model,[],wrong,[]),/山谷类型/);
    assert.equal(crease.angle,s*25);
  }
});

test('a turned-over layer drives opposite M and V angles together from either bank',()=>{
  const cp=blankDoc('对折两层',100,100);
  cp.segments.push(line([0,50],[100,50],'V',180),line([50,0],[50,50],'M',0),line([50,50],[50,100],'V',0));
  const model=prepareSeamAssembly(cp),start=initializeSeamAngles(model,[]),scene=seamPose(model,[],start);
  const kinds=model.graph.edges_assignment,layers=buildSeamLayers(scene.faces);
  const mountain=kinds.indexOf('M');
  const valley=kinds.findIndex((k,i)=>k==='V'&&start[i]===0);
  const banks=scene.banks.filter(b=>b.edge===mountain||b.edge===valley);
  assert.equal(banks.length,4);
  const lowerOutside=scene.banks.filter(b=>kinds[b.edge]==='B'&&model.graph.edges_vertices[b.edge].every(v=>model.graph.vertices_coords[v][1]<=50)&&b.a[0]===b.b[0]);
  assert.equal(lowerOutside.length,2);
  const [left,right]=lowerOutside;
  const join={a:left,b:right,reverse:left.a[1]!==right.a[1]};
  for(const picked of banks){
    const related=coincidentSeamEdges(layers,picked,banks,'hinge').find(b=>b.edge!==picked.edge)!;
    assert(related);
    const link={edge:related.edge,driver:picked.edge,sign:seamHingeDirection(picked,related)};
    assert.equal(link.sign,-1);
    const angles=setSeamAxisInput(kinds,start,picked.edge,[link],35.5);
    assert.equal(angles[mountain],-35.5);assert.equal(angles[valley],35.5);
    assert.doesNotThrow(()=>seamPose(model,[],angles));
    const saved=finishSeamAssembly(model,[],angles,[]);
    assert.deepEqual(saved.segments.slice(-2).map(s=>[s.assignment,s.angle]),[['M',-35.5],['V',35.5]]);
    const joined=solveSeamJoins(model,[],angles,[mountain,valley],[join],[link]);
    assert.equal(joined[mountain],-180);assert.equal(joined[valley],180);
    assert.doesNotThrow(()=>finishSeamAssembly(model,[],joined,[join]));
    const incompatible={...link,sign:1 as const};
    assert.deepEqual(seamAxisInput(kinds,start,picked.edge,[incompatible]),{min:0,max:0,value:0});
    assert.throws(()=>setSeamAxisInput(kinds,start,picked.edge,[incompatible],35),/可动范围/);
    assert.equal(start[mountain],0);assert.equal(start[valley],0);
  }
});

test('unassigned and existing creases accept positive magnitudes for each direction and preserve untouched creases',()=>{
  for(const kind of ['U','F'] as const)for(const original of kind==='U'?[null,-28,28]:[0]){
    const cp=blankDoc('未赋型转轴',100,80),crease=line([50,0],[50,80],kind,original);
    cp.segments.push(crease);
    const model=prepareSeamAssembly(cp),kinds=model.graph.edges_assignment,e=kinds.indexOf(kind);
    const initial=initializeSeamAngles(model,[]);
    assert.deepEqual(seamAxisInput(kinds,initial,e,[]),{min:0,max:180,value:Math.abs(original??0)});
    assert.throws(()=>setSeamAxisInput(kinds,initial,e,[],-2,'M'),/0–180/);
    assert.equal(finishSeamAssembly(model,[],initial,[]),cp);
    for(const value of [-61,61,0]){
      const edited=setSeamAxisInput(kinds,initial,e,[],Math.abs(value),value<0?'M':'V');
      const saved=finishSeamAssembly(model,[],edited,[]).segments.find(s=>s.id===crease.id)!;
      assert.equal(saved.assignment,value<0?'M':value>0?'V':kind);
      assert.equal(saved.angle,value===0&&original===null?null:value);
    }
  }
});

test('automatic joining can reverse an unassigned initial fold to follow a mountain box corner',()=>{
  const {before,after,j}=box();
  for(const neutral of ['F','U'] as const){
    const driver=after.segments.at(-2)!,mate=after.segments.at(-1)!;
    const changed={...after,segments:after.segments.map(s=>s===driver?{...s,assignment:neutral,angle:0}:s===mate?{...s,assignment:'M' as const,angle:0}:s)};
    const model=prepareSeamAssembly(changed,before);
    const e=model.edgeSources.findIndex(v=>v.includes(driver.id)),m=model.graph.edges_assignment.indexOf('M');
    const axes=[e,m],initial=initializeSeamAngles(model,[]);
    const start=setSeamAxisInput(model.graph.edges_assignment,initial,e,[],20);
    const solved=solveSeamJoins(model,[],start,axes,[j]);
    assert.equal(solved[e],-90);assert.equal(solved[m],-90);
    const saved=finishSeamAssembly(model,[],solved,[j]);
    assert.deepEqual(saved.segments.slice(-2).map(s=>[s.assignment,s.angle]),[['M',-90],['M',-90]]);
  }
});

test('temporarily cutting an unassigned crease keeps its saved angle and half-turn branch',()=>{
  for(const angle of [-180,-27.6,-2.37,2.37,27.6,180]){
    const cp=blankDoc('已对折的一张纸',100,80);
    cp.segments.push(line([50,0],[50,80],'U',angle));
    const model=prepareSeamAssembly(cp,cp),cuts=[model.graph.edges_assignment.indexOf('U')];
    const initial=initializeSeamAngles(model,cuts);
    assert.equal(finishSeamAssembly(model,cuts,initial,[]),cp);
  }
});

test('an unassigned crease inherits the known branch of a previous flat fold on the same material stroke',()=>{
  for(const kind of ['M','V'] as const){
    const before=blankDoc('上一姿态已平折',100,80),angle=kind==='M'?-180:180;
    const crease=line([50,0],[50,80],kind,angle);
    before.segments.push(crease);
    const after={...before,segments:before.segments.map(s=>s===crease?{...s,assignment:'U' as const,angle:null}:s)};
    const model=prepareSeamAssembly(after,before),edge=model.graph.edges_assignment.indexOf('U');
    for(const cuts of [[],[edge]]){
      const initial=initializeSeamAngles(model,cuts);
      assert.equal(initial[edge],angle);
      const saved=finishSeamAssembly(model,cuts,initial,[]).segments.find(s=>s.id===crease.id)!;
      assert.equal(saved.assignment,'U');assert.equal(saved.angle,angle);
    }
  }
});

test('prior angles use the previous material faces for unchanged, redrawn and newly added crease segments',()=>{
  for(const old of [-180,-54.5,54.5,180]){
    const before=blankDoc('前一步已有实边',100,80),kind=old<0?'M':'V';
    before.segments.push(line([40,0],[40,80],kind,old));
    const nextKind=old<0?'V':'M',nextAngle=old<0?60:-60;
    const halves=[line([40,0],[40,40],kind,old),line([40,80],[40,40],nextKind,nextAngle)];
    const cross=line([0,40],[100,40],'F',0),newFold=line([80,0],[80,80],'M',-30);
    const after={...before,segments:[...before.segments.slice(0,-1),...halves,cross,newFold]};
    const model=prepareSeamAssembly(after,before);
    for(const [e,ids] of model.edgeSources.entries()){
      const wasCrease=halves.some(s=>ids.includes(s.id));
      assert(Math.abs(model.priorAngles[e]-(wasCrease?old:0))<1e-8);
      const changed=ids.includes(halves[1].id)||ids.includes(newFold.id);
      assert.equal(Math.abs(model.priorAngles[e]-model.initialAngles[e])>1e-7,changed);
    }
    assert(prepareSeamAssembly(after).priorAngles.every(a=>a===0));
  }
});

test('a fixed wall selects the only closing branch; an already suitable type and all unselected angles survive',()=>{
  const {after,before,j,east,south}=box();
  const driver=after.segments.at(-2)!,fixed=after.segments.at(-1)!;
  for(const direction of ['M','V'] as const)for(const current of ['M','V'] as const){
    const sign=direction==='M'?-1:1;
    const updated={...after,segments:after.segments.map(s=>s===fixed?{...s,assignment:direction,angle:sign*90}:s===driver?{...s,assignment:current,angle:current==='M'?-20:20}:s)};
    const model=prepareSeamAssembly(updated,before),kinds=model.graph.edges_assignment,initial=initializeSeamAngles(model,[]);
    const original=structuredClone(updated),solved=solveSeamJoins(model,[],initial,[east],[j]);
    const actual=seamResultKinds(kinds,initial,solved);
    assert.equal(solved[east],sign*90);assert.equal(actual[east],direction);
    assert.deepEqual(solved.filter((_,e)=>e!==east),initial.filter((_,e)=>e!==east));
    assert.equal(solved[south],sign*90);
    const doc=finishSeamAssembly(model,[],solved,[j],actual);
    assert.deepEqual(doc.segments.slice(-2).map(s=>[s.assignment,s.angle]),[[direction,sign*90],[direction,sign*90]]);
    assert.deepEqual(updated,original);
  }
});

test('rejoining an adaptive cut measures its necessary opposite type while an explicit cut remains pinned',()=>{
  const before=blankDoc('已折的接缝',100,80);
  const hinge=line([50,0],[50,80],'M',-65);
  before.segments.push(hinge);
  for(const target of [null,65]){
    const after={...before,segments:before.segments.map(s=>s===hinge?{...s,assignment:'V' as const,angle:target}:s)};
    const model=prepareSeamAssembly(after,before),kinds=model.graph.edges_assignment,e=kinds.indexOf('V');
    const cuts=[e],initial=initializeSeamAngles(model,cuts);
    const join={a:{edge:e,face:model.owners[e][0]},b:{edge:e,face:model.owners[e][1]},reverse:false};
    const preview=seamPose(model,cuts,initial).closedAdaptiveCuts!;
    if(target!==null){
      assert.deepEqual(preview,[]);
      assert.throws(()=>solveSeamJoins(model,cuts,initial,[],[join]),/未能让边界对齐/);
      const wrong=[...kinds];wrong[e]='M';
      assert.throws(()=>finishSeamAssembly(model,cuts,initial,[],wrong),/已知折角/);
      continue;
    }
    assert.equal(preview.length,1);assert.equal(preview[0].edge,e);assert(Math.abs(preview[0].angle+65)<1e-10);
    const manual=finishSeamAssembly(model,cuts,initial,[join]).segments.at(-1)!;
    assert.equal(manual.assignment,'M');assert.equal(manual.angle,preview[0].angle);
    const solved=solveSeamJoins(model,cuts,initial,[],[join]),actual=seamResultKinds(kinds,initial,solved);
    assert(Math.abs(solved[e]+65)<1e-10);assert.equal(actual[e],'M');
    const saved=finishSeamAssembly(model,cuts,solved,[join],actual).segments.at(-1)!;
    assert.equal(saved.assignment,'M');assert(Math.abs(saved.angle!+65)<1e-10);
  }
});

test('explicit type changes use positive magnitudes for linked banks and retain a chosen type at zero',()=>{
  const cp=blankDoc('对折两层',100,100);
  cp.segments.push(line([0,50],[100,50],'V',180),line([50,0],[50,50],'M',-20),line([50,50],[50,100],'V',20));
  const model=prepareSeamAssembly(cp),kinds=model.graph.edges_assignment,initial=initializeSeamAngles(model,[]);
  const m=kinds.indexOf('M'),v=initial.findIndex(n=>n===20),links=[{edge:v,driver:m,sign:-1 as const}];
  const edited=setSeamAxisInput(kinds,initial,m,links,35.25,'V'),actual=seamResultKinds(kinds,initial,edited);
  assert.equal(edited[m],35.25);assert.equal(edited[v],-35.25);
  const saved=finishSeamAssembly(model,[],edited,[],actual);
  assert.deepEqual(saved.segments.slice(-2).map(s=>[s.assignment,s.angle]),[['V',35.25],['M',-35.25]]);
  const zero=setSeamAxisInput(actual,edited,m,links,0,'V'),zeroKinds=seamResultKinds(actual,edited,zero);
  zeroKinds[m]='M';
  const flat=finishSeamAssembly(model,[],zero,[],zeroKinds);
  assert.deepEqual(flat.segments.slice(-2).map(s=>[s.assignment,s.angle]),[['M',0],['M',0]]);
  assert.throws(()=>setSeamAxisInput(kinds,initial,m,links,-35.25,'V'),/0–180/);
});

test('a corrected crease on indexed material reopens with the same signed angle, type and material edge',()=>{
  const {model,east,south,j}=box(),graph=structuredClone(model.graph);
  graph.edges_assignment[south]='M';graph.edges_foldAngle[south]=-90;
  const doc=blankDoc('保留材料索引的盒角',120,80);
  doc.segments=graph.edges_vertices.map(([a,b],e)=>line(graph.vertices_coords[a],graph.vertices_coords[b],graph.edges_assignment[e] as Assignment,graph.edges_foldAngle[e]));
  doc.metadata={materialTopology:createMaterialTopology(doc,graph,doc.segments.map(s=>s.id),{startingFace:model.root})};
  const indexed=prepareSeamAssembly(doc),angles=initializeSeamAngles(indexed,[]),kinds=indexed.graph.edges_assignment;
  const solved=solveSeamJoins(indexed,[],angles,[east],[j]),actual=seamResultKinds(kinds,angles,solved);
  const written=finishSeamAssembly(indexed,[],solved,[j],actual);
  const rebuilt=prepareSeamAssembly(JSON.parse(JSON.stringify(written)));
  assert.equal(rebuilt.root,model.root);assert.deepEqual(rebuilt.edgeSources,indexed.edgeSources);
  assert.equal(rebuilt.graph.edges_assignment[east],'M');assert.equal(rebuilt.initialAngles[east],-90);
  assert.equal(written.segments[east].assignment,'M');assert.equal(written.segments[east].angle,-90);
});

test('closing a doubled triangular tube reverses both linked hinges while the opposite wall stays fixed',()=>{
  const cp=blankDoc('对折两层的三棱柱',120,80);
  const hinges=[line([40,0],[40,40],'M',-20),line([40,40],[40,80],'V',20),
    line([80,0],[80,40],'V',120),line([80,40],[80,80],'M',-120)];
  cp.segments.push(line([0,40],[120,40],'V',180),...hinges);
  const model=prepareSeamAssembly(cp),kinds=model.graph.edges_assignment,angles=initializeSeamAngles(model,[]);
  const pose=seamPose(model,[],angles),layers=buildSeamLayers(pose.faces);
  const [driver,linked]=hinges.map(s=>model.edgeSources.findIndex(ids=>ids.includes(s.id)));
  const options=pose.banks.filter(b=>b.edge===driver||b.edge===linked);
  const picked=options.find(b=>b.edge===driver)!;
  const other=coincidentSeamEdges(layers,picked,options,'hinge').find(b=>b.edge===linked)!;
  const links=[{edge:linked,driver,sign:seamHingeDirection(picked,other)}];
  const banks=pose.banks.filter(b=>{
    const [a,z]=model.graph.edges_vertices[b.edge].map(v=>model.graph.vertices_coords[v]);
    return kinds[b.edge]==='B'&&a[0]===z[0]&&Math.max(a[1],z[1])===40;
  });
  assert.equal(banks.length,2);
  const [a,b]=banks,firstY=(e:number)=>model.graph.vertices_coords[model.graph.edges_vertices[e][0]][1];
  const join={a,b,reverse:firstY(a.edge)!==firstY(b.edge)};
  const solved=solveSeamJoins(model,[],angles,[driver,linked],[join],links),actual=seamResultKinds(kinds,angles,solved);
  assert.equal(actual[driver],'V');assert.equal(actual[linked],'M');
  assert(Math.abs(solved[driver]-120)<1e-7);assert(Math.abs(solved[linked]+120)<1e-7);
  assert.deepEqual(solved.filter((_,e)=>e!==driver&&e!==linked),angles.filter((_,e)=>e!==driver&&e!==linked));
  assert.doesNotThrow(()=>finishSeamAssembly(model,[],solved,[join],actual));
});

test('an adaptive cut already closed while other outer edges meet reports its measured direction',()=>{
  const {after:flat,cuts,j}=box(),hinge=flat.segments.at(-3)!;
  const before={...flat,segments:flat.segments.map(s=>s===hinge?{...s,assignment:'M' as const,angle:-65}:s.assignment==='V'?{...s,angle:90}:s)};
  const after={...before,segments:before.segments.map(s=>s.id===hinge.id?{...s,assignment:'V' as const,angle:null}:s)};
  const model=prepareSeamAssembly(after,before),kinds=model.graph.edges_assignment,initial=initializeSeamAngles(model,cuts);
  assert.equal(initial[cuts[0]],0);
  const preview=seamPose(model,cuts,initial).closedAdaptiveCuts!;
  assert.equal(preview.length,1);assert(Math.abs(preview[0].angle+65)<1e-8);
  const direct=finishSeamAssembly(model,cuts,initial,[j]).segments.find(s=>s.id===hinge.id)!;
  assert.equal(direct.assignment,'M');assert.equal(direct.angle,preview[0].angle);
  const solved=solveSeamJoins(model,cuts,initial,[],[j]),actual=seamResultKinds(kinds,initial,solved);
  assert(Math.abs(solved[cuts[0]]+65)<1e-8);assert.equal(actual[cuts[0]],'M');
  assert.doesNotThrow(()=>finishSeamAssembly(model,cuts,solved,[j],actual));
});

test('a reversal can close the first selected seam while another stays open, then finish the full sheet',()=>{
  const before=blankDoc('三排独立纸面',80,120);
  const hinges=[line([40,0],[40,40],'M',-45),line([40,40],[40,80],'V',0),line([40,80],[40,120],'V',0)];
  const after={...before,segments:[...before.segments,...hinges,line([0,40],[80,40],'F',0),line([0,80],[80,80],'F',0)]};
  const model=prepareSeamAssembly(after,before,undefined,{point:[10,20],matrix:[1,0,0,1,0,0]});
  const kinds=model.graph.edges_assignment,cuts=kinds.flatMap((k,e)=>k==='F'?[e]:[]);
  const [fixed,middle,top]=hinges.map(s=>model.edgeSources.findIndex(ids=>ids.includes(s.id)));
  const ends=cuts.filter(e=>model.graph.edges_vertices[e].every(v=>model.graph.vertices_coords[v][0]>=40))
    .sort((a,b)=>model.graph.vertices_coords[model.graph.edges_vertices[a][0]][1]-model.graph.vertices_coords[model.graph.edges_vertices[b][0]][1]);
  const pairs=ends.map(edge=>({a:{edge,face:model.owners[edge][0]},b:{edge,face:model.owners[edge][1]},reverse:false}));
  const initial=initializeSeamAngles(model,cuts),part=solveSeamJoins(model,cuts,initial,[middle],[pairs[0]]);
  const firstKinds=seamResultKinds(kinds,initial,part);
  assert.equal(firstKinds[middle],'M');assert.equal(firstKinds[top],'V');
  assert(Math.abs(part[middle]+45)<1e-8);assert.equal(part[fixed],-45);assert.equal(part[top],0);
  const preview=seamPose(model,cuts,part,firstKinds);
  assert(preview.closedAdaptiveCuts!.some(c=>c.edge===ends[0]));
  assert(!preview.closedAdaptiveCuts!.some(c=>c.edge===ends[1]));
  assert.throws(()=>finishSeamAssembly(model,cuts,part,[pairs[0]],firstKinds),/切缝仍然张开/);
  const done=solveSeamJoins(model,cuts,part,[top],pairs,[],firstKinds),lastKinds=seamResultKinds(firstKinds,part,done);
  assert(Math.abs(done[top]+45)<1e-8);assert.equal(lastKinds[top],'M');
  assert.doesNotThrow(()=>finishSeamAssembly(model,cuts,done,pairs,lastKinds));
});

test('sub-tolerance sign differences at an adaptive flat seam do not reverse its type',()=>{
  const before=blankDoc('接近平整的接缝',100,80),hinge=line([50,0],[50,80],'V',2e-7);
  before.segments.push(hinge);
  const after={...before,segments:before.segments.map(s=>s===hinge?{...s,assignment:'M' as const,angle:null}:s)};
  const model=prepareSeamAssembly(after,before),kinds=model.graph.edges_assignment,e=kinds.indexOf('M'),cuts=[e];
  const initial=initializeSeamAngles(model,cuts),join={a:{edge:e,face:model.owners[e][0]},b:{edge:e,face:model.owners[e][1]},reverse:false};
  assert.deepEqual(seamPose(model,cuts,initial).closedAdaptiveCuts,[{edge:e,angle:0}]);
  const solved=solveSeamJoins(model,cuts,initial,[],[join]),actual=seamResultKinds(kinds,initial,solved);
  assert.equal(solved[e],0);assert.equal(actual[e],'M');
  assert.doesNotThrow(()=>finishSeamAssembly(model,cuts,solved,[join],actual));
});

test('at a closed neutral half-turn the preview and direct apply use the same chosen mountain or valley',()=>{
  const before=blankDoc('可选择赋型的平叠切口',100,80);
  const hinge=line([50,0],[50,80],'M',-180);before.segments.push(hinge);
  const after={...before,segments:before.segments.map(s=>s===hinge?{...s,assignment:'F' as const,angle:0}:s)};
  const model=prepareSeamAssembly(after,before),e=model.graph.edges_assignment.indexOf('F'),cuts=[e];
  const initial=initializeSeamAngles(model,cuts);
  for(const kind of ['M','V']){
    const kinds=model.graph.edges_assignment.slice();kinds[e]=kind;
    const angle=kind==='M'?-180:180;
    assert.deepEqual(seamPose(model,cuts,initial,kinds).closedAdaptiveCuts,[{edge:e,angle}]);
    const direct=finishSeamAssembly(model,cuts,initial,[],kinds).segments.find(s=>s.id===hinge.id)!;
    assert.equal(direct.assignment,kind);assert.equal(direct.angle,angle);
  }
});
