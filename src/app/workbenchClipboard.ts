import {useEffect,useState} from 'react';
import {browserDatabase,browserRead} from './browserStorage';
import type {WorkbenchClipboard} from './materialClipboard';

const key='workbench:selection-clipboard';
let pending=Promise.resolve();
let localCopy:WorkbenchClipboard|null=null;

/** A single structured-clone record is shared by document tabs and CP windows,
 * including windows opened after the source has closed. */
export function writeWorkbenchClipboard(value:WorkbenchClipboard):Promise<void>{
  const snapshot=structuredClone(value);
  localCopy=snapshot;
  const write=pending.then(async()=>{
    const db=await browserDatabase();
    await new Promise<void>((resolve,reject)=>{
      const tx=db.transaction('records','readwrite');
      tx.objectStore('records').put(snapshot,key);
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
    });
    if(localCopy===snapshot)localCopy=null;
    if(typeof BroadcastChannel!=='undefined'){
      const channel=new BroadcastChannel(key);
      channel.postMessage('changed');
      channel.close();
    }
  });
  pending=write.catch(()=>{});
  window.dispatchEvent(new Event(key));
  return write.catch(()=>{throw Error('跨窗口共享失败，复制的内容仍可在当前窗口粘贴。');});
}

export async function readWorkbenchClipboard():Promise<WorkbenchClipboard|null>{
  await pending;
  return localCopy?structuredClone(localCopy):(await browserRead<WorkbenchClipboard>(key))??null;
}

export function useWorkbenchClipboard(){
  const [clipboard,setClipboard]=useState<WorkbenchClipboard|null>(localCopy);
  useEffect(()=>{
    let generation=0;
    const refresh=()=>{
      const ticket=++generation;
      void readWorkbenchClipboard().then(value=>{
        if(ticket===generation)setClipboard(value);
      }).catch(()=>{if(ticket===generation)setClipboard(localCopy);});
    };
    const channel=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel(key);
    channel?.addEventListener('message',refresh);
    window.addEventListener(key,refresh);
    window.addEventListener('focus',refresh);
    refresh();
    return ()=>{
      generation++;
      channel?.close();
      window.removeEventListener(key,refresh);
      window.removeEventListener('focus',refresh);
    };
  },[]);
  return {clipboard,writeClipboard:writeWorkbenchClipboard};
}
