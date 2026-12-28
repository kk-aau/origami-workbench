/** 点约束雅可比的非零项，列缩放与稠密求解保持一致。 */
export type SparseRow=Map<number,number>;

function accumulate(row:SparseRow,j:number,value:number){
 const sum=(row.get(j)??0)+value;
 if(!Number.isFinite(sum))throw Error('约束消元数值溢出，无法复核');
 if(sum===0)row.delete(j);
 else row.set(j,sum);
}

function degrees(rows:SparseRow[],n:number){
 const counts=new Uint32Array(n);
 for(const row of rows)for(const j of row.keys())counts[j]++;
 return counts;
}

// 原地逐行消元。每个主元都归一到 1，优先选绝对值大的系数，相同时
// 尽量后消去共享中心。只有实际消去的主元才能引入新列，不混合独立分量。
export function sparseRank(rows:SparseRow[],n:number){
 const counts=degrees(rows,n);
 type Pivot={order:number}&({row:SparseRow}|{cols:Uint32Array;values:Float64Array});
 const pivots=new Map<number,Pivot>();
 for(const row of rows){
  let scale=0;
  for(const v of row.values())scale=Math.max(scale,Math.abs(v));
  if(!scale)continue;
  for(const [j,v] of row)row.set(j,v/scale);
  while(row.size){
   let column=-1,order=Infinity,best=0;
   for(const [j,v] of row){
    const pivot=pivots.get(j);
    if(pivot){
     if(pivot.order<order){order=pivot.order;column=j;}
    }else if(order===Infinity&&(Math.abs(v)>best||Math.abs(v)===best&&counts[j]<counts[column])){
     column=j;best=Math.abs(v);
    }
   }
   const pivot=pivots.get(column),factor=row.get(column)!;
   row.delete(column);
   if(pivot){
    if('row' in pivot){
     for(const [j,v] of pivot.row)accumulate(row,j,-factor*v);
    }else{
     for(let k=0;k<pivot.cols.length;k++)accumulate(row,pivot.cols[k],-factor*pivot.values[k]);
    }
   }else{
    if(best<1e-7)break;
    // 主元行不再修改。填充较多时转为连续存储，避免保留大量哈希表。
    if(row.size>64){
     const cols=Uint32Array.from(row.keys()),values=Float64Array.from(row.values(),v=>v/factor);
     pivots.set(column,{order:pivots.size,cols,values});
     row.clear();
    }else{
     for(const [j,v] of row)row.set(j,v/factor);
     pivots.set(column,{order:pivots.size,row});
    }
    break;
   }
  }
 }
 return pivots.size;
}

const dot=(a:Float64Array,b:Float64Array)=>{
 let sum=0;
 for(let i=0;i<a.length;i++)sum+=a[i]*b[i];
 return sum;
};

// 当消元引入大量非零项时，直接计算 Jᵀ(Jv)+λv，使用对角预条件。
// 额外工作区与列数成正比。
function conjugateGradient(rows:SparseRow[],errors:number[],n:number,damping:number){
 const x=new Float64Array(n),r=new Float64Array(n),diag=new Float64Array(n).fill(damping);
 rows.forEach((row,i)=>{
  for(const [j,v] of row){r[j]-=v*errors[i];diag[j]+=v*v;}
 });
 const z=r.map((v,j)=>v/diag[j]),direction=z.slice(),product=new Float64Array(n);
 let rz=dot(r,z);
 const target=rz*1e-24;
 // Krylov 子空间维数至多为 n。这里仅求试探步，外层按原非线性方程
 // 检查下降量与最终残差，即使线性步不精确也不会被当作已确认的解。
 for(let k=0;k<n&&rz>target;k++){
  for(let j=0;j<n;j++)product[j]=damping*direction[j];
  for(const row of rows){
   let t=0;
   for(const [j,v] of row)t+=v*direction[j];
   for(const [j,v] of row)product[j]+=v*t;
  }
  const alpha=rz/dot(direction,product);
  if(!Number.isFinite(alpha))break;
  for(let j=0;j<n;j++){
   x[j]+=alpha*direction[j];
   r[j]-=alpha*product[j];
   z[j]=r[j]/diag[j];
  }
  const next=dot(r,z);
  for(let j=0;j<n;j++)direction[j]=z[j]+next/rz*direction[j];
  rz=next;
 }
 return x;
}

// 在上三角进行稀疏 LDLᵀ 消元，独立分量间无交叉项，距离链保留带状结构。
export function sparseStep(rows:SparseRow[],errors:number[],n:number,damping:number){
 const counts=degrees(rows,n);
 const order=Array.from({length:n},(_,j)=>j).sort((a,b)=>counts[a]-counts[b]);
 const index=new Uint32Array(n);
 order.forEach((j,i)=>index[j]=i);
 const a:SparseRow[]=Array.from({length:n},()=>new Map());
 const b=new Float64Array(n),diag=new Float64Array(n).fill(damping);
 // 填充量用于选择计算方式，不改变约束集合和收敛标准。
 const fillLimit=Math.min(128*n,16*(n+rows.reduce((s,row)=>s+row.size,0)));
 let fill=0;
 for(const [i,row] of rows.entries()){
  for(const [j,v] of row){
   const c=index[j],upper=a[c];
   b[c]-=v*errors[i];diag[c]+=v*v;
   const size=upper.size;
   for(const [k,w] of row)if(index[k]>c)accumulate(upper,index[k],v*w);
   fill+=upper.size-size;
   if(fill>fillLimit)return conjugateGradient(rows,errors,n,damping);
  }
 }
 for(let i=0;i<n;i++){
  const pivot=diag[i];
  if(!(pivot>0&&Number.isFinite(pivot)))return conjugateGradient(rows,errors,n,damping);
  const row=a[i];
  for(const [j,v] of row){
   const factor=v/pivot,upper=a[j],size=upper.size;
   diag[j]-=factor*v;
   b[j]-=factor*b[i];
   for(const [k,w] of row)if(k>j)accumulate(upper,k,-factor*w);
   fill+=upper.size-size;
   if(fill>fillLimit)return conjugateGradient(rows,errors,n,damping);
  }
 }
 const x=new Float64Array(n);
 for(let i=n-1;i>=0;i--){
  let v=b[i];
  for(const [j,w] of a[i])v-=w*x[order[j]];
  x[order[i]]=v/diag[i];
 }
 return x;
}
