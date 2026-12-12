import type {Doc,Point,Segment} from '../core/types';
import {epsilonFor} from '../core/geometry';
import {materialLineVertices} from './diagramMaterialLineCoordinates';
import {setDiagramStartingFace as setStartingFace} from './diagramFoldSettings';
import {normalizeDiagramCP} from './diagramCP';
import {updateDiagramAnnotations,updateDiagramCP,updateDiagramFoldLink,type DiagramProject,type DiagramPose,type DiagramCPState,type DiagramStep} from './diagramProject';
import {isDiagramCPExistingLine,isDiagramCPLine,type DiagramAnnotation,type DiagramLineAnnotation} from './diagramAnnotations';
import type {DiagramFoldLinkSettings,DiagramFoldPreviewSegment} from './diagramFoldLinkTypes';
import {diagramFoldBackgroundLines,diagramFoldPreviewAttributes,diagramFoldPreviewAppearanceSegments} from './diagramDrawing';
import {modelProjection} from './modelProjection';
import type {ModelViewState} from './modelViewState';
import {defaultDiagramStrokePattern,defaultDiagramLineDefaults} from './diagramLineStyles';
import {buildDiagramSinkSegments} from './diagramSinkFold';
import {diagramIllustrationMesh} from './diagramIllustrationMesh';
import {applyDiagramFoldSegments,diffDiagramFoldCP,subtractDiagramFoldSegments,intersectDiagramFoldSegments,retainDiagramPrecreaseIntents,mapDiagramFoldLines,projectDiagramFoldCP,diagramFoldStartingFace} from './diagramFoldLink';

export const defaultDiagramFoldLink=():DiagramFoldLinkSettings=>({enabled:false,layers:'top',selectedFaces:[]});
export const isLinkedFoldLine=(a:DiagramAnnotation):a is DiagramLineAnnotation=>a.kind==='line'&&(a.style==='valley'||a.style==='mountain');
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function context(project:DiagramProject,stepId:string){
  const step=project.steps.find(s=>s.id===stepId);if(!step)throw new Error('找不到折叠步骤。');
  const before=project.states.find(s=>s.id===step.beforeId)!,after=project.states.find(s=>s.id===step.afterId)!;
  if(!step.pose||step.pose.sourceStateId!==before.id)throw new Error('请先计算操作前 CP，再联动本步折线。');
  return {step,before,after,pose:step.pose};
}
function cleanFixed(doc:Doc,settings:DiagramFoldLinkSettings):Doc {
  return settings.fixed?setStartingFace(doc,diagramFoldStartingFace(doc,settings.fixed)):doc;
}

type SinkRim = {segments:Segment[]; faces:Set<number>; creases?:DiagramLineAnnotation['sinkCreases']};
function sinkSegments(doc:Doc,pose:DiagramPose,rim:SinkRim){
  return buildDiagramSinkSegments(doc,rim.segments,()=>{
    const {baseGraph}=diagramIllustrationMesh(pose);
    return baseGraph.edges_vertices.flatMap(([a,b],e)=>{
      if(baseGraph.edges_assignment[e]!=='B'||!baseGraph.edges_faces?.[e]?.some(f=>rim.faces.has(f)))return [];
      return [{id:`sink-paper:${e}`,a:baseGraph.vertices_coords[a],b:baseGraph.vertices_coords[b],assignment:'B' as const,angle:0}];
    });
  },rim.creases);
}

/** Rebuild editable operation handles without changing physical CP rendering.
 * The ordinary preview intentionally displays only actual changes/F marks.
 * A private projection adds unchanged old-MV instructions to the saved handles,
 * so refreshing/adopting cannot discard a lower layer's return instruction. */
function operationPreview(pose:DiagramPose,before:DiagramCPState,after:Doc,precreases:Segment[]=[],annotations:DiagramAnnotation[]=[],openingHandles?:Parameters<typeof projectDiagramFoldCP>[5]){
  const retained=retainDiagramPrecreaseIntents(before.doc,after,precreases),mapped=projectDiagramFoldCP(pose,before.doc,after,before,retained,openingHandles);
  const returning=intersectDiagramFoldSegments(after,retained,after.segments.filter(s=>s.assignment==='M'||s.assignment==='V'));
  if(!returning.length)return mapped;
  const probe:Doc={...after,segments:[...after.segments.filter(s=>s.assignment==='B').map((s,i)=>({...s,id:`return-probe-boundary-${i}`})),
    ...returning.map((s,i)=>({...s,id:`return-probe-mark-${i}`,assignment:'F' as const,angle:0}))]};
  const extra=projectDiagramFoldCP(pose,before.doc,probe,before,returning);
  // In the private F probe an unchanged MV hinge looks like an unfolding.
  // The authoritative after CP still keeps that MV: present its retained
  // press-and-return intent as a precrease, rather than dropping this bank.
  const parts=extra.preview.filter(part=>part.existing===false||part.unfolding)
    .map((part):DiagramFoldPreviewSegment=>part.unfolding
      ?{...part,style:part.style==='valley'?'mountain':'valley',existing:false,unfolding:false}
      :part);
  const eps=Math.max(1e-6,Math.max(before.doc.paper.width,before.doc.paper.height)*1e-8);
  const overlaps=(a:{a:Point;b:Point},b:{a:Point;b:Point})=>{
    const dx=a.b[0]-a.a[0],dy=a.b[1]-a.a[1],length=Math.hypot(dx,dy);if(length<=eps)return false;
    if([b.a,b.b].some(p=>Math.abs(dx*(p[1]-a.a[1])-dy*(p[0]-a.a[0]))>eps*length))return false;
    const along=(p:Point)=>((p[0]-a.a[0])*dx+(p[1]-a.a[1])*dy)/length;
    return Math.min(length,Math.max(along(b.a),along(b.b)))-Math.max(0,Math.min(along(b.a),along(b.b)))>eps;
  };
  const covered=(part:DiagramFoldPreviewSegment)=>annotations.some(a=>{
    if(a.kind!=='line'||a.foldAction!=='precrease'||a.foldFaces&&!a.foldFaces.includes(part.face)||!overlaps(a,part))return false;
    // Explicit material ownership survives a front/back paint change. Screen
    // style alone cannot discard a selected returning bank of the same hinge.
    if(a.style!==part.style&&!a.foldFaces?.includes(part.face))return false;
    const dx=a.b[0]-a.a[0],dy=a.b[1]-a.a[1],length=Math.hypot(dx,dy);
    return [part.a,part.b].every(p=>{const t=((p[0]-a.a[0])*dx+(p[1]-a.a[1])*dy)/length;return t>=-eps&&t<=length+eps;});
  });
  // The same old hinge has two material banks. Keep the bank(s) explicitly
  // chosen by an existing handle; only ledger-only imports need both projected
  // possibilities reconstructed. Never manufacture an extra selected layer.
  const owned=parts.filter(covered),extraPreview=parts.filter(part=>covered(part)||!owned.some(other=>overlaps(part,other)));
  return {preview:[...mapped.preview,...extraPreview],warnings:[...new Set([...mapped.warnings,...extra.warnings])]};
}

/** One history transaction: remove only the previously owned geometry, restore
 * source creases covered by reassignment, and map the current drawing again. */
export function reconcileDiagramFoldAnnotations(project:DiagramProject,stepId:string,annotations:DiagramAnnotation[],settings?:DiagramFoldLinkSettings,sourceIds?:ReadonlyMap<string,string>):DiagramProject {
  const original=project.steps.find(s=>s.id===stepId)!;
  const config=settings??original.foldLink??defaultDiagramFoldLink();
  if(!config.enabled)return updateDiagramAnnotations(project,stepId,annotations);
  if(!settings&&same((original.annotations??[]).filter(isLinkedFoldLine),annotations.filter(isLinkedFoldLine)))return updateDiagramAnnotations(project,stepId,
    [...annotations.filter(a=>!isDiagramCPExistingLine(a)),...(original.annotations??[]).filter(isDiagramCPExistingLine)]);
  const {before,after,pose}=context(project,stepId);
  // Hand-authored F marks belong to the CP. Only generated presses and
  // openings may restore the material underneath when their drawing moves.
  const previousOpenings=ownedFlatOpenings(after.doc,config);
  const ledger=config.generated??[],owned=[...ledger.filter(s=>s.assignment!=='F'),
    ...previousOpenings,
    ...intersectDiagramFoldSegments(after.doc,ledger.filter(s=>s.assignment==='F'),config.precreases??[])];
  let baseline=subtractDiagramFoldSegments(after.doc,owned);
  if(owned.length){
    const originals=config.generatedOriginals??diffDiagramFoldCP(subtractDiagramFoldSegments(before.doc,owned,false),before.doc);
    baseline=applyDiagramFoldSegments(baseline,originals);
  }
  const sinkRims=new Map<string,SinkRim>();
  const previousSinks=new Map((original.annotations??[]).filter((a):a is DiagramLineAnnotation=>a.kind==='line'&&!!a.sinkFold).map(a=>[a.id,a]));
  const oldLines=new Map((original.annotations??[]).filter((a):a is DiagramLineAnnotation=>isLinkedFoldLine(a)||isDiagramCPExistingLine(a)).map(line=>[line.id,line]));
  const mappedSegments:Segment[]=[],openings:Segment[]=[],intent:Segment[]=[],nextAnnotations=annotations.filter(a=>!isDiagramCPExistingLine(a)).map(annotation=>{
    if(!isLinkedFoldLine(annotation))return annotation;
    const previous=annotation.sinkFold?previousSinks.get(annotation.id):undefined;
    if(previous?.sinkAssignment&&previous.style!==annotation.style&&previous.sinkAssignment===annotation.sinkAssignment){
      annotation={...annotation,sinkAssignment:previous.sinkAssignment==='M'?'V':'M'};
    }
    const effective=annotation.foldFaces?{...config,layers:'selected' as const,selectedFaces:annotation.foldFaces}:config;
    // An explicitly empty material range is a dormant crease. Keep its drawing
    // handle, but remove previously generated CP geometry until a range is
    // explicitly reapplied. Ordinary movement must not activate other layers.
    if(annotation.foldFaces&&!annotation.foldFaces.length)return annotation;
    const old=oldLines.get(sourceIds?.get(annotation.id)??annotation.id);
    const sameRoute=old&&same(old.a,annotation.a)&&same(old.b,annotation.b)&&old.sinkFold===annotation.sinkFold;
    const sameStroke=sameRoute&&same(old.foldFaces,annotation.foldFaces)&&old.style===annotation.style&&old.foldAngle===annotation.foldAngle&&old.foldAction===annotation.foldAction;
    const prior=sameStroke?(old.opensFlatHinge?previousOpenings:[]):undefined;
    const mapped=mapDiagramFoldLines(pose,[annotation],effective,before,original.paperStates?.active==='pulled'?[]:prior);
    // Repainting an existing handle retains its saved material geometry.
    // New strokes, moves and newly targeted faces keep their new mapping.
    if(sameRoute&&annotation.foldFaces?.length&&annotation.foldFaces.every(face=>old.foldFaces?.includes(face))&&!annotation.sinkFold){
      const anchors=materialLineVertices(after.doc,mapped.segments,epsilonFor(after.doc));
      for(const piece of [...mapped.segments,...mapped.precreases,...mapped.openings]){
        piece.a=anchors.get(piece.a.join(','))??piece.a;
        piece.b=anchors.get(piece.b.join(','))??piece.b;
      }
    }
    openings.push(...mapped.openings);
    if(mapped.openings.length)annotation={...annotation,opensFlatHinge:true};
    else if(annotation.opensFlatHinge){annotation={...annotation};delete annotation.opensFlatHinge;}
    if(annotation.sinkFold){
      const group=annotation.sinkGroup??annotation.id;
      const rim=sinkRims.get(group)??{segments:[],faces:new Set<number>(),creases:annotation.sinkCreases};
      rim.segments.push(...mapped.sinkRim.map(part=>part.segment));
      for(const face of annotation.foldFaces??mapped.sinkRim.map(part=>part.face))rim.faces.add(face);
      sinkRims.set(group,rim);
    }else mappedSegments.push(...mapped.segments);
    intent.push(...mapped.precreases);
    // Existing linked creases retain their material identities even when moved
    // temporarily outside the paper. Newly drawn creases capture only faces
    // actually included by the chosen layer range, after clipping/filtering.
    const faces=[...new Set((annotation.sinkFold?mapped.sinkRim:mapped.preview).map(part=>part.face))].sort((a,b)=>a-b);
    if(!annotation.foldFaces&&faces.length)annotation={...annotation,foldFaces:faces};
    const assignment=annotation.sinkFold?mapped.sinkRim[0]?.segment.assignment:mapped.segments[0]?.assignment;
    if(annotation.sinkFold&&!annotation.sinkAssignment&&(assignment==='M'||assignment==='V'))annotation={...annotation,sinkAssignment:assignment};
    return annotation;
  });
  // A precrease never unfolds a previously folded edge. Actual folds drawn in
  // this step also take precedence over a coincident precrease instruction.
  const active=mappedSegments.filter(s=>s.assignment!=='F'),flat=mappedSegments.filter(s=>s.assignment==='F');
  const retained=subtractDiagramFoldSegments({...baseline,segments:flat},[...baseline.segments.filter(s=>['M','V','U'].includes(s.assignment)),...active],false).segments;
  let result=applyDiagramFoldSegments(baseline,[...retained,...openings,...active]);
  for(const rim of sinkRims.values())result=applyDiagramFoldSegments(result,sinkSegments(result,pose,rim));
  const normalized=normalizeDiagramCP(result);
  if(normalized.conflicts)throw new Error('映射折线与现有 CP 赋型冲突，请检查作用纸层。');
  const doc=cleanFixed(normalized.doc,config),generated=diffDiagramFoldCP(baseline,doc).filter(s=>['M','V','U','F'].includes(s.assignment));
  const precreases=retainDiagramPrecreaseIntents(before.doc,doc,intent);
  const ownedOpenings=openings.length?intersectDiagramFoldSegments(doc,generated.filter(s=>s.assignment==='F'),openings):[];
  const inherited=withoutOwnedOpenings(pose,before,doc,ownedOpenings,precreases).preview.filter(p=>p.existing);
  let next=updateDiagramAnnotations(project,stepId,[...nextAnnotations,...previewAnnotations(inherited,stepId,(original.annotations??[]).filter(isDiagramCPExistingLine),nextAnnotations.map(a=>a.id))]);
  if(!same(after.doc,doc))next=updateDiagramCP(next,after.id,doc);
  const {generatedOriginals:_oldOriginals,generatedRevision:_oldRevision,...nextConfig}=config;
  const generatedOriginals=sinkRims.size||ownedOpenings.length?intersectDiagramFoldSegments(baseline,baseline.segments.filter(s=>['M','V','U','F'].includes(s.assignment)),generated):undefined;
  const generatedRevision=next.states.find(state=>state.id===after.id)!.revision;
  return updateDiagramFoldLink(next,stepId,{...nextConfig,drawingVersion:1,generated,...(generatedOriginals?{generatedOriginals,generatedRevision}:{}),...(intent.length||config.precreases?{precreases}:{})});
}

export type DiagramFaceSweep={faces:number[];mode:'add'|'remove'};

/** A sweep applies one direction to all material faces, even if several
 * displayed CP cells resolve to the same face. A single click still toggles. */
export function updateDiagramScopeFaces(previous:number[],hits:readonly number[],mode:DiagramFaceSweep['mode']|'toggle'|'clear'):number[]{
  if(mode==='clear')return previous.length?[]:previous;
  const selected=new Set(previous);
  const remove=mode==='remove'||mode==='toggle'&&hits.every(id=>selected.has(id));
  for(const id of hits){
    if(remove)selected.delete(id);
    else selected.add(id);
  }
  return selected.size===previous.length?previous:[...selected].sort((a,b)=>a-b);
}

/** The layer picker edits either the selection or the defaults for future
 * strokes. Never interpret an empty UI selection as selecting the whole step. */
export function changeDiagramFoldLayerScope(project:DiagramProject,stepId:string,settings:DiagramFoldLinkSettings,annotationIds:readonly string[]=[]):DiagramProject {
  const step=project.steps.find(s=>s.id===stepId);if(!step)throw new Error('找不到折叠步骤。');
  const previous=step.foldLink??defaultDiagramFoldLink();
  if(annotationIds.length){
    const next=reapplyDiagramFoldLayerScope(project,stepId,settings,annotationIds);
    const applied=next.steps.find(s=>s.id===stepId)!;
    // Editing selected handles does not change the next stroke's defaults.
    return updateDiagramFoldLink(next,stepId,{...applied.foldLink!,layers:previous.layers,selectedFaces:previous.selectedFaces});
  }
  let next=project;
  if(previous.enabled&&(step.annotations??[]).some(a=>isLinkedFoldLine(a)&&!a.foldFaces)){
    const {pose,before}=context(project,stepId);
    // Bind legacy unowned handles under the OLD defaults, so drawing another
    // line later cannot accidentally reinterpret them under the new range.
    const annotations=step.annotations!.map(annotation=>{
      if(!isLinkedFoldLine(annotation)||annotation.foldFaces)return annotation;
      const preview=previous.layers==='selected'&&!previous.selectedFaces.length?[]:mapDiagramFoldLines(pose,[annotation],previous,before).preview;
      return {...annotation,foldFaces:[...new Set(preview.map(part=>part.face))].sort((a,b)=>a-b)};
    });
    next=updateDiagramAnnotations(next,stepId,annotations);
  }
  // Changing only a default leaves CP data/revisions, generated geometry and
  // saved poses intact; no reconcile or whole-step geometry rebuild is needed.
  return updateDiagramFoldLink(next,stepId,settings);
}

/** Explicitly apply the current layer range to existing M/V drawing handles.
 * A nonempty ID list targets those handles only; no IDs targets the whole step.
 * Unlike a normal move, this discards the targets' previous material identity,
 * including identities imported from a single-layer CP edit. */
export function reapplyDiagramFoldLayerScope(project:DiagramProject,stepId:string,settings:DiagramFoldLinkSettings,annotationIds:readonly string[]=[]):DiagramProject {
  const step=project.steps.find(s=>s.id===stepId);if(!step)throw new Error('找不到折叠步骤。');
  if(!settings.enabled)return updateDiagramFoldLink(project,stepId,settings);
  const {before,pose}=context(project,stepId);
  // Even clearing the selected range is a CP edit. Verify the current drawing
  // is rigid before restoring/removing any owned CP segments.
  mapDiagramFoldLines(pose,[],{...settings,layers:'all'},before);
  const ids=new Set(annotationIds),targets=new Set((step.annotations??[]).filter(isLinkedFoldLine).filter(a=>!ids.size||ids.has(a.id)).map(a=>a.id));
  const previous=step.foldLink??defaultDiagramFoldLink();
  // Legacy handles without a material ledger still belong to the old range.
  // Capture that range before changing defaults for the targeted handles.
  const unbound=(step.annotations??[]).some(a=>isLinkedFoldLine(a)&&!targets.has(a.id)&&!a.foldFaces);
  const oldContext=unbound?context(project,stepId):undefined;
  const annotations=(step.annotations??[]).map(annotation=>{
    if(!isLinkedFoldLine(annotation))return annotation;
    if(targets.has(annotation.id)){
      const {foldFaces:_oldFaces,...line}=annotation;
      return settings.layers==='selected'&&!settings.selectedFaces.length?{...line,foldFaces:[]}:line;
    }
    if(annotation.foldFaces||!oldContext)return annotation;
    const preview=previous.layers==='selected'&&!previous.selectedFaces.length?[]:mapDiagramFoldLines(oldContext.pose,[annotation],previous,oldContext.before).preview;
    return {...annotation,foldFaces:[...new Set(preview.map(part=>part.face))].sort((a,b)=>a-b)};
  });
  const next=reconcileDiagramFoldAnnotations(project,stepId,annotations,settings);
  // A crease may lie outside the currently chosen paper faces. Preserve that
  // explicit empty range as well, rather than falling back to future defaults.
  const applied=next.steps.find(s=>s.id===stepId)!;
  return updateDiagramAnnotations(next,stepId,(applied.annotations??[]).map(a=>isLinkedFoldLine(a)&&targets.has(a.id)&&!a.foldFaces?{...a,foldFaces:[]}:a));
}

const pointKey=(p:Point)=>p.map(n=>Math.round(n*1e7)/1e7).join(',');
const drawingLineKey=(style:string,a:Point,b:Point)=>style+'|'+[pointKey(a),pointKey(b)].sort().join('|');
function ownedFlatOpenings(doc:Doc,settings:DiagramFoldLinkSettings):Segment[]{
  const hinges=settings.generatedOriginals?.filter(s=>(s.assignment==='M'||s.assignment==='V')&&Math.abs(s.angle??0)===180);
  if(!hinges?.length)return [];
  const flat=(settings.generated??[]).filter(s=>s.assignment==='F');
  return intersectDiagramFoldSegments(doc,intersectDiagramFoldSegments(doc,flat,hinges),doc.segments.filter(s=>s.assignment==='F'));
}
function withoutOwnedOpenings(pose:DiagramPose,before:DiagramCPState,doc:Doc,openings:Segment[],precreases:Segment[]=[]){
  return projectDiagramFoldCP(pose,before.doc,doc,before,precreases,openings.length?{owned:openings}:undefined);
}
/** Recover the selected bank in the drawing's original pose before projecting
 * its material coordinates into the current pose. The other bank is the same
 * physical hinge, not a second independently editable instruction. */
function operationOpeningHandles(sourcePose:DiagramPose,annotations:DiagramAnnotation[],settings:DiagramFoldLinkSettings,openings:Segment[]){
  if(!openings.length||sourcePose.spatial||sourcePose.paperDeformation?.nodes.length)return;
  const owned:Segment[]=[],byFace=new Map<number,(Segment&{openingActionId:string})[]>();
  for(const line of annotations){
    if(line.kind!=='line'||!line.opensFlatHinge||!line.foldFaces?.length)continue;
    const parts:{face:number;piece:Segment}[]=[];
    mapDiagramFoldLines(sourcePose,[line],{...settings,layers:'selected',selectedFaces:line.foldFaces},undefined,openings,(face,piece)=>{
      parts.push({face,piece});
    });
    // A saved flag alone cannot give an unrelated CP edit this operation's ink.
    if(!parts.some(({piece})=>piece.assignment==='F'))continue;
    for(const {face,piece} of parts){
      if(piece.assignment==='F')owned.push(piece);
      const bank=byFace.get(face),marked={...piece,openingActionId:line.id};
      if(bank)bank.push(marked);else byFace.set(face,[marked]);
    }
  }
  return {owned,byFace};
}
export function diagramOpeningDrawing(step:Pick<DiagramStep,'foldLink'|'annotations'>){
  const settings=step.foldLink;
  if(!settings?.generatedOriginals?.length)return;
  const annotations=step.annotations?.filter((a):a is DiagramLineAnnotation=>a.kind==='line'&&!!a.opensFlatHinge);
  if(annotations?.length)return {settings,annotations};
}
export function projectDiagramStepCP(pose:DiagramPose,before:Doc,after:Doc,source?:DiagramCPState,precreases:Segment[]=[],drawing?:ReturnType<typeof diagramOpeningDrawing>,sourcePose=pose){
  const handles=drawing&&operationOpeningHandles(sourcePose,drawing.annotations,drawing.settings,ownedFlatOpenings(after,drawing.settings));
  return projectDiagramFoldCP(pose,before,after,source,precreases,handles);
}
function previewAnnotations(preview:DiagramFoldPreviewSegment[],stepId:string,previous:DiagramLineAnnotation[]=[],reservedIds:readonly string[]=[]):DiagramLineAnnotation[]{
  const seen=new Map<string,DiagramLineAnnotation>();const result:DiagramLineAnnotation[]=[],authoredPaint=defaultDiagramLineDefaults();
  for(const line of diagramFoldPreviewAppearanceSegments(preview,previous)){
    const style=line.style??(line.assignment==='V'?'valley':line.assignment==='M'?'mountain':'crease');
    const precrease=line.assignment==='F'&&!line.existing&&!line.unfolding&&(style==='valley'||style==='mountain');
    const opening=line.unfolding&&!line.existing;
    const attributes=diagramFoldPreviewAttributes({...line,style},previous,line.existing&&!line.unfolding?'#8d9b92':'#293d35',authoredPaint);
    const key=drawingLineKey(style,line.a,line.b)+(line.existing?'|existing':precrease?'|precrease':opening?'|opening':'|fold')+`|${line.foldAngle===undefined?180:line.foldAngle}|${attributes.color}|${attributes.width}|${attributes.strokePattern??''}|${attributes.appearanceOverrides?.join(',')??''}`;
    const existing=seen.get(key);
    if(existing){if(!existing.foldFaces!.includes(line.face))existing.foldFaces!.push(line.face);continue;}
    const annotation:DiagramLineAnnotation={id:`${line.existing?'cp-existing':'cp-link'}:${stepId}:${result.length}`,kind:'line',a:[...line.a],b:[...line.b],style,color:attributes.color,width:attributes.width,foldFaces:[line.face],...(attributes.strokePattern?{strokePattern:attributes.strokePattern}:{}),...(attributes.appearanceOverrides?{appearanceOverrides:attributes.appearanceOverrides}:{}),...(precrease?{foldAction:'precrease' as const}:{})};
    if((style==='valley'||style==='mountain')&&line.foldAngle!==undefined)annotation.foldAngle=line.foldAngle;
    if(opening)annotation.opensFlatHinge=true;
    seen.set(key,annotation);result.push(annotation);
  }
  for(const annotation of result)annotation.foldFaces!.sort((a,b)=>a-b);
  const used=new Set(reservedIds);let suffix=0;
  for(const annotation of result){
    while(used.has(annotation.id))annotation.id=`${isDiagramCPExistingLine(annotation)?'cp-existing':'cp-link'}:${stepId}:${suffix++}`;
    used.add(annotation.id);
  }
  // Camera exchanges and CP refreshes can split/rebuild handles. Preserve the
  // authored clock by matching material-scoped geometry, then remap references
  // to the rebuilt handles instead of retaining a stale drawing-array index.
  if(!previous.some(line=>line.animationTiming))return result;
  const eps=1e-6,near=(a:Point,b:Point)=>Math.hypot(a[0]-b[0],a[1]-b[1])<=eps;
  const contains=(outer:DiagramLineAnnotation,inner:DiagramLineAnnotation)=>{
    const dx=outer.b[0]-outer.a[0],dy=outer.b[1]-outer.a[1],den=dx*dx+dy*dy;
    return [inner.a,inner.b].every(p=>{
      const t=((p[0]-outer.a[0])*dx+(p[1]-outer.a[1])*dy)/den;
      return t>=-eps&&t<=1+eps&&Math.abs((p[0]-outer.a[0])*dy-(p[1]-outer.a[1])*dx)<=eps*Math.sqrt(den);
    });
  };
  const origins=new Map<string,DiagramLineAnnotation>(),replacements=new Map<string,DiagramLineAnnotation[]>();
  for(const annotation of result){
    const candidates=previous.filter(old=>old.style===annotation.style&&(old.foldAction??'fold')===(annotation.foldAction??'fold')&&
      (!old.foldFaces||annotation.foldFaces!.some(f=>old.foldFaces!.includes(f)))&&contains(old,annotation));
    candidates.sort((a,b)=>Number(near(b.a,annotation.a)&&near(b.b,annotation.b)||near(b.a,annotation.b)&&near(b.b,annotation.a))-Number(near(a.a,annotation.a)&&near(a.b,annotation.b)||near(a.a,annotation.b)&&near(a.b,annotation.a))||Math.hypot(a.b[0]-a.a[0],a.b[1]-a.a[1])-Math.hypot(b.b[0]-b.a[0],b.b[1]-b.a[1]));
    const old=candidates[0];if(!old)continue;
    origins.set(annotation.id,old);replacements.set(old.id,[...(replacements.get(old.id)??[]),annotation]);
  }
  for(const annotation of result){
    const timing=origins.get(annotation.id)?.animationTiming;if(!timing)continue;
    const reference=replacements.get(timing.afterLineId)?.[0];
    if(reference&&reference.id!==annotation.id)annotation.animationTiming={...timing,afterLineId:reference.id};
  }
  return result;
}

/** Reproject editable line handles after a camera-side/model rotation change,
 * without touching CP revisions or ownership. */
export function prepareDiagramFoldDrawing(project:DiagramProject,stepId:string,previousView?:ModelViewState,preserveDrawing=false,drawingPose?:DiagramPose):DiagramAnnotation[] {
  const {step,before,after,pose}=context(project,stepId);
  let annotations=step.annotations??[];
  if(previousView){
    const from=modelProjection(pose.result.geometry.vertices,previousView.side==='back',previousView.rotation,previousView?.projectionCenter),view=pose.view,to=modelProjection(pose.result.geometry.vertices,view?.side==='back',view?.rotation??0,view?.projectionCenter),zero=from.project([0,0]);
    const project=(p:Point)=>to.project(from.unprojectDelta([p[0]-zero[0],p[1]-zero[1]]));
    const reversed=previousView.side!==(view?.side??'front');
    annotations=annotations.map(a=>{
      if(a.kind!=='line'||!isLinkedFoldLine(a)&&!isDiagramCPLine(a)||a.foldFaces?.length===0)return a;
      const style=reversed&&a.style==='valley'?'mountain':reversed&&a.style==='mountain'?'valley':a.style;
      // Standard M/V paint follows the viewed fold direction. Explicit custom
      // patterns stay attached to the source drawing; legacy omissions stay omitted.
      const standard=!a.appearanceOverrides?.includes('strokePattern')&&a.strokePattern!==undefined&&a.strokePattern===defaultDiagramStrokePattern(a.style);
      return {...a,a:project(a.a),b:project(a.b),style,...(style!==a.style&&standard?{strokePattern:defaultDiagramStrokePattern(style)}:{})};
    });
  }
  const settings=step.foldLink??defaultDiagramFoldLink(),openings=ownedFlatOpenings(after.doc,settings);
  // Loading, camera changes and layer-only analysis do not change the CP or
  // paper geometry. Rebuilding current operations here would discard long
  // handles, their selected paper faces and animation references. Regenerate
  // only inherited F marks; real CP/geometry edits keep the rebuild path below.
  const current=step.foldLink?.drawingVersion===1;
  const sameSinkDrawing=annotations.some(a=>a.kind==='line'&&a.sinkFold)&&(!drawingPose||
    drawingPose.sourceStateId===pose.sourceStateId&&drawingPose.sourceRevision===pose.sourceRevision&&
    same(drawingPose.result.geometry.vertices,pose.result.geometry.vertices)&&same(drawingPose.result.geometry.faces,pose.result.geometry.faces)&&same(drawingPose.view,pose.view));
  if((previousView||preserveDrawing||sameSinkDrawing)&&current){
    const keep=annotations.filter(a=>!isDiagramCPExistingLine(a));
    const mapped=withoutOwnedOpenings(pose,before,after.doc,openings,settings.precreases);
    return [...keep,...previewAnnotations(mapped.preview.filter(part=>part.existing),stepId,annotations.filter(isDiagramCPExistingLine),keep.map(a=>a.id))];
  }
  const handles=operationOpeningHandles(drawingPose??pose,annotations,settings,openings);
  const mapped=operationPreview(pose,before,after.doc,settings.precreases,annotations,handles);
  const keep=retainUnlinkedArtwork(drawingPose??pose,annotations);
  return [...keep,...previewAnnotations(mapped.preview,stepId,annotations.filter((a):a is DiagramLineAnnotation=>a.kind==='line'),keep.map(a=>a.id))];
}
/** Only a line outside the paper when it was drawn is background ink.
 * Classifying old screen coordinates against a newly folded silhouette would
 * leave a ghost crease wherever the paper used to be. */
function retainUnlinkedArtwork(drawingPose:DiagramPose,annotations:DiagramAnnotation[]):DiagramAnnotation[]{
  return [...annotations.filter(a=>isLinkedFoldLine(a)?a.foldFaces?.length===0:!isDiagramCPLine(a)),...diagramFoldBackgroundLines(drawingPose,annotations.filter(a=>a.kind!=='line'||!a.sinkFold))];
}
export function refreshDiagramFoldDrawing(project:DiagramProject,stepId:string,previousView?:ModelViewState,preserveDrawing=false,drawingPose?:DiagramPose):DiagramProject {
  return updateDiagramAnnotations(project,stepId,prepareDiagramFoldDrawing(project,stepId,previousView,preserveDrawing,drawingPose));
}

/** Explicitly present the authoritative after CP on this step's before pose.
 * Unlike adopting/recalculating a model, this writes neither CP state nor any
 * pose coordinate, layer order or source revision. Capture the generated ledger
 * so subsequent drawing edits retain the same CP ownership. */
export function updateDiagramFoldDrawingFromCP(project:DiagramProject,stepId:string):DiagramProject {
  const {step,before,after,pose}=context(project,stepId),settings=step.foldLink??defaultDiagramFoldLink();
  if(step.paperStates?.active==='pulled')throw new Error('请切回平整状态或立体状态后再更新主图折痕。');
  if(normalizeDiagramCP(after.doc).conflicts)throw new Error('操作后 CP 有重叠赋型冲突，请先处理再更新主图折痕。');
  // Validate flat-paper rigidity and the current source before producing any
  // new handle. This also rejects legacy pulled poses without a state archive.
  mapDiagramFoldLines(pose,[],{...settings,enabled:true},before);
  if(step.annotations?.some(a=>a.kind==='line'&&(a.sinkFold||a.opensFlatHinge))&&settings.drawingVersion===1){
    const adopted=prepareDiagramFoldCPAdoption(project,stepId,after.doc);
    const next=updateDiagramAnnotations(project,stepId,adopted.annotations);
    return updateDiagramFoldLink(next,stepId,{...adopted.settings,enabled:true,...(adopted.settings.generatedOriginals?{generatedRevision:after.revision}:{})});
  }
  const precreases=retainDiagramPrecreaseIntents(before.doc,after.doc,settings.precreases??[]);
  const mapped=operationPreview(pose,before,after.doc,precreases,step.annotations??[]);
  const keep=retainUnlinkedArtwork(pose,step.annotations??[]);
  const changed=diffDiagramFoldCP(before.doc,after.doc),generated=[...changed.filter(s=>['M','V','U'].includes(s.assignment)),
    ...intersectDiagramFoldSegments(after.doc,changed.filter(s=>s.assignment==='F'),precreases)];
  const next=updateDiagramAnnotations(project,stepId,[...keep,...previewAnnotations(mapped.preview,stepId,(step.annotations??[]).filter((a):a is DiagramLineAnnotation=>a.kind==='line'),keep.map(a=>a.id))]);
  const {generatedOriginals:_oldOriginals,generatedRevision:_oldRevision,...config}=settings;
  return updateDiagramFoldLink(next,stepId,{...config,enabled:true,generated,...(settings.precreases?{precreases}:{})});
}

/** A CP edit away from a sink must not turn its rim and reversed interior
 * into independent drawing instructions. Peel its owned changes off for the
 * ordinary handle projection, while keeping the authoritative CP intact. */
function retainedSinks(pose:DiagramPose,before:DiagramCPState,after:Doc,target:Doc,settings:DiagramFoldLinkSettings,annotations:DiagramAnnotation[]){
  const groups=new Map<string,DiagramLineAnnotation[]>();
  for(const line of annotations){
    if(line.kind!=='line'||!line.sinkFold||!line.foldFaces?.length)continue;
    const id=line.sinkGroup??line.id,group=groups.get(id)??[];
    group.push(line);groups.set(id,group);
  }
  let ordinary=target;const kept:DiagramLineAnnotation[]=[];
  if(!groups.size)return {ordinary,kept};
  const changed=[...diffDiagramFoldCP(after,target),...diffDiagramFoldCP(target,after)];
  const masks:Segment[]=[];
  for(const group of groups.values()){
    try{
      const rim:SinkRim={segments:group.flatMap(line=>mapDiagramFoldLines(pose,[line],{...settings,layers:'selected',selectedFaces:line.foldFaces!},before).sinkRim.map(part=>part.segment)),
        faces:new Set(group.flatMap(line=>line.foldFaces!)),creases:group[0].sinkCreases};
      const previous=sinkSegments(after,pose,rim);
      // A new or removed interior line, as well as an edited rim, makes the
      // explicitly edited CP authoritative for this particular sink.
      if(changed.length&&intersectDiagramFoldSegments(target,changed,[...previous,...sinkSegments(target,pose,rim)]).length)continue;
      kept.push(...group);masks.push(...previous);
    }catch{
      // A replacement CP may even remove a material face or make the former
      // rim a paper edge. Its validated CP gets ordinary projected handles.
    }
  }
  if(masks.length){
    const owned=intersectDiagramFoldSegments(target,settings.generated??[],masks);
    ordinary=applyDiagramFoldSegments(subtractDiagramFoldSegments(target,owned),intersectDiagramFoldSegments(target,settings.generatedOriginals??[],owned));
  }
  return {ordinary,kept};
}

/** CP is authoritative on a CP edit. Its difference supplies editable drawing
 * lines; symbols and ordinary construction marks retain their identities. */
export function prepareDiagramFoldCPAdoption(project:DiagramProject,stepId:string,doc:Doc,drawingPose?:DiagramPose){
  const {step,before,after,pose}=context(project,stepId),settings=step.foldLink??defaultDiagramFoldLink();
  const normalized=normalizeDiagramCP(doc);if(normalized.conflicts)throw new Error('操作后 CP 有重叠赋型冲突，请先处理再应用。');
  const prepared=cleanFixed(normalized.doc,settings);
  const precreases=retainDiagramPrecreaseIntents(before.doc,prepared,settings.precreases??[]);
  const externalEdit=settings.generatedRevision!==undefined&&settings.generatedRevision!==after.revision;
  if(!drawingPose&&!externalEdit&&step.foldLink?.drawingVersion===1&&step.annotations?.some(a=>a.kind==='line'&&(a.sinkFold||a.opensFlatHinge))&&same(after.doc,prepared)){
    return {doc:prepared,changed:false,annotations:prepareDiagramFoldDrawing(project,stepId,undefined,true),settings};
  }
  const previous=externalEdit?applyDiagramFoldSegments(before.doc,settings.generated??[]):after.doc;
  const sink=retainedSinks(pose,before,previous,prepared,settings,step.annotations??[]);
  const handles=operationOpeningHandles(drawingPose??pose,step.annotations??[],settings,ownedFlatOpenings(sink.ordinary,settings));
  const mapped=operationPreview(pose,before,sink.ordinary,precreases,step.annotations??[],handles);
  const keep=[...retainUnlinkedArtwork(drawingPose??pose,step.annotations??[]),...sink.kept];
  const annotations=[...keep,...previewAnnotations(mapped.preview,stepId,(step.annotations??[]).filter((a):a is DiagramLineAnnotation=>a.kind==='line'),keep.map(a=>a.id))];
  const changed=diffDiagramFoldCP(before.doc,prepared),generated=[...changed.filter(s=>['M','V','U'].includes(s.assignment)),
    ...intersectDiagramFoldSegments(prepared,changed.filter(s=>s.assignment==='F'),[...precreases,...(handles?.owned??[])])];
  const {generatedOriginals:_oldOriginals,generatedRevision:_oldRevision,...config}=settings;
  let originals=sink.kept.length||handles?.owned.length?intersectDiagramFoldSegments(before.doc,before.doc.segments.filter(s=>['M','V','U','F'].includes(s.assignment)),generated):undefined;
  if(originals&&handles?.owned.length){
    const oldBank=intersectDiagramFoldSegments(before.doc,settings.generatedOriginals??[],handles.owned);
    originals=applyDiagramFoldSegments({...before.doc,segments:originals},oldBank).segments;
  }
  const updated=!same(after.doc,prepared);
  return {doc:prepared,changed:updated,annotations,settings:{...config,generated,...(originals?{generatedOriginals:originals,generatedRevision:after.revision+Number(updated)}:{}),...(settings.precreases?{precreases}:{})}};
}
export function adoptDiagramFoldCP(project:DiagramProject,stepId:string,doc:Doc,drawingPose?:DiagramPose):DiagramProject {
  const answer=prepareDiagramFoldCPAdoption(project,stepId,doc,drawingPose),{after}=context(project,stepId);
  let next=answer.changed?updateDiagramCP(project,after.id,answer.doc):project;
  next=updateDiagramAnnotations(next,stepId,answer.annotations);
  return updateDiagramFoldLink(next,stepId,answer.settings);
}


/** Simulation measures this operation's target creases, not its displayed start pose. */
export function applyDiagramSimulationFoldAngles(project:DiagramProject,stepId:string,doc:Doc):DiagramProject {
  const step=project.steps.find(s=>s.id===stepId);if(!step)throw Error('找不到要应用折角的步骤。');
  if(step.foldLink?.enabled){
    if(step.pose?.sourceStateId!==step.beforeId)throw Error('请先恢复操作前折图，再应用本步折角。');
    return adoptDiagramFoldCP(project,stepId,doc);
  }
  return updateDiagramCP(project,step.afterId,doc);
}
