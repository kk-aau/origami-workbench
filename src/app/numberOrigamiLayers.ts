import {solveNumberLayerSat} from '../core/numberLayerSat';
import type {NumberLattice} from './numberOrigamiLattice';

const X=[0,1,1,0],Y=[0,0,1,1];
export interface DigitRegion {
  x:number;y:number;d:number;
  /** Material triangle indices, not new paper faces. */
  stack:number[];
}
export interface DigitMesh {
  side:number;
  regions:DigitRegion[];
  surface:Int32Array;
  face:Int32Array;
  faces:number;
  front:Uint8Array;
  adjacent:Int32Array;
  peak:number;
  over20:number;
  missing:number;
}
export function digitMesh(lattice:NumberLattice):DigitMesh|null{
  const {side:n,vertices,centers}=lattice;
  if(!Number.isInteger(n)||n<15||n>40||vertices.length!==(n+1)**2||centers.length!==n*n)return null;
  const count=4*n*n;
  const adjacent=new Int32Array(3*count),surface=new Int32Array(count),front=new Uint8Array(count);
  const groups=new Map<number,number>(),regions:DigitRegion[]=[];
  let peak=0,over20=0,missing=300;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const cell=y*n+x,[u,v]=centers[cell];
    if(!Number.isInteger(u)||!Number.isInteger(v)||u< -3||u>17||v< -3||v>7)return null;
    const corners:number[]=[];
    for(let d=0;d<4;d++){
      const q=vertices[(y+Y[d])*(n+1)+x+X[d]];
      const a=q[0]-u,b=q[1]-v;
      if(a!==0&&a!==1||b!==0&&b!==1)return null;
      corners.push(b?3-a:a);
    }
    for(let d=0;d<4;d++){
      const s=4*cell+d,p=corners[d],q=corners[(d+1)%4];
      if(p===q||p%2===q%2)return null;
      const up=(p+1)%4===q;
      front[s]=Number(up);
      const direction=up?p:q;
      const key=((v+3)*24+u+3)*4+direction;
      let id=groups.get(key);
      if(id===undefined){
        id=regions.length;groups.set(key,id);regions.push({x:u,y:v,d:direction,stack:[]});
        if(u>=0&&u<15&&v>=0&&v<5)missing--;
      }
      const depth=regions[id].stack.push(s);
      if(depth===21)over20++;
      if(depth>peak)peak=depth;
      surface[s]=id;
      adjacent[3*s]=d===0?(y?s-4*n+2:-1):d===1?(x<n-1?s+6:-1):d===2?(y<n-1?s+4*n-2:-1):(x?s-6:-1);
      // Index the two radial edges in projected (not source) winding order.
      adjacent[3*s+1]=4*cell+(d+(up?3:1))%4;
      adjacent[3*s+2]=4*cell+(d+(up?1:3))%4;
    }
  }
  const face=new Int32Array(count).fill(-1),todo:number[]=[];
  let faces=0;
  for(let t=0;t<count;t++){
    if(face[t]!==-1)continue;
    face[t]=faces;todo.push(t);
    while(todo.length){
      const a=todo.pop()!;
      for(let k=0;k<3;k++){
        const b=adjacent[3*a+k];
        if(b!==-1&&surface[b]!==surface[a]&&face[b]===-1){face[b]=faces;todo.push(b);}
      }
    }
    faces++;
  }
  for(const r of regions)if(new Set(r.stack.map(t=>face[t])).size!==r.stack.length)return null;
  return {side:n,regions,surface,face,faces,front,adjacent,peak,over20,missing};
}

// One Boolean comparison per overlapping pair of *original* paper faces.
// An unbent sheet passing a hinge must be above both flaps or below both.
// Unify these equalities before expanding the contact clauses.
export function orderDigitMesh(m:DigitMesh,rows:readonly string[],conflicts=Infinity):number[][]|'unsat'|'unknown'{
  const {face,faces,regions,surface,front,adjacent}=m;
  if(regions.filter(({x,y})=>rows[y]?.[x]==='#').length!==4*(rows.join('').split('#').length-1))return 'unsat';
  return orderNumberFaces(face,faces,front,regions,rows,visit=>{
    for(const {stack} of regions)for(let k=0;k<3;k++){
      const flaps:number[]=[],through:number[]=[];
      for(const t of stack){
        const u=adjacent[3*t+k];
        if(u<0)continue;
        if(surface[t]!==surface[u])through.push(face[t]);
        else if(u>t)flaps.push(face[t],face[u]);
      }
      if(flaps.length&&!visit(flaps,through))return false;
    }
    return true;
  },conflicts);
}

// Both grid triangles and a general planar overlay reduce to stacks of
// material faces, plus the folds and unbent sheets along each contact.
export type NumberLayerStrategy=(count:number,clauses:number[][],above:(a:number,b:number)=>number)=>ReturnType<typeof solveNumberLayerSat>;
export function orderNumberFaces(face:Int32Array,faces:number,front:Uint8Array,
  regions:readonly Pick<DigitRegion,'x'|'y'|'stack'>[],rows:readonly string[],
  visitContacts:(visit:(flaps:number[],through:number[])=>boolean)=>boolean,
  conflicts=Infinity,strategy?:NumberLayerStrategy):number[][]|'unsat'|'unknown'{
  const lookup=new Int32Array(faces*faces);
  const parents=[0];
  const pair=(a:number,b:number)=>{
    const index=a*faces+b;
    let p=lookup[index];
    if(!p){
      p=parents.length;parents.push(p);
      lookup[index]=p;lookup[b*faces+a]=-p;
    }
    return p;
  };
  const root=(v:number):number=>{
    let a=Math.abs(v),sign=v>0?1:-1;
    while(parents[a]!==a){
      const b=parents[a];
      parents[a]=b>0?parents[b]:-parents[-b];
      sign*=b>0?1:-1;a=Math.abs(b);
    }
    return sign*a;
  };
  const contacts:number[][]=[];
  if(!visitContacts((flaps,through)=>{
    for(let j=0;j<flaps.length;j+=2)for(const f of through){
      const a=root(pair(flaps[j],f)),b=root(pair(flaps[j+1],f));
      if(a===-b)return false;
      if(a!==b)parents[Math.abs(a)]=a>0?b:-b;
    }
    if(flaps.length>=4)contacts.push(flaps);
    return true;
  }))return 'unsat';
  const clauses:number[][]=[],variables:number[]=[];
  let count=0;
  const above=(a:number,b:number)=>{
    const p=root(pair(a,b)),key=Math.abs(p);
    const v=variables[key]??(variables[key]=++count);
    return p>0?v:-v;
  };
  // No three local faces may form a directed cycle. Paired bends sharing
  // an edge must nest or stay disjoint, never alternate ABAB.
  const seen=new Set<number|string>();
  const exclude=(a:number,b:number,c:number)=>{
    if(a===-b||a===-c||b===-c)return;
    if(Math.abs(a)>Math.abs(b))[a,b]=[b,a];
    if(Math.abs(b)>Math.abs(c))[b,c]=[c,b];
    if(Math.abs(a)>Math.abs(b))[a,b]=[b,a];
    if(a<0){a=-a;b=-b;c=-c;}
    const key=Math.abs(c)<32768?(a*65536+b)*65536+c:[a,b,c].join(',');
    if(seen.has(key))return;
    seen.add(key);
    clauses.push([a,b,c],[-a,-b,-c]);
  };
  for(const {stack,x,y} of regions){
    const dark=rows[y]?.[x]==='#';
    for(const t of stack)if(!!front[t]!==dark){
      const lits:number[]=[];
      for(const u of stack)if(!!front[u]===dark)lits.push(above(face[u],face[t]));
      if(!lits.length)return 'unsat';
      clauses.push(lits);
    }
    for(let i=2;i<stack.length;i++){
      const a=face[stack[i]];
      for(let j=1;j<i;j++){
        const b=face[stack[j]],ab=above(a,b);
        for(let k=0;k<j;k++){
          const c=face[stack[k]];
          exclude(ab,above(b,c),above(c,a));
        }
      }
    }
  }
  for(const v of contacts){
    for(let i=2;i<v.length;i+=2)for(let j=0;j<i;j+=2){
      for(let l=0;l<2;l++)for(let r=0;r<2;r++){
        const a=v[i+l],b=v[i+1-l],c=v[j+r],d=v[j+1-r];
        exclude(above(a,c),above(c,b),above(b,d));
      }
    }
  }
  const solution=strategy?strategy(count,clauses,above):solveNumberLayerSat(count,clauses,conflicts);
  if(typeof solution==='string')return solution;
  const higher=(a:number,b:number)=>{
    const k=above(face[a],face[b]);
    return solution[Math.abs(k)]===(k>0?1:-1);
  };
  return regions.map(({stack})=>{
    const sorted=stack.slice().sort((a,b)=>higher(a,b)?-1:1);
    for(let j=1;j<sorted.length;j++)for(let i=0;i<j;i++)if(!higher(sorted[i],sorted[j]))throw Error('纸层比较出现循环。');
    return sorted;
  });
}
