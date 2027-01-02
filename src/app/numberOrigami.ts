import type {Doc,Segment,Point} from '../core/types';
import {digitRandom,digitTarget,findNumberLayout,type NumberLayout} from './numberOrigamiSearch';
import {solveNumberShortcut} from './numberOrigamiShortcuts';
import {hasNumberLayout,inverseDigits,numberDivisionChoices,shortcutRecipe,refinedSide,reflowSide,numberAngleOptions} from './numberOrigamiDivisions';
import {applyNumberReflow} from './numberReflow';
import routeCodes from './numberReflowData.json';
import {solveNumberRefinement} from './numberOrigamiRefinements';
import {numberRoutes} from './numberOrigamiRoute';
import {fillNumberLattice} from './numberOrigamiLattice';
import {unpackNumberLayout} from './numberOrigamiLayout';
import {assembleNumberOrigami,readNumberDesign,rebuildNumberGrid,type NumberOrigamiModel} from './numberOrigamiPaper';
import {reuseNumberLayout} from './numberOrigamiReuse';
import {improveNumberLayout,thinNumberLayout} from './numberOrigamiImprove';
import {growNumberLayout} from './numberOrigamiGrow';
import {chooseObliqueNumber} from './numberObliqueChoice';
import {generateObliqueNumber,generateObliqueNumberFromRanks} from './numberOblique';
import type {NumberNet} from './numberObliqueNet';
import {radicalValue} from './numberObliqueRadical';
import revision2027 from './numberOrigami2027.json';
import {improveNumberOrder} from './numberOrigamiPressure';
import {numberVariant,numberVariantMaterial,numberVariantOf,type NumberVariantId} from './numberOrigamiVariants';
import {numberMarkingGuide,withNumberMarking} from './numberOrigamiMarking';
import {joinNumberNet} from './numberObliqueNet';
import {obliqueParts} from './numberObliqueParts';

export type {NumberOrigamiModel};
export {digitTarget as parseNumberOrigami};

function reflowCode(text:string,side:number){
  const code=(routeCodes as Record<string,string|undefined>)[text+'-'+side];
  if(!!code!==!!reflowSide(text,side))throw Error('转向记录与等分索引不一致。');
  return code;
}

// Both designs are rebuilt and checked from the material coordinates and
// the selected layer order. The latter controls folds enclosing other layers.
function number2027(bisector:boolean){
  const net=structuredClone(bisector?revision2027.bisector:revision2027.basic) as unknown as NumberNet & {ranks:string};
  for(const [id,p]of net.turns??[])net.points[id]=p.map(radicalValue) as NumberNet['points'][number];
  const model=generateObliqueNumberFromRanks('2027',net,net.ranks);
  if(!model||model.divisions!==20||model.maxDepth!==11)throw Error('2027 转向与层序校验失败。');
  return model;
}

/** Rebuild the saved material and order. Re-optimising the mountain and
 * valley assignments here would change the particular CP the user picked. */
export function generateNumberVariant(raw:string,id:NumberVariantId,key:number|undefined,integerOnly=false):NumberOrigamiModel{
  const {text}=digitTarget(raw);
  const v=numberVariant(id);
  if(!v||v.text!==text||key!==(integerOnly?v.side*2:v.side))
    throw Error('这份折法与当前数字、等分或定位方式不符。');
  const data=numberVariantMaterial(id);
  const material=data.net?generateObliqueNumberFromRanks(text,data.net,data.ranks):rebuildNumberGrid(data.grid)?.model;
  if(!material||numberVariantOf(material)?.id!==id)throw Error('所选折法的原纸、山谷或层序未通过复核。');
  const model=integerOnly?withNumberMarking(material,key):material;
  const guide=numberMarkingGuide(model);
  if(guide.points.length!==v.centers||guide.points.some(p=>p.kind!=='center'||p.straight)||
    integerOnly&&guide.subdividedCells!==v.centers)throw Error('本次生成的取点与所选折法不符。');
  return model;
}

// The original catalogue remains available for rechecking earlier
// geometries and rebuilding its own index independently of refinements.
export function generateNumberBase(raw:string,side:number):NumberOrigamiModel{
  const {text,rows}=digitTarget(raw);
  const depth=numberDivisionChoices(text).previous.depths[side];
  if(!depth)throw Error('基础布局库没有该数字与等分。');
  const extra=shortcutRecipe(text,side);
  if(extra)return solveNumberShortcut(text,rows,extra,depth);
  const grid=hasNumberLayout(text,side)?findNumberLayout(rows,unpackNumberLayout(text,side)):null;
  const result=chooseObliqueNumber(text,side,grid??undefined);
  if(result)return result;
  if(!acceptable(grid))throw Error('基础布局未通过纸面与层序检查。');
  return assembleNumberOrigami(text,grid);
}

/** Explicit alternate on one verified side. Never substitute it for a
 * regular solve or silently change the requested paper division. */
export function generateAngleNumber(raw:string,side:number):NumberOrigamiModel{
  const model=numberAngleMaterial(raw,side);
  return model.text==='2027'&&side===20?model:improveNumberOrder(model);
}

export function numberAngleMaterial(raw:string,side:number):NumberOrigamiModel{
  const {text,rows}=digitTarget(raw);
  const variant=numberAngleOptions(text).find(a=>a.side===side);
  if(!variant)throw Error('当前数字在该等分下没有额外的角平分线方案。');
  const model=text==='2027'&&side===20?number2027(true):
    solveNumberRefinement(text,rows,side,variant.peak,()=>priorNumberMaterial(text,side),reflowCode(text,side));
  if(!model.doc.segments.some(({a,b,assignment})=>{
    const x=Math.abs(a[0]-b[0]),y=Math.abs(a[1]-b[1]);
    return assignment!=='B'&&Math.abs(Math.atan2(Math.min(x,y),Math.max(x,y))-Math.PI/8)<1e-9;
  }))throw Error('该方案未保留角平分折线。');
  return model;
}

function creaseKey(s:Segment){
  return [s.a.join(','),s.b.join(',')].sort().join('|');
}
function acceptable(layout:NumberLayout|null):layout is NumberLayout{
  return !!layout&&layout.mesh.peak<=20&&!layout.mesh.missing&&layout.mesh.regions.length===300;
}
function compareCreases(previous:Doc,generated:Doc){
  const edges=new Map(previous.segments.filter(s=>s.assignment!=='B').map(s=>[creaseKey(s),s]));
  const total=edges.size,unchangedIds:string[]=[];
  for(const s of generated.segments){
    if(s.assignment==='B')continue;
    const key=creaseKey(s),old=edges.get(key);
    if(old?.assignment===s.assignment)unchangedIds.push(s.id);
    edges.delete(key);
  }
  return {kept:total-edges.size,total,same:unchangedIds.length,unchangedIds,removed:[...edges.values()]};
}

// Keep local edits when they really preserve material and satisfy the same
// thickness and colour checks. A failed attempt never mutates the source.
export function generateNumberOrigami(raw:string,progress?:(s:string)=>void,previous?:Doc,divisions?:number):NumberOrigamiModel{
  const {text,rows}=digitTarget(raw);
  const choices=numberDivisionChoices(text);
  if(divisions!==undefined&&!choices.options.includes(divisions))
    throw Error('请选择 '+choices.min+' 至 '+choices.max+' 等分内的可用方案，推荐 '+choices.recommended+' 等分。');
  const random=digitRandom(Number(text));
  if(previous){
    const prior=readNumberDesign(previous);
    if(prior&&(divisions===undefined||divisions===prior.model.divisions)&&choices.options.includes(prior.model.divisions)&&
      Array.from(text).filter((digit,i)=>digit!==prior.model.text[i]).length===1){
      if(prior.oblique){
        const side=prior.model.divisions;
        // Reuse the common junction or reconstruct the thinned grid as
        // a seed for a one-digit edit. Count actual retained crease lines.
        let match:NumberOrigamiModel|undefined,best=0;
        const consider=(candidate:NumberOrigamiModel|undefined)=>{
          if(!candidate)return;
          const reuse=compareCreases(previous,candidate.doc);
          const score=3*reuse.kept+reuse.same;
          if(score<=best)return;
          candidate.reuse={source:prior.model.text,...reuse};
          match=candidate;best=score;
        };
        for(const parts of obliqueParts(text,side))consider(generateObliqueNumber(text,joinNumberNet(parts)));
        const source=prior.model.text;
        if(hasNumberLayout(source,side)){
          const initial=findNumberLayout(prior.model.rows,unpackNumberLayout(source,side));
          if(initial){
            const local=reuseNumberLayout(initial.lattice,prior.model.rows,rows,random,progress);
            if(acceptable(local))consider(chooseObliqueNumber(text,side,local)??assembleNumberOrigami(text,local));
          }
        }
        if(match)return match;
      }else{
        const score=(candidate:NumberLayout)=>{
          const doc=assembleNumberOrigami(text,candidate).doc;
          const {kept,same}=compareCreases(previous,doc);
          return 3*kept+same;
        };
        let local=reuseNumberLayout(prior.layout.lattice,prior.model.rows,rows,random,progress,score);
        if(local&&local.mesh.peak>20)local=improveNumberLayout(rows,local,random,2000);
        if(acceptable(local)){
          const generated=assembleNumberOrigami(text,local);
          generated.reuse={source:prior.model.text,...compareCreases(previous,generated.doc)};
          return generated;
        }
      }
    }
  }
  progress?.('正在选择斜折结构，核对纸层与各区域的可见颜色…');
  const side=divisions??choices.recommended;
  if(text==='2027'&&side===20)return number2027(divisions===undefined);
  if(choices.verified.includes(side)){
    const material=numberStandardMaterial(text,side);
    progress?.('正在检查连续折口、夹层与纸面显色…');
    return improveNumberOrder(material);
  }
  const solution=searchFixed(text,rows,side,random,progress);
  if(!acceptable(solution))throw Error('本次未找到 '+side+' 等分下完整显色且不超过 20 层的方案。已验证的等分有 '+choices.verified.join('、')+'。');
  progress?.('正在分散厚区，复核折后显色和纸层嵌套…');
  const thin=thinNumberLayout(text,rows,solution);
  return improveNumberOrder(chooseObliqueNumber(text,side,thin)??assembleNumberOrigami(text,thin));
}

/** Rebuild just the chosen material before changing its layer order.
 * A fan references this geometry and does not need a second optimisation. */
export function numberStandardMaterial(raw:string,side:number):NumberOrigamiModel{
  const prior=priorNumberMaterial(raw,side);
  const text=prior.text,code=reflowCode(text,side);
  if(!code)return prior;
  const next=generateObliqueNumber(text,applyNumberReflow(prior,code));
  if(!next||next.divisions!==side||next.maxDepth!==reflowSide(text,side)?.[1]||next.maxDepth>prior.maxDepth)
    throw Error('改折后的纸层、等分或显色与核验记录不符。');
  return next;
}

export function priorNumberMaterial(raw:string,side:number):NumberOrigamiModel{
  const {text,rows}=digitTarget(raw);
  if(text==='2027'&&side===20)return number2027(false);
  const refined=refinedSide(text,side);
  return refined?solveNumberRefinement(text,rows,side,refined[1]):generateNumberBase(text,side);
}

// Trace either the strokes or the background. Mirroring the material grid
// flips its normal without reversing the characters in the result.
const mirror=(points:Point[],width:number)=>points.map((_,i)=>points[i+width-1-2*(i%width)]);
function searchFixed(text:string,rows:string[],side:number,random:()=>number,progress?:(s:string)=>void):NumberLayout|null{
  const smaller=numberDivisionChoices(text).verified.filter(n=>n<side&&(side-n)%2===0&&hasNumberLayout(text,n));
  if(smaller.length){
    const start=smaller[smaller.length-1];
    const grown=growNumberLayout(rows,unpackNumberLayout(text,start),side,digitRandom(Number(text)),progress);
    if(acceptable(grown))return grown;
  }
  const near=[];
  for(let i=0;i<4;i++)for(let d=0;d<=9;d++){
    const other=text.slice(0,i)+d+text.slice(i+1);
    if(other===text||!hasNumberLayout(other,side))continue;
    const before=digitTarget(other).rows;
    const cost=before.reduce((sum,row,y)=>sum+Array.from(row).filter((c,x)=>rows[y][x]!==c).length,0);
    near.push({other,before,cost});
  }
  for(const {other,before} of near.sort((a,b)=>a.cost-b.cost).slice(0,4)){
    progress?.('正在尝试 '+side+' 等分下的相近结构 '+other+'…');
    const match=reuseNumberLayout(unpackNumberLayout(other,side),before,rows,random);
    if(acceptable(match))return match;
  }
  const inverse=inverseDigits(rows);
  let last=0,repairs=0;
  const pools:Point[][][]=[[],[]];
  // This search creates new designs, independently of manual flat-fold
  // verification. An unsuccessful sample cannot establish impossibility.
  for(let i=0;i<400;i++){
    if(progress&&performance.now()-last>200){
      progress('正在搜索 '+side+' 等分的纸边和层序，已尝试 '+i+' 个候选…');last=performance.now();
    }
    const reverse=i%2;
    if(!pools[reverse].length)pools[reverse]=numberRoutes(reverse?inverse:rows,side,random,12,true);
    const path=pools[reverse].pop();
    if(!path)continue;
    const grid=fillNumberLattice(side,path,random,{margin:0,passes:7});
    if(!grid||grid.peak>32)continue;
    const lattice=reverse?{...grid,vertices:mirror(grid.vertices,side+1),centers:mirror(grid.centers,side)}:grid;
    const candidate=findNumberLayout(rows,lattice,1200);
    if(!candidate)continue;
    if(acceptable(candidate))return candidate;
    if(++repairs<=12){
      const better=improveNumberLayout(rows,candidate,random,2400);
      if(acceptable(better))return better;
    }
  }
  return null;
}
