import positions from './numberObliqueParts.json';
import {unfoldNumberBand} from './numberObliqueBand';
import {hasObliqueParts} from './numberOrigamiDivisions';

// The data specify only how to route the square around the shared junction.
// We reconstruct paper faces, assign folds, and certify colours at runtime.
export function obliqueParts(text:string,side:number){
  if(!hasObliqueParts(text,side))return [];
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  const encoded=positions[Number(text)].split('.').find(p=>alphabet.indexOf(p[0])===side);
  if(!encoded)throw Error('斜折部件缺少对应的等分记录。');
  return [unfoldNumberBand(encoded)];
}
