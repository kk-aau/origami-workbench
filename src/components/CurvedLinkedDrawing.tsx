import {type LinkedCommonRow} from '../app/curvedLinkedCommonParameter';

const colors=['#d8b275','#8fd2bd','#a8a0d3','#e9a991','#b2d8a0','#88b9dd'];
export function LinkedCommonDrawing({rows,space,azimuth,active}:{rows:LinkedCommonRow[];space:boolean;azimuth:number;active:number}){
  const theta=azimuth*Math.PI/180;
  const project=(p:number[])=>space?[Math.cos(theta)*p[0]-Math.sin(theta)*p[1],
    -.58*(Math.sin(theta)*p[0]+Math.cos(theta)*p[1])-.815*p[2]]:[p[0],-p[1]];
  const curves=rows[0].qValues.map((_,i)=>rows.map(r=>project((space?r.foldedCurves:r.flatCurves)[i])));
  const pts=curves.flat(),xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),left=Math.min(...xs),top=Math.min(...ys),
    width=Math.max(...xs)-left,height=Math.max(...ys)-top,pad=.07*Math.max(width,height,.1);
  const path=(curve:number[][])=>curve.map((p,i)=>`${i?'L':'M'}${p[0]},${p[1]}`).join(' ');
  const index=Math.min(active,rows.length-1),step=Math.max(1,Math.ceil(rows.length/16));
  return <svg role="img" aria-label={space?'共同参数全部关联带三维正交投影':'共同参数全部关联带二维纸面'}
    data-testid={`linked-common-${space?'3d':'2d'}`} viewBox={`${left-pad} ${top-pad} ${width+2*pad} ${height+2*pad}`}>
    {curves.slice(0,-1).map((curve,i)=><path key={`patch-${i}`} data-testid={`linked-common-${space?'3d':'2d'}-band-${i}`}
      d={`${path(curve)} ${path(curves[i+1].slice().reverse()).replace(/^M/,'L')} Z`}
      fill={colors[i]} fillOpacity=".24" stroke="none"/>)}
    {curves.slice(0,-1).map((curve,i)=>curve.map((p,j)=>j%step===0||j===rows.length-1?
      <line key={`ruling-${i}-${j}`} x1={p[0]} y1={p[1]} x2={curves[i+1][j][0]} y2={curves[i+1][j][1]}
        stroke="#adc2b6" strokeOpacity=".3" strokeWidth=".7" vectorEffect="non-scaling-stroke"/>:null))}
    {curves.map((curve,i)=><path key={`curve-${i}`} d={path(curve)} fill="none" stroke={colors[i]}
      strokeWidth="1.8" vectorEffect="non-scaling-stroke"/>)}
    {curves.slice(0,-1).map((curve,i)=><line key={`active-${i}`} className="huffman-active"
      x1={curve[index][0]} y1={curve[index][1]} x2={curves[i+1][index][0]} y2={curves[i+1][index][1]}
      vectorEffect="non-scaling-stroke"/>)}
  </svg>;
}
