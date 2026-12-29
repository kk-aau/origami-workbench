import {emptyMazeGrid,readMazeGrid,type MazeGrid} from './mazeGrid';
import {mazeText} from './mazeText';

export interface MazeDesign {
  mode:'text'|'draw';
  text:string;
  /** The hand-drawn grid stays available even while typesetting. */
  grid:MazeGrid;
  channel:number;
  lock0:boolean;
  lecture?:boolean;
  paperWidth:number;
}
export interface MazeCamera {yaw:number;pitch:number;front:boolean}
export const firstCamera=():MazeCamera=>({yaw:-18,pitch:57,front:false});
export const newMaze=(mode:MazeDesign['mode']='text'):MazeDesign=>({
  mode,text:'123',grid:emptyMazeGrid(6,5),channel:1,lock0:false,lecture:false,paperWidth:300,
});
export function lectureMaze(d:MazeDesign,page:7|9):MazeDesign{
  const grid=readMazeGrid(page===7?
    ['-----','|xx|||','-x-xx','||||x|','xxxx-','||xxx|','x-x--','|xxxx|','-----']:
    ['xx','|||','--','x|x','--']);
  return {...d,mode:'draw',grid,channel:1,lock0:false,lecture:true};
}
export const mazeOrigin='https://erikdemaine.org/fonts/maze/';
export const mazeGrid=(d:MazeDesign)=>d.mode==='text'?mazeText(d.text):d.grid;
export const mazeSize=(grid:MazeGrid)=>grid.width+' × '+grid.height;
export const mazeTitle=(d:MazeDesign)=>d.mode==='text'?
  '迷宫文字 · '+(Array.from(d.text.trim().replace(/\s+/g,' ')).slice(0,28).join('')||'空白'):'折纸迷宫 · '+mazeSize(d.grid);

function range(n:unknown,low:number,high:number,label:string){
  if(typeof n!=='number'||!Number.isFinite(n)||n<low||n>high)
    throw Error(label+'须在 '+low+' 至 '+high+' 之间。');
  return n;
}
function gridFromString(value:unknown){
  if(typeof value!=='string'||value.length>16384)throw Error('迷宫墙线编码无效或过长。');
  return readMazeGrid(value.split('!'));
}
export function checkMazeParameters(channel:number,paperWidth:number){
  range(channel,1,10000,'通道宽与墙高的比值');
  range(paperWidth,1,5000,'纸宽（毫米）');
}

/** Only the public grid parameters are exchanged. No text from an inactive
 * draft, local filename or other workspace state ever enters the link. */
export function mazeLink(d:MazeDesign,front=false){
  if(d.lecture)return mazeOrigin+'?maze='+encodeURIComponent(mazeGrid(d).rows.join('!'));
  const input=d.mode==='text'?'text='+encodeURIComponent(d.text):'maze='+encodeURIComponent(d.grid.rows.join('!'));
  return mazeOrigin+'?'+input+(d.lock0?'&lock0=1':'')+(front?'&front=1':'')+
    (d.channel===1?'':'&channel='+String(d.channel));
}

/** A URL is data. No navigation or request is performed on import. */
export function parseMazeLink(input:string):{design:MazeDesign;camera:MazeCamera}{
  const value=input.trim();
  if(!value||value.length>65536)throw Error('请粘贴迷宫字体链接或墙线编码。');
  const design=newMaze(),camera=firstCamera();
  if(/^[x|!-]+$/.test(value)){
    design.mode='draw';design.grid=gridFromString(value);
    return {design,camera};
  }
  let url:URL;
  try{url=new URL(value.startsWith('?')?mazeOrigin+value:value);}
  catch{throw Error('没有识别出迷宫链接，请粘贴完整链接。');}
  if(!['https:','http:'].includes(url.protocol)||!['erikdemaine.org','www.erikdemaine.org'].includes(url.hostname)||
    url.username||url.password||url.port||!/^\/fonts\/maze\/?$/.test(url.pathname))
    throw Error('仅支持 erikdemaine.org/fonts/maze/ 的文字或网格链接。');
  // In this font a literal plus sign is a glyph, not a form-encoded space.
  const q=new URLSearchParams(url.search.replace(/\+/g,'%2B'));
  for(const k of ['maze','text','lock0','front','channel'])if(q.getAll(k).length>1)throw Error('链接中有重复的 '+k+' 参数。');
  if(q.has('maze')===q.has('text'))throw Error('链接应包含 text 或 maze 其中一种输入。');
  if(q.has('text')){
    design.text=q.get('text')!.replace(/\r\n?/g,'\n');
    mazeText(design.text);
  }else{
    design.mode='draw';design.grid=gridFromString(q.get('maze'));
  }
  if(q.has('channel'))design.channel=Number(q.get('channel'));
  checkMazeParameters(design.channel,design.paperWidth);
  design.lock0=!!q.get('lock0');camera.front=!!q.get('front');
  return {design,camera};
}

export function mazeDesignFile(d:MazeDesign,camera:MazeCamera){
  return JSON.stringify({format:'origami-maze',version:1,mode:d.mode,text:d.text,maze:d.grid.rows.join('!'),
    channel:d.channel,lock0:d.lock0,lecture:d.lecture??false,paperWidth:d.paperWidth,camera},null,2);
}
export function readMazeDesign(raw:string):{design:MazeDesign;camera:MazeCamera}{
  if(raw.length>131072)throw Error('迷宫设计文件过大。');
  let data;
  try{data=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('无法读取迷宫设计文件。');}
  if(data?.format!=='origami-maze'||data.version!==1||!['text','draw'].includes(data.mode)||
    (data.lecture!==undefined&&typeof data.lecture!=='boolean')||
    typeof data.text!=='string'||data.text.length>4096||typeof data.lock0!=='boolean'||typeof data.camera?.front!=='boolean')
    throw Error('请选择有效的折纸迷宫设计（.maze.json）。');
  const {text,mode,channel,lock0,paperWidth}=data;
  checkMazeParameters(channel,paperWidth);
  const design:MazeDesign={text,mode,channel,lock0,lecture:data.lecture??false,paperWidth,grid:gridFromString(data.maze)};
  if(mode==='text')mazeText(text);
  const camera={yaw:range(data.camera.yaw,-360,360,'水平角度'),
    pitch:range(data.camera.pitch,10,90,'观察仰角'),front:data.camera.front};
  return {design,camera};
}
