import {improveNumberLayout} from './numberOrigamiImprove';
import type {NumberLattice} from './numberOrigamiLattice';
import {digitMesh,orderDigitMesh,type DigitMesh} from './numberOrigamiLayers';
import type {NumberLayout} from './numberOrigamiSearch';

// A pleat traverses one existing strip forwards, backwards and forwards.
// The row and column each add two copies. Their intersection has nine copies
// rather than five, so add four more there. Score every pair without rebuilding
// the mesh or asking the layer solver to evaluate all n² possibilities.
function rankPleats(mesh:DigitMesh,random:()=>number){
  const n=mesh.side,depth=new Int32Array(300);
  const columns=Array.from({length:n},()=>new Int32Array(300));
  const rows=Array.from({length:n},()=>new Int32Array(300));
  const target=new Int32Array(4*n*n);
  for(const {x,y,d,stack} of mesh.regions){
    const k=4*(15*y+x)+d;
    depth[k]=stack.length;
    for(const t of stack){
      const cell=t>>2;
      target[t]=k;
      columns[cell%n][k]+=2;
      rows[Math.floor(cell/n)][k]+=2;
    }
  }
  const cost=Array.from({length:mesh.peak+16*n+17},(_,i)=>(i/20)**13);
  const pairs:{x:number;y:number;score:number}[]=[];
  for(let x=0;x<n;x++)for(let y=0;y<n;y++){
    const first=4*(y*n+x);
    for(let t=first;t<first+4;t++)depth[target[t]]+=4;
    let score=0;
    for(let k=0;k<300;k++)score+=cost[depth[k]+columns[x][k]+rows[y][k]];
    for(let t=first;t<first+4;t++)depth[target[t]]-=4;
    pairs.push({x,y,score:score*(1+.12*random())});
  }
  return pairs.sort((a,b)=>a.score-b.score);
}

function insertPleats(source:NumberLattice,column:number,row:number):NumberLattice{
  const n=source.side,side=n+2;
  const index=(i:number,strip:number)=>i<=strip+1?i:i-2;
  const vertices=[],centers=[];
  for(let y=0;y<=side;y++)for(let x=0;x<=side;x++){
    const u=index(x,column),v=index(y,row);
    vertices.push(source.vertices[v*(n+1)+u]);
    if(x<side&&y<side){
      const a=Math.min(u,index(x+1,column)),b=Math.min(v,index(y+1,row));
      centers.push(source.centers[b*n+a]);
    }
  }
  return {side,vertices,centers,peak:0};
}

function addPair(rows:readonly string[],source:NumberLattice,mesh:DigitMesh,random:()=>number){
  for(const {x,y} of rankPleats(mesh,random).slice(0,12)){
    const lattice=insertPleats(source,x,y);
    const next=digitMesh(lattice);
    if(!next||next.missing||next.regions.length!==300)continue;
    const orders=orderDigitMesh(next,rows,1500);
    if(typeof orders==='string')continue;
    lattice.peak=next.peak;
    return {lattice,mesh:next,orders};
  }
  return null;
}

/** Only the automatic number generator uses these candidate budgets.
 * Each insertion conserves the footprint. Never return a partial repair. */
export function growNumberLayout(rows:readonly string[],source:NumberLattice,side:number,
  random:()=>number,progress?:(message:string)=>void):NumberLayout|null{
  if(!Number.isInteger(side)||side>32||side<=source.side||(side-source.side)%2!==0||
    rows.length!==5||rows.some(row=>!/^[.#]{15}$/.test(row)))return null;
  const initial=digitMesh(source);
  if(!initial||initial.missing||initial.regions.length!==300)return null;
  for(let attempt=0;attempt<4;attempt++){
    let lattice=source,mesh=initial;
    while(lattice.side<side){
      progress?.(`正在扩展到 ${lattice.side+2} 等分并校验纸层（第 ${attempt+1} 次）`);
      let layout=addPair(rows,lattice,mesh,random);
      if(!layout)break;
      const final=layout.lattice.side===side;
      for(let pass=0;pass<(final?3:1)&&layout.mesh.peak>20;pass++){
        layout=improveNumberLayout(rows,layout,random,6000,true);
      }
      if(layout.mesh.missing||layout.mesh.regions.length!==300)break;
      if(final&&layout.mesh.peak<=20)return layout;
      ({lattice,mesh}=layout);
    }
  }
  return null;
}
