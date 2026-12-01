import {registerDiagramPositions} from '../app/diagramAnimationRegistration';
import type {PreparedOrigamiModel} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/types';
import {simulationNormalization} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/model';
import type {Mat3} from '../../vendor/simulator/oristudio/packages/origami-simulator/src/webgl/camera';
import {resizeSimulationSurfaceGap,type SimulationSurfaceMesh} from './simSurfaceLayers';
type Point3=[number,number,number];

/** Sample each simulation vertex in its own material face. This works across
 * mesh refinement and cut banks, including unrelated faces at the same CP xy. */
export function spatialEndpointMesh(source:unknown,vertices:[number,number,number][],prepared:PreparedOrigamiModel):Float64Array|null{
  const graph=source as {vertices_coords:number[][];faces_vertices:number[][]}|null;
  if(!graph?.vertices_coords||graph.vertices_coords.length!==vertices.length||!graph.faces_vertices||!prepared.triangleSourceFaces)return null;
  const cp=graph.vertices_coords,scale=simulationNormalization(prepared.originalPositions).scale;
  const frames=graph.faces_vertices.map(face=>{
    const a=face[0],p=cp[a];
    let b=a,c=a,longest=0,area=0;
    for(const v of face){const d=Math.hypot(cp[v][0]-p[0],cp[v][1]-p[1]);if(d>longest){longest=d;b=v;}}
    const ux=cp[b][0]-p[0],uy=cp[b][1]-p[1];
    for(const v of face){const d=ux*(cp[v][1]-p[1])-uy*(cp[v][0]-p[0]);if(Math.abs(d)>Math.abs(area)){area=d;c=v;}}
    return {a,b,c,ux,uy,vx:cp[c][0]-p[0],vy:cp[c][1]-p[1],area};
  });
  const target=new Float64Array(prepared.vertexCount*3).fill(NaN);
  for(let i=0;i<prepared.indices.length;i++){
    const v=prepared.indices[i],basis=frames[prepared.triangleSourceFaces[Math.floor(i/3)]];
    if(!basis?.area)return null;
    const {a,b,c,ux,uy,vx,vy,area}=basis,p=prepared.fold.vertices_coords[v],dx=p[0]-cp[a][0],dy=-p[2]-cp[a][1];
    const u=(dx*vy-dy*vx)/area,w=(ux*dy-uy*dx)/area;
    for(const [axis,sourceAxis,sign] of [[0,0,1],[1,2,1],[2,1,-1]]){
      const start=vertices[a][sourceAxis];
      const coordinate=sign*(start+u*(vertices[b][sourceAxis]-start)+w*(vertices[c][sourceAxis]-start))/scale;
      const old=target[3*v+axis];
      if(Number.isFinite(old)&&Math.abs(old-coordinate)>1e-6)return null;
      target[3*v+axis]=coordinate;
    }
  }
  return target.every(Number.isFinite)?target:null;
}

/** The contact arrangement belongs to the ideal material geometry. Solve it
 * once, then verify and place it on each displayed solver pose in linear time. */
export class SpatialEndpointDisplay {
  private readonly local:Float32Array;
  private readonly anchors:number[];
  private readonly anchorPoints:number[];
  private layout:SimulationSurfaceMesh|null|undefined;
  private sized:SimulationSurfaceMesh|null=null;
  private gap=-1;
  private rotation:Mat3|null=null;
  private origin:Point3=[0,0,0];
  constructor(target:Float64Array,private readonly build:(positions:Float32Array)=>SimulationSurfaceMesh|null){
    this.local=Float32Array.from(target,(x,k)=>x-target[k%3]);
    let far=0,wide=0,distance=0,area=0;
    for(let i=0;i<this.local.length;i+=3){
      const d=Math.hypot(this.local[i],this.local[i+1],this.local[i+2]);
      if(d>distance){far=i;distance=d;}
    }
    const ux=this.local[far],uy=this.local[far+1],uz=this.local[far+2];
    for(let i=0;i<this.local.length;i+=3){
      const x=this.local[i],y=this.local[i+1],z=this.local[i+2];
      const a=Math.hypot(uy*z-uz*y,uz*x-ux*z,ux*y-uy*x);
      if(a>area){wide=i;area=a;}
    }
    this.anchors=[0,far,wide];
    this.anchorPoints=this.anchors.flatMap(i=>[this.local[i],this.local[i+1],this.local[i+2]]);
  }

  verify(positions:Float32Array,tolerance:number):SimulationSurfaceMesh|null{
    this.rotation=null;
    if(positions.length!==this.local.length)return null;
    const wanted=this.anchors.map(i=>[positions[i],positions[i+1],positions[i+2]] as Point3);
    let matrix:Mat3|undefined;
    try{registerDiagramPositions(this.anchorPoints,wanted,[0,1,2],'空间终态与模拟姿态不一致。',value=>{matrix=value;},tolerance);}
    catch{return null;}
    if(!matrix)return null;
    const m=matrix,origin=wanted[0],limit=tolerance*tolerance;
    for(let i=0;i<this.local.length;i+=3){
      const x=this.local[i],y=this.local[i+1],z=this.local[i+2];
      const dx=origin[0]+m[0]*x+m[1]*y+m[2]*z-positions[i];
      const dy=origin[1]+m[3]*x+m[4]*y+m[5]*z-positions[i+1];
      const dz=origin[2]+m[6]*x+m[7]*y+m[8]*z-positions[i+2];
      if(!(dx*dx+dy*dy+dz*dz<=limit))return null;
    }
    this.rotation=m;this.origin=origin;
    if(this.layout===undefined)this.layout=this.build(this.local);
    return this.layout;
  }

  normal([x,y,z]:Point3):Point3{
    const m=this.rotation!;
    return [m[0]*x+m[1]*y+m[2]*z,m[3]*x+m[4]*y+m[5]*z,m[6]*x+m[7]*y+m[8]*z];
  }

  place(gap:number,measured:Float32Array):SimulationSurfaceMesh|null{
    if(!this.rotation||!this.layout)return null;
    if(this.gap!==gap){this.sized=resizeSimulationSurfaceGap(this.layout,gap)??this.layout;this.gap=gap;}
    const {positions,contactVertices,sourceVertices,layerNormals,indices,sourceTriangles,fold,edgesVertices,edgesAssignment,layerCount,layerGap,hingeLayerSpans}=this.sized!;
    const placed=new Float32Array(positions.length),m=this.rotation,o=this.origin;
    for(let v=0;v<sourceVertices.length;v++){
      const i=v*3;
      if(!contactVertices?.[v]){
        const source=sourceVertices[v]*3;
        placed[i]=measured[source];placed[i+1]=measured[source+1];placed[i+2]=measured[source+2];continue;
      }
      const x=positions[i],y=positions[i+1],z=positions[i+2];
      placed[i]=o[0]+m[0]*x+m[1]*y+m[2]*z;
      placed[i+1]=o[1]+m[3]*x+m[4]*y+m[5]*z;
      placed[i+2]=o[2]+m[6]*x+m[7]*y+m[8]*z;
    }
    return {positions:placed,indices,sourceTriangles,fold,edgesVertices,edgesAssignment,sourceVertices,layerCount,layerGap,hingeLayerSpans,layerNormals:layerNormals.map(n=>this.normal(n))};
  }
}
