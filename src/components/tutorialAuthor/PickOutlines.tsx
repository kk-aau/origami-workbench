import {useLayoutEffect, useRef} from 'react';
import type {UIHit} from '../../tutorial/targets/ui';

/** Keep feedback outside the documents being taught, including SVG exports. */
export function PickOutlines({chosen,hover}:{chosen:UIHit[];hover?:UIHit}) {
  const overlay=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const host=overlay.current;
    if(!host)return;
    const nodes=chosen.map(row=>row.node);
    if(hover&&!nodes.includes(hover.node))nodes.push(hover.node);
    const move=()=>{
      nodes.forEach((node,index)=>{
        const marker=host.children[index] as HTMLElement;
        const rect=node.getBoundingClientRect();
        marker.hidden=!node.isConnected||!rect.width||!rect.height;
        if(!marker.hidden)Object.assign(marker.style,{left:rect.x+'px',top:rect.y+'px',width:rect.width+'px',height:rect.height+'px'});
      });
    };
    const observer=new ResizeObserver(move);
    nodes.forEach(node=>observer.observe(node));
    move();
    window.addEventListener('resize',move);
    window.addEventListener('scroll',move,true);
    return ()=>{observer.disconnect();window.removeEventListener('resize',move);window.removeEventListener('scroll',move,true);};
  },[chosen,hover]);
  return <div ref={overlay} className="author-pick-outlines" aria-hidden="true">
    {chosen.map((hit,i)=><span key={hit.ref.id} data-picked="true"><b>{chosen.length>1?i+1:'✓'}</b></span>)}
    {hover&&!chosen.some(row=>row.node===hover.node)&&<span data-hovered="true"/>}
  </div>;
}
