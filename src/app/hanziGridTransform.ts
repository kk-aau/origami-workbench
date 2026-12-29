import {blankRows,maskAt} from './hanziGrid';
import type {GridShape,GridVertex} from './hanziGridShape';

export type MirrorMode='none'|'x'|'y'|'xy';
export function mirrorRings(ring:GridVertex[],size:number,mode:MirrorMode){
  const rings=[ring];
  if(mode==='x'||mode==='xy')rings.push(ring.map(([x,y])=>[size-x,y]));
  if(mode==='y'||mode==='xy')rings.push(...rings.map(r=>r.map(([x,y]):GridVertex=>[x,size-y])));
  return rings;
}

export function shiftShape(shape:GridShape,dx:number,dy:number):GridShape|null{
  const rows=translateGlyph(shape.rows,dx,dy);
  if(!rows)return null;
  if(!shape.regions)return {rows};
  const regions=shape.regions.map(p=>p.map(r=>r.map(([x,y]):GridVertex=>[x+dx/2,y+dy/2])));
  if(regions.some(p=>p.some(r=>r.some(point=>point.some(v=>v<0||v>rows.length/2)))))return null;
  return {rows,regions};
}
export function flipShape(shape:GridShape,axis:'horizontal'|'vertical'):GridShape{
  const rows=reflectGlyph(shape.rows,axis),n=rows.length/2;
  if(!shape.regions)return {rows};
  const regions=shape.regions.map(p=>p.map(r=>r.map(([x,y]):GridVertex=>axis==='horizontal'?[n-x,y]:[x,n-y])));
  return {rows,regions};
}

/** 偏移单位为半格。空白可移出边界，任何三角区被裁切则整笔拒绝。 */
export function translateGlyph(rows:string[],dx:number,dy:number):string[]|null {
  if(!Number.isSafeInteger(dx)||!Number.isSafeInteger(dy))return null;
  const n=rows.length,result=blankRows(n);
  for(let y=0;y<n;y++){
    const first=rows[y].search(/[^0]/);
    if(first<0)continue;
    const end=rows[y].replace(/0+$/,'').length;
    if(y+dy<0||y+dy>=n||first+dx<0||end+dx>n)return null;
    result[y+dy]='0'.repeat(first+dx)+rows[y].slice(first,end)+'0'.repeat(n-end-dx);
  }
  return result;
}

function flip(mask:number,x:boolean,y:boolean){
  if(x)mask=(mask&5)|((mask&2)<<2)|((mask&8)>>2);
  if(y)mask=(mask&10)|((mask&1)<<2)|((mask&4)>>2);
  return mask;
}

/** horizontal 左右翻转，vertical 上下翻转。 */
export function reflectGlyph(rows:string[],axis:'horizontal'|'vertical'):string[] {
  const x=axis==='horizontal';
  return rows.map((row,j)=>Array.from(row,(_,i)=>
    flip(maskAt(rows,x?rows.length-1-i:i,x?j:rows.length-1-j),x,!x).toString(16)
  ).join(''));
}

/** 仅传播本笔改变的三角区。直接编辑优先，镜像之间互相抵消时保留原色。 */
export function mirrorEdit(before:string[],after:string[],mode:MirrorMode):string[] {
  if(mode==='none')return after.slice();
  const n=before.length;
  const add=new Uint8Array(n*n),remove=new Uint8Array(n*n);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const old=maskAt(before,i,j),next=maskAt(after,i,j);
    if(old===next)continue;
    const copy=(x:boolean,y:boolean)=>{
      const k=(y?n-1-j:j)*n+(x?n-1-i:i);
      add[k]|=flip(next&~old,x,y);
      remove[k]|=flip(old&~next,x,y);
    };
    if(mode!=='y')copy(true,false);
    if(mode!=='x')copy(false,true);
    if(mode==='xy')copy(true,true);
  }
  return after.map((row,j)=>Array.from(row,(_,i)=>{
    const k=j*n+i,next=maskAt(after,i,j);
    const direct=maskAt(before,i,j)^next;
    const changed=(add[k]^remove[k])&~direct;
    return ((next&~changed)|(add[k]&changed)).toString(16);
  }).join(''));
}
