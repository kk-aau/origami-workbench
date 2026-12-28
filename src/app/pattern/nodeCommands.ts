import {dependencies,evaluateScalar,evaluateVariables,substituteVariable,validateName} from './expressions';
import {identities} from './fieldCommands';
import {designEdgeKey,inactiveField,independent,isRadialSource} from './methods';
import type {Mesh,PatternDocument,Scalar,Variable,XY} from './model';

export const operations={'+':'加法','-':'减法','*':'乘法','/':'除法','^':'乘方',sin:'正弦',cos:'余弦',tan:'正切',sqrt:'平方根',abs:'绝对值'};
export type Operation=keyof typeof operations;
export function operationFormula(op:Operation,a:Scalar=1,b:Scalar=1){
  return op.length===1?'('+a+')'+op+'('+b+')':op+'('+a+')';
}

// 运算模板仅是普通公式的编辑方式。复杂嵌套或非模板写法保留原文。
function operation(value:Scalar){
  if(typeof value!=='string')return;
  const binary=/^\(([^()]+)\)([+\-*/^])\(([^()]+)\)$/.exec(value);
  const unary=/^(sin|cos|tan|sqrt|abs)\(([^()]+)\)$/.exec(value);
  if(!binary&&!unary)return;
  const args=binary?[binary[1],binary[3]]:[unary![2]];
  const operands:Scalar[]=[];
  for(const text of args){
    if(text.trim()!==''&&Number.isFinite(Number(text)))operands.push(Number(text));
    else if(dependencies(text)[0]===text)operands.push(text);
    else return;
  }
  return {op:(binary?binary[2]:unary![1]) as Operation,operands};
}

export type Link={source:string;target:string;port:string};
export type Port={key:string;label:string;value:Scalar;inactive?:boolean};
export type Item={id:string;title:string;ports:Port[];variable?:Variable;op?:Operation;point?:string;locked?:boolean};
type Access=Port&{write:(value:Scalar)=>void};

// 唯一的标量入口清单。写操作只在事务副本上执行。停用的配置也要参与改名和引用检查。
function groups(doc:PatternDocument,mesh?:Mesh){
  const rows: (Omit<Item,'ports'>&{ports:Access[]})[]=[];
  function field<K extends string>(obj:Record<K,Scalar>,key:K,label:string,active=true):Access{
    return {key,label,value:obj[key],inactive:!active,write:v=>{obj[key]=v;}};
  }
  for(const variable of doc.variables){
    const {name,value}=variable, template=operation(value);
    const ports:Access[]=template?template.operands.map((arg,i)=>({
      key:i?'b':'a',label:i?'输入 B':'输入 A',value:arg,
      write:v=>{
        const args=[...template.operands];
        args[i]=v;
        variable.value=operationFormula(template.op,args[0],args[1]);
      }
    })):[field(variable,'value',typeof value==='number'?'数值':'公式')];
    rows.push({id:'v:'+name,title:name,ports,variable,op:template?.op});
  }
  const {fold:f,array:a,spiral:s}=doc;
  const local=f.method==='local',weave=f.method==='weave';
  const bands=weave&&!isRadialSource(doc);
  const twist=f.method==='uniform'||f.method==='dual'||local||(weave&&!bands);
  const special=independent(f.method);
  const sketch=doc.source==='sketch'&&!special;
  const grid=sketch&&a.kind==='grid', radial=sketch&&(a.kind==='radial'||a.kind==='spiral');
  const spiral=doc.source==='spiral'&&!special;
  rows.push({id:'fold',title:'折法参数',ports:[
    field(f,'angle',f.method==='pleat'?'方向角 °':weave?'格扭转角 °':'旋转角 °',twist||f.method==='pleat'),field(f,'scale','缩放比',twist),
    field(f,'width',f.method==='pleat'?'最小边长':weave?'织带宽比':'褶宽',bands||special||f.method==='tile'||f.method==='flagstone')
  ]},{id:'array',title:special?'行列设置':'阵列参数',ports:[
    field(a,'columns','列数',grid||special),field(a,'rows','行数',grid||special),
    field(a,'ux','U·X',grid),field(a,'uy','U·Y',grid),field(a,'vx','V·X',grid),field(a,'vy','V·Y',grid),
    field(a,'cx','中心 X',radial),field(a,'cy','中心 Y',radial),field(a,'count','数量',radial),
    field(a,'turn','步进角 °',radial),field(a,'scale','步进缩放',radial&&a.kind==='spiral')
  ]},{id:'spiral',title:'螺旋递推',ports:[
    field(s,'arms','臂数 m',spiral),field(s,'shift','错层 n',spiral),field(s,'layers','层数',spiral),field(s,'turn','步进角 θ°',spiral&&!s.align)
  ]});
  doc.points.forEach((p,i)=>rows.push({id:'point:'+p.id,point:p.id,locked:p.locked,title:'P'+(i+1)+(p.locked?' · 锁定':''),ports:[
    field(p,'x','X 坐标',sketch),field(p,'y','Y 坐标',sketch)
  ]}));
  doc.constraints.forEach((c,i)=>{
    if(c.value!==undefined)rows.push({id:'constraint:'+c.id,title:'约束 '+(i+1),ports:[
      {key:'value',label:c.kind==='angle'?'角度 °':'距离',value:c.value,inactive:!sketch,write:v=>{c.value=v;}}
    ]});
  });
  for(const [key,o] of Object.entries(f.overrides)){
    const active=f.method==='tile';
    rows.push({id:'tile:'+key,title:'逐块 · '+key,ports:[
      field(o,'width','褶宽',active),field(o,'tilt','倾角 °',active),field(o,'offset','偏移',active)
    ]});
  }
  if(f.design){
    const ids=mesh?.vertexIds?.length?identities(mesh):undefined;
    for(const [key,rule] of Object.entries(f.design.faces)){
      const ports:Access[]=[];
      for(const k of ['angle','scale'] as const){
        if(rule[k]!==undefined)ports.push({key:k,label:k==='angle'?'扭转角 °':'缩放比',value:rule[k],inactive:!local,write:v=>{rule[k]=v;}});
      }
      const index=ids?.faces.get(key);
      rows.push({id:'face:'+key,title:'局部母面 · '+(index===undefined?key:index+1),ports});
    }
    for(const kind of ['edge','band'] as const){
      const band=kind==='band';
      for(const rule of band?f.design.bands:f.design.edges){
        const {a,b}=rule,x=ids?.vertices.get(a),y=ids?.vertices.get(b);
        const ends=x===undefined||y===undefined?a+'–'+b:(x+1)+'–'+(y+1);
        rows.push({id:kind+':'+designEdgeKey(a,b),title:(band?'织带 · ':'局部共边 · ')+ends,
          ports:[field(rule,'width',band?'织带宽比':'共边宽比',band?bands:local)]});
      }
    }
  }
  if(f.remembered){
    for(const [id,value] of Object.entries(f.remembered)){
      const slot=inactiveField(f.method,id);
      if(!slot)throw Error('保留的折法参数不匹配。');
      const row=rows.find(r=>r.id===(slot.key==='rows'||slot.key==='columns'?'array':'fold'))!;
      row.ports.push({key:'remembered:'+id,label:slot.label,value,inactive:true,write:v=>{f.remembered![id]=v;}});
    }
  }
  return rows;
}

export function patternGraph(doc:PatternDocument,mesh?:Mesh){
  const items:Item[]=[],links:Link[]=[];
  for(const group of groups(doc,mesh)){
    const ports:Port[]=[];
    for(const {write,...port} of group.ports){
      if(port.inactive&&typeof port.value==='number')continue;
      ports.push(port);
      for(const source of dependencies(port.value))links.push({source,target:group.id,port:port.key});
    }
    if(ports.length)items.push({...group,ports});
  }
  return {items,links};
}

function checked(next:PatternDocument){
  const values=evaluateVariables(next.variables);
  for(const row of groups(next)){
    if(row.variable)continue;
    for(const p of row.ports){
      const value=evaluateScalar(p.value,values);
      if(!p.inactive&&['columns','rows','count','arms','shift','layers'].includes(p.key)&&!Number.isInteger(value))
        throw new Error(row.title+'的'+p.label+'需要整数');
    }
  }
  return next;
}
export function createVariable(doc:PatternDocument,variable:Variable){
  validateName(variable.name);
  return checked({...doc,variables:[...doc.variables,{...variable}]});
}
export function updateVariable(doc:PatternDocument,variable:Variable){
  if(!doc.variables.some(v=>v.name===variable.name))throw new Error('变量不存在');
  return checked({...doc,variables:doc.variables.map(v=>v.name===variable.name?{...variable}:v)});
}
export function changeOperation(doc:PatternDocument,name:string,op:Operation){
  const variable=doc.variables.find(v=>v.name===name);
  const current=variable&&operation(variable.value);
  if(!variable||!current||!Object.hasOwn(operations,op))throw new Error('请选择运算节点');
  if(op.length!==current.op.length)throw new Error('请选择输入数量相同的运算');
  return updateVariable(doc,{...variable,value:operationFormula(op,...current.operands)});
}
export function removeVariable(doc:PatternDocument,name:string){
  if(!doc.variables.some(v=>v.name===name))throw new Error('变量不存在');
  const refs=patternGraph(doc).links.find(l=>l.source===name);
  if(refs)throw new Error('请先断开「'+name+'」的输出连线');
  const layout={...doc.layout};
  delete layout['v:'+name];
  return checked({...doc,variables:doc.variables.filter(v=>v.name!==name),layout});
}
export function renameVariable(doc:PatternDocument,name:string,nextName:string){
  validateName(nextName);
  const next=structuredClone(doc),variable=next.variables.find(v=>v.name===name);
  if(!variable)throw new Error('变量不存在');
  for(const row of groups(next)){
    if(row.variable)row.variable.value=substituteVariable(row.variable.value,name,nextName);
    else for(const port of row.ports)port.write(substituteVariable(port.value,name,nextName));
  }
  variable.name=nextName;
  const old='v:'+name,position=next.layout[old];
  delete next.layout[old];
  if(position)next.layout['v:'+nextName]=position;
  return checked(next);
}
function input(doc:PatternDocument,target:string,key:string){
  const row=groups(doc).find(g=>g.id===target),p=row?.ports.find(f=>f.key===key);
  if(!p)throw new Error('请连接数值输入端口');
  if(row?.locked)throw new Error('请先解锁坐标。');
  return p;
}
export function editPort(doc:PatternDocument,target:string,port:string,value:Scalar){
  const next=structuredClone(doc);
  input(next,target,port).write(value);
  return checked(next);
}
export function connectPort(doc:PatternDocument,{source,target,port}:Link){
  if(!doc.variables.some(v=>v.name===source))throw new Error('需要从变量或运算节点输出');
  const p=input(doc,target,port);
  if(typeof p.value==='string')throw new Error('请先断开原公式或拖动连线端点重接');
  return editPort(doc,target,port,source);
}
export function unbindPort(doc:PatternDocument,target:string,port:string){
  const p=input(doc,target,port);
  return editPort(doc,target,port,evaluateScalar(p.value,evaluateVariables(doc.variables)));
}
function replaceLink(doc:PatternDocument,{source,target,port}:Link,replacement:Scalar){
  const p=input(doc,target,port);
  if(!dependencies(p.value).includes(source))throw new Error('该连线已断开');
  return editPort(doc,target,port,substituteVariable(p.value,source,replacement));
}
export function disconnectPort(doc:PatternDocument,link:Link){
  return replaceLink(doc,link,evaluateVariables(doc.variables)[link.source]);
}
export function reconnectPort(doc:PatternDocument,old:Link,link:Link){
  if(!doc.variables.some(v=>v.name===link.source))throw new Error('需要从变量或运算节点输出');
  if(old.target===link.target&&old.port===link.port)return replaceLink(doc,old,link.source);
  return connectPort(disconnectPort(doc,old),link);
}
export function moveNodes(doc:PatternDocument,positions:Record<string,XY>){
  const ids=new Set(groups(doc).map(g=>g.id));
  for(const [key,xy] of Object.entries(positions)){
    if(!ids.has(key)||!xy.every(Number.isFinite))throw new Error('无效的节点位置');
  }
  return {...doc,layout:{...doc.layout,...positions}};
}
