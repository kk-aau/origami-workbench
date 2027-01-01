import earcut from 'earcut';
import {edgeKey,type CoMesh,type CoSelection,type CoTree,type CoVec3} from './protocol';
import {selectedStick} from './recipe';

/** An explicit face must still belong to the branch. Never redirect an
 * invalidated face or a reserved patch to another valid region of that stick. */
export function formBendTarget(mesh:CoMesh,tree:CoTree,selection:CoSelection){
  const key=selectedStick(tree,selection,mesh);
  if(!key)return;
  const {face,region}=selection;
  const id=face==null?region:mesh.faceRegions[face];
  if(face!=null&&(!mesh.faces[face]||id==null||region!=null&&region!==id))return;
  if(mesh.faceRegions.some(i=>i!=null&&(id==null||i===id)&&
    mesh.regions[i]?.kind!=='reserved'&&mesh.regions[i]?.sticks.includes(key)))return key;
}

export interface FormBend {angle:number;at:number}

/** Face, crease and region indices are local to one solve. Only branch IDs
 * that still exist on the tree can cross into a newly solved preview. */
export function formPreviewRegions(mesh:CoMesh,preview:CoMesh,tree:CoTree,selection:CoSelection){
  const {face,region,node,stick}=selection;
  const keys=new Set<string>();
  const target=formBendTarget(mesh,tree,selection);
  if(target)keys.add(target);
  else if(stick==null){
    const id=face==null?region:mesh.faceRegions[face];
    const area=id==null?undefined:mesh.regions[id];
    for(const edge of tree.edges){
      const key=edgeKey(edge);
      if(area&&area.kind!=='reserved'&&area.sticks.includes(key))keys.add(key);
      else if(node!=null&&(edge.n1===node||edge.n2===node))keys.add(key);
    }
  }
  const indices=new Set<number>();
  preview.regions.forEach((region,id)=>{
    if(region.kind!=='reserved'&&region.sticks.some(key=>keys.has(key)))indices.add(id);
  });
  return indices;
}

/** A parameter pad, independent of projected lengths, face normals and zoom.
 * One CSS px horizontally adds 1°, two px upwards add one percentage point. */
export function adjustFormBend(start:FormBend,dx:number,dy:number):FormBend {
  const round=(n:number)=>Math.sign(n)*Math.round(Math.abs(n));
  return {
    angle:Math.max(-179,Math.min(179,start.angle+round(dx))),
    at:Math.max(0,Math.min(99,Math.round(start.at*100)-round(dy/2)))/100,
  };
}

export interface FormCamera {yaw:number; pitch:number; zoom:number; x:number; y:number}
export const initialFormCamera:FormCamera={yaw:38,pitch:18,zoom:1,x:0,y:0};
export function zoomForm(camera:FormCamera,factor:number,x=0,y=0):FormCamera {
  const zoom=Math.max(.1,Math.min(32,camera.zoom*factor)),ratio=zoom/camera.zoom;
  return {...camera,zoom,x:x+(camera.x-x)*ratio,y:y+(camera.y-y)*ratio};
}

/** +Y up in the spatial frame, down on screen. Larger depth is closer. */
export function formRotation({yaw,pitch}:FormCamera){
  const a=yaw*Math.PI/180,b=pitch*Math.PI/180;
  const ca=Math.cos(a),sa=Math.sin(a),cb=Math.cos(b),sb=Math.sin(b);
  return ([x,y,z]:CoVec3):CoVec3=>{
    const d=sa*x+ca*z;
    return [ca*x-sa*z,sb*d-cb*y,cb*d+sb*y];
  };
}

interface Triangle {a:number;b:number;c:number;face:number}
/** Triangulate only the material, never its folded silhouette. The material
 * front has negative signed area in the unit square with screen coordinates. */
export function formTriangles(mesh:CoMesh){
  const triangles:Triangle[]=[];
  mesh.faces.forEach((face,index)=>{
    const ids=face.length===3?[0,1,2]:earcut(face.flatMap(v=>mesh.xy[v]));
    for(let i=0;i<ids.length;i+=3){
      const a=face[ids[i]],b=face[ids[i+1]],c=face[ids[i+2]];
      const p=mesh.xy[a],q=mesh.xy[b],r=mesh.xy[c];
      const cross=(q[0]-p[0])*(r[1]-p[1])-(r[0]-p[0])*(q[1]-p[1]);
      triangles.push(cross>0?{a,b:c,c:b,face:index}:{a,b,c,face:index});
    }
  });
  return triangles;
}

interface Facet {face:number; front:boolean; light:number}
export interface FormFrame {
  width:number; height:number; points:CoVec3[];
  owner:Int32Array; depth:Float64Array; facets:Facet[];
}

/** Only the triangles in the active view influence the camera. */
export function formBounds(points:CoVec3[],triangles:Triangle[]){
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const {a,b,c} of triangles){
    for(const id of [a,b,c]){
      const [x,y]=points[id];
      left=Math.min(left,x); right=Math.max(right,x);
      top=Math.min(top,y); bottom=Math.max(bottom,y);
    }
  }
  return {left,right,top,bottom};
}

export type FormBounds=ReturnType<typeof formBounds>;
const paperFill=.86;

/** Preserve the last fit while the visible paper still has 3% clearance.
 * On overflow, back out only as far as necessary for 5% clearance and
 * translate by the smallest amount that fits. Never chase a shrinking flap,
 * or override a deliberate zoom or pan. Bounds are in rotated world units. */
export function fitFormPreview(previous:FormBounds,visible:FormBounds,camera:FormCamera,width:number,height:number):FormBounds {
  if(camera.zoom!==1||camera.x!==0||camera.y!==0||width<=0||height<=0)return previous;
  const cx=(previous.left+previous.right)/2,cy=(previous.top+previous.bottom)/2;
  const scale=paperFill*Math.min(width/(previous.right-previous.left||1e-12),height/(previous.bottom-previous.top||1e-12));
  if(!Number.isFinite(cx+cy+scale)||scale<=0)return visible;
  if(Math.max(cx-visible.left,visible.right-cx)*scale<=width*.47&&
     Math.max(cy-visible.top,visible.bottom-cy)*scale<=height*.47)return previous;
  const fit=Math.min(scale,.9*width/(visible.right-visible.left||1e-12),.9*height/(visible.bottom-visible.top||1e-12));
  const x=Math.max(visible.right-.45*width/fit,Math.min(cx,visible.left+.45*width/fit));
  const y=Math.max(visible.bottom-.45*height/fit,Math.min(cy,visible.top+.45*height/fit));
  const rx=paperFill*width/(2*fit),ry=paperFill*height/(2*fit);
  return {left:x-rx,right:x+rx,top:y-ry,bottom:y+ry};
}

/** Orthographic z-buffer. Colour and picking share the same sample owner.
 * At exactly equal depth the first triangle wins, purely a display choice.
 * No layer order or extra crease is inferred from this buffer. */
export function projectForm(mesh:CoMesh,triangles:Triangle[],camera:FormCamera,width:number,height:number,ratio=1,bounds?:ReturnType<typeof formBounds>):FormFrame {
  const points=mesh.xyz.map(formRotation(camera));
  const {left,right,top,bottom}=bounds??formBounds(points,triangles);
  const scale=paperFill*camera.zoom*Math.min(width/(right-left||1e-12),height/(bottom-top||1e-12));
  for(const p of points){
    p[0]=width/2+ratio*camera.x+scale*(p[0]-(left+right)/2);
    p[1]=height/2+ratio*camera.y+scale*(p[1]-(top+bottom)/2);
    p[2]*=scale;
  }
  const depth=new Float64Array(width*height).fill(-Infinity);
  const owner=new Int32Array(width*height).fill(-1),facets:Facet[]=[];
  for(const t of triangles){
    const a=points[t.a],b=points[t.b],c=points[t.c];
    const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2];
    const ex=c[0]-a[0],ey=c[1]-a[1],ez=c[2]-a[2];
    const nx=dy*ez-dz*ey,ny=dz*ex-dx*ez,nz=dx*ey-dy*ex;
    if(nz===0)continue;
    if(Math.max(a[0],b[0],c[0])<0||Math.min(a[0],b[0],c[0])>=width)continue;
    const [p,q,r]=[a,b,c].sort((u,v)=>u[1]-v[1]);
    const y0=Math.max(0,Math.ceil(p[1]-.5)),y1=Math.min(height-1,Math.floor(r[1]-.5));
    if(y0>y1)continue;
    const incidence=(-.43*nx-.63*ny+.64*nz)*Math.sign(nz)/Math.hypot(nx,ny,nz);
    const id=facets.length;
    facets.push({face:t.face,front:nz<0,light:.74+.30*incidence});
    // Walk covered scanline spans. Bounding boxes include large empty strips
    // around long, narrow pleats, particularly when zooming into a dense fold.
    const pr=(r[0]-p[0])/(r[1]-p[1]),pq=(q[0]-p[0])/(q[1]-p[1]||1),qr=(r[0]-q[0])/(r[1]-q[1]||1);
    const zx=-nx/nz,zy=-ny/nz;
    for(let y=y0;y<=y1;y++){
      const row=y+.5,s=p[0]+(row-p[1])*pr;
      const t=row<q[1]||q[1]===r[1]?p[0]+(row-p[1])*pq:q[0]+(row-q[1])*qr;
      const x0=Math.max(0,Math.ceil(Math.min(s,t)-.5-1e-9));
      const x1=Math.min(width-1,Math.floor(Math.max(s,t)-.5+1e-9));
      const z0=a[2]+zy*(row-a[1]);
      for(let x=x0;x<=x1;x++){
        const k=y*width+x,z=z0+zx*(x+.5-a[0]);
        if(z>depth[k]+1e-10){depth[k]=z;owner[k]=id;}
      }
    }
  }
  return {width,height,points,owner,depth,facets};
}

export function pickForm(frame:FormFrame,x:number,y:number){
  if(x<0||x>=frame.width||y<0||y>=frame.height)return;
  return frame.facets[frame.owner[Math.floor(y)*frame.width+Math.floor(x)]]?.face;
}

/** Selection recolours the current depth samples without rebuilding the mesh.
 * Only true depth breaks get ink, so earcut diagonals never outline the paper. */
export function shadeForm(frame:FormFrame,data:Uint8ClampedArray,mesh:CoMesh,selection:CoSelection,regions:Set<number>,hover?:number){
  const {facets,depth,owner,width,height}=frame;
  const colors=facets.map(({face,front,light})=>{
    const region=mesh.faceRegions[face];
    const base=face===selection.face?[255,180,81]:face===hover?[129,213,194]:
      region!=null&&regions.has(region)?[61,182,149]:front?[203,231,224]:[250,235,211];
    return base.map((v,i)=>light*v+(1-light)*[12,39,57][i]);
  });
  // Screen-space contact shading, falling away from depth breaks under the
  // upper-left key light. Neither depth nor the picked surface is modified.
  const above=new Float32Array(width);
  let left=0;
  for(let k=0;k<owner.length;k++){
    const x=k%width;
    if(owner[k]<0){above[x]=0;left=0;continue;}
    const color=colors[owner[k]],z=depth[k];
    const rim=k<width||k>=width*(height-1)||x===0||x===width-1||
      z-depth[k-1]>4||z-depth[k+1]>4||z-depth[k-width]>4||z-depth[k+width]>4;
    left=x===0?0:depth[k-1]-z>4&&owner[k-1]!==owner[k]?1:left*.73+above[x]*.17;
    above[x]=depth[k-width]-z>4&&owner[k-width]!==owner[k]?1:above[x]*.60+left*.32;
    const f=(rim?.64:1)*(1-left*.10-above[x]*.16);
    data[4*k]=color[0]*f;
    data[4*k+1]=color[1]*f;
    data[4*k+2]=color[2]*f;
    data[4*k+3]=255;
  }
  if(selection.edge!==undefined&&mesh.edges[selection.edge]){
    const [v,w]=mesh.edges[selection.edge],a=frame.points[v],b=frame.points[w];
    const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy;
    for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1])-2));y<=Math.min(height-1,Math.max(a[1],b[1])+2);y++){
      for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0])-2));x<=Math.min(width-1,Math.max(a[0],b[0])+2);x++){
        const u=x+.5-a[0],v=y+.5-a[1],t=Math.min(1,Math.max(0,(u*dx+v*dy)/(l||1)));
        if((u-t*dx)**2+(v-t*dy)**2>4)continue;
        const k=y*width+x;
        if(a[2]+t*(b[2]-a[2])>=depth[k]-1e-10)data.set([235,102,41,255],4*k);
      }
    }
  }
}
