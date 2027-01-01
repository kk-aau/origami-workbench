import type {SectionRule} from './sections';
type Input={pairs:[number,number][];rules:SectionRule[]};
interface Clause {rule:SectionRule;row:number[]}

/** 只传播已被强制的层序，不枚举自由次序。undefined 表示未由此得到反证。 */
export function sectionConflict({pairs,rules}:Input,ignoreSigns=false){
  const n=pairs.length;
  const value=new Int8Array(n+1),reason=new Map<number,Clause>();
  const watches=new Map<number,Clause[]>(),queue:Clause[]=[];
  for(const rule of rules){
    if(ignoreSigns&&rule.kind==='hinge')continue;
    for(const row of rule.clauses){
      const clause={rule,row};
      if(row.length<=1)queue.push(clause);
      else for(const lit of row){
        let group=watches.get(-lit);
        if(!group)watches.set(-lit,group=[]);
        group.push(clause);
      }
    }
  }
  for(let i=0;i<queue.length;i++){
    const current=queue[i];
    let open=0,remaining=0;
    for(const lit of current.row){
      const state=value[Math.abs(lit)]*Math.sign(lit);
      if(state>0){open=2;break;}
      if(!state){remaining=lit;open++;}
    }
    if(open>1)continue;
    if(open===1){
      value[Math.abs(remaining)]=Math.sign(remaining);
      reason.set(remaining,current);
      for(const clause of watches.get(remaining)??[])queue.push(clause);
      continue;
    }
    const used=new Set<Clause>([current]);
    const roots:SectionRule[]=[];
    for(const clause of used){
      if(clause.row.length===1)roots.push(clause.rule);
      for(const lit of clause.row){
        const from=reason.get(-lit);
        if(from)used.add(from);
      }
    }
    const focus=roots.find(r=>r.kind==='mixed')??current.rule;
    const point=focus.segment[0].map((x,k)=>(x+focus.segment[1][k])/2) as [number,number,number];
    return {point,roots,proof:[...used].map(({row,rule})=>({
      ...rule,clauses:[row],orders:row.map(lit=>({pair:pairs[Math.abs(lit)-1],positive:lit>0})),
    }))};
  }
}
