import type {Assignment} from './types';

export type SVGAttributes=Record<string,string>;
type Style=Partial<Record<'stroke'|'stroke-opacity'|'stroke-width'|'color'|'display'|'visibility'|'opacity',string>>;

const properties=['stroke','stroke-opacity','stroke-width','color','display','visibility','opacity'] as const;
const names=new Map(Object.entries({
  red:'#ff0000',blue:'#0000ff',black:'#000000',white:'#ffffff',cyan:'#00ffff',aqua:'#00ffff',
  gray:'#808080',grey:'#808080',green:'#008000',lime:'#00ff00',orange:'#ffa500',navy:'#000080',
  darkred:'#8b0000',darkblue:'#00008b',teal:'#008080',silver:'#c0c0c0',magenta:'#ff00ff'
}));
// Match both the workbench paint palette and its CP processing palette.
// Explicit assignments take precedence, including black-and-white exports.
const assignments=new Map<string,Assignment>([
  ['#ff0000','M'],['#0000ff','V'],['#000000','B'],['#00ffff','A'],['#64c8c8','A'],
  ['#b23d42','M'],['#315ebe','V'],['#2a3c34','B'],['#60938d','A'],['#997327','U'],['#869085','F'],
  ['#c54248','M'],['#3568c7','V'],['#354b40','B'],['#21969b','A'],['#8b6a46','U'],['#6b8191','F'],
]);

function declarations(text:string):Style{
  const result:Style={};
  for(const prop of text.split(';')){
    const i=prop.indexOf(':');
    if(i<0)continue;
    const key=prop.slice(0,i).trim().toLowerCase();
    const field=properties.find(p=>p===key);
    if(field)result[field]=prop.slice(i+1).trim().replace(/\s*!important\s*$/i,'');
  }
  return result;
}

/** Only static, local paint rules. Never install CSS or SVG into a document. */
export function svgStyleRules(styles:string[]){
  const rules:{tag:string;id:string;classes:string[];weight:number;values:Style}[]=[];
  let ignored=false;
  for(const sheet of styles){
    for(const block of sheet.replace(/\/\*[\s\S]*?\*\//g,'').split('}')){
      const start=block.indexOf('{');if(start<0)continue;
      const values=declarations(block.slice(start+1));
      if(!Object.keys(values).length)continue;
      for(const selector of block.slice(0,start).split(',')){
        const part=selector.trim();
        if(!/^(?:[a-zA-Z][\w-]*|\*)?(?:[.#][\w-]+)*$/.test(part)||!part){ignored=true;continue;}
        const tag=part.match(/^[a-zA-Z][\w-]*/)?.[0]??'';
        const id=part.match(/#([\w-]+)/)?.[1]??'';
        const classes=Array.from(part.matchAll(/\.([\w-]+)/g),m=>m[1]);
        rules.push({tag,id,classes,values,weight:(id?100:0)+10*classes.length+(tag?1:0)});
      }
    }
  }
  rules.sort((a,b)=>a.weight-b.weight);
  function resolve(tag:string,attrs:SVGAttributes,parent:Style){
    const result:Style={...parent};
    delete result.opacity;delete result.display;
    for(const prop of properties)if(attrs[prop]!==undefined&&attrs[prop]!=='inherit')result[prop]=attrs[prop];
    if(rules.length){
      const classes=(attrs.class??'').split(/\s+/);
      for(const rule of rules){
        if(rule.tag&&rule.tag!==tag||rule.id&&rule.id!==attrs.id||rule.classes.some(c=>!classes.includes(c)))continue;
        Object.assign(result,rule.values);
      }
    }
    if(attrs.style)Object.assign(result,declarations(attrs.style));
    return result;
  }
  return {resolve,ignored};
}

export function strokeColor(style:Style):string|null{
  let color=style.stroke?.trim().toLowerCase();
  if(color==='currentcolor')color=style.color?.trim().toLowerCase()||'#000000';
  if(!color||color==='none'||color==='transparent'||parseFloat(style['stroke-opacity']??'1')<=0||
    parseFloat(style['stroke-width']??'1')<=0)return null;
  if(names.has(color))return names.get(color)!;
  if(/^#[\da-f]{3,4}$/.test(color))color='#'+color.slice(1).split('').map(c=>c+c).join('');
  if(/^#[\da-f]{8}$/.test(color))return color.endsWith('00')?null:color.slice(0,7);
  if(/^#[\da-f]{6}$/.test(color))return color;
  const body=/^rgba?\(([^()]+)\)$/.exec(color)?.[1];
  if(body){
    const components=body.trim().split(/[\s,/]+/);
    if(components[3]&&parseFloat(components[3])<=0)return null;
    if(components.length===3||components.length===4){
      const rgb=components.slice(0,3).map(raw=>raw.endsWith('%')?Number(raw.slice(0,-1))*255/100:Number(raw));
      if(rgb.every(Number.isFinite))return '#'+rgb.map(n=>Math.round(Math.max(0,Math.min(255,n))).toString(16).padStart(2,'0')).join('');
    }
  }
  // Visible stroke whose colour is not representable as solid RGB.
  return '';
}

export function svgAssignment(color:string,explicit?:string):Assignment{
  if(explicit!==undefined){
    const value=explicit.trim().toUpperCase();
    if(!['M','V','B','A','F','U'].includes(value))throw Error('SVG 折痕类型无效。');
    return value as Assignment;
  }
  const known=assignments.get(color);
  if(known)return known;
  if(color){
    const r=parseInt(color.slice(1,3),16),g=parseInt(color.slice(3,5),16),b=parseInt(color.slice(5,7),16);
    if(r>=120&&r>g*1.7&&r>b*1.7)return 'M';
    if(b>=110&&b>g*1.5&&b>r*1.5)return 'V';
    if(g>r+50&&b>r+50&&Math.abs(g-b)<35)return 'A';
  }
  return 'U';
}
