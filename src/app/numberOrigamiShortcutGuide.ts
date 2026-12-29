import type {Point} from '../core/types';
import type {NumberOrigamiModel} from './numberOrigamiPaper';
import type {NumberLayout} from './numberOrigamiSearch';
import {numberStep,type PreparedNumberNet} from './numberObliqueNet';
import type {NumberOverlay} from './numberObliqueOverlay';

/** 成品及原纸分别以左上角为原点。原纸端点依次对应成品端点。 */
export interface NumberShortcutEdge {
  edge:[number,number,number,number];
  folds:['M'|'V',number,number,number,number][];
}
type Folds=NumberShortcutEdge['folds'];

// Derived from the verified stacks during assembly, including on project
// reopen. Never persist these annotations or solve for layers in the view.
export function numberShortcutGuide(model:NumberOrigamiModel):NumberShortcutEdge[]{
  return model.shortcutGuide??[];
}

export function gridShortcutGuide({mesh,orders,lattice}:NumberLayout):NumberShortcutEdge[]{
  const {regions,adjacent,front,surface,side}=mesh;
  if(mesh.missing||regions.length!==300)return [];
  const index=(x:number,y:number,d:number)=>4*(15*y+x)+d;
  const ids:number[]=[];
  for(const [i,{x,y,d}] of regions.entries())ids[index(x,y,d)]=i;
  const result:NumberShortcutEdge[]=[];
  // Each side of a unit edge belongs to exactly one triangular stack.
  // Slot zero crosses that outer edge, including on reflected triangles.
  for(let y=0;y<5;y++)for(let x=0;x<15;x++)for(const horizontal of [false,true]){
    if(!(horizontal?y:x))continue;
    const [i,j]=horizontal?[ids[index(x,y,0)],ids[index(x,y-1,2)]]:[ids[index(x,y,3)],ids[index(x-1,y,1)]];
    if(front[orders[i][0]]===front[orders[j][0]])continue;
    if([i,j].some(k=>orders[k].some(t=>adjacent[3*t]<0)))continue;
    const folds:Folds=[];
    for(const k of [i,j]){
      const t=orders[k][0];
      if(surface[adjacent[3*t]]!==k)continue; // A through layer has no fold here.
      const cell=t>>2,u=cell%side,v=Math.floor(cell/side);
      const corners:Point[]=[[u,v],[u+1,v],[u+1,v+1],[u,v+1]];
      let a=corners[t%4],b=corners[(t+1)%4];
      const p=lattice.vertices[a[1]*(side+1)+a[0]];
      if(p[0]!==x||p[1]!==y)[a,b]=[b,a];
      folds.push([front[t]?'M':'V',...a,...b]);
    }
    if(folds.length)result.push({edge:horizontal?[x,y,x+1,y]:[x,y,x,y+1],folds});
  }
  return result;
}

interface Piece {from:number;to:number;folds:{face:number;fold:Folds[number]}[]}

/** Atomic edges of the verified overlay include the virtual unit grid.
 * Distinct adjacent mask squares identify a grid edge without snapping.
 * Every material ring ending on it must be checked, even if hidden. */
export function obliqueShortcutGuide(net:PreparedNumberNet,{map,regions}:NumberOverlay,orders:number[][]):NumberShortcutEdge[]{
  const {xy,uv,faces,front}=net,unit=numberStep,size=net.doc.paper.width;
  const groups=new Map<number,Piece[]>();
  for(const {a,b,leftCell:l,rightCell:r,ringOwners} of map.edges){
    if(l<0||r<0)continue;
    const left=orders[l][0],right=orders[r][0];
    if(front[left]===front[right])continue;
    const p=regions[l],q=regions[r],x=Math.max(p.x,q.x),y=Math.max(p.y,q.y);
    const horizontal=p.y!==q.y,axis=horizontal?0:1,fixed=1-axis;
    // Row-major, vertical before horizontal at each shared starting point.
    const key=2*(15*y+x)+Number(horizontal);
    const start=map.vertices[a][axis],end=map.vertices[b][axis];
    const from=Math.min(start,end),to=Math.max(start,end);
    const piece:Piece={from,to,folds:[]};
    let blocked=!(to>from);
    for(const owner of ringOwners){
      const face=map.rings[owner].face,ring=faces[face];
      if(!ring)continue; // virtual mask
      const i=ring.findIndex((v,k)=>{
        const s=uv[v],t=uv[ring[(k+1)%ring.length]];
        return s[fixed]===(horizontal?y:x)*unit&&s[fixed]===t[fixed]&&
          Math.min(s[axis],t[axis])<=from&&Math.max(s[axis],t[axis])>=to;
      });
      if(i<0){blocked=true;break;}
      const v=ring[i],w=ring[(i+1)%ring.length],A=xy[v],B=xy[w];
      if([0,1].some(k=>A[k]===B[k]&&(A[k]===0||A[k]===size))){blocked=true;break;}
      if(face!==left&&face!==right)continue;
      function source(t:number):Point{
        const s=(t-uv[v][axis])/(uv[w][axis]-uv[v][axis]);
        return [(A[0]+s*(B[0]-A[0]))/unit,(A[1]+s*(B[1]-A[1]))/unit];
      }
      // The upper incident face determines M/V in the paper's ink-up frame.
      piece.folds.push({face,fold:[front[face]?'M':'V',...source(from),...source(to)]});
    }
    if(blocked)piece.folds=[];
    piece.folds.sort((a,b)=>Number(a.face===right)-Number(b.face===right));
    if(!groups.has(key))groups.set(key,[]);
    groups.get(key)!.push(piece);
  }
  const result:NumberShortcutEdge[]=[];
  edges:for(const [key,pieces] of [...groups].sort(([a],[b])=>a-b)){
    const x=(key>>1)%15,y=Math.floor(key/30),horizontal=key%2===1;
    const start=(horizontal?x:y)*unit;
    let cursor=start;
    const merged:Piece['folds']=[];
    for(const {from,to,folds} of pieces.sort((a,b)=>a.from-b.from)){
      if(from!==cursor||!folds.length)continue edges;
      for(const {face,fold} of folds){
        const prev=merged.find(p=>p.face===face&&p.fold[3]===fold[1]&&p.fold[4]===fold[2]);
        if(prev){prev.fold[3]=fold[3];prev.fold[4]=fold[4];}
        else merged.push({face,fold});
      }
      cursor=to;
    }
    if(cursor===start+unit)result.push({edge:horizontal?[x,y,x+1,y]:[x,y,x,y+1],folds:merged.map(p=>p.fold)});
  }
  return result;
}
