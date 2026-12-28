import {blankPattern,type PatternDocument} from './model';
import {readPattern} from './document';

interface Revision {doc:PatternDocument;bytes:number;persist:boolean}
export interface PatternHistory{
  past:Revision[];present:Revision;future:Revision[];epoch:number;
}
function revision(doc:PatternDocument|undefined):Revision{
  const safe=doc?readPattern(doc):blankPattern();
  return {doc:safe,persist:!!doc,bytes:JSON.stringify(safe).length*2};
}
export function openHistory(doc?:PatternDocument,epoch=0):PatternHistory{
  return {past:[],future:[],present:revision(doc),epoch};
}
export function commitHistory(h:PatternHistory,next:PatternDocument):PatternHistory{
  const present=revision(next);
  if(JSON.stringify(present.doc)===JSON.stringify(h.present.doc))return h;
  const past=[...h.past.slice(-79),h.present];
  let total=0;
  for(let i=past.length-1;i>=0;i--){
    total+=past[i].bytes;
    if(total>32*1024*1024&&i<past.length-1){past.splice(0,i+1);break;}
  }
  return {...h,past,present,future:[]};
}
export function travelHistory(h:PatternHistory,action:'undo'|'redo'):PatternHistory{
  if(action==='undo'){
    const prev=h.past.at(-1);return !prev?h:{...h,past:h.past.slice(0,-1),present:prev,future:[h.present,...h.future]};
  }
  const next=h.future[0];return !next?h:{...h,past:[...h.past,h.present],present:next,future:h.future.slice(1)};
}
export function savedDesign(history:PatternHistory){
  return history.present.persist?history.present.doc:undefined;
}

