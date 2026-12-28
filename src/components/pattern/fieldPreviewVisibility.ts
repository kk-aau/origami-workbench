import type {Point} from '../../core/types';
import type {ExactModelSurface} from '../../core/modelSurfaceProtocol';

// SVG in WebView2 stores projected path coordinates as binary32. Each is
// exactly an integer multiple of 2^-149, so we can test zero signed area
// without subtracting nearly equal floating-point sums or a width cutoff.
// This only filters UI readouts and picking, never the certified paper.
function area2(start:number,end:number,point:(i:number)=>Point){
  const integer=(n:number)=>BigInt(Math.fround(n)*2**149);
  let sum=0n;
  const [lastX,lastY]=point(end-1);
  let x=integer(lastX),y=integer(lastY);
  for(let i=start;i<end;i++){
    const [a,b]=point(i),nx=integer(a),ny=integer(b);
    sum+=x*ny-y*nx;
    x=nx;y=ny;
  }
  return sum;
}

export function projectedFillFaces(surface:ExactModelSurface,project:(p:Point)=>Point){
  const {faceIds,faceRingOffsets,ringVertexOffsets,ringVertices,vertexXY}=surface;
  const ids=new Set<number>();
  const point=(i:number)=>{
    const v=ringVertices[i]*2;
    return project([vertexXY[v],vertexXY[v+1]]);
  };
  for(let fill=0;fill<faceIds.length;fill++){
    let area=0n;
    for(let r=faceRingOffsets[fill];r<faceRingOffsets[fill+1];r++){
      area+=area2(ringVertexOffsets[r],ringVertexOffsets[r+1],point);
    }
    if(area!==0n)ids.add(faceIds[fill]);
  }
  return ids;
}

export function projectedPolygonFilled(polygon:Point[],project:(p:Point)=>Point){
  return polygon.length>=3&&area2(0,polygon.length,i=>project(polygon[i]))!==0n;
}
