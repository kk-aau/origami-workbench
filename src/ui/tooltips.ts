import {hasGesture} from './gestures';

const descriptionId='workbench-control-hint';
const titles=new WeakMap<HTMLElement,string>();
export function controlTitle(element:HTMLElement){return element.title||titles.get(element)||'';}

/** One hint per document, including React portals and the topmost modal.
 * Do not traverse or rewrite the large SVG or the titles used by artwork exports. */
export function installTooltips(doc:Document){
  const win=doc.defaultView!;
  const controller=new AbortController(),capture={capture:true,signal:controller.signal};
  const tip=doc.createElement('div');
  tip.id=descriptionId;tip.className='wb-control-hint';tip.setAttribute('role','tooltip');
  if(typeof tip.showPopover==='function')tip.popover='manual';
  let target:HTMLElement|undefined,source:'pointer'|'keyboard'='pointer',timer:number|undefined;
  let keyFocus=false,byLabel=false;
  const pop=()=>tip.isConnected&&tip.matches(':popover-open');
  function hide(){
    win.clearTimeout(timer);timer=undefined;
    if(tip.isConnected){if(tip.popover&&pop())tip.hidePopover();tip.remove();}
    if(target){
      const ids=target.getAttribute('aria-describedby')?.split(/\s+/);
      if(ids?.includes(descriptionId)){
        const rest=ids.filter(id=>id!==descriptionId).join(' ');
        if(rest)target.setAttribute('aria-describedby',rest);else target.removeAttribute('aria-describedby');
      }
    }
  }
  const watchTitle=new MutationObserver(()=>{
    if(!target)return;
    if(target.hasAttribute('title')&&target.title!==''){
      titles.set(target,target.title);target.title='';
    }else if(!target.hasAttribute('title'))titles.delete(target);
    if(!text())hide();else if(tip.isConnected)show();
  });
  const size=new ResizeObserver(()=>{
    if(!target)return;
    if(!target.isConnected||!target.getClientRects().length)clear();
    else if(tip.isConnected)show();
  });
  function clear(){
    hide();watchTitle.disconnect();size.disconnect();
    if(target){
      const title=titles.get(target);
      if(title&&target.getAttribute('title')==='')target.title=title;
      titles.delete(target);target=undefined;
    }
  }
  function text(){
    if(!target)return '';
    return (target.dataset.wbTip??(byLabel?target.getAttribute('aria-label'):controlTitle(target)))?.trim()??'';
  }
  function show(){
    if(!target||!target.isConnected||hasGesture(doc)||!text()||target.closest('[inert]'))return;
    const box=target.getBoundingClientRect();
    if(!box.width||!box.height)return;
    const shell=target.closest('.document-window-shell');
    const tab=shell&&target.closest('.document-pane-tabs,.document-pane-tools');
    tip.toggleAttribute('data-shell',!!shell);
    tip.toggleAttribute('data-author',!!target.closest('.composer'));
    tip.textContent=text();
    if(!tip.isConnected){
      (target.closest('dialog[open]')??doc.body).append(tip);
      if(tip.popover)try{tip.showPopover();}catch{tip.remove();return;}
      const prior=target.getAttribute('aria-describedby');
      target.setAttribute('aria-describedby',[prior,descriptionId].filter(Boolean).join(' '));
    }
    const width=tip.offsetWidth,height=tip.offsetHeight;
    // A child WebView covers the shell below the tab bar. Keep its hints in the chrome.
    const gap=shell?1:7,above=box.top-height-gap,below=box.bottom+gap;
    let y=(tab||below>win.innerHeight-6)&&above>=2?above:below;
    if(shell&&!tab&&box.top<50)y=Math.min(y,(shell.querySelector('.document-native-view-slot')?.getBoundingClientRect().top||74)-height-1);
    const x=Math.round(Math.max(5,Math.min(win.innerWidth-width-5,box.left+(box.width-width)/2)));
    const notice=!shell&&doc.querySelector('.toast')?.getBoundingClientRect();
    if(notice&&x+width>notice.left&&x<notice.right&&y+height>notice.top&&y<notice.bottom){
      const other=y===above?below:above;
      if(other<2||other+height>win.innerHeight-2||other+height>notice.top&&other<notice.bottom){hide();return;}
      y=other;
    }
    tip.style.left=x+'px';
    tip.style.top=Math.round(Math.max(2,Math.min(win.innerHeight-height-2,y)))+'px';
  }
  function begin(element:EventTarget|null,kind:typeof source){
    if(!(element instanceof win.Element)||hasGesture(doc))return;
    const owner=element.closest('[data-wb-tip],[title],.ui-dialog-close[aria-label]');
    if(owner===target&&kind===source)return;
    clear();
    if(!(owner instanceof win.HTMLElement)||owner.closest('[data-wb-tips="off"]'))return;
    target=owner;source=kind;byLabel=owner.matches('.ui-dialog-close:not([title])');
    if(!text()){target=undefined;return;}
    // Suppress the native bubble only for the active control. React may change
    // its title in place (e.g. maximize/restore), so remember the latest value.
    if(owner.title){titles.set(owner,owner.title);owner.title='';}
    watchTitle.observe(owner,{attributes:true,attributeFilter:['title','data-wb-tip','aria-label']});
    size.observe(owner);
    timer=win.setTimeout(show,kind==='keyboard'?300:480);
  }
  doc.addEventListener('pointerover',event=>{
    if(event.pointerType!=='touch'&&!event.buttons)begin(event.target,'pointer');
  },capture);
  doc.addEventListener('pointerout',event=>{
    if(source==='pointer'&&target&&(!(event.relatedTarget instanceof win.Node)||!target.contains(event.relatedTarget)))clear();
  },capture);
  doc.addEventListener('focusin',event=>{if(keyFocus)begin(event.target,'keyboard');},capture);
  doc.addEventListener('focusout',()=>{if(source==='keyboard')clear();},capture);
  doc.addEventListener('keydown',e=>{
    keyFocus=e.key==='Tab'||e.key.startsWith('Arrow');
    hide();
  },capture);
  doc.addEventListener('pointerdown',()=>{keyFocus=false;hide();},capture);
  doc.addEventListener('pointercancel',clear,capture);
  doc.addEventListener('scroll',hide,capture);
  doc.addEventListener('wheel',hide,{...capture,passive:true});
  doc.addEventListener('visibilitychange',clear,capture);
  win.addEventListener('resize',hide,capture);
  win.addEventListener('blur',clear,capture);
  return ()=>{controller.abort();clear();};
}
