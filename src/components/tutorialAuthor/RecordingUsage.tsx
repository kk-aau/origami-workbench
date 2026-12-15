import {useEffect,useState} from 'react';
import {recordingLimits,recordingWarnings,type AuthorRecording,type RecordingStatus} from '../../tutorial/author/recording';

export function RecordingUsage({usage}:{usage:Pick<RecordingStatus,'count'|'activeMs'|'usedBytes'>}){
 const seconds=Math.floor((usage.activeMs??0)/1000),warnings=recordingWarnings(usage);
 const mib=(usage.usedBytes??0)/1048576;
 return <span className="record-usage">
  {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')} / {recordingLimits.activeMs/60000} 分钟 · {usage.count} / {recordingLimits.facts} 条 · {mib>0&&mib<0.01?'<0.01':mib.toFixed(2)} / {recordingLimits.bytes/1048576} MiB
  {!!warnings.length&&<strong role="status">{warnings.join('、')}接近上限，建议停止并审阅。</strong>}
 </span>;
}

export function LiveRecordingUsage({session}:{session:AuthorRecording}){
 const [,tick]=useState(0);
 useEffect(()=>{
  if(session.phase!=='recording')return;
  const timer=setInterval(()=>tick(n=>n+1),1000);
  return ()=>clearInterval(timer);
 },[session,session.phase]);
 return <RecordingUsage usage={session.usage()}/>;
}
