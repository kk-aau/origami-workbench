import type {GridSize} from './hanziGrid';

/** Use endpoints on half-grid coordinates, not strings of square pixels.
 * Across a 45° band each half-row consists of two half triangles and a full
 * half-cell. Its horizontal section has the same width as one upright. */
export const strokeChars='米禾火文久手牛生立力女心水千';
export function slopingGlyph(char:string,n:GridSize){
  if(!strokeChars.includes(char))return;
  const s=n*2,c=n/2;
  const a=new Uint8Array(s*s);
  const add=(i:number,j:number,m:number)=>{
    if(i<0||j<0||i>=s||j>=s||!Number.isInteger(i)||!Number.isInteger(j))throw Error('笔画越出网格。');
    a[j*s+i]|=m;
  };
  function h(y:number,x0=1,x1=n-1){
    for(let x=2*x0;x<2*x1;x++){add(x,2*y-1,15);add(x,2*y,15);}
  }
  function v(x:number,y0=1,y1=n-1){
    for(let y=2*y0;y<2*y1;y++){add(2*x-1,y,15);add(2*x,y,15);}
  }
  function d(x:number,y:number,to:number){
    const dir=Math.sign(to-x);
    for(let j=0;j<2*Math.abs(to-x);j++){
      const i=2*x+dir*j-(dir>0?1:2);
      add(i,2*y+j,dir>0?3:6);add(i+1,2*y+j,15);add(i+2,2*y+j,dir>0?12:9);
    }
  }
  const down=(y:number)=>{d(c,y,1.5);d(c,y,n-1.5);};
  const top=()=>{
    h(2.5,2.5,n-4);d(n-3,1,n-4.5);
  };
  const hook=(x:number)=>h(n-1.5,x-1.5,x+.5);
  switch(char){
    case '米':
      v(c);h(c-1);down(c-.5);
      d(2,1.5,4);d(n-2,1.5,n-4);
      break;
    case '禾':top();v(c,2.5);h(c-1);down(c-.5);break;
    case '火':
      v(c,1,c);down(c-.5);
      d(3.5,2.5,1.5);d(n-1.5,2.5,n-3.5);break;
    case '文':{
      d(c-1,1,c+.5);h(3.5);
      // The two legs cross without a horizontal step at the intersection.
      d(2.5,4,n-2.5);d(n-2.5,4,2.5);break;
    }
    case '久':
      d(c-.5,1,2);h(3.5,c-2.5,n-2.5);
      d(n-2.5,3.5,2);d(c, c+.5,n-1.5);break;
    case '手':
      top();v(c,2.5);h(c-1,2,n-2);h(c+1.5);hook(c);break;
    case '牛':case '生':{
      const middle=char==='生'?c:c+.5;
      v(middle);
      v(4,1.5,3);d(4,3,1.5);
      h(3.5,3.5,n-1.5);
      if(char==='生'){h(c+1,2,n-2);h(n-1.5);}else h(c+1);
      break;
    }
    case '立':
      d(c-1,1,c+.5);h(3.5);h(n-1.5);
      d(2.5,5,4);v(4,6.5,n-3);
      v(n-3,5,n-4);d(n-3,n-4,n-5.5);break;
    case '力':
      h(3.5,1,n-1.5);v(n-1.5,3);hook(n-1.5);
      v(c-1,1,c+1);d(c-1,c+1,1.5);break;
    case '女':
      h(c-1.5);
      v(c-.5,1,2);d(c-.5,2,1.5);h(c+.5,1.5,c-1.5);
      d(c-1.5,c,n-2.5);
      v(n-3.5,c-1.5,c-.5);d(n-3.5,c-.5,c-3);
      h(n-1.5,1.5,c-2.5);break;
    case '心':
      d(c-1,1,c+1);d(n-3.5,c-1,n-1.5);d(2.5,c,1);
      v(4.5,c-1.5,n-2.5);d(4.5,n-2.5,5.5);
      h(n-1.5,5.5,n-3.5);d(n-2,n-3,n-3.5);break;
    case '水':
      v(c);hook(c);
      h(c-1.5,1,c-1.5);d(c-1.5,c-1,1.5);
      d(n-1.5,2,c+.5);d(c,c-.5,n-1.5);break;
    case '千':top();h(c);v(c,2.5);break;
  }
  return Array.from({length:s},(_,j)=>Array.from(a.subarray(j*s,(j+1)*s),v=>v.toString(16)).join(''));
}
