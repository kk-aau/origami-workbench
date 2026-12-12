import type {Point} from '../core/types';
import type {DiagramBoundaryFoldOffset} from './diagramBoundaryOverlay';
import type {DiagramFoldPreviewSegment} from './diagramFoldLinkTypes';
import {defaultDiagramStrokePattern} from './diagramLineStyles';

type OpeningInkSegment=Pick<DiagramFoldPreviewSegment,'face'|'a'|'b'|'visibility'|'openingActionId'|'existing'|'unfolding'|'style'> &
  {assignment?:DiagramFoldPreviewSegment['assignment'];color:string;width:number;strokePattern?:string};
export interface DiagramOpeningInkPart {lo:number;hi:number;offset?:DiagramBoundaryFoldOffset}
type Span={index:number;from:number;to:number};
type Support={origin:Point;axis:Point;length:number;spans:Span[]};

function sameOffset(a?:DiagramBoundaryFoldOffset,b?:DiagramBoundaryFoldOffset) {
  return a===b||!!a&&!!b&&a.paper===b.paper&&!!a.usesRimPaper===!!b.usesRimPaper&&
    a.normal[0]===b.normal[0]&&a.normal[1]===b.normal[1];
}

/** Only merge the masks actually offered by visible, coincident instructions on
 * this interval. A lone representative keeps its existing local face clipping. */
function representativeOffset(indices:number[],segments:readonly OpeningInkSegment[],offsets:ReadonlyMap<number,DiagramBoundaryFoldOffset>) {
  const first=offsets.get(indices[0])!;
  if(indices.length===1)return first;
  const clips=new Set<string>(),face=segments[indices[0]].face;
  let usesRimPaper=!!first.usesRimPaper;
  for(const i of indices){
    const offset=offsets.get(i)!;
    if(Math.hypot(offset.normal[0]-first.normal[0],offset.normal[1]-first.normal[1])>1e-8)return;
    clips.add(offset.paper);
    usesRimPaper ||= segments[i].face!==face||!!offset.usesRimPaper;
  }
  if(clips.size===1&&usesRimPaper===!!first.usesRimPaper)return first;
  return {...first,paper:[...clips].join(''),usesRimPaper};
}

/** Compose opaque opening instructions as ink only. The caller still owns
 * every material target, transparent hit line, stroke span and viewport. */
export function diagramOpeningInkParts(segments:readonly OpeningInkSegment[],
  offsets:ReadonlyMap<number,DiagramBoundaryFoldOffset>,epsilon=1e-7):Map<number,DiagramOpeningInkPart[]> {
  const result=new Map<number,DiagramOpeningInkPart[]>();
  if(!offsets.size||!(epsilon>0)||!Number.isFinite(epsilon))return result;
  const actions=new Set([...offsets.keys()].map(i=>segments[i]?.openingActionId).filter(Boolean));
  if(!actions.size)return result;
  const groups=new Map<string,Support[]>();
  for(const [index,s] of segments.entries()){
    if(!s.openingActionId||!actions.has(s.openingActionId)||s.visibility==='unknown'||s.existing&&!s.unfolding)continue;
    const style=s.style??(s.assignment==='M'?'mountain':s.assignment==='V'?'valley':undefined);
    if(style!=='mountain'&&style!=='valley')continue;
    const pattern=s.strokePattern??defaultDiagramStrokePattern(style);
    if(pattern==='solid')continue;
    const key=JSON.stringify([s.openingActionId,style,pattern,s.color.toLowerCase(),s.width]);
    const supports=groups.get(key)??[];
    if(!supports.length)groups.set(key,supports);
    const dx=s.b[0]-s.a[0],dy=s.b[1]-s.a[1],length=Math.hypot(dx,dy);
    if(!(length>epsilon))continue;
    let support=supports.find(({origin,axis,length:reference})=>
      Math.abs(dx*axis[1]-dy*axis[0])*Math.max(length,reference)<=epsilon*length&&
      [s.a,s.b].every(p=>Math.abs((p[0]-origin[0])*axis[1]-(p[1]-origin[1])*axis[0])<=epsilon));
    if(!support){support={origin:s.a,axis:[dx/length,dy/length],length,spans:[]};supports.push(support);}
    const {axis,origin}=support;
    const along=(p:Point)=>(p[0]-origin[0])*axis[0]+(p[1]-origin[1])*axis[1];
    const from=along(s.a),to=along(s.b);
    if(Math.abs(to-from)>epsilon)support.spans.push({index,from,to});
  }
  for(const supports of groups.values())for(const {spans} of supports){
    if(spans.length<2)continue;
    const visibleOffset=(s:Span)=>segments[s.index].visibility==='visible'&&!!offsets.get(s.index)?.paper;
    if(!spans.some(visibleOffset))continue;
    const parts=new Map(spans.map(s=>[s.index,[] as DiagramOpeningInkPart[]]));
    const events=spans.flatMap(s=>[
      {at:s.from,s,endpoint:'from' as const,start:s.from<s.to},
      {at:s.to,s,endpoint:'to' as const,start:s.to<s.from},
    ]).sort((a,b)=>a.at-b.at);
    // Two projections of one material seam may differ by a few ulps. A tiny
    // uncropped remainder still prints a full round cap. Align these cuts in
    // parameter space only. Bounding the whole cluster avoids a chain of
    // nearby endpoints swallowing a real interval; artwork endpoints stay put.
    for(let k=0;k<events.length;){
      const seam=events[k].at;
      while(k<events.length&&events[k].at-seam<=epsilon){
        const event=events[k++];event.at=seam;event.s[event.endpoint]=seam;
      }
    }
    const active=new Set<Span>();let changed=false;
    for(let k=0;k<events.length;){
      const at=events[k].at;
      while(k<events.length&&events[k].at===at){const event=events[k++];if(event.start)active.add(event.s);else active.delete(event.s);}
      if(k===events.length||!active.size)continue;
      const end=events[k].at;
      const visible=[...active].filter(visibleOffset).map(s=>s.index).sort((a,b)=>a-b);
      const winner=visible[0],merged=visible.length?representativeOffset(visible,segments,offsets):undefined;
      for(const s of active){
        if(merged&&s.index!==winner&&(visibleOffset(s)||segments[s.index].visibility==='hidden')){changed=true;continue;}
        const a=(at-s.from)/(s.to-s.from),b=(end-s.from)/(s.to-s.from);
        const offset=s.index===winner&&merged?merged:offsets.get(s.index);
        parts.get(s.index)!.push({lo:Math.max(0,Math.min(a,b)),hi:Math.min(1,Math.max(a,b)),...(offset?{offset}:{})});
      }
    }
    if(!changed)continue;
    for(const s of spans){
      const kept:DiagramOpeningInkPart[]=[];
      for(const part of parts.get(s.index)!.sort((a,b)=>a.lo-b.lo)){
        const last=kept.at(-1);
        if(last&&last.hi===part.lo&&sameOffset(last.offset,part.offset))last.hi=part.hi;
        else kept.push(part);
      }
      if(kept.length===1&&kept[0].lo===0&&kept[0].hi===1&&sameOffset(kept[0].offset,offsets.get(s.index)))continue;
      result.set(s.index,kept);
    }
  }
  return result;
}
