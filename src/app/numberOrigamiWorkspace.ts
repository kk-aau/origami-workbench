import type {Doc,Point} from '../core/types';
import {hasMaterialTopology} from '../core/materialTopology';
import {readNumberDesign,type NumberOrigamiModel} from './numberOrigamiPaper';
import {numberDivisionChoices} from './numberOrigamiDivisions';
import {allNumberPointsIntegral} from './numberOrigamiMarking';

function sameContour(expected:Point[],actual:Point[]){
  if(!expected.length||expected.length!==actual.length)return false;
  const equal=(a:Point,b:Point)=>a[0]===b[0]&&a[1]===b[1];
  const start=actual.findIndex(point=>equal(point,expected[0]));
  return start>=0&&[1,-1].some(direction=>expected.every((point,index)=>
    equal(point,actual[(start+direction*index+actual.length)%actual.length])));
}

/** Keep the solver's canonical reconstruction separate from the document
 * being opened. The user's text objects, name and paper settings belong to
 * the latter, even if its exact crease pattern matches a generated layout. */
export function openNumberDesign(doc:Doc):NumberOrigamiModel{
  const expected=!hasMaterialTopology(doc)&&readNumberDesign(doc)?.model;
  const marking=doc.metadata?.numberMarking as {version?:number;precision?:number}|undefined;
  if(!expected||!marking&&!numberDivisionChoices(expected.text).options.includes(expected.divisions))
    throw Error('未找到能恢复的四位数字设计，请在折痕编辑中检查折线和纸层记录。');
  if(!doc.flatFold?.startingFace||doc.flatFold.materialFace!==undefined||
    !sameContour(expected.doc.flatFold!.startingFace,doc.flatFold.startingFace))
    throw Error('起始面已改变或缺失，请在折痕编辑中检查这份设计。');
  if(marking!==undefined){
    const n=expected.divisions,d=marking?.precision;
    if(marking?.version!==1||n<16||n>32||(d!==n&&d!==2*n))throw Error('原纸等分和定位精度不符。');
    const restored={...expected,doc,markingDivisions:d};
    if(!allNumberPointsIntegral(restored))throw Error('工程标记的网格无法准确定位所有折点。');
    return restored;
  }
  return {...expected,doc};
}

export interface NumberEntry {model:NumberOrigamiModel;owner:string;saved:boolean}

/** A local edit and a fresh solve can use the same digits and divisions but
 * have different creases or layer orders. Only coalesce identical documents. */
export function addNumberEntry(entries:NumberEntry[],next:NumberEntry):NumberEntry[]{
  let serialized:string|undefined;
  const duplicate=entries.find(({model})=>model===next.model||
    (model.text===next.model.text&&model.divisions===next.model.divisions&&
      model.doc.segments.length===next.model.doc.segments.length&&
      JSON.stringify(model.doc)===(serialized??=JSON.stringify(next.model.doc))));
  const first=duplicate?{...duplicate,model:next.model,saved:duplicate.saved||next.saved}:next;
  // Keep the recent six plus any unsaved older results. Never evict a
  // user's pending design just because they tried another layout.
  return [first,...entries.filter(item=>item!==duplicate)].filter((item,i)=>i<6||!item.saved);
}

export function pendingNumberEntries(entries:NumberEntry[],ready:NumberOrigamiModel|null){
  const count=entries.filter(item=>!item.saved).length;
  return {count,canSaveOnClose:count===1&&!entries[0].saved&&entries[0].model===ready};
}
