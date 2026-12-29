import {useId,useLayoutEffect,useRef,useState,type PointerEvent,type ReactNode} from 'react';
import {firstCamera,type MazeCamera} from '../app/mazeDesign';

export type Pane='board'|'model'|'cp';
const names:Record<Pane,string>={board:'墙线',model:'立体预览',cp:'折痕图'};
const marks={
  expand:'M8 3H3V8M16 3H21V8M3 16V21H8M21 16V21H16',
  collapse:'M3 8H8V3M21 8H16V3M8 21V16H3M16 21V16H21',
  plus:'M5 12H19M12 5V19',minus:'M5 12H19',
  reset:'M4 5V11H10M4 11A8 8 0 1 1 6.4 18',
  left:'M14.5 5 7.5 12 14.5 19',right:'M9.5 5 16.5 12 9.5 19',
  up:'M5 15 12 8 19 15',down:'M5 9 12 16 19 9',
};
function Mark({icon}:{icon:keyof typeof marks}){
  return <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={marks[icon]}/></svg>;
}
type Zoom={scale:number;x:number;y:number};
const start:Zoom={scale:1,x:0,y:0};
const clamp=(v:number,min:number,max:number)=>Math.max(min,Math.min(v,max));
function zoomAt(previous:Zoom,ratio:number,x=0,y=0):Zoom{
  const scale=clamp(previous.scale*ratio,.5,32),k=scale/previous.scale;
  return {scale,x:x+(previous.x-x)*k,y:y+(previous.y-y)*k};
}
function turn(camera:MazeCamera,x:number,y:number):MazeCamera{
  return {yaw:(camera.yaw+x)%360,pitch:clamp(camera.pitch+y,10,90),front:false};
}

export default function Stage({name,title=names[name],gesture,onReset,active,large,onExpand,tools,caption,children,overlay,camera,setCamera,resetKey}:{
  name:Pane;title?:string;gesture?:string;onReset?:()=>void;active:boolean;large?:Pane;onExpand:(name?:Pane)=>void;
  tools?:ReactNode;caption?:string;children:ReactNode;overlay?:ReactNode;camera?:MazeCamera;setCamera?:(camera:MazeCamera)=>void;resetKey:string;
}){
  const [zoom,change]=useState(start),host=useRef<HTMLDivElement>(null);
  const [moving,setMoving]=useState(false),[space,hold]=useState(false);
  const drag=useRef<{id:number;x:number;y:number;base:Zoom;camera?:MazeCamera}|undefined>(undefined);
  const expanded=name===large,visible=active&&(!large||expanded);
  const controlId=useId();
  useLayoutEffect(()=>{change(start);},[resetKey,expanded]);
  useLayoutEffect(()=>{
    if(!visible){drag.current=undefined;hold(false);setMoving(false);return;}
    const box=host.current!;
    const wheel=(e:WheelEvent)=>{
      if(drag.current||e.ctrlKey)return;
      e.preventDefault();
      const r=box.getBoundingClientRect();
      const factor=Math.exp(clamp(-e.deltaY*(e.deltaMode ? .04 : .0016),-.55,.55));
      change(z=>zoomAt(z,factor,e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2));
    };
    function key(e:KeyboardEvent){
      if(e.code!=='Space'||(e.target as Element)?.closest?.('button,input,select,textarea,[contenteditable],dialog'))return;
      if(e.type==='keydown')e.preventDefault();
      hold(e.type==='keydown');
    }
    function end(){drag.current=undefined;hold(false);setMoving(false);}
    box.addEventListener('wheel',wheel,{passive:false});
    window.addEventListener('keydown',key);window.addEventListener('keyup',key);window.addEventListener('blur',end);
    return ()=>{box.removeEventListener('wheel',wheel);window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);window.removeEventListener('blur',end);};
  },[visible]);
  function down(e:PointerEvent<HTMLDivElement>){
    if(!e.isPrimary||drag.current||(e.target as Element).closest('button'))return;
    const pan=e.button===1||e.button===0&&(space||name==='cp'||e.shiftKey&&!!camera);
    if(!pan&&(e.button!==0||!camera))return;
    e.preventDefault();e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,base:zoom,camera:pan?undefined:camera};
    setMoving(true);
  }
  function move(e:PointerEvent<HTMLDivElement>){
    const d=drag.current;if(d?.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(d.camera)setCamera?.(turn(d.camera,dx*.55,dy*.45));
    else change({...d.base,x:d.base.x+dx,y:d.base.y+dy});
  }
  function up(e:PointerEvent<HTMLDivElement>){
    if(drag.current?.id!==e.pointerId)return;
    drag.current=undefined;setMoving(false);
  }
  function reset(){change(start);setCamera?.(firstCamera());onReset?.();}
  return <section className="maze-pane" hidden={!!large&&!expanded} data-maze-pane={name} aria-label={title}>
    <header>
      <strong>{title}</strong>{caption&&<span className="maze-caption">{caption}</span>}
      <div className="maze-pane-tools">{tools}</div>
      <button type="button" className="maze-icon" title={expanded?'返回三视图':'展开'+title} aria-controls={controlId}
        aria-label={expanded?'返回三视图':'展开'+title} onClick={()=>onExpand(expanded?undefined:name)}>
        <Mark icon={expanded?'collapse':'expand'}/>
      </button>
    </header>
    <div className="maze-viewport" id={controlId} ref={host} data-moving={moving} data-pan={space}
      onPointerDownCapture={down} onPointerMove={move} onPointerUp={up} onLostPointerCapture={up}
      onPointerCancel={up} onAuxClick={e=>e.preventDefault()} onDoubleClick={name==='cp'||camera?reset:undefined}>
      <div className="maze-zoomed" style={{transform:'translate('+zoom.x+'px,'+zoom.y+'px) scale('+zoom.scale+')'}}>{children}</div>
      {overlay}
    </div>
    <footer>
      <span className="maze-gesture">{gesture??(name==='model'?'拖动旋转 · 滚轮缩放':name==='board'?'点按切换 · 拖动画墙 · 中键平移':'拖动平移 · 滚轮缩放')}</span>
      {camera&&<div className="maze-orbit">{(['left','right','up','down'] as const).map((k,i)=>
        <button key={k} type="button" className="maze-icon" aria-label={['左转','右转','抬高视角','降低视角'][i]}
          onClick={()=>setCamera?.(turn(camera,[-5,5,0,0][i],[0,0,5,-5][i]))}><Mark icon={k}/></button>)}</div>}
      <div className="maze-zoom-controls">
        <button type="button" className="maze-icon" aria-label={'缩小'+title} onClick={()=>change(z=>zoomAt(z,.8))}><Mark icon="minus"/></button>
        <button type="button" className="maze-reset" title="复位视图" aria-label={'复位'+title} onClick={reset}>{Math.round(zoom.scale*100)}%</button>
        <button type="button" className="maze-icon" aria-label={'放大'+title} onClick={()=>change(z=>zoomAt(z,1.25))}><Mark icon="plus"/></button>
      </div>
    </footer>
  </section>;
}
