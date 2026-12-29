import families from './numberOrigamiFamilyIndex.json';
import {digitTarget} from './numberOrigamiSearch';

export function numberFamilies(){
  return families.map(family=>({...family,states:[...family.states]}));
}

/** Positions on the folded surface, with the top left cell at (0,0).
 * This identifies where the visible colour differs, not movable flaps. */
export function numberFamilyCells(states:readonly string[]){
  const [first,...others]=states.map(text=>digitTarget(text).rows);
  return first?.flatMap((row,y)=>Array.from(row).flatMap((pixel,x)=>
    others.some(rows=>rows[y][x]!==pixel)?[{x,y}]:[]))??[];
}

export function numberFamilyName(id:string):string{
  const family=families.find(item=>item.id===id);
  if(!family)throw Error('未找到这组同图异序设计。');
  const {states}=family;
  const positions=Array.from('千百十个').filter((_,i)=>states.some(text=>text[i]!==states[0][i]));
  const kind=id==='family-7497'||id==='family-8376'?'22.5° 折扇':'同图异序';
  return kind+' · '+states[0]+' · '+positions.join('、')+'位变化';
}
