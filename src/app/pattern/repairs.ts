import type {Mesh,PatternDocument,XY} from './model';
import {changeMethod} from './methods';
import {seamOrder,sourceDiagnostic} from './seams';

export interface PatternOption {
  label:string;
  detail:string;
  candidate:PatternDocument;
  seamOnly?:boolean;
}

/** Backend face numbers refer to the submitted faces, not reindexed FOLD
 * faces. Only per-tile meshes retain the complete expanded face list. */
export function problemFaces(doc:PatternDocument,mesh:Mesh|undefined,message:string):string[]{
  if(doc.fold.method!=='tile'||!mesh)return [];
  const match=sourceDiagnostic(message,mesh,doc.fold).match(/源面 ([1-9]\d*(?:、[1-9]\d*)*)(?=（|：)/u);
  if(!match)return [];
  const ids=match[1].split('、').map(n=>mesh.faceIds[Number(n)-1]);
  return ids.every(Boolean)?[...new Set(ids)]:[];
}

// Preserve imported labels. Only shorten generated UUIDs that belong to the
// current document. Never guess an index from the text of an arbitrary ID.
export function describeIssue(doc:PatternDocument,message:string,mesh?:Mesh){
  if(!/[\da-f]{8}-[\da-f]{4}-/i.test(message))return message;
  const names=new Map<string,string>();
  const group=(prefix:string,items:readonly {id:string}[])=>items.forEach((v,i)=>names.set(v.id,prefix+(i+1)));
  group('P',doc.points);group('E',doc.edges);group('F',doc.faces);group('圆 ',doc.circles);group('C',doc.constraints);
  mesh?.faceIds.forEach((id,i)=>{if(!names.has(id))names.set(id,'实例 '+(i+1));});
  return message.replace(/[a-z]+-[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}(?:@(?:grid:\d+:\d+|(?:radial|spiral):\d+))?/gi,
    id=>names.get(id)??id);
}

/** Complete each surrounding parallelogram independently. A candidate exists
 * only if the four incident faces determine the same free interior vertex.
 * This is just a proposal. It must pass the ordinary generator and layer
 * checks before it may be applied. */
export function alignSharedVertex(doc:PatternDocument,coords:Record<string,XY>,focus?:string):PatternOption|undefined{
  if(doc.source!=='sketch'||doc.fold.method!=='tile'||doc.array.kind!=='single')return;
  const adjacent=new Map<string,string[][]>();
  for(const face of doc.faces)for(const id of face.points){
    const list=adjacent.get(id)??[];
    list.push(face.points);adjacent.set(id,list);
  }
  const constrained=new Set(doc.constraints.flatMap(c=>c.points));
  let option:PatternOption|undefined;
  for(const [index,p] of doc.points.entries()){
    if(focus&&p.id!==focus||p.locked||constrained.has(p.id)||typeof p.x!=='number'||typeof p.y!=='number')continue;
    const faces=adjacent.get(p.id);
    if(faces?.length!==4||!faces.every(f=>f.length===4&&f.every(id=>coords[id])))continue;
    const neighbours=new Map<string,number>();
    const proposed=faces.map((f):XY=>{
      const i=f.indexOf(p.id),a=f[(i+1)%4],b=f[(i+3)%4],c=f[(i+2)%4];
      for(const id of [a,b])neighbours.set(id,(neighbours.get(id)??0)+1);
      return [coords[a][0]+coords[b][0]-coords[c][0],coords[a][1]+coords[b][1]-coords[c][1]];
    });
    if(neighbours.size!==4||[...neighbours.values()].some(count=>count!==2))continue;
    const [x,y]=proposed[0];
    const scale=Math.max(...[...neighbours.keys()].map(id=>Math.hypot(x-coords[id][0],y-coords[id][1])));
    if(!(scale>0&&Number.isFinite(scale))||proposed.some(q=>Math.hypot(q[0]-x,q[1]-y)>1e-9*scale)||
      Math.hypot(x-p.x,y-p.y)<1e-9*scale)continue;
    // Do not pick an arbitrary one of several independently displaced points.
    if(option)return;
    const points=doc.points.map(v=>p===v?{...v,x,y}:v);
    option={label:'对齐共点 P'+(index+1),detail:'将 P'+(index+1)+' 移至 ('+Number(x.toPrecision(8))+', '+Number(y.toPrecision(8))+')，使相邻四个面成为平行四边形。',candidate:{...doc,points}};
  }
  return option;
}

/** Only offer changes compatible with the current type of design. Results
 * are computed normally, with no implicit crop or edits to locked geometry. */
export function repairOptions(doc:PatternDocument,coords:Record<string,XY>,mesh:Mesh|undefined,selection:string[]):PatternOption[]{
  const options:PatternOption[]=[],{fold}=doc;
  if(fold.paper){
    const {paper,...original}=fold;
    options.push({label:'原边界',detail:paper.fit==='inscribed'?'保留外围图样。':'取消外延，保留图案原边界。',candidate:{...doc,fold:original}});
  }
  if(!mesh?.faces.length)return options;
  if(fold.method==='tile'){
    const focus=selection.length===1&&coords[selection[0]]?selection[0]:undefined;
    const align=alignSharedVertex(doc,coords,focus)??(focus?alignSharedVertex(doc,coords):undefined);
    if(align)options.push(align);
    if(mesh.faces.length<=36&&mesh.faces.length>=2){
      const seen=new Set([seamOrder(mesh,fold.seamOrder).join(',')]);
      for(const mode of ['rows','columns'] as const){
        const key=seamOrder(mesh,mode).join(',');
        if(seen.has(key))continue;
        seen.add(key);
        options.push({label:mode==='rows'?'按行分配接缝':'按列分配接缝',seamOnly:true,
          detail:'保持原面、各面参数和指定山谷，仅改变自动接缝的处理顺序。需重新验证整片层序。',
          candidate:{...doc,fold:{...fold,seamOrder:mode}}});
      }
    }
    options.push({label:'统一扭转',detail:'保留点和面，改用全局扭转角与缩放。逐块设置仍保存在源稿中。',candidate:changeMethod(doc,'uniform')});
  }else if(fold.method==='uniform'&&mesh.faces.length<=36){
    options.push({label:'逐块扭转',detail:'保留点和面，逐面生成扭转折痕并检查接缝。',candidate:changeMethod(doc,'tile')});
  }
  return options;
}
