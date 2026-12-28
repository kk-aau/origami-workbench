import type {Point} from '../core/types';
import type {NumberLattice} from './numberOrigamiLattice';
import placements from './numberOrigamiLayouts.json';

// Starting geometries for the ten thousand 3×5 digit combinations. No CP,
// mountain/valley choices, face order or rendered pixels are stored here.
// Unit-length horizontal/vertical steps and the two diagonal constraints
// leave at most three candidates at an interior vertex. Only ambiguous
// collapsed cells need an extra bit to locate their centre.
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
export function unpackNumberLayout(text:string,divisions:number):NumberLattice{
  const encoded=placements[Number(text)]?.split('.').find(entry=>alphabet.indexOf(entry[0])===divisions)??'';
  if(!encoded)throw Error('当前等分没有预先验证的布局。');
  const {side,vertices,centers,peak}=decodeNumberLayout(encoded);
  return {side,vertices,centers,peak};
}

// Compact layouts with a shared six-by-seven junction have no lattice
// coordinates inside that rectangle. Restart the grid walk at its right
// edge. All surrounding positions use the same choices as a regular grid.
export function decodeNumberLayout(encoded:string,junction=false){
  let word=0,bits=0,cursor=0;
  function take(length:number){
    while(bits<length){
      const v=alphabet.indexOf(encoded[cursor++]);
      if(v<0)throw Error('数字折纸的网格数据不完整。');
      word|=v<<bits;bits+=6;
    }
    const n=word&((1<<length)-1);
    word>>>=length;bits-=length;return n;
  }
  const side=take(6),w=side+1,start=junction?take(5):-10;
  const style=junction?take(3):0,mirrors=junction?take(2):0;
  const v:number[]=[];
  for(let i=0;i<w*w;i++){
    const x=i%w,y=Math.floor(i/w);
    if(y<7&&x>start&&x<start+6){v.push(-1);continue;}
    const a=v[i-w-1]??-1,b=y?v[i-w]:-1,c=x?v[i-1]:-1;
    if(b<0||c<0||a<0){
      const from=c<0?b:c;
      v.push(from<0?take(7):from+[1,16,-1,-16][take(2)]);continue;
    }
    if(b===c){
      const delta=Math.abs(b-a)===1?16:1;
      v.push([a,b+delta,b-delta][take(2)]);
    }else if(Math.abs(b-c)===2||Math.abs(b-c)===32)v.push(a);
    else v.push(take(1)?a:b+c-a);
  }
  const vertices=v.map((p):Point=>[p%16,Math.floor(p/16)]);
  const centers:Point[]=[];
  for(let y=0;y<side;y++)for(let x=0;x<side;x++){
    if(y<7&&x>=start&&x<start+6){centers.push([-1,-1]);continue;}
    const i=y*w+x;
    const corner=(d:number)=>{
      const a=vertices[i][d],b=vertices[i+1][d],c=vertices[i+w][d],e=vertices[i+w+1][d];
      return a===b&&b===c&&c===e?a-take(1):Math.min(a,b,c,e);
    };
    centers.push([corner(0),corner(1)]);
  }
  if(word||cursor!==encoded.length)throw Error('数字折纸的网格记录含有多余数据。');
  return {side,vertices,centers,peak:0,start,style,mirrors};
}
