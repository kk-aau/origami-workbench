import type {NumberLattice} from './numberOrigamiLattice';
import {digitMesh,orderDigitMesh,type DigitMesh} from './numberOrigamiLayers';

const glyphs=[
  ['###','#.#','#.#','#.#','###'],
  ['.#.','##.','.#.','.#.','###'],
  ['###','..#','###','#..','###'],
  ['###','..#','###','..#','###'],
  ['#.#','#.#','###','..#','..#'],
  ['###','#..','###','..#','###'],
  ['###','#..','###','#.#','###'],
  ['###','..#','..#','..#','..#'],
  ['###','#.#','###','#.#','###'],
  ['###','#.#','###','..#','###'],
];
export function digitTarget(raw:string){
  const text=raw.trim().replace(/[０-９]/g,d=>String.fromCharCode(d.charCodeAt(0)-0xfee0));
  if(!/^[0-9]{4}$/.test(text))throw Error('请输入 4 位数字，可使用 0000 至 9999。');
  return {text,rows:Array.from({length:5},(_,y)=>Array.from(text,c=>glyphs[Number(c)][y]).join('.'))};
}

export function digitRandom(seed:number){
  return ()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
}
export interface NumberLayout {lattice:NumberLattice;mesh:DigitMesh;orders:number[][]}
export function findNumberLayout(rows:string[],lattice:NumberLattice,conflicts=Infinity):NumberLayout|null{
  const mesh=digitMesh(lattice);
  if(!mesh)return null;
  const orders=orderDigitMesh(mesh,rows,conflicts);
  return typeof orders==='string'?null:{lattice,mesh,orders};
}
