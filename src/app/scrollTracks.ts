/** Association between a scroll viewport and its live draggable thumb.
 * These elements belong to one mounted instance, never to a saved tutorial. */
export type ScrollTrack={track:HTMLElement;thumb:HTMLElement};
const tracks=new WeakMap<HTMLElement,ScrollTrack>();
export function registerScrollTrack(viewport:HTMLElement,target:ScrollTrack){
  tracks.set(viewport,target);
  return ()=>{if(tracks.get(viewport)===target)tracks.delete(viewport);};
}
export function scrollTrack(viewport:HTMLElement){return tracks.get(viewport);}

export function thumbPath(start:number,length:number,railStart:number,railLength:number,
  scrollTop:number,maxScroll:number,change:number):[number,number]|undefined{
  const travel=railLength-length;
  if(!(travel>0&&length>0&&maxScroll>0))return;
  const current=start+length/2;
  const dest=railStart+length/2+Math.max(0,Math.min(maxScroll,scrollTop+change))/maxScroll*travel;
  return Math.abs(current-dest)>1?[current,dest]:undefined;
}
