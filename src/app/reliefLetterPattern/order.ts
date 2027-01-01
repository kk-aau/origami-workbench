import {solveNumberLayerSat} from '../../core/numberLayerSat';
import {letterStacks} from '../reliefLetterDepth';
import {sectionConstraints,type SectionGraph} from './sections';
import {sectionConflict} from './sectionConflict';
import {cross,dot3,sub3,type Vec3} from './geometry';

type Sections=ReturnType<typeof sectionConstraints>;
const tolerance=1e-7;
function invalid(detail:string):never{
  throw Error('折痕不可用。'+detail+' 请尝试调整轮廓或凸起高度。');
}

/** Adjacent sheets may touch and may coincide. The relative interiors of
 * two non-coplanar convex panels must never cross over a line interval. */
function checkInteriors(vertices:Vec3[],{normals,graph}:Sections){
  const panels=graph.faces_vertices.map((face,i)=>{
    const p=face.map(j=>vertices[j]),n=normals[i];
    const lo:Vec3=[...p[0]],hi:Vec3=[...p[0]];
    for(const q of p)for(let j=0;j<3;j++){
      lo[j]=Math.min(lo[j],q[j]);hi[j]=Math.max(hi[j],q[j]);
    }
    return {p,n,d:dot3(n,p[0]),lo,hi};
  }).sort((a,b)=>a.lo[0]-b.lo[0]);
  type Panel=typeof panels[number];
  const cuts=(a:Panel,b:Panel,dir:Vec3)=>{
    let lo=Infinity,hi=-Infinity,positive=false,negative=false;
    const p=a.p;
    for(let j=0;j<p.length;j++){
      const u=p[j],v=p[(j+1)%p.length];
      const x=dot3(u,b.n)-b.d,y=dot3(v,b.n)-b.d;
      if(x>tolerance)positive=true;
      if(x< -tolerance)negative=true;
      if(x*y>0)continue;
      const t=x===y?dot3(dir,u):dot3(dir,u)+x*dot3(dir,sub3(v,u))/(x-y);
      lo=Math.min(lo,t);hi=Math.max(hi,t);
    }
    return positive&&negative?{lo,hi}:undefined;
  };
  for(let i=0;i<panels.length;i++){
    const a=panels[i];
    for(let j=i+1;j<panels.length&&panels[j].lo[0]<a.hi[0]+tolerance;j++){
      const b=panels[j];
      if(a.lo[1]>b.hi[1]+tolerance||b.lo[1]>a.hi[1]+tolerance||
        a.lo[2]>b.hi[2]+tolerance||b.lo[2]>a.hi[2]+tolerance)continue;
      const axis=cross(a.n,b.n),len=Math.hypot(...axis);
      if(len<tolerance)continue;
      const dir:Vec3=[axis[0]/len,axis[1]/len,axis[2]/len];
      const p=cuts(a,b,dir);if(!p)continue;
      const q=cuts(b,a,dir);
      if(q&&Math.max(p.lo,q.lo)+tolerance<Math.min(p.hi,q.hi))
        invalid('折后有两张纸面相互穿过。');
    }
  }
}

/** For every open cell covered by three or more faces, forbid both directed
 * three-cycles. Endpoint-only and boundary-only contacts are not stacks. */
function transitivity(vertices:Vec3[],data:Sections){
  const {normals,pairs,graph}=data,n=normals.length;
  const ids=new Map(pairs.map(([a,b],i)=>[a*n+b,i+1]));
  const seen=new Set<string>(),clauses:number[][]=[];
  letterStacks(vertices,graph.faces_vertices,(faces,normal)=>{
    function above(i:number,j:number){
      const a=Math.min(i,j),b=Math.max(i,j),key=a*n+b;
      let id=ids.get(key);
      if(id===undefined){id=pairs.push([a,b]);ids.set(key,id);}
      return (a===i?1:-1)*(dot3(normals[a],normal)>0?1:-1)*id;
    }
    for(let i=0;i<faces.length-2;i++)for(let j=i+1;j<faces.length-1;j++){
      for(let k=j+1;k<faces.length;k++){
        const a=faces[i],b=faces[j],c=faces[k],key=a+','+b+','+c;
        if(seen.has(key))continue;
        seen.add(key);
        const cycle=[above(a,b),above(b,c),above(c,a)];
        clauses.push(cycle,cycle.map(v=>-v));
      }
    }
  });
  return clauses;
}

/** This is a necessary static check, not a proof about a folding trajectory.
 * It is run on the very same signed graph used by FOLD and the editor. */
export function checkLetterOrder(vertices:Vec3[],graph:SectionGraph){
  const data=sectionConstraints(vertices,graph,tolerance);
  const conflict=sectionConflict(data);
  if(conflict){
    const [x,y]=conflict.point;
    invalid('在底板坐标 ('+x.toFixed(2)+', '+y.toFixed(2)+') 附近，折边要求互相矛盾的纸层顺序。');
  }
  checkInteriors(vertices,data);
  const clauses=data.rules.flatMap(r=>r.clauses);
  const stacks=transitivity(vertices,data);
  const result=solveNumberLayerSat(data.pairs.length,clauses.concat(stacks));
  if(result==='unsat')invalid('折后层序互相矛盾。');
  if(result==='unknown')throw Error('未能确认折后的层序关系。');
  return {pairs:data.pairs.length,stacks:stacks.length/2,sections:data.rules.length};
}
