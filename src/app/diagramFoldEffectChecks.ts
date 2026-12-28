import {buildDiagramPoseDocFold} from './diagramFoldGeometry';
import type {DiagramProject} from './diagramProject';
import type {Point,Segment} from '../core/types';
import {buildDiagramFold,distance,polygonArea} from '../core/geometry';
import {isDiagramCPExistingLine} from './diagramAnnotations';
import {diagramStepLayerPlan} from './diagramStepInheritance';
import {relativeLayerConstraintsMatch} from '../core/relativeLayerConstraints';
import {applyDiagramFoldMatrix,diagramFoldStartingFace,diffDiagramFoldCP,mapDiagramFoldLines} from './diagramFoldLink';

export type DiagramResultConfig={
  step:number;result:'drawn'|'fixed'|'solved'|'deleted'|'fixed-required';effect:'precrease'|'fold'|'any';
  style:'valley'|'mountain'|'any';x:number;y:number;x1:number;y1:number;x2:number;y2:number;
  tolerance:number;checkLine:boolean;checkSide:boolean;layerCount?:number;requireStackTurn?:boolean;requireTopLayer?:boolean;
  foldedFaces?:string;
};

// A crossing with an older crease can split one drawing into several CP edges.
function covers(parts:Pick<Segment,'a'|'b'>[],a:Point,b:Point,tolerance:number){
  const length=distance(a,b);
  if(!length||!parts.length)return false;
  const dx=(b[0]-a[0])/length,dy=(b[1]-a[1])/length;
  const along=([x,y]:Point)=>(x-a[0])*dx+(y-a[1])*dy;
  const across=([x,y]:Point)=>Math.abs((x-a[0])*dy-(y-a[1])*dx);
  const spans=parts.map(s=>[along(s.a),along(s.b)].sort((l,r)=>l-r)).sort((l,r)=>l[0]-r[0]);
  return parts.every(s=>across(s.a)<=tolerance&&across(s.b)<=tolerance)&&
    Math.abs(spans[0][0])<=tolerance&&Math.abs(spans[spans.length-1][1]-length)<=tolerance&&
    spans.every(([start,end],i)=>end>start&&(!i||Math.abs(start-spans[i-1][1])<1e-5));
}

export function checkDiagramResult(project:DiagramProject,c:DiagramResultConfig):boolean{
  const step=project.steps[c.step-1],next=project.steps[c.step],solved=c.result==='solved';
  if(!step||project.activeStepId!==(solved?next:step)?.id)return false;
  if(c.result==='deleted'&&project.steps.length!==c.step)return false;
  const before=project.states.find(s=>s.id===step.beforeId),after=project.states.find(s=>s.id===step.afterId);
  if(!before||!after)return false;
  const link=step.foldLink,fixed=link?.fixed;
  if(c.requireTopLayer&&(!c.checkLine||c.layerCount!==1))return false;
  let topFace:number|undefined;
  let selectedTurn:{faces:Set<number>;a:Point;b:Point}|undefined;
  if(c.foldedFaces&&(!c.checkLine||!c.layerCount))return false;
  if(c.result==='fixed-required'&&(!link?.enabled||fixed))return false;
  try{
    if(c.checkLine){
      const lines=step.annotations?.filter(a=>a.kind==='line'&&!isDiagramCPExistingLine(a));
      if(!link?.enabled||lines?.length!==1||lines[0].kind!=='line')return false;
      const line=lines[0],pre=line.foldAction==='precrease',style=line.style;
      if((style!=='valley'&&style!=='mountain')||(c.style!=='any'&&style!==c.style)||
        (c.effect!=='any'&&c.effect!==(pre?'precrease':'fold')))return false;
      const a:Point=[c.x1,c.y1],b:Point=[c.x2,c.y2],tol=c.tolerance+1e-6;
      const edges=diffDiagramFoldCP(before.doc,after.doc),intent=link.precreases??[];
      const assignment=style==='valley'?'V':'M';
      if(c.layerCount){
        if(!step.pose||!Number.isInteger(c.layerCount)||c.layerCount<1||line.sinkFold||
          (line.foldAngle!==undefined&&line.foldAngle!==180)||!covers([line],a,b,tol))return false;
        // Replay the saved material selection even if the user changed the layer picker afterwards.
        const scope=line.foldFaces?{...link,layers:'selected' as const,selectedFaces:line.foldFaces}:link;
        const mapped=mapDiagramFoldLines(step.pose,[line],scope,before);
        const faces=new Set(mapped.preview.map(piece=>piece.face));
        if(c.foldedFaces){
          const labels=c.foldedFaces.trim().split(/[、,，\s]+/);
          if(pre||labels.length!==faces.size||new Set(labels).size!==faces.size||
            !labels.every(label=>/^F[1-9]\d*$/.test(label)&&faces.has(Number(label.slice(1))-1))||
            line.foldFaces?.length!==faces.size||!!line.opensFlatHinge!==!!mapped.openings.length)return false;
          selectedTurn={faces,a:line.a,b:line.b};
        }
        if(faces.size!==c.layerCount||(!selectedTurn&&mapped.openings.length)||
          ![...faces].every(face=>covers(mapped.preview.filter(piece=>piece.face===face),a,b,tol)))return false;
        if(c.requireTopLayer){
          if(pre||step.pose.result.layers.status!=='solved'||mapped.preview.some(p=>p.visibility!=='visible'))return false;
          topFace=mapped.preview[0].face;
          const all=mapDiagramFoldLines(step.pose,[line],{...link,layers:'all'},before);
          if(!all.preview.some(p=>p.face!==topFace&&p.visibility==='hidden'))return false;
        }
        // Each reflected face may reverse the assignment. Allow CP intersections to subdivide a stroke.
        const matches=(actual:Segment[],expected:Segment[])=>{
          const remaining=new Set(actual);
          for(const part of expected){
            const pieces=[...remaining].filter(edge=>edge.assignment===part.assignment&&edge.angle===part.angle&&
              [edge.a,edge.b].every(p=>distance(part.a,p)+distance(p,part.b)<=distance(part.a,part.b)+1e-7));
            if(!covers(pieces,part.a,part.b,1e-5))return false;
            for(const edge of pieces)remaining.delete(edge);
          }
          return !remaining.size;
        };
        if(!matches(edges,mapped.segments)||!matches(intent,mapped.precreases))return false;
      }else{
        if(!covers(edges,a,b,tol)||!edges.every(s=>s.assignment===(pre?'F':assignment)&&s.angle===(pre?0:assignment==='V'?180:-180)))return false;
        if(pre?(!covers(intent,a,b,tol)||!intent.every(s=>s.assignment===assignment)):intent.length>0)return false;
      }
    }
    if(c.result==='fixed'||c.checkSide){
      if(!link?.enabled||!fixed)return false;
      const graph=buildDiagramFold(after.doc).graph;
      const root=diagramFoldStartingFace(after.doc,fixed,graph);
      if(c.checkSide){
        if(root!==diagramFoldStartingFace(after.doc,{...fixed,target:undefined,point:[c.x,c.y]},graph))return false;
      }
    }
    if(!solved)return true;
    const pose=next?.pose;
    if(!pose||pose.sourceStateId!==after.id||pose.sourceRevision!==after.revision||
       pose.result.geometry.status!=='ready'||pose.result.layers.status!=='solved')return false;
    const graph=buildDiagramPoseDocFold(after.doc,pose).graph,{vertices,faces}=pose.result.geometry;
    if(!vertices.length||vertices.length!==graph.vertices_coords.length||JSON.stringify(faces)!==JSON.stringify(graph.faces_vertices))return false;
    if(selectedTurn){
      if(!step.pose||!fixed||!c.checkSide||pose.result.layers.selfDiagnosis?.status!=='verified')return false;
      // Opening a hinge merges faces. Track material vertices across the change in topology.
      const old=step.pose.result.geometry,cp=buildDiagramPoseDocFold(before.doc,step.pose).graph.vertices_coords;
      const {a,b,faces:chosen}=selectedTurn,len=distance(a,b),nx=(a[1]-b[1])/len,ny=(b[0]-a[0])/len;
      const offset=([x,y]:Point)=>(x-a[0])*nx+(y-a[1])*ny;
      const anchor=offset(applyDiagramFoldMatrix(fixed.matrix,[c.x,c.y]));
      if(Math.abs(anchor)<1e-5)return false;
      const moved=new Set<number>();
      for(const [i,face] of old.faces.entries()){
        for(const v of face){
          const p=old.vertices[v],d=offset(p),turn=chosen.has(i)&&d*anchor<0;
          const expected:Point=turn?[p[0]-2*d*nx,p[1]-2*d*ny]:p;
          if(turn&&Math.abs(d)>1e-5)moved.add(i);
          const w=graph.vertices_coords.findIndex(q=>distance(q,cp[v])<1e-5);
          if(w<0||!(distance(vertices[w],expected)<1e-5))return false;
        }
      }
      if(moved.size!==chosen.size||graph.edges_vertices.some(([i,j])=>
        Math.abs(distance(vertices[i],vertices[j])-distance(graph.vertices_coords[i],graph.vertices_coords[j]))>1e-5))return false;
    }
    if(c.requireStackTurn){
      if(!step.pose||pose.result.layers.selfDiagnosis?.status!=='verified')return false;
      const plan=diagramStepLayerPlan(step.pose,after.doc,pose.result);
      if(!plan.turned.length||!relativeLayerConstraintsMatch(vertices,faces,pose.result.layers.faceOrders??[],[...plan.stationary,...plan.turned]))return false;
    }
    // A fully flat fold reverses orientation across each active hinge.
    if(c.checkLine){
      const signs=faces.map(face=>Math.sign(polygonArea(face.map(v=>vertices[v]))*polygonArea(face.map(v=>graph.vertices_coords[v]))));
      if(!signs.length||signs.some(sign=>!sign))return false;
      if(topFace!==undefined&&step.pose){
        // Match unchanged sheets by material coordinates, since a new crease renumbers faces.
        const old=step.pose.result.geometry,cp=buildDiagramPoseDocFold(before.doc,step.pose).graph.vertices_coords;
        const split=new Set(faces.keys());
        for(const [i,face] of old.faces.entries()){
          if(i===topFace)continue;
          const same=faces.findIndex((candidate,j)=>split.has(j)&&candidate.length===face.length&&
            face.every(v=>candidate.some(w=>distance(cp[v],graph.vertices_coords[w])<1e-5&&distance(old.vertices[v],vertices[w])<1e-5)));
          if(!split.delete(same))return false;
        }
        // The old diagonal already reverses orientation. Check the newly split sheet itself.
        if(split.size!==2||new Set([...split].map(i=>signs[i])).size!==2)return false;
      }
      const hasFold=after.doc.segments.some(s=>s.assignment==='M'||s.assignment==='V');
      if(hasFold!==signs.some(sign=>sign!==signs[0]))return false;
    }
    if(fixed){
      const root=diagramFoldStartingFace(after.doc,fixed,graph);
      if(!faces[root].every(v=>distance(vertices[v],applyDiagramFoldMatrix(fixed.matrix,graph.vertices_coords[v]))<1e-5))return false;
    }
    return true;
  }catch{
    // Incomplete or ambiguous CP edits cannot satisfy a lesson.
    return false;
  }
}
