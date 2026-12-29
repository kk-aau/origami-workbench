import type {GridShape,GridRegions} from './hanziGridShape';

// Replace only unbranched staircases with at least two separate offsets.
// Both end faces must match the original mask exactly. The clear margin
// along the other two sides leaves nearby radicals and counters untouched.
export function bitmapSlants(bitmap:string[],rows:string[]):GridShape{
  const n=bitmap.length,regions:GridRegions=[];
  const board=rows.map(row=>Array.from(row));
  for(const transpose of [false,true]){
    const on=(x:number,y:number)=>(transpose?bitmap[x]?.[y]:bitmap[y]?.[x])==='f';
    const single=(x:number,y:number)=>on(x,y)&&!on(x-1,y)&&!on(x+1,y);
    const point=(x:number,y:number):[number,number]=>transpose?[y,x]:[x,y];
    function replace(path:number[],start:number){
      const len=path.length,first=path[0],last=path[len-1],dx=last-first;
      if(Math.abs(dx)<2)return;
      // A long straight stem with a small hook is not a diagonal.
      for(let i=0;i<len;i++){
        if(Math.abs((path[i]-first)*len-dx*(i+.5))>.68*len)return;
      }
      // Match the actual half-grid masks, including traceGridSlopes joins.
      // Skip shifted, edited or already consumed pixels on either axis.
      const clear:[number,number][]=[];
      for(let i=0;i<len;i++)for(let half=0;half<2;half++){
        const x=path[i],other=path[i+(half?1:-1)]??x;
        const offset=other<x?-1:0;
        const mask=other===x?'ff':(other>x)===!!half?(transpose?'cf3':'3fc'):'6f9';
        for(let j=-3;j<=4;j++){
          const [u,v]=point(2*x+j,2*(start+i)+half);
          const expected=mask[j-offset]??'0';
          if((board[v]?.[u]??'0')!==expected)return;
          if(expected!=='0')clear.push([u,v]);
        }
      }
      for(const [u,v] of clear)board[v][u]='0';
      const end=start+len;
      regions.push([[point(first,start),point(first+1,start),point(last+1,end),point(last,end)]]);
    }
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      if(!single(x,y)||single(x,y-1)||!single(x,y+1))continue;
      const path:number[]=[];
      let u=x;
      while(true){
        const v=y+path.length;
        if(!single(u,v)||!single(u,v+1))break;
        do{path.push(u);}while(single(u,y+path.length));
        const next=y+path.length;
        const step=Math.sign(u-x)||(single(u+1,next)?1:-1);
        if(on(u,next)||on(u-step,next)||on(u+step,next-1))break;
        u+=step;
      }
      replace(path,y);
    }
  }
  return regions.length?{rows:board.map(row=>row.join('')),regions}:{rows};
}

