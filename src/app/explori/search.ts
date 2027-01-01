import type {Manifest22} from './catalog';
import type {Branch22,Query22,Result22} from './protocol';

export type QueryRequest22={id:number;url:string;tree:Branch22[];settings:Query22};
export type QueryAnswer22={items:Result22[];count:number;groups:Manifest22['groups'];total:number};
export type QueryReply22={id:number}&({type:'progress';message:string}|{type:'done';answer:QueryAnswer22}|{type:'error';message:string});
const abortError=()=>new DOMException('已取消检索。','AbortError');

/** Query and data cache share one disposable Worker. Never pass an uploaded
 * path or URL to the worker. The only requests are for our own static assets. */
export class Search22{
  private worker?:Worker;
  private next=0;
  private cancel?:()=>void;
  stop(){
    this.cancel?.();
    this.worker?.terminate();
    this.worker=undefined;
  }
  search(tree:Branch22[],settings:Query22,progress:(text:string)=>void){
    if(this.cancel)this.stop();
    const indexUrl=new URL((import.meta.env?.BASE_URL??'/')+'explori/catalog.json',document.baseURI).href;
    return new Promise<QueryAnswer22>((ok,fail)=>{
      const worker=this.worker??=new Worker(new URL('../../workers/exploriSearch.worker.ts',import.meta.url),{type:'module',name:'ExplOri'});
      const id=++this.next;
      const clear=()=>{
        this.cancel=undefined;
        worker.onmessage=null;worker.onerror=null;worker.onmessageerror=null;
      };
      this.cancel=()=>{clear();fail(abortError());};
      const problem=(message:string)=>{
        clear();this.stop();fail(Error(message));
      };
      worker.onerror=e=>problem(e.message||'无法加载 22.5° 检索，请检查本地资源。');
      worker.onmessageerror=()=>problem('检索结果读取失败，请重新检索。');
      worker.onmessage=({data}:MessageEvent<QueryReply22>)=>{
        if(!data||data.id!==id||worker!==this.worker)return;
        if(data.type==='progress')progress(data.message);
        else if(data.type==='done'){clear();ok(data.answer);}
        else problem(data.message||'无法解析检索结果。');
      };
      try{worker.postMessage({id,url:indexUrl,tree,settings} satisfies QueryRequest22);}
      catch(e){clear();this.stop();fail(e);}
    });
  }
}

