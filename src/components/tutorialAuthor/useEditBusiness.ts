import {recordingGesture} from '../../tutorial/author/recording';
import {useLayoutEffect,useRef} from 'react';
import type {Assignment,Doc} from '../../core/types';
import {editGeometryRevision} from '../../tutorial/targets/edit';
import {epsilonFor} from '../../core/geometry';
import type {Fields} from '../../tutorial/contracts';
import {learnerOperation,registerBusiness,segmentState} from '../../tutorial/business';
export function useEditBusiness(id:string,doc:Doc,tool:string,assignment:Assignment){
 const previous=useRef<Doc|undefined>(undefined);
 const state=useRef({doc,tool,assignment});state.current={doc,tool,assignment};
 const assignmentAction=useRef<string|undefined>(undefined);
 const receipt=useRef<Fields|undefined>(undefined);
 const setting=useRef<{next:Assignment;before:Assignment;record:ReturnType<typeof recordingGesture>;send:ReturnType<typeof learnerOperation>}|undefined>(undefined);
 const change=useRef<{target:string;before:string;record:ReturnType<typeof recordingGesture>;send:ReturnType<typeof learnerOperation>}|undefined>(undefined);
 useLayoutEffect(()=>registerBusiness(id,{capabilities:['business.edit','business.assignment'],read:key=>key==='assignmentAction'?assignmentAction.current??null:key==='editRevision'?editGeometryRevision(state.current.doc):key==='drawReceipt'?receipt.current??null:key==='assignment'?state.current.assignment:key==='tool'?state.current.tool:key==='segments'?segmentState(state.current.doc.segments):key==='priorSegments'?segmentState(previous.current?.segments??[]):null}),[id]);
 useLayoutEffect(()=>{const action=change.current;change.current=undefined;if(action?.target===tool){action.send?.('business.tool',{tool});action.record?.({kind:'tool',before:action.before,tool});}},[tool,id]);
 useLayoutEffect(()=>{const action=setting.current;setting.current=undefined;assignmentAction.current=action?.next===assignment?action.send?.actionId:undefined;if(action?.next===assignment){action.send?.('business.assignment',{assignment});action.record?.({kind:'assignment',before:action.before,assignment});}},[assignment,id]);
 return {assignment(next:Assignment){if(next!==state.current.assignment)setting.current={next,before:state.current.assignment,record:recordingGesture(id,window.event,'edit-line-tool'),send:learnerOperation(id,window.event)};},tool(next:string){if(next!==state.current.tool)change.current={target:next,before:state.current.tool,record:recordingGesture(id,window.event,'edit-line-tool'),send:learnerOperation(id,window.event)};},
 commit(before:Doc,after:Doc,descendants:ReadonlyMap<string,readonly string[]>){const send=learnerOperation(id,window.event);if(!send||state.current.tool!=='line')return;
   const old=new Set(before.segments.map(s=>s.id)),lineage=Array.from(descendants).filter(([id])=>!old.has(id)).map(([source,pieces])=>({source,pieces:[...pieces]}));receipt.current={lineage,actionId:send.actionId,documentRef:id,sourceRevision:editGeometryRevision(before),resultRevision:editGeometryRevision(after),epsilon:epsilonFor(after)};previous.current=before;state.current={...state.current,doc:after};send('business.draw',{tool:'line',added:after.segments.filter(s=>!old.has(s.id)).map(s=>s.id)});
 }};
}
