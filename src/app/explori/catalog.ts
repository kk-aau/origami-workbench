import {gunzipSync} from 'fflate';
import {validateCandidate22} from './document';
import {rank,mergedEdges,type MatchCandidate} from './rank';
import {group22,type Query22,type Branch22,type Candidate22,type Result22,type Symmetry22} from './protocol';

export type Part22={file:string;sha256:string;bytes:number;raw:number};
export type Manifest22={version:1;revision:string;size:number;batch:number;groups:Record<string,number>;index:Part22;chunks:Part22[]};
interface Row22 extends MatchCandidate {key:string;n:number;symmetry:Symmetry22;index:number}
export type Inflate22=(item:Part22)=>Promise<Uint8Array>;
const decoder=new TextDecoder('utf-8',{fatal:true});
function check(value:unknown,message='22.5° 本地索引不完整，请重新载入。'):asserts value{
  if(!value)throw Error(message);
}
const pos=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>0;
const group=/^[2-5]-(book|diag|none)$/;
export function readManifest22(value:unknown):Manifest22{
  const v=value as Manifest22;
  check(v&&v.version===1&&/^[a-f\d]{40}$/.test(v.revision)&&pos(v.size)&&pos(v.batch)&&
    Array.isArray(v.chunks)&&v.chunks.length===Math.ceil(v.size/v.batch)&&v.groups&&typeof v.groups==='object');
  let count=0;
  for(const [key,n] of Object.entries(v.groups)){check(group.test(key)&&pos(n));count+=n;}
  check(count===v.size);
  function part(file:Part22,name:string){
    check(file&&file.file===name&&pos(file.bytes)&&pos(file.raw)&&/^[a-f\d]{64}$/.test(file.sha256));
  }
  part(v.index,'vectors.bin');
  v.chunks.forEach((chunk,i)=>part(chunk,'patterns-'+String(i).padStart(4,'0')+'.bin'));
  return v;
}

/** The installed catalogue is immutable. Reject a mixed set of pages from a
 * stale browser cache before interpreting coordinates or accepting a match. */
export async function unpack22(data:Uint8Array,part:Part22):Promise<Uint8Array>{
  check(data.byteLength===part.bytes&&data.length>18,'22.5° 数据分片长度不符，请重新载入。');
  if(globalThis.crypto?.subtle){
    const digest=await crypto.subtle.digest('SHA-256',data.slice());
    const hash=Array.from(new Uint8Array(digest),a=>a.toString(16).padStart(2,'0')).join('');
    check(part.sha256===hash,'22.5° 数据分片与索引版本不一致，请重新载入。');
  }
  const out=gunzipSync(data);
  check(out.length===part.raw);
  return out;
}
function index22(bytes:Uint8Array,manifest:Manifest22){
  const buf=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),end=4+buf.getUint32(0,true);
  check(end+manifest.size*256===bytes.byteLength);
  const rows:unknown=JSON.parse(decoder.decode(bytes.subarray(4,end)));
  check(Array.isArray(rows)&&rows.length===manifest.size);
  const ids=new Set<string>(),counts=new Map<string,number>();
  const result:Row22[]=rows.map((r,i)=>{
    check(Array.isArray(r)&&r.length===4);
    const [id,n,symmetry,edges]=r;
    const key=group22(n,symmetry);
    check(typeof id==='string'&&/^[a-f\d]{20}$/.test(id)&&!ids.has(id)&&pos(n)&&group.test(key)&&pos(edges));
    ids.add(id);counts.set(key,(counts.get(key)??0)+1);
    const vector=new Float32Array(64);
    for(let j=0;j<64;j++){
      vector[j]=buf.getFloat32(end+(i*64+j)*4,true);
      check(vector[j]>=0&&vector[j]<=1&&(j===0||vector[j]>=vector[j-1]));
    }
    check(vector[63]===1);
    return {id,n,symmetry,key,edges,index:i,hash:id,vector};
  });
  check(Object.entries(manifest.groups).every(([key,size])=>counts.get(key)===size));
  return result;
}
function decodePattern(raw:unknown,row:Row22){
  check(Array.isArray(raw)&&raw.length===4);
  const [tree,points,creases,tiling]=raw;
  check([tree,points,creases,tiling].every(Array.isArray));
  const point=(id:number)=>{
    check(Number.isSafeInteger(id)&&Array.isArray(points[id])&&points[id].length===2);
    return points[id];
  };
  const candidate:unknown={id:row.id,n:row.n,symmetry:row.symmetry,tree,
    cp:creases.map(([type,u,v]:number[])=>[type,...point(u),...point(v)]),
    tiles:tiling.map(([u,v]:number[])=>[...point(u),...point(v)])};
  validateCandidate22(candidate);
  check(mergedEdges(candidate.tree)===row.edges);
  return candidate;
}

export class Catalog22{
  private constructor(private manifest:Manifest22,private rows:Row22[],private inflate:Inflate22){}
  static async open(manifest:Manifest22,inflate:Inflate22){
    const data=readManifest22(manifest);
    return new Catalog22(data,index22(await inflate(data.index),data),inflate);
  }
  private chunks=new Map<number,unknown[]>();
  private async read(chunk:number){
    const cached=this.chunks.get(chunk);
    if(cached){
      this.chunks.delete(chunk);this.chunks.set(chunk,cached);
      return cached;
    }
    const {size,batch,chunks}=this.manifest;
    const input=await this.inflate(chunks[chunk]);
    const list:unknown=JSON.parse(decoder.decode(input));
    check(Array.isArray(list)&&list.length===Math.min(batch,size-chunk*batch));
    // Bound the working set, never the search domain.
    if(this.chunks.size>=8)this.chunks.delete(this.chunks.keys().next().value!);
    this.chunks.set(chunk,list);
    return list;
  }
  async search(tree:Branch22[],query:Query22,progress?:(text:string)=>void){
    const groups=new Set(query.groups);
    check(groups.size&&[...groups].every(k=>group.test(k)),'请至少选择一个检索分组。');
    check(pos(query.limit)&&query.limit<=100&&pos(query.pool)&&query.pool<=1000,'搜索数量或精排范围无效。');
    const pool=this.rows.filter(row=>groups.has(row.key));
    check(pool.length,'所选分组暂无本地候选。');
    const results=rank(tree,pool,query.limit,query.pool);
    const records=new Map(pool.map(row=>[row.id,row]));
    const ranked:Result22[]=Array(results.length);
    const jobs=new Map<number,number[]>();
    results.forEach(({id},i)=>{
      const index=Math.floor(records.get(id)!.index/this.manifest.batch);
      const target=jobs.get(index)??[];target.push(i);jobs.set(index,target);
    });
    let done=0;
    const iter=jobs.entries();
    const load=async()=>{
      for(const [index,positions] of iter){
        const rows=await this.read(index);
        for(const i of positions){
          const {id,...metrics}=results[i],row=records.get(id)!;
          ranked[i]={...metrics,candidate:decodePattern(rows[row.index%this.manifest.batch],row)};
        }
        done+=positions.length;
        progress?.('读取候选 '+done+' / '+ranked.length);
      }
    };
    await Promise.all(Array.from({length:Math.min(jobs.size,4)},load));
    return {items:ranked,count:pool.length};
  }
}

