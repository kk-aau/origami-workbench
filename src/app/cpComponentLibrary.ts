import type {Doc} from '../core/types';
import {preparePlacementSource} from './cpPlacement';
import {preferenceStorage} from './preferenceStorage';

export interface CPComponent {
  id:string;
  revision:number;
  updated:string;
  name:string;
  category:string;
  doc:Doc;
}
type ComponentInput=Pick<CPComponent,'name'|'category'|'doc'>;
type StoragePort=Pick<typeof preferenceStorage,'getItemAsync'|'compareAndSetAsync'>;
const key='zhezhi.cp-components.v1';
const format='zhezhi.cp-components';
const newestFirst=(a:CPComponent,b:CPComponent)=>Date.parse(b.updated)-Date.parse(a.updated);

function snapshot({name,category,doc}:ComponentInput):ComponentInput {
  if(typeof name!=='string'||!name.trim()||name.length>120||/\p{Cc}/u.test(name))
    throw Error('请填写不超过 120 字且不含控制字符的元件名称。');
  if(typeof category!=='string'||category.length>80||/\p{Cc}/u.test(category))
    throw Error('元件分类最多 80 字且不能含有控制字符。');
  const source=preparePlacementSource(doc).doc;
  if(doc.segments.some(s=>s.localCPFrame!==undefined&&(s.localCPFrame!==true||s.assignment!=='B')))
    throw Error('局部纸边标记无效。');
  if(source.segments.some(s=>!s.id.trim()||(s.a[0]===s.b[0]&&s.a[1]===s.b[1])))
    throw Error('元件包含空编号或零长度线段。');
  const title=name.trim();
  return {name:title,category:category.trim(),doc:{...source,name:title}};
}

function checked(items:CPComponent[]):CPComponent[] {
  if(!Array.isArray(items)) throw Error('元件列表无效。');
  const ids=new Set<string>();
  return items.map(item=>{
    if(!item||typeof item!=='object') throw Error('元件记录无效。');
    const {id,revision,updated}=item;
    if(typeof id!=='string'||!id.trim()||ids.has(id)||!Number.isSafeInteger(revision)||revision<1||
       typeof updated!=='string'||!Number.isFinite(Date.parse(updated))||new Date(updated).toISOString()!==updated)
      throw Error('元件编号重复或版本、时间无效。');
    ids.add(id);
    return {id,revision,updated,...snapshot(item)};
  }).sort(newestFirst);
}

function serialize(items:CPComponent[]){
  return JSON.stringify({format,version:1,items});
}

export function encodeCPComponents(items:CPComponent[]):string {
  return serialize(checked(items));
}

export function decodeCPComponents(text:string):CPComponent[] {
  try {
    const data=JSON.parse(text);
    if(data?.format!==format||data.version!==1) throw Error('请选择“我的元件”备份文件。');
    return checked(data.items);
  } catch(error) {
    throw Error('元件库读取失败，原数据已保留。'+(error instanceof Error?error.message:''));
  }
}

function withoutPrevious(items:CPComponent[],previous:CPComponent){
  const current=items.find(item=>item.id===previous.id);
  if(!current||JSON.stringify(current)!==JSON.stringify(previous))
    throw Error('元件已在其他窗口更新或删除，请刷新后重试。');
  return items.filter(item=>item.id!==previous.id);
}

export class CPComponentLibrary {
  constructor(private storage:StoragePort=preferenceStorage){}

  async list():Promise<CPComponent[]> {
    const raw=await this.storage.getItemAsync(key);
    return raw===null?[]:decodeCPComponents(raw);
  }

  private async change(apply:(items:CPComponent[])=>CPComponent[]):Promise<CPComponent[]> {
    for(let attempt=0;attempt<4;attempt++){
      const raw=await this.storage.getItemAsync(key);
      const items=raw===null?[]:decodeCPComponents(raw);
      const next=apply(items);
      if(next===items||await this.storage.compareAndSetAsync(key,raw,serialize(next))) return next;
    }
    throw Error('元件库正在被其他窗口修改，请重试。');
  }

  async save(input:ComponentInput,previous?:CPComponent):Promise<CPComponent[]> {
    const copy=snapshot(input);
    const old=previous&&checked([previous])[0];
    const id=old?.id??crypto.randomUUID();
    const revision=(old?.revision??0)+1;
    if(!Number.isSafeInteger(revision)) throw Error('元件版本号超出范围，请另存为新元件。');
    return this.change(items=>{
      const remaining=old?withoutPrevious(items,old):items;
      if(remaining.some(item=>item.id===id)) throw Error('元件编号冲突，请重试。');
      const updated=new Date().toISOString();
      return [{id,revision,updated,...copy},...remaining].sort(newestFirst);
    });
  }

  async remove(previous:CPComponent):Promise<CPComponent[]> {
    const [old]=checked([previous]);
    return this.change(items=>withoutPrevious(items,old));
  }

  async merge(incoming:CPComponent[]):Promise<CPComponent[]> {
    const entries=checked(incoming);
    return this.change(items=>{
      const existing=new Map(items.map(item=>[item.id,item]));
      const additions=entries.filter(item=>{
        const current=existing.get(item.id);
        if(!current) return true;
        if(JSON.stringify(current)!==JSON.stringify(item)) throw Error('备份与本地元件编号相同但内容不同，已取消导入。');
        return false;
      });
      return additions.length?[...additions,...items].sort(newestFirst):items;
    });
  }
}
