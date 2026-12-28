import {expandGrid,slopeBitmap} from './hanziGrid';

/** Follow a stroke through a one-cell offset. The old whole-cell drawing
 * leaves the ends touching at a point. Replace only the two facing halves,
 * maintaining one cell of ink across every cross-section of the join.
 * Walk both axes so a shallow diagonal also joins horizontal strokes. */
export function traceGridSlopes(bitmap:string[]){
  const n=bitmap.length;
  const result=expandGrid(slopeBitmap(bitmap)).map(row=>Array.from(row));
  for(const transpose of [false,true]){
    const on=(x:number,y:number)=>(transpose?bitmap[x]?.[y]:bitmap[y]?.[x])==='f';
    const single=(x:number,y:number)=>on(x,y)&&!on(x-1,y)&&!on(x+1,y);
    const read=(x:number,y:number)=>transpose?result[x]?.[y]:result[y]?.[x];
    for(let y=1;y<n-2;y++)for(let x=0;x<n;x++){
      if(!single(x,y)||!on(x,y-1)||on(x,y+1))continue;
      for(const step of [-1,1]){
        const u=x+step;
        if(!single(u,y+1)||!on(u,y+2)||on(u,y))continue;
        // Two nearby candidate branches, or a neighbouring stroke crossing
        // the diagonal, make this offset ambiguous. Keep those endpoints.
        if(on(x-step,y+1)||on(u+step,y)||on(u,y-1)||on(x,y+2))continue;
        const first=2*x+(step<0?-1:0),start=2*y+1;
        const slices=[0,1].map(j=>[0,1,2].map(i=>read(first+step*j+i,start+j)).join(''));
        if(slices.join('')!==(step>0?'ff00ff':'0ffff0'))continue;
        const masks=step>0?'3fc':'6f9';
        for(let j=0;j<2;j++)for(let k=0;k<3;k++){
          const a=first+step*j+k,b=start+j;
          if(transpose)result[a][b]=masks[k]==='3'?'c':masks[k]==='c'?'3':masks[k];
          else result[b][a]=masks[k];
        }
      }
    }
  }
  return result.map(r=>r.join(''));
}
