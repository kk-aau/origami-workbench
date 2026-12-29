import {type GridGlyph,type GridSize} from './hanziGrid';
import {traceGridSlopes} from './hanziGridDiagonal';

// All coordinates in this file are half-cells. A one-cell line centred at c
// occupies [c-1,c+1), regardless of whether the board has an even side.
export const structuralChars='甲由申田日目口中主王土士干工丰十一二三山川明人入八大太犬天个木本未末夫上下正玉国';
export interface BoxSize {width:number;height:number}
export function boxLimits(char:string,n:GridSize){
  if(!'甲由申田中日目口'.includes(char))return;
  const stem='甲由申中'.includes(char);
  return {
    minWidth:stem||char==='田'?5:3,maxWidth:n-2,
    minHeight:char==='目'?7:'中口'.includes(char)?3:5,
    maxHeight:n-2-('中申'.includes(char)?2:stem?1:0),
  };
}
// Infer the dimensions only for an unmodified regular frame. The saved masks
// are authoritative, including those from earlier versions of the editor.
export function measuredBox(glyph:GridGlyph,n:GridSize){
  const limits=boxLimits(glyph.char,n);
  if(!limits||glyph.source!=='pattern'||glyph.regions?.length)return;
  const {rows}=glyph;
  const left=rows.reduce<number>((best,row)=>row.includes('f')?Math.min(best,row.indexOf('f')):best,n);
  const first=rows.findIndex(r=>r[left]==='f');
  if(first<0)return;
  const last=rows.length-1-rows.slice().reverse().findIndex(r=>r[left]==='f');
  const dims={width:n-left,height:(last-first+1)/2};
  if(!Number.isInteger(dims.height)||dims.width<limits.minWidth||dims.width>limits.maxWidth||
     dims.height<limits.minHeight||dims.height>limits.maxHeight)return;
  if(structuralGrid(glyph.char,n,dims)?.join('')===rows.join(''))return {...limits,...dims};
}
export function structuralGrid(char:string,n:GridSize,dims?:BoxSize):string[]|undefined{
  if(!structuralChars.includes(char))return;
  const end=n*2;
  const board=Array.from({length:end},()=>Array<string>(end).fill('0'));
  function rect(l:number,t:number,r:number,b:number){
    for(let y=t;y<b;y++)board[y].fill('f',l,r);
  }
  const h=(y:number,inset=2)=>rect(inset,y-1,end-inset,y+1);
  const v=(t:number,b:number)=>rect(n-1,t,n+1,b);
  function box(l:number,t:number,r:number,b:number,divisions:number){
    rect(l,t,l+2,b);rect(r-2,t,r,b);
    for(let i=0;i<=divisions;i++){
      const y=Math.round(t+1+(b-t-2)*i/divisions);
      rect(l,y-1,r,y+1);
    }
  }
  // Construct both arms from the same centre, including the partial triangles
  // along their diagonal edges. Do not replace a stem or crossbar at a join.
  function arms(top:number,length:number){
    function add(x:number,y:number,mask:number){
      board[y][x]=(parseInt(board[y][x],16)|mask).toString(16);
    }
    for(let i=0;i<length;i++){
      const y=top+i;
      add(n+i,y,12);add(n-i-1,y,6);
      if(i>=1){add(n+i-1,y,15);add(n-i,y,15);}
      if(i>=2){add(n+i-2,y,3);add(n-i+1,y,9);}
    }
  }
  function dot(x:number,y:number,length:number){
    for(let j=0;j<length;j++){
      board[y+j][x+j]='c';
      if(j)board[y+j][x+j-1]='f';
      if(j>1)board[y+j][x+j-2]='3';
    }
  }
  // At the ends of an oblique stem the full-width edge meets the adjoining
  // upright, instead of relying on a diagonal corner contact.
  function slope(cx:number,y:number,length:number,step:1|-1){
    for(let j=0;j<length;j++){
      const x=cx+j*step;
      if(step===1)board[y+j].splice(x-1,3,'3','f','c');
      else board[y+j].splice(x-2,3,'6','f','9');
    }
  }
  switch(char){
    case '甲':case '由':case '田':case '申':case '中':case '口':case '日':case '目':{
      const width=dims?.width??(char==='甲'?Math.round(.8*(n-2)):char==='目'?n-6:'日口'.includes(char)?n-4:n-2);
      const height=dims?.height??(char==='甲'?Math.round(.7*(n-2)):char==='申'?n-5:char==='中'?n-6:'由口'.includes(char)?n-4:n-2);
      const top=char==='甲'?2:char==='由'?end-2-2*height:n-height;
      box(n-width,top,n+width,top+2*height,char==='目'?3:'中口'.includes(char)?1:2);
      if('甲由申中'.includes(char))v(2,end-2);
      else if(char==='田')v(top,top+2*height);
      break;
    }
    case '主':case '王':case '玉':{
      const top=char==='主'?7:3;
      if(char==='主')v(2,4);
      h(top,4);h((top+end-3)/2,6);h(end-3);
      v(top,end-3);
      if(char==='玉')dot(n+3,n+2,4);
      break;
    }
    case '国':{
      box(2,2,end-2,end-2,1);
      h(7,6);h(n,7);h(end-7,6);v(7,end-7);
      dot(n+2,n+1,3);
      break;
    }
    case '十':h(n);v(2,end-2);break;
    case '土':case '士':h(n,char==='土'?4:2);h(end-3,char==='土'?2:4);v(2,end-3);break;
    case '工':h(5,4);h(end-5);v(5,end-5);break;
    case '干':h(5,4);h(n);v(5,end-2);break;
    case '丰':h(6,4);h(n-1,4);h(end-8);v(2,end-2);break;
    case '一':h(n);break;
    case '二':h(7,4);h(end-7);break;
    case '三':h(5,4);h(n,6);h(end-5);break;
    case '山':v(2,end-4);rect(2,8,4,end-4);rect(end-4,8,end-2,end-4);h(end-5);break;
    case '上':v(2,end-3);rect(n-1,n-2,end-4,n);h(end-3);break;
    case '下':h(5);v(5,end-2);dot(n+3,n-2,6);break;
    case '正':h(3);v(3,end-3);h(end-3);rect(4,n,6,end-3);rect(n,n-2,end-4,n);break;
    case '八':{
      const bend=n;
      rect(n-3,6,n-1,bend);rect(n+1,4,n+3,bend);
      slope(n-2,bend,n-4,-1);slope(n+2,bend,n-4,1);
      break;
    }
    case '人':case '入':case '大':case '太':case '犬':case '天':case '夫':{
      if(char!=='人'&&char!=='入')h(n-3);
      if(char==='天'||char==='夫')h(char==='天'?3:5,4);
      if(char==='入'){
        const lead=Math.floor(n*.45);
        slope(n-lead,2,lead,1);v(2+lead,n+1);
      }else v(char==='天'?3:2,n+1);
      arms(n-1,n-2);
      if(char==='太')dot(n-2,n+5,4);
      if(char==='犬')dot(n+3,2,4);
      break;
    }
    case '木':case '本':case '未':case '末':{
      v(2,end-2);
      if(char==='未'||char==='末')h(5,char==='末'?2:5);
      h(n-2,char==='末'?5:2);
      arms(n-1,n-2);
      if(char==='本')h(end-7,n-5);
      break;
    }
    case '个':arms(2,n-2);v(n-3,end-2);break;
    case '川':v(4,end-2);rect(end-6,2,end-4,end-2);rect(4,2,6,end-6);
      board[end-6].splice(3,3,'0','6','f');board[end-5].splice(3,3,'6','f','9');
      board[end-4].splice(2,3,'6','f','9');board[end-3].splice(2,2,'f','9');break;
    case '明':{
      // The counters of 日 are independent of the two openings of 月.
      // Leave a complete blank column between the bodies, even on odd grids.
      const left=2,split=left+2*Math.floor((n-3)*.46),right=split+2;
      box(left,4,split,end-6,2);
      rect(right,2,right+2,end-4);rect(end-4,2,end-2,end-2);
      for(let i=0;i<3;i++){
        const y=3+Math.round(i*(end-6)/3);
        rect(right,y-1,end-2,y+1);
      }
      rect(end-6,end-4,end-2,end-2);
      board[end-4].splice(right-2,4,'0','6','f','9');
      board[end-3].splice(right-2,4,'6','f','9','0');
      break;
    }
  }
  return board.map(row=>row.join(''));
}

/** Detect an axial stroke in an unfamiliar bitmap. Only translate a balanced
 * glyph by a half-step. Never reflect a radical to synthesize the other one. */
export function centerBitmap(bitmap:string[]){
  const n=bitmap.length,side=n*2;
  let left=n,right=-1,top=n,bottom=-1;
  const on=(x:number,y:number)=>bitmap[y]?.[x]==='f';
  for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(on(x,y)){
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  const base=traceGridSlopes(bitmap);
  if(right<left)return base;
  const width=right-left+1,mid=(left+right)/2;
  let hits=0,total=0,run=0,longest=0,crosses=0,isolated=0;
  const bars:{x:number;y:number;last:number}[]=[];
  for(let y=top;y<=bottom;y++){
    if(on(mid,y)){
      longest=Math.max(longest,++run);
      if(!on(mid-1,y)&&!on(mid+1,y))isolated++;
    }else run=0;
    for(let x=left;x<=right;x++)if(on(x,y)){
      if(x!==mid){total++;if(on(left+right-x,y))hits++;}
      if(on(x-1,y))continue;
      let last=x;
      while(on(last+1,y))last++;
      if(last-x+1>=width*.55)bars.push({x,y,last});
      if(x<=mid&&last>=mid&&2*Math.min(mid-x,last-mid)+1>=width*.6)crosses++;
    }
  }
  if(!total||hits<total*.9)return base;
  const hasSpine=longest>=(bottom-top+1)*.55&&isolated>=2&&crosses>=2;
  const [a,b,c]=bars;
  const hasBars=bars.length===3&&bars.every(r=>Math.abs(r.x+r.last-left-right)<=1)&&
    b.y-a.y>=2&&c.y-b.y>=2&&Math.abs(a.y+c.y-2*b.y)<=1;
  if(!hasSpine&&!hasBars)return base;
  const result=base.map(r=>Array.from(r));
  if(hasBars){
    const shift=a.y+c.y-2*b.y;
    if(shift)for(let x=b.x;x<=b.last;x++){
      // Preserve vertical junctions, including both sides of a closed box.
      if(on(x,b.y-1)||on(x,b.y+1))continue;
      const from=b.y*2+(shift<0?1:0),to=from+shift*2;
      for(const i of [2*x,2*x+1])if(result[to][i]==='0'){
        result[from][i]='0';result[to][i]='f';
      }
    }
  }
  const delta=n-(left+right+1);
  return result.map(row=>{
    if(delta===1&&row[side-1]==='0')return '0'+row.slice(0,-1).join('');
    if(delta===-1&&row[0]==='0')return row.slice(1).join('')+'0';
    return row.join('');
  });
}
