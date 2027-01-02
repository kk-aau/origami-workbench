import type {NumberOrigamiModel} from './numberOrigamiPaper';
import {numberFoldGuide} from './numberOrigamiDisplay';
import {numberMarkingGuide,numberSubdivisionGuides,type NumberMark,type NumberMarkCell} from './numberOrigamiMarking';
import {numberPaperGuide as guide} from './numberOrigamiPaperGuide';
import {hasSolidBackground,numberPanelLocation} from './numberOrigamiBack';

// A4 landscape, five drawing units per millimetre. Keep the CP square and
// place every label outside the paper so the drawing can also be traced.
const side=900,edge='#243b35',muted='#52665f',purple='#7544b7';
const xml=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const describe=(p:NumberMark)=>xml(p.id+' '+p.formula+'　'+p.how);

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

// Draw only the examples printed in the key. A dense CP may have hundreds
// of collinear half-diagonal joins, which need no separate pencil marks.
function references(examples:NumberMark[],unit:number){
  const rows:{right:boolean;y:number;marks:NumberMark[]}[]=[];
  let circles='';
  for(const mark of examples){
    const x=mark.point[0]*unit,y=mark.point[1]*unit,right=x>=side/2;
    circles+=`<circle cx="${x}" cy="${y}" r="6" fill="none" stroke="${purple}" stroke-width="2"><title>${describe(mark)}</title></circle>`;
    const row=rows.find(r=>r.right===right&&Math.abs(y-r.y)<18);
    if(row)row.marks.push(mark);
    else rows.push({right,y,marks:[mark]});
  }
  return circles+rows.map(({right,y,marks})=>{
    const ids=marks.sort((a,b)=>a.point[0]-b.point[0]).map(p=>p.id).join('');
    return `<text x="${right?side+37:-37}" y="${y+5}" text-anchor="${right?'start':'end'}"
      fill="${purple}" font-weight="bold" font-size="${Math.min(16,28/ids.length)}">${xml(ids)}</text>`;
  }).join('');
}

function creases({doc,divisions}:NumberOrigamiModel,examples:NumberMark[],local:NumberMark['guides']){
  const paths={B:'',M:'',V:''};
  for(const {a:[x,y],b:[u,v],assignment} of doc.segments){
    if(assignment!=='M'&&assignment!=='V'&&assignment!=='B')continue;
    if(![x,y,u,v].every(Number.isFinite))throw Error('打线图的折痕坐标无效。');
    paths[assignment]+=`M${x},${y}L${u},${v}`;
  }
  // Keep the original endpoints in document coordinates. Each valley has
  // visible dashes at both ends, even on a centre-to-corner half diagonal.
  const scale=side/doc.paper.width,unit=doc.paper.width/divisions;
  const cell=side/divisions;
  const auxiliary=local.map(([x,y,u,v])=>`M${x*cell} ${y*cell}L${u*cell} ${v*cell}`).join('');
  return `<g id="cp" transform="translate(75 75)">
    ${grid(divisions)}
    ${auxiliary?`<path id="subdivisions" d="${auxiliary}" fill="none" stroke="#ab92ca" stroke-width="1.2" stroke-dasharray="3 3"/>`:''}
    ${references(examples,cell)}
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
  const scale=Math.min(390/width,130/height);
  return `<g id="folded" transform="translate(${(390-scale*width)/2} 96) scale(${scale})">
    <path fill="${guide.background}" d="${paper}"/>
    <path fill="${guide.ink}" d="${ink}"/>
    <rect width="${width}" height="${height}" fill="none" stroke="#8ba099" stroke-width=".05"/>
  </g>`;
}

function swatch(front:boolean,count:number){
  const {ink,background,face,opposite}=guide;
  const [x,y,scale,tx,ty]=count>4?[218,front?247:282,0.5,41,21]:
    count?[front?0:209,302,1,68,35]:[front?0:220,326,3,84,205];
  return `<g transform="translate(${x} ${y})">
    <path transform="scale(${scale})" d="M0 0H56V42L42 56H0Z" fill="${front?ink:background}" stroke="#8ba099" stroke-width="${1.5/scale}"/>
    <path transform="scale(${scale})" d="M42 56V42H56Z" fill="${front?background:ink}"/>
    <text x="${tx}" y="${ty}" text-anchor="${count?'start':'middle'}" font-size="19">${front?'正面 · '+face:'反面 · '+opposite}</text>
  </g>`;
}

// Use the flat-paper construction supplied by the same guide as the UI.
// The exact construction is shown here. The main CP can show only the
// explicitly requested local subdivisions, separate from the creases.
function inset({point,guides}:NumberMark,size:number){
  const xs=[point[0]],ys=[point[1]];
  for(const [x,y,u,v] of guides){xs.push(x,u);ys.push(y,v);}
  const left=Math.floor(Math.min(...xs)),top=Math.floor(Math.min(...ys));
  const right=Math.ceil(Math.max(...xs)),bottom=Math.ceil(Math.max(...ys));
  const unit=size/Math.max(1,right-left,bottom-top);
  const px=(x:number)=>size/2+(x-(left+right)/2)*unit;
  const py=(y:number)=>size/2+(y-(top+bottom)/2)*unit;
  let grid='';
  for(let i=0;i<=right-left;i++)grid+=`M${px(left+i)} ${py(top)}V${py(bottom)}`;
  for(let i=0;i<=bottom-top;i++)grid+=`M${px(left)} ${py(top+i)}H${px(right)}`;
  const lines=guides.map(([x,y,u,v])=>`M${px(x)} ${py(y)}L${px(u)} ${py(v)}`).join('');
  return `<path d="${grid}" fill="none" stroke="#a9bab4" stroke-width="1.5"/>
    <path d="${lines}" fill="none" stroke="${purple}" stroke-width="1.8" stroke-dasharray="5 3"/>
    <circle cx="${px(point[0])}" cy="${py(point[1])}" r="4" fill="${purple}"/>`;
}

// Standalone SVG has no text wrapping. Keep coordinates intact and prefer
// a break between construction steps when both fit on separate lines.
function wrap(text:string,width:number){
  const rows:string[]=[];
  let row='',used=0;
  for(const token of text.match(/\([^)]*\)|[0-9.×°/]+|./gu)??[]){
    const length=Array.from(token).reduce((n,c)=>n+(/[ (),.]/.test(c)?0.35:/[0-9]/.test(c)?0.61:1),0);
    if(row&&(used+length>width||row.endsWith('，')&&used>width*.7)){
      rows.push(row.trim());row='';used=0;
    }
    row+=token;used+=length;
  }
  if(row.trim())rows.push(row.trim());
  return rows;
}

function examplesKey(examples:NumberMark[],start:number){
  const count=examples.length;
  if(!count)return '';
  const column=count>4?61:count>2?75:87;
  const size=count>4?15:16;
  const items=examples.map(p=>({p,rows:wrap(p.how,(384-column)/size)}));
  const lines=items.reduce((n,{rows})=>n+1+rows.length,0);
  const height=848-start,step=Math.min(size+7,(height-5*count)/lines);
  const gap=(height-lines*step)/count,font=Math.min(size,step-1);
  let y=start+gap/2;
  return items.map(({p,rows})=>{
    const h=step*(1+rows.length),s=Math.min(column-19,h-9);
    const title=p.id+'  '+p.formula;
    const item=`<g transform="translate(0 ${y})">
      <g transform="translate(5 ${(h-s)/2})">${inset(p,s)}</g>
      <text x="${column}" y="${font}" fill="${purple}" font-weight="bold" font-size="${Math.min(font+1,(384-column)/(.67*title.length))}">${xml(title)}</text>
      ${rows.map((row,i)=>`<text x="${column}" y="${font+(i+1)*step}" font-size="${font}">${xml(row)}</text>`).join('')}
    </g>`;
    y+=h+gap;
    return item;
  }).join('');
}


// Coordinates refer to the top-left corner of the original cell. The
// miniature cross/line shows exactly which midpoint directions to take.
function subdivisionKey(cells:NumberMarkCell[],start:number){
  const height=845-start;
  const columns=cells.length<=9?3:cells.length<=24?4:5;
  const rows=Math.ceil(cells.length/columns);
  const width=390/columns,step=Math.min(34,(height-31)/rows);
  const font=Math.min(columns===5?15:18,step-1);
  const icon=Math.min(15,font-2),pad=(width-icon-4-font*4)/2;
  return `<g id="local-cells" transform="translate(0 ${start})">
    <text y="19" font-size="18" font-weight="bold">格子左上角坐标</text>
    <text x="390" y="19" font-size="16" text-anchor="end" fill="${muted}">按小图取横、竖中线</text>
    ${cells.map(({x,y,horizontal,vertical},i)=>{
      const col=i%columns,row=Math.floor(i/columns),s=icon/2;
      const lines=(horizontal?`M0 ${s}H${icon}`:'')+(vertical?`M${s} 0V${icon}`:'');
      return `<g transform="translate(${col*width+pad} ${29+row*step+(step-icon)/2})">
        <rect width="${icon}" height="${icon}" fill="none" stroke="#9aaca6"/>
        <path d="${lines}" stroke="${purple}" stroke-width="1.65" fill="none"/>
        <text x="${icon+3}" y="${s+font*.33}" font-family="Consolas, monospace" font-size="${font}">(${x},${y})</text>
      </g>`;
    }).join('')}
  </g>`;
}

/** Standalone reference sheet for a verified four-digit design. */
export function numberOrigamiSheet(model:NumberOrigamiModel):string{
  const {text,divisions,maxDepth,doc}=model;
  const {ink,mountain,valley,instruction}=guide;
  const positions=numberFoldGuide(model);
  const {integer,points,summary,subdividedCells,cells}=numberMarkingGuide(model);
  const local=model.markingDivisions===2*divisions;
  const subdivisions=local?numberSubdivisionGuides(model):[];
  const active=points.filter(p=>!p.straight);
  const center=active.find(p=>p.kind==='center'),half=active.find(p=>p.kind==='half');
  const special=active.filter(p=>p.kind==='bisector'||p.kind==='other');
  // At most six detailed constructions fit next to the 180 mm square.
  // The SVG description always contains every point, also for older files.
  const examples=special.length?special.slice(0,6):[half,center].filter((p):p is NumberMark=>!!p);
  const compact=examples.length>4,legend=compact?330:examples.length?390:582,key=legend+94;
  const method=[center&&(local?'格心取横竖中线交点':'格心取两条对角线的交点'),half&&'半格取格边中点'].filter(Boolean).join('，');
  const caption=integer?'按网格交点连接山谷线。':!examples.length?'共线处连续打线，无需另取点。':
    subdivisions.length?'浅紫虚线只定位，不打线。紫圈为示例。':
    (special.length?'紫圈标出特殊点':'紫圈标出取点示例')+'，辅助标记不打线。';
  const notes=[
    ...(model.back?.panel?[numberPanelLocation(model.back.panel)+'，内部留平']:[]),
    ...(positions?[positions.slants,positions.points]:[]),
    ...(integer||!positions?[summary]:[]),
    ...(subdivisions.length?['原 '+divisions+' 格 · 仅标记处对半（'+subdividedCells+' 格）']:[]),
    ...(method?[method+'。']:[]),
    ...(special.length>examples.length?['其余特殊点详见 SVG 中的折点说明。']:[]),
  ];
  const step=compact?24:27;
  const printedSide=side/5,spacing=printedSide/divisions;
  const printedCell=Number(spacing.toFixed(3))===spacing?String(spacing):'约 '+spacing.toFixed(3);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="297mm" height="210mm" viewBox="0 0 1485 1050"
    xml:lang="zh-CN" font-family="Microsoft YaHei, sans-serif" font-size="22" fill="${edge}">
  <title>数字折纸 ${xml(text)} · 折痕图</title>
  <desc>${xml(summary)}。以方纸左上角为原点，向右、向下数格。${caption}
${points.map(describe).join('\n')}</desc>
  <style>@page { size: A4 landscape; margin: 0 }</style>
  <rect width="1485" height="1050" fill="#fff"/>
  ${creases(model,examples,subdivisions)}
  <g transform="translate(1045 0)">
    <text y="70" font-size="33" font-weight="bold">数字折纸 ${xml(text)}</text>
    <text x="390" y="69" text-anchor="end" fill="${muted}" font-size="20">${hasSolidBackground(model.back)?'背面为整片底色':'折后显色'}</text>
    ${folded(model.surface)}
    <path d="M0 241H390M0 ${key-34}H390M0 850H390" stroke="#b5c7c0" stroke-width="1.5"/>
    <text y="281" font-size="${compact?26:30}" font-weight="bold" fill="${ink}">${instruction}</text>
    ${compact?'':`<text x="390" y="280" text-anchor="end" fill="${muted}">双色方纸</text>`}
    ${swatch(true,examples.length)}
    ${swatch(false,examples.length)}
    <g transform="translate(0 ${legend})" font-size="20">
      <path d="M0 0H56" stroke="${mountain}" stroke-width="3"/>
      <text x="68" y="7">山折</text>
      <path d="M209 0H265" stroke="${valley}" stroke-width="3" stroke-dasharray="9 5"/>
      <text x="277" y="7">谷折</text>
      <path d="M0 34H56" stroke="${edge}" stroke-width="3"/>
      <text x="68" y="41">纸边</text>
      <path d="M209 34H265" stroke="#b5c7c0" stroke-width="2"/>
      <text x="277" y="41">定位网格</text>
    </g>
    <text y="${key}" font-size="24" font-weight="bold">折点定位</text>
    <text x="390" y="${key}" font-size="17" text-anchor="end" fill="${muted}">左上起，向右、向下数格</text>
    ${notes.map((note,i)=>`<text y="${key+step*(i+1)}" font-size="${note.length>26?16:18}">${xml(note)}</text>`).join('')}
    <text y="${key+step*(notes.length+1)}" fill="${examples.length?purple:ink}" font-size="18">${caption}</text>
    ${subdividedCells?subdivisionKey(cells,key+step*(notes.length+1)+8):
      examplesKey(examples,key+step*(notes.length+1)+8)}
    <text y="884">设计边长 ${doc.paper.width} mm</text><text x="390" y="884" text-anchor="end">每边 ${divisions} 等分</text>
    <text y="919">A4 横向 100% 打印</text><text x="390" y="919" text-anchor="end">边长 ${printedSide} mm</text>
    <text y="954">每格 ${printedCell} mm</text><text x="390" y="954" text-anchor="end">最厚处 ${maxDepth} 层</text>
    <text y="991" fill="${muted}" font-size="20">结果来自静态平折计算，未经实折验证。</text>
  </g>
</svg>`;
}
