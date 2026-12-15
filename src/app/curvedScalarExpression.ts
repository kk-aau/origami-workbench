export const finite=(x:unknown):x is number=>typeof x==='number'&&Number.isFinite(x);
export const sumExact=(numbers:number[])=>{const partials:number[]=[];for(let x of numbers){let i=0;
  for(let y of partials){if(Math.abs(x)<Math.abs(y))[x,y]=[y,x];const hi=x+y,lo=y-(hi-x);if(lo)partials[i++]=lo;x=hi;}partials.length=i;partials.push(x);
  }return partials.reduceRight((s,x)=>s+x,0);};
export function invalidLinkedExpression():never{throw Error('通用关联曲线的表达式、原生根、单纸来源或几何回读不一致。');}
/** No eval/Function: a small, independent scalar parser and Taylor evaluator. */
export class GenericTaylor{
  constructor(readonly c:number[]){}
  constant(x:number){return new GenericTaylor([x,...this.c.slice(1).map(()=>0)]);}
  other(x:number|GenericTaylor){return typeof x==='number'?this.constant(x):x;}
  add(x:number|GenericTaylor){const b=this.other(x);return new GenericTaylor(this.c.slice(0,b.c.length).map((v,i)=>v+b.c[i]));}
  neg(){return new GenericTaylor(this.c.map(x=>-x));}
  sub(x:number|GenericTaylor){return this.add(this.other(x).neg());}
  mul(x:number|GenericTaylor){const b=this.other(x),n=Math.min(this.c.length,b.c.length);
    return new GenericTaylor(Array.from({length:n},(_,j)=>this.c.slice(0,j+1).reduce((s,v,k)=>s+v*b.c[j-k],0)));}
  inv(){if(this.c[0]===0||!Number.isFinite(1/this.c[0]))invalidLinkedExpression();const c=[1/this.c[0]];
    for(let n=1;n<this.c.length;n++)c.push(-this.c.slice(1,n+1).reduce((s,v,k)=>s+v*c[n-k-1],0)/this.c[0]);return new GenericTaylor(c);}
  div(x:number|GenericTaylor){return this.mul(this.other(x).inv());}
  pow(n:number):GenericTaylor{if(n<0)return this.inv().pow(-n);let x=this.constant(1);for(let i=0;i<n;i++)x=x.mul(this);return x;}
  derivative(){if(this.c.length<2)invalidLinkedExpression();return new GenericTaylor(this.c.slice(1).map((x,i)=>x*(i+1)));}
  sincos(){const s=[Math.sin(this.c[0])],c=[Math.cos(this.c[0])];for(let n=1;n<this.c.length;n++){
    s.push(this.c.slice(1,n+1).reduce((v,x,k)=>v+(k+1)*x*c[n-k-1],0)/n);
    c.push(-this.c.slice(1,n+1).reduce((v,x,k)=>v+(k+1)*x*s[n-k-1],0)/n);
  }return [new GenericTaylor(s),new GenericTaylor(c)] as const;}
  tan(){const [s,c]=this.sincos();return s.div(c);}
  atan(){if(this.c.length===1)return new GenericTaylor([Math.atan(this.c[0])]);
    const d=this.derivative().div(this.mul(this).add(1));return new GenericTaylor([Math.atan(this.c[0]),...d.c.map((x,i)=>x/(i+1))]);}
  sqrt(){if(this.c[0]<=0)invalidLinkedExpression();const c=[Math.sqrt(this.c[0])];for(let n=1;n<this.c.length;n++)
    c.push((this.c[n]-c.slice(1,n).reduce((s,x,k)=>s+x*c[n-k-1],0))/(2*c[0]));return new GenericTaylor(c);}
  exp(){const c=[Math.exp(this.c[0])];for(let n=1;n<this.c.length;n++)
    c.push(this.c.slice(1,n+1).reduce((s,x,k)=>s+(k+1)*x*c[n-k-1],0)/n);return new GenericTaylor(c);}
  log(){if(this.c[0]<=0)invalidLinkedExpression();if(this.c.length===1)return new GenericTaylor([Math.log(this.c[0])]);
    const d=this.derivative().div(this);return new GenericTaylor([Math.log(this.c[0]),...d.c.map((x,i)=>x/(i+1))]);}
}
type Node={kind:'constant';value:number}|{kind:'variable'}|{kind:'unary';minus:boolean;a:Node}|
  {kind:'binary';op:string;a:Node;b:Node}|{kind:'call';name:string;a:Node};
type AffineParts={offsets:number[];dynamic:GenericTaylor};
type CompiledExpression=((u:GenericTaylor)=>GenericTaylor)&{parts:(u:GenericTaylor)=>AffineParts};

export function compileGenericExpression(source:string,variable:'u'|'s'):CompiledExpression{
  if(typeof source!=='string'||!source.length||source.length>240)throw Error('表达式须为 1–240 字符。');
  const tokens:string[]=[],names:Record<string,string>={Sin:'sin',Cos:'cos',Tan:'tan',ArcTan:'atan',Sqrt:'sqrt',Exp:'exp',Log:'log',Pi:'pi',E:'e','[':'(',']':')','^':'**'};let offset=0;
  while(offset<source.length){const m=/^\s*(\*\*|\d+(?:\.\d*)?(?:[eE][+-]?\d+)?|\.\d+(?:[eE][+-]?\d+)?|[A-Za-z_]\w*|[\[\]()+*/^,-])/.exec(source.slice(offset));
    if(!m){if(source.slice(offset).trim()==='')break;throw Error('表达式包含不允许的字符。');}
    const token=names[m[1]]??m[1],previous=tokens.at(-1),word=(x:string)=>/^(?:[A-Za-z_]|\d|\.)/.test(x);
    if(previous&&(word(previous)||previous===')')&&(word(token)||token==='(')&&!(['sin','cos','tan','atan','sqrt','exp','log'].includes(previous)&&token==='('))tokens.push('*');
    tokens.push(token);offset+=m[0].length;}
  let position=0,count=0;
  const peek=()=>tokens[position],take=()=>tokens[position++];
  const node=<T extends Node>(x:T):T=>{if(++count>96)throw Error('表达式过于复杂。');return x;};
  const integer=(n:Node):number=>{if(n.kind==='constant'&&Number.isInteger(n.value))return n.value;
    if(n.kind==='unary'&&n.a.kind==='constant'&&Number.isInteger(n.a.value))return n.minus?-n.a.value:n.a.value;
    throw Error('** 只允许 −8…8 的整数常数幂。');};
  const atom=():Node=>{const t=take();if(t==='('){const x=add();if(take()!==')')throw Error('表达式括号不匹配。');return x;}
    if(/^(?:\d|\.)/.test(t??'')){const v=Number(t);if(!finite(v)||Math.abs(v)>1e12)throw Error('表达式常数超出范围。');return node({kind:'constant',value:v});}
    if(t===variable)return node({kind:'variable'});
    if(t==='pi'||t==='e')return node({kind:'constant',value:t==='pi'?Math.PI:Math.E});
    if(['sin','cos','tan','atan','sqrt','exp','log'].includes(t)&&take()==='('){const a=add();if(take()!==')')throw Error('函数须使用一个标量参数。');return node({kind:'call',name:t,a});}
    throw Error(`只允许变量 ${variable}、pi/e 与白名单标量函数。`);};
  const power=():Node=>{let a=atom();if(peek()==='**'){take();const b=unary();if(Math.abs(integer(b))>8)throw Error('整数幂超出 −8…8。');a=node({kind:'binary',op:'**',a,b});}return a;};
  const unary=():Node=>{if(peek()==='+'||peek()==='-'){const minus=take()==='-';return node({kind:'unary',minus,a:unary()});}return power();};
  const multiply=():Node=>{let a=unary();while(peek()==='*'||peek()==='/'){const op=take();a=node({kind:'binary',op,a,b:unary()});}return a;};
  const add=():Node=>{let a=multiply();while(peek()==='+'||peek()==='-'){const op=take();a=node({kind:'binary',op,a,b:multiply()});}return a;};
  const ast=add();if(position!==tokens.length)throw Error('表达式包含未使用的语法。');
  const evaluate=(u:GenericTaylor)=>{const visit=(n:Node):GenericTaylor=>{if(n.kind==='constant')return u.constant(n.value);if(n.kind==='variable')return u;
    if(n.kind==='unary'){const a=visit(n.a);return n.minus?a.neg():a;}if(n.kind==='call'){const a=visit(n.a);
      if(n.name==='sin')return a.sincos()[0];if(n.name==='cos')return a.sincos()[1];return a[n.name as 'tan'|'atan'|'sqrt'|'exp'|'log']();}
    const a=visit(n.a);if(n.op==='**')return a.pow(integer(n.b));const b=visit(n.b);
    return n.op==='+'?a.add(b):n.op==='-'?a.sub(b):n.op==='*'?a.mul(b):a.div(b);};
    const r=visit(ast);if(!r.c.every(finite))invalidLinkedExpression();return r;};
  const parts=(u:GenericTaylor):AffineParts=>{
    type Parts={offsets:number[];dynamic:GenericTaylor|null};
    const dynamicAdd=(a:GenericTaylor|null,b:GenericTaylor|null)=>a===null?b:b===null?a:a.add(b),total=(p:Parts)=>(p.dynamic??u.constant(0)).add(sumExact(p.offsets));
    const multiply=(a:Parts,b:Parts):Parts=>{let offsets=a.offsets.flatMap(x=>b.offsets.map(y=>x*y));let dynamic:GenericTaylor|null=null;
      if(a.dynamic)dynamic=a.dynamic.mul(sumExact(b.offsets));if(b.dynamic)dynamic=dynamicAdd(dynamic,b.dynamic.mul(sumExact(a.offsets)));
      if(a.dynamic&&b.dynamic)dynamic=dynamicAdd(dynamic,a.dynamic.mul(b.dynamic));if(offsets.length>256)offsets=[sumExact(offsets)];return {offsets,dynamic};};
    const visit=(n:Node):Parts=>{if(n.kind==='constant')return {offsets:[n.value],dynamic:null};if(n.kind==='variable')return {offsets:[],dynamic:u};
      if(n.kind==='unary'){const p=visit(n.a);return n.minus?{offsets:p.offsets.map(x=>-x),dynamic:p.dynamic?.neg()??null}:p;}
      if(n.kind==='call'){const x=total(visit(n.a)),dynamic=n.name==='sin'?x.sincos()[0]:n.name==='cos'?x.sincos()[1]:x[n.name as 'tan'|'atan'|'sqrt'|'exp'|'log']();return {offsets:[],dynamic};}
      const a=visit(n.a);if(n.op==='**'){const exponent=integer(n.b);if(exponent<0)return {offsets:[],dynamic:total(a).pow(exponent)};
        let r:Parts={offsets:[1],dynamic:null};for(let k=0;k<exponent;k++)r=multiply(r,a);return r;}
      const b=visit(n.b);
      if(n.op==='+')return {offsets:[...a.offsets,...b.offsets],dynamic:dynamicAdd(a.dynamic,b.dynamic)};
      if(n.op==='-')return {offsets:[...a.offsets,...b.offsets.map(x=>-x)],dynamic:dynamicAdd(a.dynamic,b.dynamic?.neg()??null)};
      if(n.op==='*')return multiply(a,b);
      if(b.dynamic===null){const denominator=sumExact(b.offsets);if(denominator===0)invalidLinkedExpression();return {offsets:a.offsets.map(x=>x/denominator),dynamic:a.dynamic?.div(denominator)??null};}
      return {offsets:[],dynamic:total(a).div(total(b))};};
    const p=visit(ast);return {offsets:p.offsets,dynamic:p.dynamic??u.constant(0)};
  };
  return Object.assign(evaluate,{parts});
}
