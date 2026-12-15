import type {XY} from './tessellationParameters';

/** Validate editable coordinates before they can replace the working geometry. */
export function tessGeometryError(points:XY[],min:number,max:number,faces:number[][]=[],strict=false):string{
  for(let i=0;i<points.length;i++){
    if(points[i].some(n=>!Number.isFinite(n)||n<min||n>max))return `点 ${i+1} 的坐标必须在 ${min} 至 ${max} 之间。`;
    for(let j=0;j<i;j++)if(Math.hypot(points[i][0]-points[j][0],points[i][1]-points[j][1])<1e-6)return `点 ${j+1} 与点 ${i+1} 重合或过近，请移动后再保存。`;
  }
  for(let i=0;i<faces.length;i++){
    const ps=faces[i].map(index=>points[index]);
    if(ps.some(p=>!p)||ps.length<3)return '形状包含无效的面顶点。';
    // All vertices must lie on the same side of every boundary edge. This also rejects crossed star polygons.
    const crosses=ps.flatMap((a,j)=>{const b=ps[(j+1)%ps.length];return ps.filter((_,k)=>k!==j&&k!==(j+1)%ps.length).map(c=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]));});
    const valid=strict?(crosses.every(x=>x>1e-8)||crosses.every(x=>x< -1e-8)):((crosses.every(x=>x>=-1e-9)||crosses.every(x=>x<=1e-9))&&crosses.some(x=>Math.abs(x)>=1e-9));
    if(!valid)return strict?'轮廓必须为严格凸多边形，请调整凹入、共线或交叉的顶点。':`第 ${i+1} 个面必须为非退化的凸多边形，请调整顶点。`;
  }
  return '';
}
