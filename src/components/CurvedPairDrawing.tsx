import {projectSavedMatchedPoint,type MatchedPairSample,type MatchedPoint2} from '../app/curvedMatchedPair';

const path=(points:MatchedPoint2[])=>points.map(([x,y],i)=>
  `${i?'L':'M'}${x.toPrecision(9)} ${(-y).toPrecision(9)}`).join(' ');
const bandPath=(outer:MatchedPoint2[],inner:MatchedPoint2[])=>
  `${path(outer)} ${inner.slice().reverse().map(([x,y])=>
    `L${x.toPrecision(9)} ${(-y).toPrecision(9)}`).join(' ')} Z`;

export function PairDrawing({grid,space,azimuth,active,baseline}:{grid:MatchedPairSample[][];
  space:boolean;azimuth:number;active:number;baseline?:MatchedPairSample[]}){
  const project=(sample:MatchedPairSample):MatchedPoint2=>space?
    projectSavedMatchedPoint(sample.space,azimuth):sample.flat;
  const negative=grid.map(row=>project(row[0]));
  const positive=grid.map(row=>project(row[row.length-1]));
  const center=baseline?baseline.map(project):grid.map(row=>project(row[(row.length-1)/2]));
  const all=[...negative,...positive,...center];
  const xs=all.map(p=>p[0]),ys=all.map(p=>-p[1]);
  const x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
  const span=Math.max(x1-x0,y1-y0,.01),pad=span*.14;
  const at=Math.min(active,grid.length-1);
  return <svg data-testid={space?'curved-matched-3d':'curved-matched-2d'} role="img"
    aria-label={space?'匹配曲线三维直纹面正交投影':'匹配曲线二维直纹带'}
    viewBox={`${x0-pad} ${y0-pad} ${Math.max(x1-x0,.01)+2*pad} ${Math.max(y1-y0,.01)+2*pad}`}
    preserveAspectRatio="xMidYMid meet">
    <path className="cmp-band" d={bandPath(negative,positive)}/>
    {grid.filter((_,i)=>i%2===0).map((row,i)=>{
      const a=project(row[0]),b=project(row[row.length-1]);
      return <line key={i} className="cmp-ruling" vectorEffect="non-scaling-stroke"
        x1={a[0]} y1={-a[1]} x2={b[0]} y2={-b[1]}/>;
    })}
    <path className="cmp-edge negative" d={path(negative)}/>
    <path className="cmp-edge positive" d={path(positive)}/>
    <path className="cmp-base" d={path(center)}/>
    <line className="cmp-active" vectorEffect="non-scaling-stroke"
      x1={negative[at][0]} y1={-negative[at][1]}
      x2={positive[at][0]} y2={-positive[at][1]}/>
    <circle className="cmp-marker" vectorEffect="non-scaling-stroke" cx={center[at][0]} cy={-center[at][1]} r={span*.016}/>
  </svg>;
}
