import type {Point} from '../core/types';

function scalar(a:number[],b:number[]) {return a.reduce((sum,v,i)=>sum+v*b[i],0);}
function correction(columns:number[][],residual:number[],damping:number){
  const n=columns.length;
  const rows=columns.map((a,i)=>[...columns.map((b,j)=>scalar(a,b)+(i===j?damping:0)),-scalar(a,residual)]);
  for(let i=0;i<n;i++){
    let pivot=i;
    for(let j=i+1;j<n;j++)if(Math.abs(rows[j][i])>Math.abs(rows[pivot][i]))pivot=j;
    [rows[pivot],rows[i]]=[rows[i],rows[pivot]];
    if(Math.abs(rows[i][i])<=Number.EPSILON*damping)return;
    for(let j=i+1;j<n;j++){
      const scale=rows[j][i]/rows[i][i];
      for(let k=i;k<=n;k++)rows[j][k]-=scale*rows[i][k];
    }
  }
  const result=Array<number>(n).fill(0);
  for(let i=n-1;i>=0;i--){
    let v=rows[i][n];
    for(let j=i+1;j<n;j++)v-=rows[i][j]*result[j];
    result[i]=v/rows[i][i];
  }
  return result;
}

/** Minimize endpoint differences in units of paper extent, and closure errors
 * in frame coordinates. A stationary least-squares compromise is never an
 * assembled result. Flat setups can be singular so try an interior angle seed. */
export function minimizeSeamResidual(initial:number[],ranges:Point[],residual:(angles:number[])=>number[],
  acceptable:(residual:number[])=>boolean){
  const clamp=(value:number,i:number)=>Math.min(ranges[i][1],Math.max(ranges[i][0],value));
  const solved=(r:number[])=>r.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e-11);
  const seeds=[initial];
  for(const sign of [1,-1]){
    seeds.push(initial.map((v,i)=>clamp(v+(ranges[i][1]<=0?-1:ranges[i][0]>=0?1:sign)*25,i)));
    // Seeding a single hinge breaks the exact flat mirror symmetry even for
    // two signed-neutral hinges whose physical rotations have opposite signs.
    if(initial.length>1)seeds.push(initial.map((v,i)=>i===0?clamp(v+(ranges[i][1]<=0?-1:sign)*25,i):v));
  }
  const attempted=new Set<string>();
  for(const seed of seeds){
    if(attempted.has(seed.join(',')))continue;
    attempted.add(seed.join(','));
    let best:{angles:number[];cost:number}|undefined;
    let x=seed,r=residual(x),cost=scalar(r,r),damping=1e-8;
    while(Number.isFinite(cost)){
      if(solved(r))return x;
      // A fixed material loop may already satisfy geometric closure while its
      // roundoff exceeds the optimizer's refinement target. Keep only a pose
      // that independently meets every applicable loop and endpoint check.
      if((!best||cost<best.cost)&&acceptable(r))best={angles:x,cost};
      const columns=x.map((v,i)=>{
        let h=clamp(v+0.0001,i)-v;if(h===0)h=clamp(v-0.0001,i)-v;
        if(!h)return r.map(()=>0);
        const y=[...x];y[i]+=h;
        return residual(y).map((value,k)=>(value-r[k])/h);
      });
      const movable=x.flatMap((v,i)=>{
        const gradient=scalar(columns[i],r);
        return v<=ranges[i][0]&&gradient>=0||v>=ranges[i][1]&&gradient<=0?[]:[i];
      });
      if(!movable.length)break;
      const delta=correction(movable.map(i=>columns[i]),r,damping);
      if(!delta)break;
      const next=[...x];movable.forEach((i,k)=>{next[i]=clamp(x[i]+delta[k],i);});
      const nr=residual(next),nextCost=scalar(nr,nr);
      if(solved(nr))return next;
      if(nextCost<cost){
        if(cost-nextCost<=Number.EPSILON*Math.max(cost,1e-25)*8){
          if((!best||nextCost<best.cost)&&acceptable(nr))best={angles:next,cost:nextCost};
          break;
        }
        x=next;r=nr;cost=nextCost;damping=Math.max(1e-14,damping/3);
      }else{
        damping*=10;
        if(damping>1e7)break;
      }
    }
    if(best)return best.angles;
  }
  return null;
}
