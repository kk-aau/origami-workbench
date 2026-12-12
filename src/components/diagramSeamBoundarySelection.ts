import type {SeamBank,SeamJoin} from '../app/diagramSeamAssembly';

export const bankId=(bank:Pick<SeamBank,'edge'|'face'>)=>bank.edge+'/'+bank.face;
export type PickedBoundary={bank:SeamBank;members:{bank:SeamBank;flipped:boolean}[]};
export type JoinPair={a:PickedBoundary;b:PickedBoundary;reverse:boolean};

function flipped(a:SeamBank,b:SeamBank){
  const distance=(p:number[],q:number[])=>Math.hypot(p[0]-q[0],p[1]-q[1],p[2]-q[2]);
  return distance(a.a,b.b)+distance(a.b,b.a)<distance(a.a,b.a)+distance(a.b,b.b);
}

export function pickSeamBoundary(bank:SeamBank,related:SeamBank[]):PickedBoundary{
  return {bank,members:related.map(other=>({bank:other,flipped:flipped(bank,other)}))};
}

export function pairSeamBoundaries(a:PickedBoundary,b:PickedBoundary):JoinPair{
  if(bankId(a.bank)===bankId(b.bank))throw Error('已选中这一侧边界，请选另一条边或切缝的另一侧。');
  const original=a.bank.edge===b.bank.edge,ids=new Set(a.members.map(m=>bankId(m.bank)));
  if(!original&&b.members.some(m=>ids.has(bankId(m.bank))))throw Error('两条边属于同一组重合边界，请选择对面的边界。');
  // Material endpoints of an original cut retain their identities even when the banks have rotated apart.
  return {a,b,reverse:!original&&flipped(a.bank,b.bank)};
}

export function seamJoinTargets(pairs:JoinPair[]):SeamJoin[]{
  const joins:SeamJoin[]=[];
  for(const {a,b,reverse} of pairs){
    const ids=new Set(a.members.map(m=>bankId(m.bank)));
    for(const member of a.members){
      joins.push({a:member.bank,b:b.bank,reverse:reverse!==member.flipped});
    }
    // If both original banks share a third stacked edge, its first constraint already
    // aligns it with both banks. Applying a second, pre-rotation correspondence could conflict.
    for(const member of b.members){
      if(bankId(member.bank)===bankId(b.bank)||ids.has(bankId(member.bank)))continue;
      joins.push({a:a.bank,b:member.bank,reverse:reverse!==member.flipped});
    }
  }
  return joins;
}
