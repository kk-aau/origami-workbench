/** One capture owner per content window, including portal content. */
type Gate={strict:()=>boolean;handle:(event:Event)=>void;allow:(event:Event)=>boolean};
const active=new WeakMap<Window,Gate>();
const events=['pointerdown','pointerup','pointermove','pointercancel','pointerover','mousedown','mouseup','mousemove','click','auxclick','dblclick','contextmenu','wheel','keydown','keyup','keypress','beforeinput','input','change','compositionstart','compositionend','focusin','focusout','blur','submit','dragstart','dragover','drop','touchstart','touchend'];
export function strictAuthorInput(event:Event){
  const owner=(event.target as Node|null)?.ownerDocument?.defaultView??(typeof window==='undefined'?null:window);
  return !!owner&&!!active.get(owner)?.strict();
}
export function captureAuthorInput(win:Window,gate:Gate){
  if(active.has(win))throw Error('另一项拾取事务尚未结束');
  active.set(win,gate);
  function intercept(e:Event){
    if(gate.allow(e)||!gate.strict()&&!(e.type==='keydown'&&(e as KeyboardEvent).key==='Escape'))return;
    if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();gate.handle(e);
  }
  for(const type of events)win.addEventListener(type,intercept,{capture:true,passive:false});
  return ()=>{if(active.get(win)!==gate)return;active.delete(win);for(const type of events)win.removeEventListener(type,intercept,true);};
}
export function authorCaptureActive(win:Window){return active.has(win);}
