import {rootedBranches} from './tree';
import type {CoTree} from './protocol';

/** Keep the actual technical message available in the record. In the editor,
 * identify the material in the author's language and give an actionable step. */
export function branchLabels(tree:CoTree){
  return new Map([...rootedBranches(tree)].map(([key,{from,to}])=>[
    key,(from.name.trim()||'#'+from.id)+' → '+(to.name.trim()||'#'+to.id),
  ]));
}
export function describeBranches(detail:string,names:Map<string,string>){
  return detail.replace(/\bs\d+_\d+\b/g,id=>names.get(id)??id);
}
export function relatedSticks(detail:string,names:Map<string,string>){
  return [...new Set(detail.match(/\bs\d+_\d+\b/g)??[])].filter(id=>names.has(id));
}
export function repairHint(detail:string){
  const prefix=detail.match(/整形第\s*\d+\s*步（[^）]*）/)?.[0]??'本次整形';
  if(/Belcastro.Hull|3D vertex foldability/i.test(detail)){
    const point=detail.match(/\bat\s+(\([\d.\-+, ]+\))/i)?.[1];
    return prefix+'未通过。'+(point?'在原纸归一化坐标 '+point+' 附近，':'')+
      '相邻纸面无法按这些折角闭合。试试减小角度、更换折向或移动折点。原图已保留。';
  }
  if(/flat.foldability violation|fails (?:the )?(?:local |global )?flat.foldability/i.test(detail)){
    return prefix+'未通过平折检查。请调整折点或角度后重试，原图已保留。';
  }
  if(/no .*candidate folded cleanly|no valid (?:fold|candidate)/i.test(detail)){
    return prefix+'找不到可闭合的折法。可换一根骨枝，或将折点移到纸瓣内部。';
  }
  return detail;
}

