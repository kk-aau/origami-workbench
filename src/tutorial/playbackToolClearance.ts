import {useLayoutEffect,useRef,useState} from 'react';
import type {Point} from '../core/types';
import type {Box} from './overlayGeometry';

export function toolOffset(rect:Box,view:Box,points:Point[],blocked:Box[]){
  const {x,y,width,height}=rect;
  const hits=(l:number,t:number)=>points.some(([px,py])=>px>=l-12&&px<=l+width+12&&py>=t-12&&py<=t+height+12);
  if(!hits(x,y))return '';
  // Move by whole rows so small changes in projected coordinates don't move the buttons.
  const left=Math.max(view.x+4,Math.min(x,view.x+view.width-width-4));
  for(const l of [left,view.x+4]){
    for(let t=Math.min(y,view.y+view.height-height-4);t>=view.y+4;t-=height+16){
      if(l+width>view.x+view.width||hits(l,t))continue;
      if(blocked.some(b=>l<b.x+b.width&&l+width>b.x&&t<b.y+b.height&&t+height>b.y))continue;
      return `${l-x}px ${t-y}px`;
    }
  }
  return '';
}

export function usePlaybackToolClearance(surface:Element,view:Box,points:Point[]){
  const moved=useRef(new Map<HTMLElement,string>());
  const [,refresh]=useState(0);
  useLayoutEffect(()=>()=>{
    for(const [node,initial] of moved.current)node.style.translate=initial;
    moved.current.clear();
  },[surface]);
  useLayoutEffect(()=>{
    const owner=surface.ownerDocument;
    const visible=points.filter(([x,y])=>x>=view.x&&x<=view.x+view.width&&y>=view.y&&y<=view.y+view.height);
    const blocked=Array.from(owner.querySelectorAll('[data-play-status],.tool-command-bar,.canvas-tag'),el=>el.getBoundingClientRect());
    const nodes=new Set(Array.from(owner.querySelectorAll<HTMLElement>('.canvas-view-controls,.diagram-canvas-controls'))
      .filter(node=>surface.contains(node)||node.parentElement?.contains(surface)));
    let changed=false;
    for(const node of new Set([...nodes,...moved.current.keys()])){
      const initial=moved.current.get(node)??node.style.translate;
      const current=node.style.translate;
      // Measure the unshifted box even when playback has already cleared this target.
      if(current!==initial)node.style.translate=initial;
      const rect=node.getBoundingClientRect();
      const offset=nodes.has(node)&&rect.width&&rect.height&&visible.length?toolOffset(rect,view,visible,blocked):'';
      if(offset){moved.current.set(node,initial);node.style.translate=offset;}
      else moved.current.delete(node);
      changed ||= current!==node.style.translate;
    }
    if(changed)refresh(n=>n+1);
  });
}
