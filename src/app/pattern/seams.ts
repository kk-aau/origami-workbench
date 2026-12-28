import type {FoldSpec,Mesh} from './model';

/** Map submitted face indices back to the editable mesh. The local solution
 * of each tile must be computed in the original order before this permutation.
 * Only the order in which the merger encounters undecided seams changes. */
export function seamOrder(mesh:Mesh,mode?:FoldSpec['seamOrder']):number[]{
  const indices=mesh.faces.map((_,i)=>i);
  if(!mode||indices.length<2)return indices;
  const xs=mesh.vertices.map(p=>p[0]),ys=mesh.vertices.map(p=>p[1]);
  const x0=Math.min(...xs),y0=Math.min(...ys);
  const span=Math.max(Math.max(...xs)-x0,Math.max(...ys)-y0);
  if(!(span>0&&Number.isFinite(span)))return indices;
  // Quantization is only for sorting equal rows (e.g. 1/6 from a CP import).
  // No coordinates or local edge numbers are rounded or rewritten.
  const centers=mesh.faces.map(face=>{
    let x=0,y=0;
    for(const j of face){
      const p=mesh.vertices[j];x+=(p[0]-x0)/span;y+=(p[1]-y0)/span;
    }
    return [Math.round(1e10*x/face.length),Math.round(1e10*y/face.length)];
  });
  const primary=mode==='rows'?1:0,other=1-primary;
  return indices.sort((a,b)=>centers[a][primary]-centers[b][primary]||centers[a][other]-centers[b][other]||a-b);
}

export function sourceDiagnostic(message:string,mesh:Mesh|undefined,fold:FoldSpec){
  if(!mesh||fold.method!=='tile'||!fold.seamOrder)return message;
  const order=seamOrder(mesh,fold.seamOrder);
  return message.replace(/源面 ([1-9]\d*(?:、[1-9]\d*)*)(?=（|：)/gu,(original,group:string)=>{
    const source=group.split('、').map(n=>order[Number(n)-1]);
    return source.every(Number.isInteger)?'源面 '+source.map(i=>i+1).join('、'):original;
  });
}
