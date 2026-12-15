export type CPCamera={x:number;y:number;size:number};
type LinearTransform=Pick<DOMMatrix,'a'|'b'|'c'|'d'>;

export function panCamera(camera:CPCamera,inverse:LinearTransform,dx:number,dy:number):CPCamera{
  return {size:camera.size,x:camera.x-inverse.a*dx-inverse.c*dy,y:camera.y-inverse.b*dx-inverse.d*dy};
}
export function cpViewBox(camera:CPCamera){
  return [camera.x,camera.y,camera.size,camera.size].join(' ');
}

// Only the fixed parent clips the preview. Let previously offscreen paths
// enter the frame, including auxiliary lines outside the paper bounds.
export function cpPanPreview(node:SVGSVGElement,initial:CPCamera,inverse:LinearTransform){
  let draft=initial,composited=false;
  function restoreLayer(){
    if(!composited)return;
    node.style.removeProperty('transform');
    node.style.removeProperty('will-change');
    node.style.removeProperty('overflow');
    composited=false;
  }
  return {
    move(dx:number,dy:number,canComposite:boolean){
      draft=panCamera(initial,inverse,dx,dy);
      if(canComposite){
        if(!composited){
          node.setAttribute('viewBox',cpViewBox(initial));
          node.style.overflow='visible';
          node.style.willChange='transform';
          composited=true;
        }
        node.style.transform='translate3d('+dx+'px,'+dy+'px,0)';
      }else{
        restoreLayer();
        node.setAttribute('viewBox',cpViewBox(draft));
      }
      return draft;
    },
    finish(commit:boolean){
      restoreLayer();
      const result=commit?draft:initial;
      node.setAttribute('viewBox',cpViewBox(result));
      return result;
    }
  };
}
