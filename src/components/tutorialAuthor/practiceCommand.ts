import type {EditorResult,EditorState} from '../../app/editorCommands';
import type {AuthorRecording} from '../../tutorial/author/recording';
import {editGeometryRevision} from '../../tutorial/targets/edit';

// The event is just a delivery address. Never trust a public event name or
// its mutable detail, and never promote a desktop command to learner input.
const forwarded=new WeakMap<Event,string>();
export function forwardPracticeCommand(command:string){
  const event=new CustomEvent('tutorial-practice-command',{detail:command});
  forwarded.set(event,command);
  try{window.dispatchEvent(event);}finally{forwarded.delete(event);}
}

interface PracticeReceiver {
  id:string;
  recording?:AuthorRecording;
  current:()=>EditorState;
  dispatch:(command:{type:'undo'|'redo'})=>EditorResult;
  explain:()=>void;
}
export function applyPracticeCommand(event:Event,{id,recording,current,dispatch,explain}:PracticeReceiver){
  const type=forwarded.get(event);
  if(!type)return;
  forwarded.delete(event);
  if(type!=='undo'&&type!=='redo'){explain();return;}
  const frame=current(),epoch=recording?.epoch;
  if(frame.access.scope!=='practice')return;
  if(recording&&(recording.phase!=='recording'||recording.activeArea!=='edit'||recording.documents.edit!==id))return;
  const before=frame.history;
  const target=type==='undo'?before.past.at(-1):before.future[0];
  const result=dispatch({type});
  if(!recording||result.status!=='applied'||current()!==result.state||recording.epoch!==epoch)return;
  const after=result.state.history;
  const reverse=type==='undo'?after.future[0]:after.past.at(-1);
  if(target!==after.present||reverse!==before.present||before.present===after.present)return;
  // The trusted input gate for drawing and selection stays unchanged. Only
  // the observed movement between two adjacent frames can retire a draw.
  recording.add('edit','edit-canvas',crypto.randomUUID(),{
    kind:type,before:editGeometryRevision(before.present),after:editGeometryRevision(after.present),
  });
}
