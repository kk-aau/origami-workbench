import {useLayoutEffect} from 'react';

// Keep Space available to form controls and the real canvas outside of a manual step.
export function useTutorialSpace(owner:Document|undefined,advance:((event:KeyboardEvent)=>void)|undefined){
  useLayoutEffect(()=>{
    const win=owner?.defaultView;
    if(!win||!advance)return;
    function onKey(e:KeyboardEvent){
      if(e.key!==' '||!e.isTrusted||e.isComposing||e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
      const target=e.target as HTMLElement|null;
      if(target?.isContentEditable||target?.closest?.('input,textarea,select,button,a[href],summary,[role=button],[role=textbox],[role=slider],[role=dialog],[data-tutorial-author-input]'))return;
      if(owner!.querySelector('dialog[open],[role=dialog][aria-modal=true]:not([hidden])'))return;
      e.preventDefault();e.stopImmediatePropagation();
      if(!e.repeat)advance!(e);
    }
    win.addEventListener('keydown',onKey,true);
    return ()=>win.removeEventListener('keydown',onKey,true);
  },[owner,advance]);
}
