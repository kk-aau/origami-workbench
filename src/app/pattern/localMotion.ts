import type {TessGraph,TessParams,TessResult,XY} from '../tessellation';

function similarity(angle:number,scale:number):XY|undefined{
  if(!(Math.abs(angle)>=.1&&Math.abs(angle)<=80&&scale>=.1&&scale<=.85))return;
  const theta=angle*Math.PI/180,u=scale*Math.cos(theta),v=scale*Math.sin(theta);
  // _frame clamps the direction of 1-z beyond this sector. The unconstrained
  // centre translations then cease to solve _solve's tangential equations.
  if(Math.abs(theta-Math.atan2(-v,1-u))>=Math.PI/3-1e-10)return;
  return [u,v];
}

/** Display only. For centred rectangular and regular cells the centroid-to-edge
 * vectors are normal at each midpoint. The seam gap is (1-z)(cg-cf), so in
 * the solver frame every tangential residual vanishes at the nominal centres.
 * No least-squares correction is needed if the gap also clears its floor. */
export function localMotion(base:TessResult,previous:TessParams,next:TessParams):XY[]|undefined{
  if(previous.family!=='custom'||next.family!=='custom'||next.customOutput!=='field'||
    next.design?.kind!=='local'||next.design.faces.length||next.design.edges.length||
    next.faces.length<2||next.paper||next.pruneBoundary||base.source.design?.kind!=='local'||
    Math.sign(previous.angle)!==Math.sign(next.angle))return;
  const before=similarity(previous.angle,previous.scale),after=similarity(next.angle,next.scale);
  if(!before||!after)return;
  const {angle,scale,...mesh}=next;
  const {angle:oldAngle,scale:oldScale,...oldMesh}=previous;
  if(JSON.stringify(mesh)!==JSON.stringify(oldMesh))return;

  const fold=base.fold as TessGraph,points:XY[]=[];
  const gap=Math.hypot(1-after[0],after[1]);
  for(const [i,face] of next.faces.entries()){
    const n=face.length;
    if(n<4||fold.faces_vertices[i]?.length!==n)return;
    let cx=0,cy=0;
    for(const id of face){
      const p=next.vertices[id];
      if(!p)return;
      cx+=p[0];cy+=p[1];
    }
    cx/=n;cy/=n;
    for(let j=0;j<n;j++){
      const [x,y]=next.vertices[face[j]],[a,b]=next.vertices[face[(j+1)%n]];
      const [r,s]=next.vertices[face[(j+n-1)%n]];
      const dx=x-cx,dy=y-cy,ex=a-x,ey=b-y,len2=ex*ex+ey*ey;
      // Exclude acute corners (possible BLB reassignment) and off-centre
      // cells. Each half of the seam must clear half the solver's .001 floor.
      if(!(len2>0&&Math.abs((dx+ex/2)*ex+(dy+ey/2)*ey)<=1e-13*len2&&
        (r-x)*ex+(s-y)*ey<=1e-13*len2&&Math.abs(dx*ey-dy*ex)*gap>.000501*len2))return;
      const id=points.length,p=fold.vertices_coords[id];
      if(!p||fold.faces_vertices[i][j]!==id||
        !(Math.hypot(cx+before[0]*dx-before[1]*dy-p[0],cy+before[1]*dx+before[0]*dy-p[1])<=1e-10*Math.sqrt(len2)))return;
      points.push([cx+after[0]*dx-after[1]*dy,cy+after[1]*dx+after[0]*dy]);
    }
  }
  return points.length===fold.vertices_coords.length?points:undefined;
}
