export type CreaseView={x:number;y:number;w:number;h:number};
export type CreaseCameraHandle={capture:()=>CreaseView;restore:(view:CreaseView)=>void};

export function parseCreaseView(value:unknown):CreaseView{
  if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==4||
    !['x','y','w','h'].every(key=>Object.hasOwn(value,key)))throw Error('折痕视口字段无效。');
  const {x,y,w,h}=value as CreaseView;
  if(![x,y,w,h].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e12)||w<=0||h<=0||x+w===x||y+h===y)
    throw Error('折痕视口范围无效。');
  return {x,y,w,h};
}

/** Keep the complete recorded region centered, with one world scale for both axes. */
export function fitCreaseView(view:CreaseView,size:{w:number;h:number}):CreaseView{
  if(!(size.w>0&&size.h>0))throw Error('折痕画布尺寸无效。');
  const scale=Math.max(view.w/size.w,view.h/size.h),w=size.w*scale,h=size.h*scale;
  return {x:view.x+(view.w-w)/2,y:view.y+(view.h-h)/2,w,h};
}
