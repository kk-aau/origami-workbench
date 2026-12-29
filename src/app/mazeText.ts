import {emptyMazeGrid,MAZE_MAX_NODES,type MazeGrid} from './mazeGrid';

// Orthogonal strokes on the lattice below. Spaces lift the pen.
// a b c d
// e f g h
// i j k l
// Layout and shapes follow Demaine, Demaine & Ku, Origami Maze Puzzle Font
// https://erikdemaine.org/fonts/maze/
const strokes:Record<string,string>={
  A:'ieabfj ef', B:'abfea fgkjie', C:'baeij', D:'bfjief',
  E:'baeij ef', F:'baei ef', G:'baeijf', H:'aei bfj ef',
  I:'abc bfj ijk', J:'bfjie', K:'aei efgc fjk', L:'aeij',
  M:'ieabcgk bf', N:'ieabfjkgc', O:'abfjiea', P:'ieabfe',
  Q:'abfjiea jk', R:'abcgfea ei fjk', S:'baefji', T:'abc bfj',
  U:'aeijfb', V:'aefjkghd', W:'aeijkgc fj', X:'abfji dcgkl fg',
  Y:'aefji bf', Z:'abcgfeijk',
  0:'abfjiea', 1:'aei', 2:'abfeij', 3:'abfji ef', 4:'aefj bf',
  5:'baefji', 6:'baeijfe', 7:'abfj', 8:'abfjiea ef', 9:'aefba fj',
  ' ':'', '-':'ef', '+':'efg bfj', '=':'ef ij', '"':'ae bf', "'":'ae',
  '?':'eabcgfj', '.':'ij', ',':'ij', '_':'ij',
};

export const mazeAlphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 -+="\'?.,_';

function glyph(character:string){
  const path=strokes[character];
  if(path===undefined)throw Error('迷宫字体不支持字符「'+character+'」。');
  const points=Array.from(path,p=>p.charCodeAt(0)-97);
  return {points,width:Math.max(0,...points.map(p=>p%4))};
}

export function mazeText(text:string):MazeGrid{
  if(typeof text!=='string'||text.length>MAZE_MAX_NODES)throw Error('迷宫文字无效或过长，请缩短输入。');
  const normalized=text.replace(/\r\n?/g,'\n').replace(/　/g,' ')
    .replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0))
    .replace(/[a-z]/g,c=>c.toUpperCase());
  // A space is a valid empty glyph in the public font. Blank lines alone
  // have no glyph width and must not create a negative-width grid.
  if(!normalized.replaceAll('\n',''))throw Error('请输入迷宫文字。');
  const lines=normalized.split('\n').map(line=>Array.from(line,glyph));
  const width=Math.max(...lines.map(line=>line.reduce((w,g)=>w+g.width+1,-1)));
  const grid=emptyMazeGrid(width,3*lines.length-1);
  const rows=grid.rows.map(row=>row.split(''));
  lines.forEach((line,y)=>{
    let x=0;
    for(const {points,width} of line){
      for(let i=1;i<points.length;i++){
        const a=points[i-1],b=points[i];
        if(a<0||b<0)continue;
        const p=Math.min(a,b),vertical=Math.abs(a-b)===4;
        rows[6*y+2*Math.floor(p/4)+Number(vertical)][x+p%4]=vertical?'|':'-';
      }
      x+=width+1;
    }
  });
  return {...grid,rows:rows.map(row=>row.join(''))};
}

