import type {NumberOrigamiModel} from './numberOrigamiPaper';
import type {Point} from '../core/types';
import type {NumberNet} from './numberObliqueNet';
import type {TurnCoord} from './numberObliqueRadical';

export function markedCoordinate([c,d]:TurnCoord){
  if(!d)return String(c/2);
  const magnitude=Math.abs(d);
  const term=magnitude===1?'√2/2':magnitude===2?'√2':magnitude%2?magnitude+'√2/2':(magnitude/2)+'√2';
  return (c?String(c/2):'')+(d<0?'−':c?'+':'')+term;
}

// Use the original coefficients, not the rounded cursor coordinates.
// The other two coefficients describe the folded surface and are not
// distances to mark on the flat paper.
export function numberTurnPins(model:NumberOrigamiModel){
  const record=model.doc.metadata?.numberOrigami as (NumberNet&{version:number})|undefined;
  if(record?.version!==3||!record.turns)return [];
  return record.turns.filter(([,p])=>p[0][1]||p[1][1])
    .map(([id,[x,y]])=>({x:markedCoordinate(x),y:markedCoordinate(y),at:record.points[id]}))
    .sort((a,b)=>a.at[1]-b.at[1]||a.at[0]-b.at[0]);
}

export function numberLayerDistribution(model:NumberOrigamiModel){
  const areas=Array<number>(Math.max(20,model.maxDepth)).fill(0);
  if(model.oblique){
    // The arrangement already subtracted holes. The 300 colour sectors
    // cannot represent the depth changes inside a sector.
    for(const {depth,area} of model.oblique.regions)areas[depth-1]+=area;
  }else{
    for(const {depth} of model.surface.triangles)areas[depth-1]+=.25;
  }
  const total=areas.reduce((a,b)=>a+b,0);
  const shares=areas.map(area=>area/total);
  const mean=areas.reduce((sum,area,i)=>sum+area*(i+1),0)/total;
  const over20=shares.slice(20).reduce((a,b)=>a+b,0);
  return {shares,mean,over20};
}

interface Slant {
  a:Point;
  b:Point;
  assignment:'M'|'V';
  hint:string;
  bisector?:number;
}

function gridValue(value:number){
  const rounded=Number(value.toFixed(4));
  return value===rounded||Number.isInteger(2*rounded)?String(value):'≈'+rounded;
}

/** Hit radius is constant in screen pixels, including near the endpoints. */
export function nearestNumberSlant(lines:Slant[],x:number,y:number,scale:number){
  let distance=5/scale,hit:Slant|undefined;
  for(const line of lines){
    const {a,b}=line,dx=b[0]-a[0],dy=b[1]-a[1];
    const u=x/scale-a[0],v=y/scale-a[1];
    const t=Math.min(1,Math.max(0,(u*dx+v*dy)/(dx*dx+dy*dy)));
    const d=Math.hypot(u-t*dx,v-t*dy);
    if(d<distance){distance=d;hit=line;}
  }
  return hit;
}

/** Locate endpoints on the unfolded sheet. Never round the CP itself. */
export function numberFoldPositions({doc,divisions}:NumberOrigamiModel){
  const unit=doc.paper.width/divisions;
  const coordinate=([x,y]:Point)=>'('+gridValue(x/unit)+','+gridValue(y/unit)+')';
  const seen=new Set<string>();
  const pins=new Map<string,Point>();
  const lines:Slant[]=[];
  let whole=0,half=0,other=0,slant=0;
  for(const {assignment,a,b} of doc.segments){
    if(assignment!=='M'&&assignment!=='V')continue;
    const dx=Math.abs(b[0]-a[0]),dy=Math.abs(b[1]-a[1]);
    const oblique=dx>0&&dy>0&&Math.abs(dx-dy)>unit*1e-9;
    if(oblique){
      const angle=Math.atan2(dy,dx)*180/Math.PI;
      const bisector=[22.5,67.5].find(target=>Math.abs(angle-target)<1e-7);
      const degrees=bisector?bisector+'°（角平分线）':angle.toFixed(2)+'°';
      const hint=(assignment==='M'?'山折 M':'谷折 V')+'　'+coordinate(a)+' → '+coordinate(b)+' 格　与水平夹角 '+degrees;
      lines.push({a,b,assignment,hint,bisector});
    }
    for(const p of [a,b]){
      const x=p[0]/unit,y=p[1]/unit;
      const kind=Number.isInteger(x)&&Number.isInteger(y)?0:
        Number.isInteger(2*x)&&Number.isInteger(2*y)?1:2;
      const key=p[0]+','+p[1];
      if(oblique){
        slant=Math.max(slant,kind+1);
        pins.set(key,p);
      }
      if(seen.has(key))continue;
      seen.add(key);
      if(kind===0)whole++;
      else if(kind===1)half++;
      else other++;
    }
  }
  const placement=slant===1?'两端均在整格点':slant===2?'端点含半格点':'按图定位端点';
  return {whole,half,other,placement,pins:Array.from(pins.values()),lines};
}

export function numberFoldGuide(model:NumberOrigamiModel){
  if(!model.oblique)return;
  const {whole,half,other,placement,lines}=numberFoldPositions(model);
  const bisectors=lines.flatMap(line=>line.bisector?[line.bisector]:[]);
  const angles=Array.from(new Set(bisectors)).sort().map(angle=>angle+'°').join('/');
  const detail=angles?angles+' 角平分线 '+bisectors.length+' 段':placement;
  const points=['整格 '+whole+' 个',half&&'半格 '+half+' 个',other&&'其他 '+other+' 个'].filter(Boolean).join(' · ');
  const total='非 45° 斜线 '+model.oblique.count+' 段';
  const summary=other?'整格 '+whole+' · 半格 '+half+' · 其他 '+other:'全图折点 · '+points;
  return {slants:total+'，'+detail,points:summary,total,detail};
}
