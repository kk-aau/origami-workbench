type NativeWindow=Window&{__TAURI_INTERNALS__?:{invoke:<T>(command:string,args:unknown)=>Promise<T>}};
export type Wire={kind:string;entry:string;v:1;seq:number;data:unknown};
export class RemoteChannel{
 private static active=new Set<RemoteChannel>();
 static get leases(){return this.active.size;}
 private outgoing=0;private incoming=0;private timer:ReturnType<typeof setTimeout>|undefined;
 private stopped=false;private queued=0;private pending=Promise.resolve();
 constructor(readonly token:string){}
 private invoke<T>(action:string,body:unknown=null){
   const native=(window as NativeWindow).__TAURI_INTERNALS__;if(!native)throw Error('此环境没有独立 CP 宿主');
   return native.invoke<T>('desktop_tutorial',{action,token:this.token,body});
 }
 send(kind:string,entry:string,data:unknown){
   if(this.stopped||this.queued>=64)return Promise.reject(Error(this.stopped?'教学窗口已释放':'教学消息积压，请重试'));
   this.queued++;
   const task=this.pending.then(async()=>{
     if(this.stopped)throw Error('教学窗口已释放');
     const body:Wire={kind,entry,data,v:1,seq:this.outgoing+1};
     await this.invoke<void>('send',body);
     this.outgoing=body.seq;
   }).finally(()=>{this.queued--;});
   this.pending=task.catch(()=>{});return task;
 }
 listen(receive:(message:Wire)=>void,failed:(error:unknown)=>void){
   RemoteChannel.active.add(this);
   const poll=async()=>{try{const rows=await this.invoke<Wire[]>('poll');if(this.stopped)return;
     for(const row of rows){if(row.v!==1||row.seq<=this.incoming)continue;if(row.seq!==this.incoming+1)throw Error('窗口消息序号不连续');this.incoming=row.seq;receive(row);}
     if(!this.stopped)this.timer=setTimeout(()=>void poll(),35);
   }catch(err){if(!this.stopped){this.stop();failed(err);}}};void poll();
 }
 stop(){RemoteChannel.active.delete(this);this.stopped=true;clearTimeout(this.timer);}
 async dispose(){this.stop();await this.invoke('dispose').catch(()=>{});}
}
