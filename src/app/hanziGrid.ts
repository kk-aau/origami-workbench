import {readRegions,regionPath,type GridShape} from './hanziGridShape';

/** A logical cell contains 2 × 2 half-cells. Each nibble describes a half-cell
 * clockwise from its top triangle. The screen y-axis points down. */
export const hanziGridSizes=[12,13,14,15,16] as const;
export type GridSize=typeof hanziGridSizes[number];
export type GridSource='pattern'|'bitmap'|'outline'|'manual'|'library';
export interface GridGlyph extends GridShape {char:string; source:GridSource}
export interface HanziGridDoc {format:'hanzi-grid'; version:2|3; size:GridSize; glyphs:GridGlyph[]}
export function gridDocument(size:GridSize,glyphs:GridGlyph[]):HanziGridDoc{
  return {format:'hanzi-grid',version:glyphs.some(g=>g.regions?.length)?3:2,size,glyphs};
}
export interface GridPoint {x:number; y:number; d:number; u?:number; v?:number}
export type MaskBrush='stroke'|'cell'|'half'|'triangle'|'erase'|'detail';
export type GridBrush=MaskBrush|'polygon';
export const gridBits=[0,1,1,2,1,2,2,3,1,2,2,3,2,3,3,4];
export function maskAt(rows:readonly string[],x:number,y:number){
  return parseInt(rows[y]?.[x]||'0',16);
}
export function gridText(doc:HanziGridDoc){return doc.glyphs.map(g=>g.char).join('');}
export function blankRows(n:number){return Array<string>(n).fill('0'.repeat(n));}
export function isGridChar(c:unknown):c is string {
  return typeof c==='string'&&/^[\p{Script=Han}A-Za-z0-9]$/u.test(c);
}
export function readHanziGrid(text:string):HanziGridDoc{
  let data;
  try{data=JSON.parse(text);}catch{throw Error('无法解析文件，请选择已保存的汉字网格 JSON。');}
  if(data?.format!=='hanzi-grid'||![1,2,3].includes(data.version)||!hanziGridSizes.includes(data.size)||
    !Array.isArray(data.glyphs)||!data.glyphs.length)throw Error('请选择有效的汉字网格设计（.hanzi-grid.json）。');
  const size:GridSize=data.size,side=data.version===1?size:2*size;
  const glyphs=data.glyphs.map((g:GridGlyph,i:number)=>{
    if(!isGridChar(g?.char)||!['pattern','bitmap','outline','manual','library'].includes(g.source)||
      !Array.isArray(g.rows)||g.rows.length!==side||
      !g.rows.every(r=>typeof r==='string'&&r.length===side&&/^[0-9a-f]+$/.test(r)))
      throw Error('第 '+(i+1)+' 个字的字符或网格数据无效。');
    if(g.regions!==undefined&&data.version!==3)throw Error('旧版网格不能包含多边形轮廓。');
    return {char:g.char,source:g.source,rows:data.version===1?expandGrid(g.rows):g.rows.slice(),
      ...(g.regions!==undefined?{regions:readRegions(g.regions,size)}:{})};
  });
  const doc=gridDocument(size,glyphs);
  if(data.version===3&&doc.version!==3)throw Error('多边形网格缺少轮廓。');
  return doc;
}
export function gridPoint(x:number,y:number,n:number):GridPoint{
  const i=Math.max(0,Math.min(n-1,Math.floor(x))),j=Math.max(0,Math.min(n-1,Math.floor(y)));
  const a=x-i,b=y-j;
  const snap=(t:number)=>Math.max(1,Math.min(2*n-1,Math.round(t*2)));
  return {x:i,y:j,d:a>b?(a+b>1?1:0):(a+b>1?2:3),u:snap(x),v:snap(y)};
}
function stamp(rows:string[],x:number,y:number,bits:number,remove=false){
  if(!rows[y]?.[x])return;
  const old=maskAt(rows,x,y),value=remove?old&~bits:old|bits;
  if(value!==old)rows[y]=rows[y].slice(0,x)+value.toString(16)+rows[y].slice(x+1);
}
/** Band edges are parallel grid diagonals separated by one horizontal cell.
 * Both travel directions produce the same masks. No second row of full pixels. */
function slant(rows:string[],x:number,y:number,step:number,length:number){
  const low=step>0?12:6,high=15^low;
  for(let i=0;i<=length;i++){
    stamp(rows,x+i*step,y+i,low);
    if(i)stamp(rows,x+(i-1)*step,y+i,high);
  }
}
// Old whole-cell triangle masks subdivide exactly, with no raster sampling.
// Order within the block is top left, top right, bottom left, bottom right.
const quadrants=gridBits.map((_,m)=>[
  (m&1?3:0)|(m&8?12:0),(m&1?9:0)|(m&2?6:0),
  (m&8?9:0)|(m&4?6:0),(m&2?3:0)|(m&4?12:0),
]);
export function expandGrid(base:readonly string[]){
  const rows=blankRows(2*base.length);
  for(let y=0;y<base.length;y++)for(let x=0;x<base.length;x++)
    putBlock(rows,x*2,y*2,quadrants[maskAt(base,x,y)]);
  return rows;
}
const halves=[[15,15,0,0],[0,15,0,15],[0,0,15,15],[15,0,15,0]];
function shape(brush:MaskBrush,d:number){
  return brush==='half'?halves[d]:brush==='triangle'?quadrants[1<<d]:quadrants[15];
}
function putBlock(rows:string[],x:number,y:number,block:number[],remove=false){
  for(let i=0;i<4;i++)if(block[i])stamp(rows,x+i%2,y+(i>>1),block[i],remove);
}
export function brushFilled(rows:string[],p:GridPoint,brush:MaskBrush){
  if(brush==='detail')return !!(maskAt(rows,p.x,p.y)&(1<<p.d));
  return shape(brush,p.d).every((m,i)=>(maskAt(rows,2*p.x+i%2,2*p.y+(i>>1))&m)===m);
}
export function brushStroke(base:string[],a:GridPoint,b:GridPoint,brush:MaskBrush,remove=false){
  const rows=base.slice();
  if(brush==='detail'){
    // Here pointer coordinates address the stored half-grid directly.
    stamp(rows,b.x,b.y,1<<b.d,remove);
  }else if(brush==='stroke'){
    const x=a.u??2*a.x+1,y=a.v??2*a.y+1;
    const dx=(b.u??2*b.x+1)-x,dy=(b.v??2*b.y+1)-y;
    const w=Math.abs(dx),h=Math.abs(dy);
    if(w&&h&&Math.min(w,h)/Math.max(w,h)>Math.SQRT2-1){
      const length=Math.min(Math.round((w+h)/2),dx>0?rows.length-1-x:x-1,dy>0?rows.length-1-y:y-1);
      const dir=Math.sign(dx)*Math.sign(dy);
      const left=dy>0?x:x+Math.sign(dx)*length,top=dy>0?y:y-length;
      // Two adjacent parallel bands on the half-grid, clipped to a grid-aligned cap.
      for(let j=0;j<=length+1;j++){
        const col=left+j*dir, row=top+j-1;
        stamp(rows,col-(dir>0?1:0),row,dir>0?12:6);
        if(j)stamp(rows,col-(dir>0?2:-1),row,15);
        if(j>=2)stamp(rows,col-(dir>0?3:-2),row,dir>0?3:9);
      }
    }else{
      for(let i=0;i<=Math.max(w,h);i++)
        putBlock(rows,x-1+(w>=h?i*Math.sign(dx):0),y-1+(w>=h?0:i*Math.sign(dy)),quadrants[15]);
    }
  }else if(brush==='triangle'||brush==='half')putBlock(rows,2*b.x,2*b.y,shape(brush,b.d),remove);
  else{
    const dx=b.x-a.x,dy=b.y-a.y,count=Math.max(1,Math.abs(dx),Math.abs(dy));
    for(let i=0;i<=count;i++)putBlock(rows,2*(a.x+Math.round(dx*i/count)),2*(a.y+Math.round(dy*i/count)),quadrants[15],brush==='erase'||remove);
  }
  return rows;
}
/** A corner-only connection of bitmap pixels becomes a continuous 45° band.
 * Keep every orthogonal junction intact. Use the original map for all decisions. */
export function slopeBitmap(bitmap:readonly string[]){
  const rows=bitmap.slice(),n=rows.length;
  const on=(x:number,y:number)=>bitmap[y]?.[x]==='f';
  const axis=(x:number,y:number)=>on(x-1,y)||on(x+1,y)||on(x,y-1)||on(x,y+1);
  const pairs:[number,number,number][]=[];
  for(let y=0;y<n-1;y++)for(let x=0;x<n;x++)if(on(x,y)){
    for(const step of [-1,1]){
      if(!on(x+step,y+1)||on(x+step,y)||on(x,y+1))continue;
      if(axis(x,y)&&axis(x+step,y+1))continue;
      pairs.push([x,y,step]);
    }
  }
  for(const [x,y,step] of pairs){
    if(!axis(x,y))stamp(rows,x,y,15,true);
    if(!axis(x+step,y+1))stamp(rows,x+step,y+1,15,true);
  }
  for(const [x,y,step] of pairs)slant(rows,x,y,step,1);
  return rows;
}
export function gridStats(rows:readonly string[],scale=2){
  let ink=0,thick=0;
  for(let y=0;y<rows.length;y++)for(let x=0;x<rows.length;x++){
    const mask=maskAt(rows,x,y);
    ink+=gridBits[mask];
    if(mask===15&&x>=2*scale-1&&y>=2*scale-1){
      let solid=true;
      for(let j=0;j<2*scale;j++)if(rows[y-j].slice(x-2*scale+1,x+1)!=='f'.repeat(2*scale)){solid=false;break;}
      if(solid)thick++;
    }
  }
  return {ink,thick};
}
const corners=[[0,0],[1,0],[1,1],[0,1]];
export function gridInkPath(rows:readonly string[]){
  let path='';
  for(let y=0;y<rows.length;y++)for(let x=0;x<rows.length;x++){
    const mask=maskAt(rows,x,y);
    if(mask===15){path+='M'+x+' '+y+'h1v1h-1Z';continue;}
    for(let d=0;d<4;d++)if(mask&(1<<d)){
      const [a,b]=corners[d],[u,v]=corners[(d+1)%4];
      path+='M'+(x+a)+' '+(y+b)+'L'+(x+u)+' '+(y+v)+'L'+(x+.5)+' '+(y+.5)+'Z';
    }
  }
  return path;
}
export function gridLines(n:number){
  let path='';
  for(let i=1;i<n;i++)path+='M'+i+' 0V'+n+'M0 '+i+'H'+n;
  return path;
}
export function shapePath(shape:GridShape){return gridInkPath(shape.rows)+regionPath(shape.regions);}
export function gridSheet(doc:HanziGridDoc,showGrid=true){
  const n=doc.size,cols=Math.min(doc.glyphs.length,5),cell=n+2;
  const width=cell*cols,height=cell*Math.ceil(doc.glyphs.length/cols);
  // The character labels are restricted to the same safe alphabet as the document reader.
  const groups=doc.glyphs.map((g,i)=>{
    if(!isGridChar(g.char))throw Error('字形标签无效。');
    return '<g transform="translate('+(1+i%cols*cell)+' '+(1+Math.floor(i/cols)*cell)+')">'+
      '<title>'+g.char+'</title><path transform="scale(.5)" fill="#152f3a" d="'+shapePath(g)+'"/>'+
      (showGrid?'<path stroke="#aabbbe" stroke-width=".018" fill="none" d="'+gridLines(n)+'"/>'+
        '<rect width="'+n+'" height="'+n+'" fill="none" stroke="#738a87" stroke-width=".03"/>':'')+'</g>';
  });
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" width="'+width*32+'" height="'+height*32+'"><rect width="100%" height="100%" fill="#fff"/>'+groups.join('')+'</svg>';
}
