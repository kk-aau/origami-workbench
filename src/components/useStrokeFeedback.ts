import {useLayoutEffect,useState} from 'react';
import type {Point} from '../core/types';
import type {LocalPlayback} from '../tutorial/localPlayback';
import {idleStroke,type StrokeSample} from '../tutorial/strokeHints';

function same(a:Point|null,b:Point|null){
  return a===b||!!a&&!!b&&a[0]===b[0]&&a[1]===b[1];
}

/** Observe only the active local drawing surface. Read the application draft
 * after input dispatch; a DOM click on its own never chooses a point. */
export function useStrokeFeedback(element:Element|null|undefined,port?:LocalPlayback){
  const [state,setState]=useState<StrokeSample>(idleStroke);
  useLayoutEffect(()=>{
    const win=element?.ownerDocument.defaultView;
    if(!element||!win){setState(idleStroke);return;}
    let pointer:Point|null=null,frame=0;
    function sample(){
      frame=0;
      const {start,cursor}=port?.strokePreview()??idleStroke,next={start,cursor:pointer?cursor:null,pointer};
      setState(old=>same(old.pointer,next.pointer)&&same(old.start,next.start)&&same(old.cursor,next.cursor)?old:next);
    }
    const update=()=>{if(!frame)frame=win.requestAnimationFrame(sample);};
    const leave=()=>{pointer=null;update();};
    const position=(e:PointerEvent)=>{
      if(!e.isTrusted||!e.isPrimary)return;
      pointer=e.composedPath().includes(element)&&!(e.type==='pointerup'&&e.pointerType==='touch')?[e.clientX,e.clientY]:null;
      update();
    };
    sample();
    const unwatch=port?.watchStroke(update);
    for(const name of ['pointerdown','pointermove','pointerup'] as const)win.addEventListener(name,position,true);
    element.addEventListener('pointerleave',leave);
    win.addEventListener('blur',leave);
    win.addEventListener('pointercancel',leave,true);
    win.addEventListener('keydown',update,true);
    win.addEventListener('contextmenu',update,true);
    return ()=>{
      unwatch?.();
      if(frame)win.cancelAnimationFrame(frame);
      for(const name of ['pointerdown','pointermove','pointerup'] as const)win.removeEventListener(name,position,true);
      element.removeEventListener('pointerleave',leave);
      win.removeEventListener('blur',leave);
      win.removeEventListener('pointercancel',leave,true);
      win.removeEventListener('keydown',update,true);
      win.removeEventListener('contextmenu',update,true);
    };
  },[port,element]);
  return element?state:idleStroke;
}
