import {useLayoutEffect,useRef} from 'react';

// Match .hg-original. Measure at a fixed em so zoom and grid size don't affect rounding.
const family='"Microsoft YaHei","Noto Sans CJK SC",sans-serif';
const em=512;

export default function HanziTrace({char,size,opacity}:{char:string;size:number;opacity:number}){
  const label=useRef<SVGTextElement>(null);
  useLayoutEffect(()=>{
    const text=label.current;
    if(!text)return;
    const ctx=document.createElement('canvas').getContext('2d');
    function place(){
      if(!text)return;
      let x=em/2,y=-em*.35,span=em;
      if(ctx){
        ctx.font=`400 ${em}px ${family}`;
        ctx.textAlign='left';
        ctx.textBaseline='alphabetic';
        const {actualBoundingBoxLeft:l,actualBoundingBoxRight:r,
          actualBoundingBoxAscent:a,actualBoundingBoxDescent:d}=ctx.measureText(char);
        if(l+r>0&&a+d>0){
          x=(r-l)/2;
          y=(d-a)/2;
          // Preserve the aspect ratio of 一 and cap magnification for short dashes and dots.
          span=Math.max(l+r,a+d,em*.7);
        }
      }
      text.setAttribute('transform',`translate(${size/2} ${size/2}) scale(${(size-2)/span}) translate(${-x} ${-y})`);
    }
    place();
    document.fonts?.addEventListener('loadingdone',place);
    return ()=>document.fonts?.removeEventListener('loadingdone',place);
  },[char,size]);
  return <text ref={label} aria-hidden="true" pointerEvents="none" fill="#152f3a" opacity={opacity}
    textAnchor="start" dominantBaseline="alphabetic"
    style={{fontFamily:family,fontWeight:400,fontSize:em,letterSpacing:'normal',userSelect:'none'}}>{char}</text>;
}
