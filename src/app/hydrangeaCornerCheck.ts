import {distance} from '../core/geometry';
import {pointBounds} from '../core/pointBounds';
import type {Doc,FlatFoldResult,FoldGraph,Point} from '../core/types';
import {gardenFrame,projectGarden,type GardenCheck} from './hydrangeaGardenCheck';

const side=300,unit=side/48;
const corners:Point[]=[[0,0],[side,0],[0,side],[side,side]];

/** Four 26-cell crops. Their centres fold to ±5 cells from the material
 * midpoint. Each original corner can reach 12 or 14 cells along both axes,
 * so the midpoint need not coincide with the centre of the bounding box. */
export function checkCorners(result:FlatFoldResult,cp:Doc,centers:Point[][],extraSource?:FoldGraph):GardenCheck {
  try{
    if(cp.paper.width!==side||cp.paper.height!==side)throw Error('四角花需要 300 × 300 的母纸。');
    if(centers.length!==2||centers[0]?.length!==2||centers[1]?.length!==2)
      throw Error('四角花需要按两行两列提供四个单元中心。');
    const marks:Point[]=[...centers[0],...centers[1],[side/2,side/2],...corners];
    const projected=projectGarden(result,cp,[marks],extraSource);
    const [a,b,c,d,mid,...tips]=projected.actual[0];
    const actual=[[a,b],[c,d]],{axis,eps}=projected;
    const local=gardenFrame(actual,axis,eps,mid);
    const bounds=pointBounds(result.geometry.vertices.map(local));
    const width=bounds.maxX-bounds.minX,height=bounds.maxY-bounds.minY;
    const ends=tips.map(local),outline=pointBounds(ends);
    let positionError=0,cornerError=0;
    for(const [i,tip] of ends.entries()){
      const x=i%2?1:-1,y=i<2?-1:1;
      const diagonal=(n:number):Point=>[x*n*unit,y*n*unit];
      // Distinct material points may fold onto the same location. Check both
      // the crop identity and its image, independently of the four tips.
      positionError=Math.max(positionError,distance(marks[i],[side/2+11*x*unit,side/2+11*y*unit]),
        distance(local(actual[Math.floor(i/2)][i%2]),diagonal(5)));
      cornerError=Math.max(cornerError,Math.min(distance(tip,diagonal(12)),distance(tip,diagonal(14))));
    }
    const maxError=Math.max(positionError,cornerError,outline.minX-bounds.minX,bounds.maxX-outline.maxX,
      outline.minY-bounds.minY,bounds.maxY-outline.maxY);
    if(!Number.isFinite(maxError))throw Error('无法确认四角花的计算精度。');
    const message=positionError>eps?'单元中心未对应四个目标花位。':cornerError>eps?'外角与母纸中心的相对位置不符。':
      maxError>eps?'折后纸面超出了四个外角的范围。':'四个花位、母纸中心和折后外框均已核对。';
    return {ok:maxError<=eps,message,actual,width,height,maxError};
  }catch(error){
    return {ok:false,message:error instanceof Error?error.message:String(error),actual:[],width:0,height:0,maxError:Infinity};
  }
}
