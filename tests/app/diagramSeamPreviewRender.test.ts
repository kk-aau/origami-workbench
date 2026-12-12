import assert from 'node:assert/strict';
import test from 'node:test';
import type {FoldGraph} from '../../src/core/types';
import type {RigidFoldPoint3 as Vec} from '../../src/core/rigidFoldGeometry';
import {defaultModelView} from '../../src/app/modelViewState';
import {defaultDiagramLineDefaults} from '../../src/app/diagramLineStyles';
import {projectSeamPaper,seamBankInk,seamHingePaintOrder,type SeamPreviewAppearance} from '../../src/app/diagramSeamPreviewRender';
import {prepareSeamAssembly,seamPose,type SeamPose} from '../../src/app/diagramSeamAssembly';
import {blankDoc,line} from '../../src/app/state';
import {createDiagramSpatialPose} from '../../src/app/diagramSpatialPose';
import {diagramSpatialFaceColor} from '../../src/app/diagramSpatialAppearance';
import type {DiagramPose} from '../../src/app/diagramProject';

const camera={yaw:0,elevation:0},center:Vec=[0,0,0];
const settings=():SeamPreviewAppearance=>({view:defaultModelView(),lineDefaults:defaultDiagramLineDefaults(),paper:{x:0,y:0,width:100,height:100}});
const panel=(left:number,right:number,z:(x:number)=>number,bottom=10):Vec[]=>[[left,0,z(left)],[right,0,z(right)],[right,bottom,z(right)],[left,bottom,z(left)]];
function fixture(rings:Vec[][][]){
  const graph:FoldGraph={vertices_coords:[],edges_vertices:[],edges_assignment:[],edges_foldAngle:[],faces_vertices:[],faces_holes:[]};
  const pose:SeamPose={faces:rings.map((r,face)=>({face,rings:r})),banks:[]};
  for(const [face,parts] of rings.entries()){
    const indexed=parts.map(ring=>ring.map(p=>graph.vertices_coords.push([p[0],p[1]])-1));
    graph.faces_vertices!.push(indexed[0]);graph.faces_holes!.push(indexed.slice(1));
    indexed.forEach((ring,k)=>ring.forEach((v,i)=>{
      const j=(i+1)%ring.length,edge=graph.edges_vertices.push([v,ring[j]])-1;
      graph.edges_assignment.push('B');graph.edges_foldAngle.push(0);pose.banks.push({face,edge,a:parts[k][i],b:parts[k][j],materialSide:1});
    }));
  }
  return {graph,pose};
}
test('a small paper behind a slanted panel remains behind at its actual location even when its average depth is nearer',()=>{
  const {graph,pose}=fixture([[panel(0,100,x=>x)],[panel(80,90,()=>70)]]);
  const paper=projectSeamPaper(pose,graph,settings(),camera,center);
  assert.deepEqual(paper.faces.map(f=>f.id),[1,0]);
  assert.equal(paper.faces.reduce((n,f)=>n+f.mask.length,0),0);
});
test('intersecting planes change visibility at their intersection and a holed occluder retains its complete contour',()=>{
  const hole=panel(6,8,()=>5,5).map(([x,y,z])=>[x,y+2,z] as Vec).reverse();
  const {graph,pose}=fixture([[panel(0,10,x=>x)],[panel(0,10,()=>5),hole]]);
  const paper=projectSeamPaper(pose,graph,settings(),camera,center);
  const top=paper.faces.at(-1)!,cover=top.mask[0];
  assert.equal(cover.face,paper.faces[0].id);
  assert.deepEqual([...new Set(cover.polygon!.map(([x])=>x))].sort((a,b)=>a-b),top.id===1?[5,10]:[0,5]);
  assert.equal(paper.faces.find(f=>f.id===1)!.path.split('M').length,3);
  const xray=settings();xray.view.xray=true;
  assert.ok(projectSeamPaper(pose,graph,xray,camera,center).faces.every(f=>!f.mask.length));
});
test('a rigid face keeps its own print after the two sides of a CP vertex open independently, including from the back',()=>{
  const {graph,pose}=fixture([[panel(0,10,()=>0)],[panel(0,10,()=>0)]]);
  graph.faces_vertices![1]=[...graph.faces_vertices![0]];
  pose.faces[1].rings[0]=pose.faces[1].rings[0].map(([x,y,z])=>[x+19,y+3,z]);
  const s=settings();s.patterns={front:'data:image/png;base64,front',back:'data:image/png;base64,back'};
  const matrix=(html:string)=>html.match(/matrix\(([^)]+)\)/)![1].split(' ').map(Number);
  const render=()=>projectSeamPaper(pose,graph,s,camera,center);
  const front=render();assert.deepEqual(matrix(front.faces[0].print),[1,0,0,1,0,0]);
  assert.deepEqual(matrix(front.faces[1].print),[1,0,0,1,19,3]);
  assert.equal(front.printDefs.match(/<image /g)?.length,2);
  s.view.side='back';const back=render();assert.ok(back.faces.every(f=>!f.front&&f.print.includes('scale(-1 1)')));
});
test('fold inks follow the completed signed angle, real boundary pen and existing-crease visibility',()=>{
  const {graph,pose}=fixture([[panel(0,10,()=>0)]]),s=settings(),b=projectSeamPaper(pose,graph,s,camera,center).banks[0];
  s.lineDefaults.boundary={color:'#6023b4',width:2.1,strokePattern:'dashed',globalFields:['color','width','strokePattern']};
  const boundary=seamBankInk(b,graph,0,0,false,s,1);
  assert.equal(boundary.stroke,'#6023b4');assert.ok(Math.abs(boundary.strokeWidth-4.05)<1e-12);
  assert.equal(boundary.strokeDasharray,undefined);
  graph.edges_assignment[b.bank.edge]='M';s.view.showExistingCreases=false;
  for(const [angle,style] of [[-80,'mountain'],[80,'valley'],[0,'crease']] as const){
    const paint=seamBankInk(b,graph,angle,0,false,s,1);
    assert.equal(paint.style,style);assert.equal(paint.opacity,angle?1:0);
  }
  assert.equal(seamBankInk(b,graph,80,80,false,s,1).style,'boundary');
  assert.equal(seamBankInk(b,graph,80,0,true,s,1).style,'boundary');
});
test('cut banks do not acquire an intact 180-degree contact preference',()=>{
  const a={face:0,edge:0,a:[0,0,0] as Vec,b:[1,0,0] as Vec,materialSide:1 as const};
  const pose:SeamPose={faces:[],banks:[a,{...a,face:1,materialSide:-1}]};
  const rank=(angle:number,cut=false)=>seamHingePaintOrder(pose,new Set(cut?[0]:[]),[angle],()=>0);
  assert.equal(rank(-180)(0,1,true,false),1);assert.equal(rank(180)(0,1,true,false),-1);
  assert.equal(rank(-180)(0,1,false,true),-1);assert.equal(rank(-180,true)(0,1,true,false),0);
});
test('the working mountain or valley drives crease ink before applying a direction change, including a flat hinge',()=>{
  const {graph,pose}=fixture([[panel(0,10,()=>0)]]);
  const s=settings(),bank=projectSeamPaper(pose,graph,s,camera,center).banks[0];
  graph.edges_assignment[bank.bank.edge]='M';
  s.view.showExistingCreases=false;
  const ink=(angle:number,prior:number,kind:string)=>seamBankInk(bank,graph,angle,prior,false,s,1,kind);
  assert.equal(ink(-60,-60,'M').style,'boundary');
  assert.equal(ink(60,-60,'V').style,'valley');
  assert.equal(ink(0,0,'V').style,'valley');assert.equal(ink(0,0,'V').opacity,1);
  assert.equal(ink(0,0,'M').opacity,0);
  graph.edges_assignment[bank.bank.edge]='F';
  assert.equal(ink(0,0,'M').style,'mountain');
  assert.equal(ink(0,0,'F').style,'crease');
});
test('from the same spatial camera opaque front/back shading matches the main drawing with view and illustration rotation',()=>{
  const doc=blankDoc('折角',100,100);doc.segments.push(line([50,0],[50,100],'M',-112));
  const main:DiagramPose={sourceDoc:doc,sourceRevision:0,sourceStateId:'cp',...createDiagramSpatialPose(doc,0,undefined,undefined,{yaw:16,elevation:33})};
  const model=prepareSeamAssembly(doc,doc,main),pose=seamPose(model,[],model.initialAngles);
  for(const side of ['front','back'] as const){
    const s=settings();s.view={...s.view,side,rotation:32,colors:{front:'#987622',back:'#6a91b4',line:'#331199'}};s.drawingRotation=27;
    const scene=projectSeamPaper(pose,model.graph,s,main.spatial!.camera,center);
    const mainColor=diagramSpatialFaceColor(main,s.view)!;
    for(const f of scene.faces)assert.equal(f.fill,mainColor(f.id,f.front?s.view.colors!.front:s.view.colors!.back));
  }
});
