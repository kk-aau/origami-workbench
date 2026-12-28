import type {TargetRef} from '../contracts';
import {scrollTrack,thumbPath} from '../../app/scrollTracks';

export type AccessPrompt={
  kind:'open'|'scroll';
  element:HTMLElement;
  label:string;
  direction?:'上'|'下'|'左'|'右';
  drag?:{track:HTMLElement;x:number;from:number;to:number};
  message:string;
  rect:[number,number,number,number];
};
export interface LiveControl {element:HTMLElement;label:string}

// These commands are unmounted while the compact menu is shut. The menu
// itself is looked up in the active document using the normal control ID.
export const projectMenuItems=new Set([
  'diagram.project.basic','diagram.project.learning','diagram.project.diagnostic',
  'diagram.project.simulation','diagram.project.seam','diagram.project.animation',
  'diagram.project.fullAnimation','diagram.project.export','diagram.history.undo',
  'diagram.history.redo','diagram.view.overview','diagram.view.properties',
]);
export function projectMenuParent(ref:TargetRef){
  return ref.workspaceId==='diagram'&&ref.locator.role==='control'&&ref.locator.itemKey===undefined&&
    projectMenuItems.has(String(ref.locator.anchor))?'diagram.project.menu':undefined;
}

/** Unmounted children (drawers, compact mode) have no DOM relationship to
 * traverse. Offer only explicit registered parents of that family, and only
 * if the live button says it is closed. */
export function revealControls(ref:TargetRef):{anchor:string;itemKey?:string}[]{
  const name=String(ref.locator.anchor),project=projectMenuParent(ref);
  if(project)return [{anchor:project}];
  if(ref.workspaceId==='edit'){
    if(/^edit\.(tool|preset|rail|group)\./.test(name))return [{anchor:'edit.tablet.tools'}];
    if(/^edit\.(grid|style|paper|param|toggle)\./.test(name))return [{anchor:'edit.tablet.inspector'}];
  }
  if(ref.workspaceId==='diagram'){
    if(/^diagram\.(tool|lineType|gridTool|fold|precision|layers|symbols|panel|preDraw)\./.test(name)){
      const shelf=name.startsWith('diagram.symbols.')?'symbols':'layers';
      return [{anchor:'diagram.drawer.toggle',itemKey:'left'},{anchor:'diagram.tablet.'+shelf}];
    }
    if(/^diagram\.cp\.(before|after|openInEditor|faces)$/.test(name))return [{anchor:'diagram.drawer.toggle',itemKey:'right'},{anchor:'diagram.tablet.cp'}];
    if(/^diagram\.(step\.(select|next|previous|create|insert|copy|delete)|branch\..+)$/.test(name))return [{anchor:'diagram.step.expand'},{anchor:'diagram.tablet.steps'}];
    if(/^diagram\.(paper|grid)\./.test(name))return [{anchor:'diagram.tablet.styles'}];
  }
  return [];
}

/** Compute the next reachable action from *live* control relationships.
 * The returned rectangle exists only for rendering the transient hint. */
export function controlAccess(target:LiveControl,disclosures:()=>LiveControl[],forceOpen=false):AccessPrompt|undefined{
  const owner=target.element.ownerDocument,win=owner.defaultView;
  if(!win||!target.element.isConnected)return;
  let current=target,opening=forceOpen;
  let toggles:LiveControl[]|undefined;
  for(let parent=target.element.parentElement;parent;parent=parent.parentElement){
    if(parent.hasAttribute('inert'))return;
    let trigger:LiveControl|undefined;
    if(parent.localName==='details'&&!parent.hasAttribute('open')){
      const summary=parent.querySelector<HTMLElement>(':scope > summary');
      if(summary&&!summary.contains(current.element)){
        toggles??=disclosures();
        trigger=toggles.find(t=>t.element===summary);
      }
    }
    if(!trigger&&parent.id&&(parent.hidden||parent.getAttribute('aria-hidden')==='true')){
      const id=parent.id;
      toggles??=disclosures();
      const matches=toggles.filter(t=>t.element.getAttribute('aria-expanded')==='false'&&
        t.element.getAttribute('aria-controls')?.split(/\s+/).includes(id));
      if(matches.length===1)trigger=matches[0];
    }
    if(trigger){current=trigger;opening=true;}
  }
  const {element,label}=current;
  if(!element.isConnected||!element.getClientRects().length||!element.checkVisibility({checkVisibilityCSS:true,checkOpacity:true}))return;
  const box=element.getBoundingClientRect(),cx=box.left+box.width/2,cy=box.top+box.height/2;
  let scroll:AccessPrompt|undefined;
  for(let el=element.parentElement;el;el=el.parentElement){
    const css=win.getComputedStyle(el);
    const vertical=/(auto|scroll)/.test(css.overflowY)&&el.scrollHeight>el.clientHeight+1;
    const horizontal=/(auto|scroll)/.test(css.overflowX)&&el.scrollWidth>el.clientWidth+1;
    if(!vertical&&!horizontal)continue;
    const r=el.getBoundingClientRect(),x=r.left+el.clientLeft,y=r.top+el.clientTop;
    const right=x+el.clientWidth,bottom=y+el.clientHeight;
    const dy=vertical?(cy<y&&el.scrollTop>0?-1:cy>=bottom&&el.scrollTop+el.clientHeight<el.scrollHeight-1?1:0):0;
    const dx=horizontal?(cx<x&&el.scrollLeft>0?-1:cx>=right&&el.scrollLeft+el.clientWidth<el.scrollWidth-1?1:0):0;
    if(!dy&&!dx)continue;
    const left=Math.max(0,x),top=Math.max(0,y),edge=Math.min(right,win.innerWidth),base=Math.min(bottom,win.innerHeight);
    if(edge-left<16||base-top<16)continue;
    const direction=dy?(dy>0?'下':'上'):(dx>0?'右':'左');
    const height=Math.min(72,base-top),width=Math.min(86,edge-left);
    scroll={kind:'scroll',element:el,label,direction,
      message:'在此面板向'+direction+'滚动，找到「'+label+'」。',
      rect:dy?[left,dy>0?base-10:top,edge-left,10]:[dx>0?edge-10:left,top,10,base-top]};
    const real=dy?scrollTrack(el):undefined;
    if(real?.track.isConnected&&real.thumb.isConnected){
      const track=real.track.getBoundingClientRect(),thumb=real.thumb.getBoundingClientRect();
      const path=thumbPath(thumb.top,thumb.height,track.top,track.height,el.scrollTop,
        el.scrollHeight-el.clientHeight,cy-y-el.clientHeight/2);
      if(path&&thumb.width>0){
        scroll.rect=[thumb.left-1,thumb.top,thumb.width+2,thumb.height];
        scroll.drag={track:real.track,x:thumb.left+thumb.width/2,from:path[0],to:path[1]};
        scroll.message='向'+direction+'拖动滑块或滚动面板，找到「'+label+'」。';
      }
    }
  }
  if(scroll)return scroll;
  // In a compact diagram the CP drawer covers part of the normal step bar.
  // Keep the real target and its click condition, and let the learner close
  // the actual expanded drawer after inspecting the CP.
  if(!opening){
    const workspace=element.closest('.diagram-workspace[data-tablet-panel="cp"]');
    const sheet=workspace?.querySelector('.diagram-cp-shelf');
    const hit=sheet&&owner.elementFromPoint(cx,cy);
    if(sheet&&hit&&sheet.contains(hit)&&!sheet.contains(element)){
      const buttons=disclosures().filter(({element:button})=>button.closest('.tablet-panel-bar')&&
        button.closest('.diagram-workspace')===workspace&&button.getAttribute('aria-expanded')==='true');
      if(buttons.length===1){
        const button=buttons[0],r=button.element.getBoundingClientRect();
        if(r.width&&r.height&&button.element.contains(owner.elementFromPoint(r.left+r.width/2,r.top+r.height/2)))
          return {kind:'open',element:button.element,label:button.label,message:'看完折痕图后，点「'+button.label+'」收起面板，再点「'+label+'」。',
            rect:[r.left,r.top,r.width,r.height]};
      }
    }
  }
  if(!opening||element.matches(':disabled,[aria-disabled="true"]'))return;
  const hit=owner.elementFromPoint(cx,cy);
  if(!hit||!element.contains(hit))return;
  return {kind:'open',element,label,message:'请先展开「'+label+'」'+(current===target?'。':'，再选择「'+target.label+'」。'),
    rect:[box.left,box.top,box.width,box.height]};
}
