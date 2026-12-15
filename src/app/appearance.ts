/** UI preferences only. Never read them from a project or write them to an export. */
export const APPEARANCE_KEY='zhezhi.appearance.v1';
export const accentChoices=[
  ['松绿','#1e6550'],['湖蓝','#1669ac'],['藤紫','#7444a0'],['枣红','#a23550'],['石墨','#4b5563']
] as const;
export const cornerChoices=[['square','利落'],['standard','标准'],['round','圆润']] as const;
export interface Appearance {
  accent:string;
  corners:typeof cornerChoices[number][0];
}
export const defaultAppearance:Readonly<Appearance>=Object.freeze({accent:accentChoices[0][1],corners:'standard'});

export function validateAppearance(value:unknown):Appearance {
  const item=value as Partial<Appearance>|null;
  if(typeof item?.accent!=='string'||!/^#[0-9a-f]{6}$/i.test(item.accent)||!item.corners||
    !cornerChoices.some(([key])=>item.corners===key))throw Error('请选择有效的主题色和控件圆角。');
  return {accent:item.accent.toLowerCase(),corners:item.corners};
}
export function decodeAppearance(raw:string|null):Appearance {
  if(raw)try{
    const parsed=JSON.parse(raw);
    if(parsed?.version===1)return validateAppearance(parsed);
  }catch{/* Leave unreadable data on disk until the user explicitly changes it. */}
  return defaultAppearance;
}

type RGB=[number,number,number];
function rgb(color:string):RGB{
  return [parseInt(color.slice(1,3),16),parseInt(color.slice(3,5),16),parseInt(color.slice(5,7),16)];
}
function luminance(color:RGB){
  const [r,g,b]=color.map(value=>{const n=value/255;return n<=.04045?n/12.92:((n+.055)/1.055)**2.4;});
  return r*.2126+g*.7152+b*.0722;
}
export function contrastRatio(a:string,b:string){
  const x=luminance(rgb(a)),y=luminance(rgb(b));
  return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
}
/** Derive both variants from the chosen swatch. The same accent is used as text
 * on tinted controls and as the fill under a high-contrast button label. */
export function accentPalette(color:string){
  if(!/^#[0-9a-f]{6}$/i.test(color))throw Error('主题色格式无效。');
  const source=rgb(color);
  function readable(dark:boolean){
    const end=dark?255:0;
    for(let i=0;i<=100;i++){
      const result='#'+source.map(channel=>Math.round(channel+(end-channel)*i/100).toString(16).padStart(2,'0')).join('');
      if(contrastRatio(result,dark?'#14271e':'#ffffff')>=(dark?8:6))return result;
    }
    return dark?'#ffffff':'#000000';
  }
  return {light:readable(false),dark:readable(true)};
}
