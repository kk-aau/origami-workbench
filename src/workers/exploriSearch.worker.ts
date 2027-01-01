import {Catalog22,readManifest22,unpack22,type Manifest22} from '../app/explori/catalog';
import type {QueryRequest22,QueryReply22} from '../app/explori/search';

let local:{catalog:Catalog22;manifest:Manifest22}|undefined;
async function read(url:string){
  if(new URL(url).origin!==self.location.origin)throw Error('检索库需要和工坊位于同一站点。');
  const res=await fetch(url,{mode:'same-origin',redirect:'error',cache:'no-cache'});
  if(!res.ok)throw Error('无法打开 22.5° 本地库，请检查资源是否完整。');
  return res;
}
async function open(url:string){
  const manifest=readManifest22(await (await read(url)).json());
  const catalog=await Catalog22.open(manifest,async part=>{
    const file=new URL(part.file,url);
    const bytes=new Uint8Array(await (await read(file.href)).arrayBuffer());
    return unpack22(bytes,part);
  });
  return {catalog,manifest};
}
self.onmessage=async({data}:MessageEvent<QueryRequest22>)=>{
  const {id,url,tree,settings}=data;
  const tell=(reply:QueryReply22)=>self.postMessage(reply);
  const progress=(message:string)=>tell({id,type:'progress',message});
  try{
    if(!local){progress('加载 22.5° 本地索引');local=await open(url);}
    const {catalog,manifest}=local;
    progress('按树形与枝长检索');
    const result=await catalog.search(tree,settings,progress);
    tell({id,type:'done',answer:{...result,total:manifest.size,groups:manifest.groups}});
  }catch(e){
    const message=e instanceof Error?e.message:String(e);
    tell({id,type:'error',message:e instanceof TypeError||e instanceof SyntaxError?'22.5° 数据读取失败，请重新检索。'+message:message});
  }
};

