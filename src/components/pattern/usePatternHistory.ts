import {useCallback,useRef,useState} from 'react';
import {openHistory,commitHistory,savedDesign,travelHistory} from '../../app/pattern/history';
import type {PatternDocument} from '../../app/pattern/model';

/** Synchronous current() is needed when blur commits a numeric draft in the
 * same native event that asks the window owner to serialize the project. */
export function usePatternHistory(){
  const [history,render]=useState(()=>openHistory());
  const live=useRef(history);
  const current=useCallback(()=>live.current,[]);
  const install=useCallback((next:typeof history)=>{
    live.current=next;render(next);
  },[]);
  const commit=useCallback((doc:PatternDocument)=>install(commitHistory(live.current,doc)),[install]);
  const travel=useCallback((action:'undo'|'redo')=>install(travelHistory(live.current,action)),[install]);
  const reset=useCallback((doc?:PatternDocument)=>install(openHistory(doc,live.current.epoch+1)),[install]);
  return {history,current,commit,travel,reset,source:savedDesign(history)};
}
export type PatternController=ReturnType<typeof usePatternHistory>;

