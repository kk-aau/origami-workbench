import {XMLParser,XMLValidator} from 'fast-xml-parser';
import type {PixelRect} from '../core/rasterBounds';

/** The source stays intact for editing. Cropping changes only its viewport. */
export interface PhotoIllustrationArtwork {svg:string;box:PixelRect}
type XMLNode=Record<string,unknown>&{':@'?:Record<string,string>};
const compiled=new WeakMap<PhotoIllustrationArtwork,{source:string;ink:string}>();
const svgNS='http://www.w3.org/2000/svg';
const decimal=String.raw`(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?`;
const number=new RegExp(`^${decimal}$`,'i');
const coordinate=new RegExp(`^[+-]?${decimal}$`,'i');
const translate=new RegExp(String.raw`^translate\(\s*[+-]?${decimal}(?:\s*,\s*|\s+)[+-]?${decimal}\s*\)$`,'i');
const names=/^[A-Za-z][A-Za-z0-9_-]*$/;
const paint=/^(?:none|#[\da-f]{6})$/i;
const rule=/^(?:evenodd|nonzero)$/;
const localPaint=/^url\(#[A-Za-z][A-Za-z0-9_-]*\)$/;
const allowed:Record<string,RegExp>={
  id:names,d:/^[MLZmlz\d.,+\seE-]+$/,fill:paint,stroke:paint,opacity:number,
  'stroke-opacity':number,'fill-opacity':number,'stroke-width':number,'fill-rule':rule,'clip-rule':rule,
  'stroke-linejoin':/^(?:round|miter|bevel)$/,'stroke-linecap':/^(?:round|butt|square)$/,
  'clip-path':localPaint,
};
const gradientAttrs:Record<string,RegExp>={id:names,gradientUnits:/^userSpaceOnUse$/,x1:coordinate,y1:coordinate,x2:coordinate,y2:coordinate};
const stopAttrs:Record<string,RegExp>={offset:number,'stop-color':/^#[\da-f]{6}$/i,'stop-opacity':number};
function invalid():never {throw Error('照片折图包含无效或不支持的 SVG 内容。');}
function readSource(svg:string){
  if(typeof svg!=='string'||!svg||/<!|<\?/.test(svg)||XMLValidator.validate(svg)!==true)invalid();
  const nodes=new XMLParser({preserveOrder:true,ignoreAttributes:false,attributeNamePrefix:'',parseTagValue:false,parseAttributeValue:false}).parse(svg) as XMLNode[];
  const root=nodes[0],attrs=root?.[':@'];
  if(nodes.length!==1||!Array.isArray(root.svg)||attrs?.xmlns!==svgNS||Object.keys(attrs).some(k=>!['xmlns','width','height','viewBox'].includes(k)))invalid();
  const bounds=attrs.viewBox?.trim().split(/[ ,]+/).map(Number);
  if(bounds?.length!==4||!bounds.every(Number.isFinite)||bounds[2]<=0||bounds[3]<=0)invalid();
  const ids=new Map<string,string>(),refs:{id:string;tag:string}[]=[];
  // Serialize only the paths, clip definitions and paint used by the photo
  // engine. Imported projects pass through the same check in workers and UI.
  function ink(node:XMLNode,parent:string):string{
    const tag=Object.keys(node).find(k=>k!==':@');
    if(!tag)invalid();
    if(tag==='title'||tag==='#text'&&!String(node[tag]).trim())return '';
    if(!['defs','clipPath','g','path','linearGradient','stop'].includes(tag)||!Array.isArray(node[tag]))invalid();
    if(tag==='linearGradient'&&parent!=='defs'||tag==='stop'&&parent!=='linearGradient')invalid();
    const attrs=tag==='linearGradient'?gradientAttrs:tag==='stop'?stopAttrs:allowed;
    const attributes=Object.entries(node[':@']??{}).map(([name,value])=>{
      if(typeof value!=='string')invalid();
      if(name==='fill'&&(tag==='path'||tag==='g')&&localPaint.test(value)){
        refs.push({id:value.slice(5,-1),tag:'linearGradient'});
      }else if(!(tag==='path'&&name==='transform'&&translate.test(value))&&
        !(Object.hasOwn(attrs,name)&&attrs[name].test(value)))invalid();
      if(name==='id'){if(ids.has(value))invalid();ids.set(value,tag);}
      if(name==='clip-path')refs.push({id:value.slice(5,-1),tag:'clipPath'});
      return ` ${name}="${value}"`;
    }).join('');
    return `<${tag}${attributes}>${(node[tag] as XMLNode[]).map(child=>ink(child,tag)).join('')}</${tag}>`;
  }
  const body=(root.svg as XMLNode[]).map(node=>ink(node,'svg')).join('');
  if(!body.includes('<path')||refs.some(ref=>ids.get(ref.id)!==ref.tag))invalid();
  return {ink:body,box:{x:bounds[0],y:bounds[1],width:bounds[2],height:bounds[3]}};
}
export function parsePhotoIllustration(svg:string):PhotoIllustrationArtwork{
  const parsed=readSource(svg),art={svg,box:parsed.box};
  compiled.set(art,{source:svg,ink:parsed.ink});
  return art;
}
export function validatePhotoIllustration(raw:unknown):asserts raw is PhotoIllustrationArtwork{
  const art=raw as PhotoIllustrationArtwork,box=art?.box;
  if(!box||![box.x,box.y,box.width,box.height].every(Number.isFinite)||box.width<=0||box.height<=0||typeof art.svg!=='string')invalid();
  if(compiled.get(art)?.source!==art.svg)compiled.set(art,{source:art.svg,ink:readSource(art.svg).ink});
}
let serial=0;
export function photoIllustrationSVG(art:PhotoIllustrationArtwork,x:number,y:number,width:number,height:number){
  validatePhotoIllustration(art);
  const {box}=art,prefix='photo-'+(++serial)+'-';
  const body=compiled.get(art)!.ink.replace(/ id="([^"]+)"/g,(_,id)=>` id="${prefix}${id}"`)
    .replace(/url\(#([^)]+)\)/g,(_,id)=>`url(#${prefix}${id})`);
  return `<svg xmlns="${svgNS}" x="${x}" y="${y}" width="${width}" height="${height}" viewBox="${box.x} ${box.y} ${box.width} ${box.height}" preserveAspectRatio="none" fill="#000000" stroke="none" overflow="hidden">${body}</svg>`;
}
