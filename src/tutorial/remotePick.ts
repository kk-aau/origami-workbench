import {parsePickResult} from './author/pickResult';
import {sameScope} from './targets/cp';
import type {CPPreviewData} from '../components/DiagramCPPreviewWindow';
import type {Picked} from './author/draft';
import type {Address} from './contracts';
import {RemoteChannel} from './remoteChannel';

export async function pickInCPWindow(preview:CPPreviewData,address:Address,kinds:readonly string[]|undefined,signal:AbortSignal){
 const token=crypto.randomUUID(),channel=new RemoteChannel(token),native=window.desktop?.documents;
 if(!native||!preview.tutorialScope)throw Error('独立选取需要已打开的桌面 CP');
 await native.openCPPreview(preview.tutorialScope.phase==='before'?'before':'after',token,true);
 const abort=()=>{void channel.dispose();};
 try{
  signal.throwIfAborted();
  return await new Promise<{rows:Picked[];id:string}>((ok,no)=>{
   const cancel=()=>{abort();no(Error('独立窗口选取已取消'));};
   signal.addEventListener('abort',cancel,{once:true});
   const done=()=>signal.removeEventListener('abort',cancel);
   channel.listen(row=>{
    if(row.entry!==address.stepEntryId)return;
    if(row.kind==='error'){done();no(Error(String(row.data)));return;}
    if(row.kind!=='pickResult')return;
    const result=row.data as {rows:Picked[];id:string;revision:string};
    done();try{
      if(result?.revision!==preview.tutorialScope!.revision||!Array.isArray(result.rows)||!result.rows.length||result.rows.length>1200)throw Error('目标结果与来源 CP 不一致');
      const validated=parsePickResult(result);if(validated.rows.some(item=>!sameScope(item.ref,preview.tutorialScope!)))throw Error('目标来自其他 CP');
      const selected=result.rows.find(r=>r.ref.id===result.id);if(!selected||kinds&&!kinds.includes(selected.ref.kind))throw Error('独立目标与请求类型不符');
      ok(result);
    }catch(error){no(error);}
   },err=>{done();no(err);});
   channel.send('pick',address.stepEntryId,{address,preview,refs:[],kinds}).catch(err=>{done();no(err);});
  });
 }finally{await channel.dispose();}
}
