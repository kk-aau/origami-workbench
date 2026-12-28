import type {NumberOrigamiModel} from './numberOrigamiPaper';
import {numberFoldGuide} from './numberOrigamiDisplay';
import {numberPaperGuide as guide} from './numberOrigamiPaperGuide';

// A4 landscape, five drawing units per millimetre. Keep the CP square and
// place every label outside the paper so the drawing can also be traced.
const side=900,edge='#243b35',muted='#52665f';

function grid(n:number){
  let lines='',labels='';
  for(let i=0;i<=n;i++){
    const at=side*i/n;
    if(i&&i<n)lines+=`M${at} 0V${side}M0 ${at}H${side}`;
    labels+=`<text x="${at}" y="-14">${i}</text><text x="${at}" y="${side+27}">${i}</text>
      <text x="-24" y="${at+6}">${i}</text><text x="${side+24}" y="${at+6}">${i}</text>`;
  }
  return `<path d="${lines}" stroke="#ced9d4" stroke-width="1"/>
    <g fill="${muted}" font-family="Arial, sans-serif" font-size="17" text-anchor="middle">${labels}</g>`;
}

function creases({doc,divisions}:NumberOrigamiModel){
  const paths={B:'',M:'',V:''};
  for(const {a,b,assignment} of doc.segments){
    if(assignment==='M'||assignment==='V'||assignment==='B')paths[assignment]+=`M${a}L${b}`;
  }
  // Keep the original endpoints in document coordinates. Each valley has
  // visible dashes at both ends, even on a centre-to-corner half diagonal.
  const scale=side/doc.paper.width,unit=doc.paper.width/divisions;
  return `<g id="cp" transform="translate(75 75)">
    ${grid(divisions)}
    <g transform="scale(${scale})" fill="none" stroke-width="${2/scale}">
      <path id="mountain" stroke="${guide.mountain}" d="${paths.M}"/>
      <path id="valley" stroke="${guide.valley}" stroke-dasharray="${unit*.19} ${unit*.09}" d="${paths.V}"/>
      <path id="boundary" stroke="${edge}" stroke-width="${2.5/scale}" d="${paths.B}"/>
    </g>
  </g>`;
}

function folded({width,height,triangles}:NumberOrigamiModel['surface']){
  const dx=[0,1,1,0],dy=[0,0,1,1];
  let ink='',paper='';
  for(const {x,y,d,dark} of triangles){
    const next=(d+1)%4;
    const triangle=`M${x+dx[d]} ${y+dy[d]}L${x+dx[next]} ${y+dy[next]}L${x+.5} ${y+.5}Z`;
    if(dark)ink+=triangle;
    else paper+=triangle;
  }
  return `<g id="folded" transform="translate(0 120) scale(${390/width})">
    <path fill="${guide.background}" d="${paper}"/>
    <path fill="${guide.ink}" d="${ink}"/>
    <rect width="${width}" height="${height}" fill="none" stroke="#8ba099" stroke-width=".05"/>
  </g>`;
}

function swatch(x:number,front:boolean){
  const {ink,background,face,opposite}=guide;
  return `<g transform="translate(${x} 380)">
    <path d="M0 0H170V130L130 170H0Z" fill="${front?ink:background}" stroke="#8ba099" stroke-width="1.5"/>
    <path d="M130 170V130H170Z" fill="${front?background:ink}"/>
    <text x="85" y="208" text-anchor="middle">${front?'正面 · '+face:'反面 · '+opposite}</text>
  </g>`;
}

/** Standalone reference sheet for a verified four-digit design. */
export function numberOrigamiSheet(model:NumberOrigamiModel):string{
  const {text,divisions,maxDepth,doc}=model;
  const {ink,mountain,valley,instruction}=guide;
  const positions=numberFoldGuide(model);
  const [sizeY,printY,spacingY]=positions?[820,855,890]:[837,884,931];
  const printedSide=side/5,spacing=printedSide/divisions;
  const printedCell=Number(spacing.toFixed(3))===spacing?String(spacing):'约 '+spacing.toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1485 1050"
    xml:lang="zh-CN" font-family="Microsoft YaHei, sans-serif" font-size="22" fill="${edge}">
  <title>数字折纸 ${text} · 折痕图</title>
  <style>@page { size: A4 landscape; margin: 0 }</style>
  <rect width="1485" height="1050" fill="#fff"/>
  ${creases(model)}
  <g transform="translate(1045 0)">
    <text y="83" font-size="34" font-weight="bold">数字折纸 ${text}</text>
    <text x="390" y="82" text-anchor="end" fill="${muted}">折后显色</text>
    ${folded(model.surface)}
    <path d="M0 290H390M0 630H390M0 784H390" stroke="#b5c7c0" stroke-width="1.5"/>
    <text y="343" font-size="34" font-weight="bold" fill="${ink}">${instruction}</text>
    <text x="390" y="341" text-anchor="end" fill="${muted}">双色方纸</text>
    ${swatch(0,true)}
    ${swatch(220,false)}
    <path d="M0 677H64" stroke="${mountain}" stroke-width="3"/>
    <text x="82" y="685">山折</text>
    <path d="M220 677H284" stroke="${valley}" stroke-width="3" stroke-dasharray="9 5"/>
    <text x="302" y="685">谷折</text>
    <path d="M0 733H64" stroke="${edge}" stroke-width="3"/>
    <text x="82" y="741">纸边</text>
    <path d="M220 733H284" stroke="#b5c7c0" stroke-width="2"/>
    <text x="302" y="741">定位网格</text>
    <text y="${sizeY}">设计边长 ${doc.paper.width} mm</text><text x="390" y="${sizeY}" text-anchor="end">每边 ${divisions} 等分</text>
    <text y="${printY}">A4 横向 100% 打印</text><text x="390" y="${printY}" text-anchor="end">边长 ${printedSide} mm</text>
    <text y="${spacingY}">每格 ${printedCell} mm</text><text x="390" y="${spacingY}" text-anchor="end">最厚处 ${maxDepth} 层</text>
    ${positions?`<text y="925" font-size="${positions.slants.length>24?16:20}">${positions.slants}</text>
    <text y="957" font-size="${positions.points.length>24?16:19}">${positions.points}</text>`:''}
    <text y="990" fill="${muted}" font-size="20">结果来自静态平折计算，未经实折验证。</text>
  </g>
</svg>`;
}
