import {useLayoutEffect,useMemo} from 'react';
import type {Doc} from '../../core/types';
import type {EditorCommand,EditorResult,EditorState} from '../../app/editorCommands';
import {editGeometryRevision} from '../../tutorial/targets/edit';
import {epsilonFor} from '../../core/geometry';
import type {Fields,Json} from '../../tutorial/contracts';
import {learnerOperation,registerBusiness,segmentState} from '../../tutorial/business';
import {recordingGesture} from '../../tutorial/author/recording';
import {fixedEndpoints,recordedStroke} from './recordingGeometry';

/** Read only the committed instance. The initiating event is never persisted or replayed. */
export function editBusiness(id:string,current:()=>EditorState){
  let previous:Doc|undefined,receipt:Fields|undefined,assignmentAction:string|undefined;
  function read(key:string):Json{
    const {history,tool,preset}=current();
    switch(key){
      case 'assignmentAction':return assignmentAction??null;
      case 'editRevision':return editGeometryRevision(history.present);
      case 'drawReceipt':return receipt?structuredClone(receipt):null;
      case 'assignment':return preset;
      case 'tool':return tool;
      case 'segments':return segmentState(history.present.segments);
      case 'priorSegments':return segmentState(previous?.segments??[]);
      default:return null;
    }
  }
  function observe(before:EditorState,command:EditorCommand,result:EditorResult,event?:Event){
    const after=result.state;
    if(result.status!=='applied'||after!==current())return;
    const source=before.history.present,doc=after.history.present;
    if(before.preset!==after.preset||command.type==='replace')assignmentAction=undefined;
    if(source!==doc){receipt=undefined;previous=undefined;}
    if(!(event instanceof Event)||!event.isTrusted)return;
    if(command.type==='tool'||command.type==='assignment'){
      const send=learnerOperation(id,event);
      const record=recordingGesture(id,event,'edit-line-tool');
      if(command.type==='tool'&&after.tool!==before.tool){
        send?.('business.tool',{tool:after.tool});
        record?.({kind:'tool',before:before.tool,tool:after.tool});
      }
      if(command.type==='assignment'&&after.preset!==before.preset){
        assignmentAction=send?.actionId;
        send?.('business.assignment',{assignment:after.preset});
        record?.({kind:'assignment',before:before.preset,assignment:after.preset});
      }
      return;
    }
    const record=recordingGesture(id,event,'edit-canvas');
    if(command.type==='draw'&&result.stroke){
      const {line,members}=result.stroke;
      const send=learnerOperation(id,event);
      if(send&&members.length){
        previous=source;
        receipt={lineage:[{source:line.id,pieces:[...members]}],actionId:send.actionId,documentRef:id,
          sourceRevision:editGeometryRevision(source),resultRevision:editGeometryRevision(doc),epsilon:epsilonFor(doc)};
        send('business.draw',{tool:'line',added:[...members]});
      }
      if(record){
        const fact=recordedStroke(source,line,members,doc);
        if(fact)record(fact,fixedEndpoints(id,[line.a,line.b]));
        else record({kind:'boundary',reason:'unregistered'});
      }
    }else if(command.type==='undo'||command.type==='redo'){
      record?.({kind:command.type,before:editGeometryRevision(source),after:editGeometryRevision(doc)});
    }else if(command.type==='select'||command.type==='all'){
      const ids=after.selected;
      if(after.tool==='select'&&ids.size&&ids.size<=512&&(ids.size!==before.selected.size||[...ids].some(id=>!before.selected.has(id))))
        record?.({kind:'selection',members:[...ids]});
    }else if(source!==doc)record?.({kind:'boundary',reason:'unregistered'});
  }
  return {host:{read,capabilities:['business.edit','business.assignment']},observe};
}

export function useEditBusiness(id:string,current:()=>EditorState){
  const observer=useMemo(()=>editBusiness(id,current),[id,current]);
  useLayoutEffect(()=>registerBusiness(id,observer.host),[id,observer]);
  return observer.observe;
}
