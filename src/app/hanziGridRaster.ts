import {latinGlyph} from './reliefAlphabet';
import {hanziGridPatterns} from './hanziGridPatterns';
import {blankRows,expandGrid,gridDocument,gridStats,isGridChar,type GridGlyph,type GridSize,type HanziGridDoc} from './hanziGrid';
import {copyShape} from './hanziGridShape';
import {obliquePattern} from './hanziObliquePatterns';
import {bitmapSlants} from './hanziBitmapSlants';
import {centerBitmap,structuralGrid} from './hanziGridCenter';
import {slopingGlyph} from './hanziGridStrokes';
import {glyphKey,type GlyphLibrary} from './hanziGlyphLibrary';

// Use the actual small bitmap strikes where the WebView exposes them. Sampling
// a bold display font by area destroys the counters and the space between radicals.
type Raster={values:number[];n:number};
const offsets=[[-1,-1],[0,-1],[1,-1],[1,0],[1,1],[0,1],[-1,1],[-1,0]];
const bitRows=(bits:number[],n:number)=>Array.from({length:n},(_,y)=>bits.slice(y*n,y*n+n).map(b=>b?'f':'0').join(''));

/** Narrow 2×2 ink patches from the outside in. Preserve ends, eight-connected
 * ink and four-connected white space. Keep irreducible joins for inspection. */
export function oneCellBitmap({values,n}:Raster,threshold:number){
  const bits=values.map(q=>Number(q>=threshold));
  const get=(x:number,y:number)=>x<0||x>=n||y<0||y>=n?0:bits[y*n+x];
  const patch=(x:number,y:number)=>get(x,y)&&get(x+1,y)&&get(x,y+1)&&get(x+1,y+1);
  const candidates=new Set<number>();
  for(let y=0;y<n-1;y++)for(let x=0;x<n-1;x++)if(patch(x,y)){
    const p=n*y+x;
    for(const i of [p,p+1,p+n,p+n+1])candidates.add(i);
  }
  const weight=(p:number)=>{
    const x=p%n,y=Math.floor(p/n);
    const cardinal=get(x-1,y)+get(x+1,y)+get(x,y-1)+get(x,y+1);
    return values[p]+cardinal*.18;
  };
  for(const p of [...candidates].sort((a,b)=>weight(a)-weight(b))){
    const x=p%n,y=Math.floor(p/n);
    if(!(patch(x,y)||patch(x-1,y)||patch(x,y-1)||patch(x-1,y-1)))continue;
    const ring=offsets.map(([dx,dy])=>get(x+dx,y+dy));
    // A parallel row/column can carry the stroke across a bulge. Otherwise
    // preserve its centre so the two sides never get detached.
    if(ring[1]&&ring[5]&&!(ring[0]&&ring[7]&&ring[6]||ring[2]&&ring[3]&&ring[4]))continue;
    if(ring[3]&&ring[7]&&!(ring[0]&&ring[1]&&ring[2]||ring[6]&&ring[5]&&ring[4]))continue;
    if(ring.reduce((sum,v,i)=>sum+Number(v&&!ring[(i+1)%8]),0)!==1)continue;
    bits[p]=0;
  }
  return bitRows(bits,n);
}

function drawRaster(ctx:CanvasRenderingContext2D,c:string,n:number,font:string){
  const w=ctx.canvas.width;
  ctx.clearRect(0,0,w,w);
  ctx.font=n+'px '+font;
  ctx.textAlign='left';
  ctx.textBaseline='ideographic';
  ctx.fillText(c,n,n*2);
  return ctx.getImageData(0,0,w,w).data;
}
function sameInk(a:Uint8ClampedArray,b:Uint8ClampedArray){
  for(let p=3;p<a.length;p+=4)if(a[p]!==b[p])return false;
  return true;
}
function crop(pixels:Uint8ClampedArray,w:number,n:number):Raster|null{
  let left=w,right=-1,top=w,bottom=-1;
  for(let y=0;y<w;y++)for(let x=0;x<w;x++)if(pixels[4*(y*w+x)+3]>=48){
    left=Math.min(left,x);right=Math.max(right,x);
    top=Math.min(top,y);bottom=Math.max(bottom,y);
  }
  if(left>right||top>bottom)return null;
  const x0=Math.ceil((left+right+1-n)/2),y0=Math.ceil((top+bottom+1-n)/2);
  const values=Array.from({length:n*n},(_,i)=>pixels[4*((Math.floor(i/n)+y0)*w+x0+i%n)+3]/255);
  return {n,values};
}

// Outline-only hosts often put the centre of a one-pixel line exactly on a
// boundary. Prefer locally aligned strokes over flooding both adjacent rows.
function outlineRows({values,n}:Raster){
  const centre=values.map((v,i)=>{
    if(!v)return 0;
    const x=i%n,l=x?values[i-1]:0,r=x+1<n?values[i+1]:0,t=values[i-n]||0,b=values[i+n]||0;
    const h=v>=t&&v>b&&Math.max(l,r)>.2;
    const k=v>=l&&v>r&&Math.max(t,b)>.2;
    return v+((h||k)?.18:0);
  });
  let best:string[]|undefined,bestCost=Infinity;
  for(const cut of [.57,.49,.65,.42]){
    const rows=oneCellBitmap({values:centre,n},cut);
    const {thick,ink}=gridStats(rows,1);
    if(!ink)continue;
    let cost=thick*3;
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const w=values[n*y+x];
      if(rows[y][x]==='f')cost+=Math.max(0,.42-w);
      else if(w>.2){
        const covered=offsets.some(([u,v])=>rows[y+v]?.[x+u]==='f');
        cost+=covered?.1*w:w*2;
      }
    }
    if(cost<bestCost){bestCost=cost;best=rows;}
  }
  if(!best)throw Error('当前字体不能生成清晰网格。');
  return best;
}
function systemBitmap(char:string,n:GridSize):GridGlyph{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=n*3;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  if(!ctx)throw Error('无法读取本机字形。');
  const strike='"SimSun","NSimSun",serif';
  const pixels=drawRaster(ctx,char,n,strike);
  const raw=crop(pixels,canvas.width,n);
  if(!raw||sameInk(pixels,drawRaster(ctx,'\u{10ffff}',n,strike)))
    throw Error('本机字体缺少「'+char+'」，请更换文字或安装对应字体。');
  const traced=(bitmap:string[])=>bitmapSlants(bitmap,centerBitmap(bitmap));
  if(raw.values.every(v=>v===0||v===1))return {char,source:'bitmap',...traced(oneCellBitmap(raw,.5))};
  const font='"Microsoft YaHei Light","Noto Sans CJK SC","PingFang SC",sans-serif';
  const outline=drawRaster(ctx,char,n,font);
  const alt=crop(outline,canvas.width,n);
  const useAlt=alt&&!sameInk(outline,drawRaster(ctx,'\u{10ffff}',n,font));
  return {char,source:'outline',...traced(outlineRows(useAlt?alt:raw))};
}
export function mapGridGlyph(char:string,size:GridSize,library?:GlyphLibrary):GridGlyph{
  if(!isGridChar(char))throw Error('请输入汉字、字母或数字。');
  const custom=library?.get(glyphKey(char,size));
  if(custom)return {char,...copyShape(custom),source:'library'};
  // Keep a user's glyph and any already-open document intact. New Latin
  // letters use the very same editable vectors as the relief generator.
  if(/^[A-Za-z]$/.test(char)){
    const pad=(size-12)/2;
    const regions=latinGlyph(char.toUpperCase()).map(poly=>poly.map(r=>r.map(
      ([x,y]):[number,number]=>[x+pad,y+pad])));
    return {char,source:'pattern',rows:blankRows(2*size),regions};
  }
  const oblique=obliquePattern(char,size);
  if(oblique)return {char,source:'pattern',...oblique};
  const centered=structuralGrid(char,size)??slopingGlyph(char,size);
  if(centered)return {char,rows:centered,source:'pattern'};
  const pattern=size===12?hanziGridPatterns[char]:undefined;
  if(pattern)return {char,rows:expandGrid(pattern),source:'pattern'};
  return systemBitmap(char,size);
}
/** Reuse edits per occurrence when text changes. Repeated characters remain
 * independently editable and previously selected characters never stand in for missing ones. */
export function mapGridText(text:string,size:GridSize,previous?:HanziGridDoc,library?:GlyphLibrary,caret?:number):HanziGridDoc{
  const letters=Array.from(text.normalize('NFC').replace(/\s+/gu,''));
  if(!letters.length)throw Error('输入汉字开始映射。');
  const kept=new Map<string,GridGlyph[]>(),cache=new Map<string,GridGlyph>();
  const oldGlyphs=previous?.size===size?previous.glyphs:[];
  // selectionStart is a UTF-16 offset after the edit. Reserve the unchanged
  // suffix first: deleting the first 明 in 明明 must retain the second drawing.
  const at=caret===undefined?letters.length:Array.from(text.slice(0,caret).normalize('NFC').replace(/\s+/gu,'')).length;
  let suffix=0;
  while(letters.length-suffix>at&&oldGlyphs.at(-1-suffix)?.char===letters.at(-1-suffix))suffix++;
  for(const glyph of oldGlyphs.slice(0,oldGlyphs.length-suffix)){
    if(!kept.has(glyph.char))kept.set(glyph.char,[]);
    kept.get(glyph.char)!.push(glyph);
  }
  const glyphs=letters.map((char,i)=>{
    if(i>=letters.length-suffix)return oldGlyphs[oldGlyphs.length-letters.length+i];
    const old=kept.get(char)?.shift();
    if(old)return old;
    let g=cache.get(char);
    if(!g){g=mapGridGlyph(char,size,library);cache.set(char,g);}
    return {...g,...copyShape(g)};
  });
  return gridDocument(size,glyphs);
}
