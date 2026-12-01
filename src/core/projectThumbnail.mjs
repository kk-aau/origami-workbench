const point=value=>Array.isArray(value)&&value.length===2&&value.every(n=>Number.isFinite(n)&&Math.abs(n)<1e8);
const colors={B:'#58615e',M:'#bd5147',V:'#477caa',U:'#8c9290',A:'#a3a9a5',F:'#9b7943'};
const safeColor=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value:null;
const sample=(items,count)=>items.length<=count?items:Array.from({length:count},(_,i)=>items[Math.floor(i*items.length/count)]);
const rgb=Object.fromEntries(Object.entries(colors).map(([key,hex])=>[key,parseInt(hex.slice(1),16)]));

// At card scale most intersections of a dense CP fall within a single pixel.
// Accumulate projected ink length, so subdividing edges cannot erase a motif.
function densityLayer(segments,minX,minY,scale,offsetX,offsetY,detail) {
  const columns=112,rows=77,cellSize=320/columns;
  const ink=new Float64Array(columns*rows),red=ink.slice(),green=ink.slice(),blue=ink.slice();
  for(const s of segments){
    const ax=((s.a[0]-minX)*scale+offsetX)/cellSize,ay=((s.a[1]-minY)*scale+offsetY)/cellSize;
    const dx=(s.b[0]-s.a[0])*scale/cellSize,dy=(s.b[1]-s.a[1])*scale/cellSize;
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))*2));
    const weight=Math.sqrt(dx*dx+dy*dy)/steps*(s.assignment==='B'?2:1);
    if(!weight)continue;
    if(Math.max(Math.abs(dx),Math.abs(dy))<1){
      detail.short++;
      const distance=(ax-columns/2)**2+(ay-rows/2)**2;
      if(distance<detail.distance){detail.distance=distance;detail.cx=s.a[0];detail.cy=s.a[1];}
    }
    const custom=safeColor(s.displayColor),color=custom?parseInt(custom.slice(1),16):rgb[s.assignment];
    const r=(color>>16)*weight,g=((color>>8)&255)*weight,b=(color&255)*weight;
    for(let step=0;step<steps;step++){
      const t=(step+0.5)/steps,index=Math.floor(ay+t*dy)*columns+Math.floor(ax+t*dx);
      ink[index]+=weight;red[index]+=r;green[index]+=g;blue[index]+=b;
    }
  }
  const occupied=ink.filter(weight=>weight>0).sort();
  if(!occupied.length)return '';
  const low=occupied[Math.floor(occupied.length*0.08)],high=occupied[Math.floor(occupied.length*0.92)];
  const range=Math.max(high-low,high*0.15);
  // Quantize only the final thumbnail colors. Adjacent same-color cells share
  // one SVG stroke and the number of commands is bounded by the display grid.
  const pixels=new Int32Array(ink.length).fill(-1);
  for(let i=0;i<ink.length;i++){
    if(!ink[i])continue;
    const opacity=0.23+0.77*Math.max(0,Math.min(1,(ink[i]-low)/range));
    const channel=sum=>Math.round((255+(sum/ink[i]-255)*opacity)/255*7);
    pixels[i]=(channel(red[i])<<6)|(channel(green[i])<<3)|channel(blue[i]);
  }
  const paths=new Map();
  for(let row=0;row<rows;row++){
    for(let col=0;col<columns;){
      const key=pixels[row*columns+col],start=col++;
      while(col<columns&&pixels[row*columns+col]===key)col++;
      if(key>=0)paths.set(key,(paths.get(key)??'')+`M${start} ${row}h${col-start}`);
    }
  }
  const hex=value=>Math.round(value*255/7).toString(16).padStart(2,'0');
  const parts=[`<g data-density-grid="112x77" transform="scale(${cellSize}) translate(0 .5)" shape-rendering="crispEdges" fill="none">`];
  for(const [key,path] of paths)parts.push(`<path stroke="#${hex(key>>6)}${hex(key>>3&7)}${hex(key&7)}" d="${path}"/>`);
  return parts.join('')+'</g>';
}

// A full view of subpixel creases can show their distribution but cannot show
// the linework. Pair it with a marked crop drawn from the original segments.
function detailViews(overview,segments,detail,minX,minY,width,height,scale,offsetX,offsetY) {
  const span=Math.sqrt(width*height*120/segments.length),left=detail.cx-span/2,top=detail.cy-span/2;
  const selected=[];
  let seen=0,state=917;
  for(const s of segments){
    if(Math.max(s.a[0],s.b[0])<left||Math.min(s.a[0],s.b[0])>left+span||
       Math.max(s.a[1],s.b[1])<top||Math.min(s.a[1],s.b[1])>top+span)continue;
    seen++;
    if(selected.length<160)selected.push(s);
    else{
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const index=Math.floor(state/4294967296*seen);
      if(index<160)selected[index]=s;
    }
  }
  const n=value=>Math.round(value*100)/100;
  const cx=offsetX+(detail.cx-minX)*scale,cy=offsetY+(detail.cy-minY)*scale;
  const marker=Math.max(4,span*scale);
  const parts=[`<svg x="7" y="22" width="146" height="158" viewBox="${n(offsetX-4)} ${n(offsetY-4)} ${n(width*scale+8)} ${n(height*scale+8)}">${overview}<rect x="${n(cx-marker/2)}" y="${n(cy-marker/2)}" width="${n(marker)}" height="${n(marker)}" fill="none" stroke="#204c44" stroke-width="1.6"/></svg>`,
    '<rect x="161" y="26" width="150" height="150" fill="#fff" stroke="#c4cfca"/>',
    '<svg data-cp-detail="true" x="162" y="27" width="148" height="148" viewBox="0 0 148 148" overflow="hidden">'];
  for(const s of selected){
    const x=v=>n((v-left)/span*148),y=v=>n((v-top)/span*148);
    parts.push(`<path d="M${x(s.a[0])} ${y(s.a[1])}L${x(s.b[0])} ${y(s.b[1])}" fill="none" stroke="${safeColor(s.displayColor)??colors[s.assignment]}"${s.assignment==='V'?' stroke-dasharray="4 2"':''}/>`);
  }
  parts.push('</svg><g font-family="sans-serif" font-size="12" text-anchor="middle" fill="#58615e"><text x="80" y="198">全图</text><text x="236" y="198">局部放大</text></g>');
  return parts.join('');
}

function curveGeometry(design) {
  if(design?.format!=='zhezhi-curve-design'||design.version!==1||!Number.isFinite(design.millimetersPerUnit)||design.millimetersPerUnit<=0||design.millimetersPerUnit>1e6||design.result?.flattening?.status!=='computed')return null;
  const flat=design.result.flattening.result,rows=flat?.sample?.rows,grid=flat?.grid;
  // Native designs have 8–128 longitudinal and 2–64 transverse segments.
  // Reject damaged or oversized metadata before traversing its coordinates.
  if(!Array.isArray(rows)||rows.length<2||rows.length>129||!Array.isArray(grid)||grid.length!==rows.length||!rows.every(row=>point(row?.targetBase)))return null;
  let columns;
  for(const row of grid)for(const side of ['targetLeft','targetRight']){
    const points=row?.[side];
    if(!Array.isArray(points)||points.length<2||points.length>65||columns!==undefined&&points.length!==columns||!points.every(point))return null;
    columns=points.length;
  }
  // Match curveDesignGeometry's millimeter coordinates and the SVG export's
  // upward-positive source axes. Samples remain a preview, never CP segments.
  const p=value=>[value[0]*design.millimetersPerUnit,-value[1]*design.millimetersPerUnit];
  const crease=rows.map(row=>p(row.targetBase));
  const bands=['targetLeft','targetRight'].map(side=>grid.map(row=>row[side].map(p)));
  const boundaries=bands.map(band=>[...band.map(row=>row[0]),...band.map(row=>row[row.length-1]).reverse()]);
  const rulings=bands.flatMap(band=>sample(band,32).map(row=>[row[0],row[row.length-1]]));
  return {crease,boundaries,rulings,points:[...crease,...bands.flat(2)]};
}

/** A bounded SVG preview of the actual CP. Only numeric geometry and whitelisted
 * colors are interpolated; names, text objects, backgrounds and URLs are omitted.
 * Callers can use it as an encoded image source without injecting SVG into HTML. */
export function projectThumbnail(doc) {
  if(!doc||!Array.isArray(doc.segments))return '';
  const curve=!doc.segments.length?curveGeometry(doc.metadata?.curveDesign):null;
  const segments=doc.segments.filter(s=>s&&point(s.a)&&point(s.b)&&Object.hasOwn(colors,s.assignment));
  const boundaries=segments.filter(s=>s.assignment==='B');
  const circles=(Array.isArray(doc.objects)?doc.objects:[]).filter(o=>o?.kind==='circle'&&point(o.center)&&Number.isFinite(o.radius)&&o.radius>0&&o.radius<=1e6).slice(0,48);
  let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
  const extend=(x,y)=>{minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);};
  for(const s of segments){extend(...s.a);extend(...s.b);}
  for(const o of circles){extend(o.center[0]-o.radius,o.center[1]-o.radius);extend(o.center[0]+o.radius,o.center[1]+o.radius);}
  if(curve)for(const p of curve.points)extend(...p);
  const paperDimension=value=>Number.isFinite(value)&&value>0?Math.min(1e8,value):200;
  const paper={width:paperDimension(doc.paper?.width),height:paperDimension(doc.paper?.height)};
  if(!boundaries.length&&!curve){extend(0,0);extend(paper.width,paper.height);}
  const width=Math.max(maxX-minX,1e-6),height=Math.max(maxY-minY,1e-6),scale=Math.min(292/width,192/height);
  const offsetX=(320-width*scale)/2,offsetY=(220-height*scale)/2;
  const number=n=>String(Math.round(n*100)/100);
  const x=value=>number(offsetX+(value-minX)*scale),y=value=>number(offsetY+(value-minY)*scale);
  const parts=['<svg xmlns="http://www.w3.org/2000/svg" data-cp-lod="2" viewBox="0 0 320 220" width="320" height="220"><rect width="320" height="220" fill="#fff"/>'];
  if(!boundaries.length&&!curve)parts.push(`<rect x="${x(0)}" y="${y(0)}" width="${number(paper.width*scale)}" height="${number(paper.height*scale)}" fill="#fff" stroke="#87918b" stroke-width="1.15"/>`);
  if(curve){
    const path=points=>points.map((p,i)=>`${i?'L':'M'}${x(p[0])} ${y(p[1])}`).join(' ');
    for(const boundary of curve.boundaries)parts.push(`<path d="${path(boundary)} Z" fill="#f7f5ec" stroke="${colors.B}" stroke-width="1.15"/>`);
    for(const ruling of curve.rulings)parts.push(`<path d="${path(ruling)}" fill="none" stroke="${colors.A}" stroke-width="0.65"/>`);
    parts.push(`<path d="${path(curve.crease)}" fill="none" stroke="#008b9a" stroke-width="1.5"/>`);
  }
  const detail={short:0,distance:Infinity,cx:0,cy:0};
  if(segments.length>4096)parts.push(densityLayer(segments,minX,minY,scale,offsetX,offsetY,detail));
  else{
    const interior=segments.filter(s=>s.assignment!=='B');
    const edges=sample(boundaries,Math.max(275,550-interior.length));
    for(const s of [...edges,...sample(interior,550-edges.length)]){
      const color=safeColor(s.displayColor)??colors[s.assignment];
      parts.push(`<line x1="${x(s.a[0])}" y1="${y(s.a[1])}" x2="${x(s.b[0])}" y2="${y(s.b[1])}" stroke="${color}" stroke-width="${s.assignment==='B'?'1.35':'1.1'}"${s.assignment==='V'?' stroke-dasharray="5 3"':s.assignment==='A'?' stroke-dasharray="2 3"':''}/>`);
    }
  }
  for(const o of circles)parts.push(`<circle cx="${x(o.center[0])}" cy="${y(o.center[1])}" r="${number(o.radius*scale)}" fill="none" stroke="${safeColor(o.color)??colors.U}" stroke-width="1"/>`);
  if(segments.length>4096&&detail.short>segments.length*0.9){
    const overview=parts.splice(1).join('');
    parts.push(detailViews(overview,segments,detail,minX,minY,width,height,scale,offsetX,offsetY));
  }
  parts.push('</svg>');
  return parts.join('');
}
