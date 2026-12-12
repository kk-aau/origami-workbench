import {normalizeDiagramPDFStrokes,prepareDiagramPDFPrintPage} from '../../src/app/diagramPDFPage';

// Run in a real browser. SVG viewport transforms, path lengths, computed styles
// and <use> instance trees are not implemented by the Node DOM test doubles.
export function verifyDiagramPDFTextureStrokes() {
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90" viewBox="0 0 120 90">'+
    '<defs><image id="paper-print-test-front" href="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/mfQAAAAASUVORK5CYII=" width="18" height="12"/>'+
    '<clipPath id="paper-print-test-0"><polygon points="0,0 15,0 7,12"/></clipPath></defs>'+
    '<svg x="4" y="3" width="80" height="40" viewBox="0 0 20 10"><g transform="translate(1 2) rotate(27)" stroke-width="2">'+
    '<g clip-path="url(#paper-print-test-0)"><use href="#paper-print-test-front" transform="matrix(-1 0 0 1 12 0)"/></g>'+
    '<path d="M0 0L12 5" vector-effect="non-scaling-stroke" stroke-dasharray="3 2" pathLength="5"/>'+
    '<line x2="5" y2="5" pathLength="4" stroke-dasharray="1 1" stroke-dashoffset="1"/>'+
    '</g></svg></svg>';
  const fixtures=[svg,svg.replace('<svg xmlns=', '<svg style="stroke-width:3px" xmlns='),
    svg.replace('<g transform=', '<g style="stroke-width:3px" transform='),
    svg.replace('<use href=', '<use stroke-width="3" vector-effect="non-scaling-stroke" href='),
    svg.replace('<path d="M0', '<path transform-origin="50% 50%" transform-box="fill-box" d="M0')];
  for(const input of fixtures){
    // Changing only the private IDs selects the original full-DOM measurement.
    const reference=normalizeDiagramPDFStrokes(input.replaceAll('paper-print-','reference-')).replaceAll('reference-','paper-print-');
    if(normalizeDiagramPDFStrokes(input)!==reference)throw Error('纸纹输出的虚线、线宽、变换或裁切顺序有变化。');
  }
  // The drawing was authored at two CSS pixels per world unit. Re-enlarge
  // a dense and a sparse placement to that same paper width.
  for(const width of [40,400]){
    const artwork=`<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800"><svg x="12" y="8" width="${width}" height="${width}" viewBox="0 0 100 100" data-diagram-ink-units=".5"><g transform="rotate(90) scale(2)"><line x2="30" y2="14" stroke="black" stroke-width="1.2" stroke-dasharray="4 3" stroke-dashoffset="1" vector-effect="non-scaling-stroke"/></g></svg></svg>`;
    const output=new DOMParser().parseFromString(normalizeDiagramPDFStrokes(artwork),'image/svg+xml');
    const line=output.querySelector('line')!,localToEditorPixels=2/.5;
    const close=(value:number,expected:number)=>Math.abs(value*localToEditorPixels-expected)<1e-7;
    const dashes=line.getAttribute('stroke-dasharray')!.split(' ').map(Number);
    if(line.hasAttribute('vector-effect')||!close(Number(line.getAttribute('stroke-width')),1.2)||!close(dashes[0],4)||!close(dashes[1],3)||!close(Number(line.getAttribute('stroke-dashoffset')),1))throw Error('放回绘图大小后，矢量线宽、虚线或相位发生变化。');
  }
}

export async function verifyDiagramPDFPrintPageImages() {
  for(const dpi of [undefined,287.5])await checkDiagramPDFPrintPageImages(dpi);
}

async function checkDiagramPDFPrintPageImages(dpi?:number) {
  const source=`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="80" viewBox="0 0 160 80">
    <rect id="decoration" width="160" height="80" fill="#7060a0"/>
    <svg id="clipped" data-pdf-artwork="true" x="10" y="10" width="50" height="50" viewBox="0 0 50 50">
      <defs><clipPath id="paper"><rect x="8" width="34" height="50"/></clipPath></defs>
      <g clip-path="url(#paper)">
        <rect width="50" height="50" fill="#f8cf48"/>
        <path d="M25 4v42" stroke="black" stroke-width="2" stroke-dasharray="6 5" vector-effect="non-scaling-stroke"/>
      </g>
    </svg>
    <g transform="translate(235 0) scale(-1 1)">
      <svg id="mirrored" data-pdf-artwork="true" x="90" y="10" width="50" height="40" viewBox="0 0 50 40">
        <rect width="25" height="40" fill="#d64a2f"/>
      </svg>
    </g>
    <text id="caption" x="10" y="73">第 27 步</text>
  </svg>`;
  const output=await prepareDiagramPDFPrintPage(source,undefined,dpi);
  const doc=new DOMParser().parseFromString(output,'image/svg+xml');
  if(doc.querySelectorAll('svg > image').length!==2||doc.querySelector('#caption')?.textContent!=='第 27 步'||
    doc.documentElement.firstElementChild?.id!=='decoration')throw Error('折图转为图片后，页内说明或底层装饰丢失。');
  for(const [id,height] of [['clipped',50],['mirrored',40]] as const){
    const panel=doc.getElementById(id),embedded=panel?.firstElementChild;
    const href=embedded?.getAttribute('href');
    if(panel?.childElementCount!==1||embedded?.localName!=='image'||!href?.startsWith('data:image/png;base64,'))throw Error(`折图 ${id} 未输出为单幅 PNG。`);
    const picture=new Image();picture.src=href;await picture.decode();
    const scale=(dpi??300)/72;
    if(picture.naturalWidth!==Math.round(50*scale)||picture.naturalHeight!==Math.round(height*scale))throw Error(`折图 ${id} 的印刷分辨率发生变化。`);
  }
  const url=URL.createObjectURL(new Blob([output],{type:'image/svg+xml'}));
  try{
    const page=new Image();page.src=url;await page.decode();
    const canvas=document.createElement('canvas'),scale=4;canvas.width=160*scale;canvas.height=80*scale;
    const ctx=canvas.getContext('2d')!;ctx.drawImage(page,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    function expectColor(x:number,y:number,rgb:number[],label:string){
      const index=4*(x*scale+y*scale*canvas.width);
      if(pixels[index+3]!==255||rgb.some((c,i)=>Math.abs(pixels[index+i]-c)>8))throw Error(`PDF 成图像素异常：${label}。`);
    }
    expectColor(35,17,[0,0,0],'虚线实段');
    expectColor(35,22,[248,207,72],'虚线间隔');
    expectColor(12,25,[112,96,160],'裁切区域后的页面装饰');
    expectColor(135,25,[214,74,47],'镜像后的纸面方向');
    expectColor(105,25,[112,96,160],'镜像透明区域后的页面装饰');
  }finally{URL.revokeObjectURL(url);}
}
