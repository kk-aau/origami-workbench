import {solveNumberLayerSat} from '../core/numberLayerSat';
import {orderNumberFaces,type NumberLayerStrategy} from './numberOrigamiLayers';
import {prepareNumberLoad,measureNumberLoad,assembleNumberLoad,type NumberLoad,type NumberLoadMetrics} from './numberOrigamiLoad';
import type {NumberOrigamiModel} from './numberOrigamiPaper';

type Policy={near:number;run:number;inside:number;nest:number;weight:number};
type Solve=ReturnType<typeof solveNumberLayerSat>;

/** Reorder the binary decisions, with the cheapest fold direction first.
 * All contact, transitivity and visible-colour clauses remain in the problem.
 * Variable renaming is a bijection; decoding restores the caller's indices. */
function solvePreferred(count:number,clauses:number[][],bias:number[]):Solve{
  const ordered=Array.from({length:count},(_,i)=>i+1);
  ordered.sort((i,j)=>Math.abs(bias[j]||0)-Math.abs(bias[i]||0)||i-j);
  const remap=new Int32Array(count+1);
  ordered.forEach((id,i)=>remap[id]=(bias[id]<0?-1:1)*(i+1));
  for(const c of clauses)for(let i=0;i<c.length;i++)c[i]=c[i]<0?-remap[-c[i]]:remap[c[i]];
  const m=solveNumberLayerSat(count,clauses);
  if(typeof m==='string')return m;
  const out=new Int8Array(count+1);
  for(let i=1;i<=count;i++)out[i]=remap[i]>0?m[remap[i]]:-m[-remap[i]];
  return out;
}

function minimize(sheet:NumberLoad,goal:Policy):NumberLayerStrategy{
  return (count,clauses,above)=>{
    const bin=new Map<number,number>(),bias:number[]=[],mountain=new Int32Array(sheet.assignments.length);
    let always=0;
    function fixed(){if(!always){always=++count;clauses.push([always]);}return always;}
    function same(x:number,y:number){
      if(x===y)return fixed();
      if(x===-y)return -fixed();
      const a=Math.min(Math.abs(x),Math.abs(y)),b=Math.max(Math.abs(x),Math.abs(y));
      const key=a*0x100000000+b;
      let z=bin.get(key);
      if(!z){
        z=++count;bin.set(key,z);
        clauses.push([a,b,z],[-a,-b,z],[a,-b,-z],[-a,b,-z]);
      }
      return (x<0)===(y<0)?z:-z;
    }
    function prefer(term:number,w:number){
      const i=Math.abs(term);
      bias[i]=(bias[i]||0)+(term<0?-w:w);
    }
    // A through face already has to be outside the fold. A different
    // bend along this same open interval enters with both wings or neither.
    // Repeated literals in the sum therefore count as two sheets.
    const used=new Set<string>();
    function limit(v:number[],k:number){
      if(v.length<=k)return;
      v.sort((a,b)=>a-b);
      const id=k+'|'+v.join();
      if(used.has(id))return;
      used.add(id);
      if(k===0){for(const a of v)clauses.push([-a]);return;}
      if(k===1){for(let i=0;i<v.length;i++)for(let j=0;j<i;j++)clauses.push([-v[i],-v[j]]);return;}
      // Sequential at-most counter for bounded nesting and fold enclosure.
      let previous:number[]=[];
      for(let i=0;i<v.length;i++){
        const x=v[i];
        if(previous.length===k)clauses.push([-x,-previous[k-1]]);
        if(i===v.length-1)break;
        const next=Array.from({length:Math.min(k,i+1)},()=>++count);
        clauses.push([-x,next[0]]);
        for(let j=0;j<previous.length;j++){
          clauses.push([-previous[j],next[j]]);
          if(j+1<k)clauses.push([-x,-previous[j],next[j+1]]);
        }
        previous=next;
      }
    }
    for(const [a,b,e]of sheet.folds)mountain[e]=above(a,b)*(sheet.front[a]?1:-1);
    for(const {cell,flaps,ends,length}of sheet.contacts){
      if(!flaps.length||flaps.length+ends.length===2)continue;
      if(!sheet.regions[cell])throw Error('折口缺少相邻纸叠。');
      for(let j=0;j<flaps.length;j+=2){
        const a=flaps[j],b=flaps[j+1],inside:number[]=[],outside:number[]=[];
        for(let k=0;k<flaps.length;k+=2)if(k!==j){
          const c=flaps[k],d=flaps[k+1];
          const straight=same(above(a,c),above(b,c));
          prefer(straight,2*length);
          inside.push(-straight,-straight);
          outside.push(-same(above(c,a),above(d,a)));
        }
        for(const f of ends){
          const away=same(above(a,f),above(b,f));
          prefer(away,length);
          inside.push(-away);
        }
        limit(inside,goal.inside);
        limit(outside,goal.nest-1);
      }
    }
    for(const {edges,gap,width}of sheet.runs){
      const close=gap<=1+1e-7;
      const k=close?Math.min(goal.near,goal.run):goal.run;
      if(edges.length===k+1){
        const terms=edges.map(e=>mountain[e]);
        clauses.push(terms,terms.map(v=>-v));
      }else if(edges.length===2){
        prefer(-same(mountain[edges[0]],mountain[edges[1]]),(close?goal.weight:.08)*Math.min(width,1));
      }
    }
    for(const [a,b]of sheet.adjacent)prefer(same(mountain[a],mountain[b]),.21);
    return solvePreferred(count,clauses,bias);
  };
}

export function fitNumberOrder(sheet:NumberLoad,goal:Policy){
  const N=sheet.front.length;
  return orderNumberFaces(Int32Array.from({length:N},(_,i)=>i),N,Uint8Array.from(sheet.front),sheet.regions,sheet.rows,
    visit=>sheet.contacts.every(c=>visit(c.flaps,c.through)),Infinity,minimize(sheet,goal));
}

export function acceptsNumberOrder(candidate:NumberLoadMetrics,original:NumberLoadMetrics){
  const a=candidate,b=original,eps=1e-7;
  if(a.peak!==b.peak||Math.abs(a.peakArea-b.peakArea)>eps||a.maxInside>b.maxInside||a.nest>b.nest||
    a.near>b.near||a.same>b.same||a.closePairs>b.closePairs||a.closeLength>b.closeLength+eps||
    a.weighted>b.weighted+eps||a.wrapLength>b.wrapLength+eps||a.weighted2>b.weighted2+eps)return false;
  const saved=b.weighted-a.weighted+2*(b.wrapLength-a.wrapLength)+4*(b.closePairs-a.closePairs)
    +8*(b.maxInside-a.maxInside)+6*(b.nest-a.nest);
  // Fewer enclosed sheets can require changing the assignment at an
  // existing crossing. Limit those extra pen lifts. Segment lengths and
  // endpoints must not change in this stage.
  return a.lines<=b.lines+Math.max(5,.15*b.lines)&&saved>Math.max(.1,1.3*(a.lines-b.lines));
}

export function planNumberOrder(sheet:NumberLoad,mode=0){
  const original=measureNumberLoad(sheet);
  const goal:Policy={inside:original.maxInside,nest:original.nest,near:original.near,run:original.same,weight:3};
  const urgent:Policy={...goal,inside:Math.min(4,original.maxInside),nest:Math.min(3,original.nest),near:Math.min(2,original.near),run:Math.min(2,original.same)};
  const policies=[urgent,{...goal,weight:1},{...goal,weight:8},{...urgent,inside:Math.min(2,goal.inside),nest:Math.min(2,goal.nest),near:1}];
  const orders=fitNumberOrder(sheet,policies[mode]);
  if(typeof orders==='string')return {original,status:orders};
  const next=measureNumberLoad(sheet,orders);
  return {original,next,orders,status:acceptsNumberOrder(next,original)?'better':'retain'};
}
export function chooseNumberOrder(sheet:NumberLoad,policies:readonly number[]=[0,2]){
  const cost=(a:NumberLoadMetrics)=>a.maxInside*12+a.nest*10+a.same*7+a.near*7+
    2*a.closePairs+2*a.closeLength+2*a.wrapLength+a.weighted+.18*a.weighted2+1.3*a.lines;
  let best:number[][]|undefined,score=Infinity;
  for(const mode of policies){
    const plan=planNumberOrder(sheet,mode);
    if(plan.status==='better'&&plan.orders&&plan.next){
      const value=cost(plan.next);
      if(value<score){best=plan.orders;score=value;}
      if(plan.next.maxInside<=2&&plan.next.near===1)break;
    }
  }
  return best;
}

export function improveNumberOrder(model:NumberOrigamiModel){
  const sheet=prepareNumberLoad(model);
  const orders=chooseNumberOrder(sheet);
  const {maxInside,nest,near,closePairs}=measureNumberLoad(sheet,orders);
  const chosen=orders?assembleNumberLoad(sheet,orders):model;
  return {...chosen,foldLoad:{maxInside,nest,near,closePairs}};
}
