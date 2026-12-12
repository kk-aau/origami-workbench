import type {Address} from '../contracts';
import type {FlowRuntime,Status,Control} from '../runtime';

export const actions=['pause','resume','observe','back','replay','retry','debug-skip','stop'] as const;
export type DebugAction=typeof actions[number];
type RuntimeMode='preview'|'debug'|'learn'|'trial';
const categories=['step','edge','visit','guard','module','condition','slot','member','diagnostic','lease','target'] as const;
type Category=typeof categories[number];
const states=['active','entering','saving','paused','blocked','finished','stopped','idle','starting','waiting','delayed','completed','skipped','debug-skipped','back','replay','retry','error','exited','true','false','unknown','available','matched','resolved'] as const;
type State=typeof states[number];
export interface Detail {kind:Category;id:string;step:string;state:State;value:string;count:number}
export interface RunHeader {
 version:1;run:string;digest:string;mode:RuntimeMode;serial:number;status:Status;step:string;entry:string;visit:number;
 workspace:string;document:string;generation:number;viewport:string;window:string;count:number;timers:number;actions:DebugAction[];stamp:string;
}
export type RunReply={header:RunHeader|null;rows:Detail[];cursor:number;next:number|null};
type Snap=FlowRuntime['debugSnapshot'];
type Scope={draftId:string;owner?:string;session?:string;generation?:number};
type Source={mode:RuntimeMode;digest:string;scope:Scope};
const bytes=(v:unknown)=>new TextEncoder().encode(JSON.stringify(v)).length;
const exact=(obj:unknown,keys:string[]):obj is Record<string,unknown>=>!!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
const natural=(n:unknown)=>Number.isSafeInteger(n)&&Number(n)>=0;
const uuid=(s:unknown)=>typeof s==='string'&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s);
const code=(s:unknown)=>typeof s==='string'&&s.length<=8192&&!/[\u0000-\u001f]/.test(s);
const allowed=(a:readonly string[],v:unknown)=>a.includes(String(v))&&typeof v==='string';
const statusNames=['idle','entering','saving','active','paused','blocked','finished','stopped'];
const headerKeys=['version','run','digest','mode','serial','status','step','entry','visit','workspace','document','generation','viewport','window','count','timers','actions','stamp'];
export function validateRunReply(value:unknown,input:Record<string,unknown>):RunReply{
 const fail=()=>{throw Error('调试回执版本、分页或字段无效');};
 if(!exact(value,['header','rows','cursor','next'])||!Array.isArray(value.rows)||value.rows.length>64||!natural(value.cursor)||value.next!==null&&!natural(value.next)||bytes(value)>128*1024)throw Error('无效的调试页');
 const {header:h,rows,cursor,next}=value;
 if(h===null){if(rows.length||cursor!==0||next!==null||input.run&&input.control!=='stop')fail();return value as RunReply;}
 if(!exact(h,headerKeys)||h.version!==1||!uuid(h.run)||!uuid(h.stamp)||typeof h.digest!=='string'||!/^[a-f0-9]{64}$/.test(h.digest)||!allowed(['preview','debug','trial','learn'],h.mode)||!allowed(statusNames,h.status)||!['serial','visit','generation','count','timers'].every(k=>natural(h[k]))||!['step','entry','workspace','document','viewport','window'].every(k=>code(h[k]))||!Array.isArray(h.actions)||!h.actions.every(a=>allowed(actions,a))||bytes(h)>32768)throw Error('无效的调试摘要');
 if(input.run!==undefined&&input.run!==h.run||input.cursor!==undefined&&(cursor!==input.cursor||input.serial!==h.serial)||Number(cursor)+rows.length>Number(h.count)||next!==(Number(cursor)+rows.length<Number(h.count)?Number(cursor)+rows.length:null))fail();
 for(const row of rows)if(!exact(row,['kind','id','step','state','value','count'])||!allowed(categories,row.kind)||!allowed(states,row.state)||!code(row.id)||!code(row.step)||!code(row.value)||!natural(row.count))fail();
 return value as RunReply;
}
export const emptyView=():RunReply=>({header:null,rows:[],cursor:0,next:null});

function details(s:Snap,identity:(s:string)=>string):Detail[]{
 const rows:Detail[]=[];
 const add=(kind:Category,id:string,step:string,state:State,count=1,value='')=>rows.push({kind,id:identity(id),step:identity(step),state,value:identity(value),count});
 const step=s.stepId??'';
 const graph=s.graph;
 if(graph){
   for(const move of graph.transitions){add('visit',move.edge??'',move.from,move.action,1,'stepId' in move.to?move.to.stepId:move.to.end);
     for(const [id,ok] of Object.entries(move.guards??{}))add('guard',id,move.from,ok?'true':'false');}
   for(const [edge,count] of Object.entries(graph.edgeCounts))add('edge',edge,'','completed',count);
   for(const output of graph.outputs){add('slot',output.slot,'','available',output.segments.length,String(output.visit));
     for(const segment of output.segments)add('member',output.slot,'','available',output.visit,String(segment));}
 }else for(const item of s.linearVisits??[])add('visit','',item.from,item.action,1,item.to);
 for(const m of s.modules){for(const id of m.targets)add('target',id,step,'resolved',1,m.id);add('module',m.id,step,m.satisfied?'matched':m.state as State,m.leases,m.type);if(m.leases)add('lease',m.id,step,'active',m.leases);}
 function condition(c:NonNullable<Snap['condition']>,position:number[]){
   const truth=c.truth??c.met;
   add('condition',position.join('.'),step,truth===true?'true':truth===false?'false':'unknown',c.cursor??0,c.op);
   c.children?.forEach((child,i)=>condition(child,[...position,i]));
 }
 if(s.condition)condition(s.condition,[]);
 for(const d of s.diagnostics)add('diagnostic',d.moduleId??d.targetId??'',d.stepId??step,'error',1,d.code);
 return rows;
}

function available(mode:RuntimeMode,s?:Snap):DebugAction[]{
 if(!s||s.status==='saving')return s?[]:['stop'];
 const result:DebugAction[]=['stop'];
 if(mode!=='debug'&&mode!=='trial'||!s.address)return result;
 if(s.status==='active'){result.push('pause','observe','replay');if(mode==='debug')result.push('debug-skip');}
 if(s.status==='paused')result.push('resume','observe','replay');
 if(s.status==='blocked')result.push('retry');
 if(s.canBack&&['active','paused','blocked'].includes(s.status)&&s.diagnostics.at(-1)?.code!=='save')result.push('back');
 return result;
}

/** The owner holds the address behind a single-use control stamp. Only typed presentation fields cross the author link. */
export class AuthorRunMirror {
 readonly id=crypto.randomUUID();
 private runtime?:FlowRuntime;
 private serial=0;
 private change=-1;
 private header?:RunHeader;
 private rows:Detail[]=[];
 private address?:Address;
 private aliases=new Map<string,string>();
 // Only protocol identifiers cross the window. Legacy free-form IDs keep an opaque per-run identity.
 private identity=(value:string):string=>{
   if(!value||/^[A-Za-z0-9_][A-Za-z0-9_.:\-]{0,1023}$/.test(value))return value;
   if(value.startsWith('slot/')&&/^[A-Za-z0-9_:.\-]{1,1024}$/.test(value.slice(5)))return value;
   if(value.startsWith('instance/')&&value.length<4096){
     try{const parts:unknown=JSON.parse(value.slice(9));if(Array.isArray(parts)&&parts.length<=8&&parts.every(p=>typeof p==='string'&&/^[A-Za-z0-9_.:\-]{1,255}$/.test(p)))return value;}catch{/* A legacy identifier may contain ordinary free text. */}
   }
   let alias=this.aliases.get(value);if(!alias){alias='〔私有标识 '+(this.aliases.size+1)+'〕';this.aliases.set(value,alias);}return alias;
 };
 constructor(private source:Source){}
 owns(scope:Scope){return ['draftId','owner','session','generation'].every(key=>this.source.scope[key as keyof Scope]===scope[key as keyof Scope]);}
 attach(runtime:FlowRuntime){runtime.observeForAuthor();this.runtime=runtime;this.change=-1;this.header=undefined;}
 private sample(){
   const runtime=this.runtime;
   if(this.header&&this.change===(runtime?.debugRevision??-1))return;
   const s=runtime?.debugSnapshot,a=s?.address;this.address=a;this.change=runtime?.debugRevision??-1;this.serial++;
   this.rows=s?details(s,this.identity):[];
   this.header={version:1,run:this.id,digest:this.source.digest,mode:this.source.mode,serial:this.serial,status:s?.status??'idle',step:this.identity(s?.stepId??''),entry:this.identity(a?.stepEntryId??''),visit:s?.graph?.visit??0,workspace:this.identity(a?.workspaceId??''),document:this.identity(a?.documentRef??''),generation:a?.generation??0,viewport:this.identity(a?.viewportId??''),window:this.identity(s?.ticket?.windowId??''),count:this.rows.length,timers:s?.activeTimers??0,actions:available(this.source.mode,s),stamp:crypto.randomUUID()};
 }
 read(input:Record<string,unknown>):RunReply{
   this.sample();const header=this.header!;
   if(input.run!==undefined&&input.run!==this.id||input.cursor!==undefined&&(!natural(input.cursor)||input.serial!==this.serial||Number(input.cursor)>this.rows.length))throw Error('运行或详情页已过期，请刷新');
   const cursor=Number(input.cursor??0),rows:Detail[]=[];let size=bytes(header)+128;
   for(const row of this.rows.slice(cursor,cursor+64)){const length=bytes(row)+1;if(size+length>126*1024)break;rows.push(row);size+=length;}
   const end=cursor+rows.length;
   return validateRunReply({header,rows,cursor,next:end<this.rows.length?end:null},input);
 }
 command(input:Record<string,unknown>):DebugAction{
   this.sample();const h=this.header!,act=input.control as DebugAction;
   if(input.run!==this.id||input.stamp!==h.stamp||!h.actions.includes(act))throw Error('控制已过期或当前模式不允许，请核对当前访问');
   this.header=undefined;
   if(act!=='stop'){if(!this.runtime||!this.address)throw Error('运行入口已关闭');
     if(act==='observe')this.runtime.observeNext(this.address);else this.runtime.control(act as Control,this.address);}
   return act;
 }
}
