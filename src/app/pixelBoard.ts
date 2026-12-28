import {pixelBoardShapes,type PixelBoardAtlas} from './pixelBoardData';

export type PixelBoardDesign={grid:number;frame:string;pattern:string[]};
export type PixelBoardModel={
  atlas:PixelBoardAtlas;
  design:PixelBoardDesign;
  vertices:[number,number,number,number][]; // 原纸 x, y，折后显色面 x, y
  edgeTypes:number[]; // 对应 atlas.cp，0 表示当前图案不需要该线
  creases:[number,number,number,number,number][];
  regions:{cell:number;polygon:readonly (readonly [number,number])[];stack:readonly number[]}[];
  local:number[]; // 每个像素最厚处，按行排列
  heaviest:number; // 整纸最厚分区的索引
  peak:number;
  displayPeak:number;
  displayMean:number;
  fractional:boolean;
};

const labels:Record<string,string>={
  t32:'十二边形 · 32 格',o32:'八边形 · 32 格',s32:'正方形 · 32 格',
  s36:'正方形 · 36 格 · 半格',s40:'正方形 · 40 格',s16:'正方形 · 无边框',
  s20:'正方形 · 20 格',s24:'正方形 · 24 格',s28:'正方形 · 28 格',
  s30:'正方形 · 30 格 · 半格',o30:'八边形 · 30 格 · 半格',o36:'八边形 · 36 格 · 半格',
  large:'收边前 · 60 格',
};
export function pixelBoardFrameLabel(frame:string):string{
  if(!Object.hasOwn(labels,frame))throw Error('无法识别翻色板轮廓。');
  return labels[frame];
}
export function pixelBoardFactors(grid:number):number[]{
  switch(grid){
    case 132:return [11,33,132];
    case 140:return [7,35,140];
    case 144:return [9,36,144];
    default:throw Error('无法识别翻色板原纸等分。');
  }
}

const invalidDesign='请选择有效的 16 × 16 向心翻色板层序 JSON。';
function checkedDesign(grid:unknown,frame:unknown,pattern:unknown):PixelBoardDesign{
  if(typeof grid!=='number'||typeof frame!=='string'||!pixelBoardShapes[grid]?.includes(frame)||
    !Array.isArray(pattern)||pattern.length!==16||!pattern.every(row=>typeof row==='string'&&/^[01]{16}$/.test(row))){
    throw Error(invalidDesign);
  }
  return {grid,frame,pattern:pattern.slice()};
}
export function readPixelBoard(text:string):PixelBoardDesign{
  let data;
  try{data=JSON.parse(text.replace(/^\uFEFF/,''));}catch{throw Error(invalidDesign);}
  if(data?.format!=='oripixel-1')throw Error(invalidDesign);
  // 文件中的纸面、折痕、层序和认证信息一律不沿用，由内置数据重新生成。
  return checkedDesign(data.paper?.grid,data.frame,data.pattern);
}

export function pixelBoardModel(atlas:PixelBoardAtlas,input:PixelBoardDesign):PixelBoardModel{
  const design=checkedDesign(input.grid,input.frame,input.pattern);
  if(design.grid!==atlas.n||design.frame!==atlas.shape)throw Error('翻色板数据与所选纸张或轮廓不匹配。');
  const dots=design.pattern.join('');
  const vertices:PixelBoardModel['vertices']=atlas.verts.map(p=>{
    if(p.length===4)return [p[0],p[1],p[2],p[3]];
    // 白色状态的尖端与显色尖端关于本格中心对称。只移动折后点。
    const cell=p[4],[,,,x,y]=atlas.tips[cell];
    return dots[cell]==='1'?[p[0],p[1],x,y]:
      [p[0],p[1],2*(cell%16-7.5)-x,2*((cell>>4)-7.5)-y];
  });
  const creases:PixelBoardModel['creases']=[];
  let fractional=false;
  const edgeTypes=atlas.cp.map(edge=>{
    const type=edge.length===5&&dots[edge[3]]==='0'?edge[4]:edge[0];
    const [x,y]=vertices[edge[1]],[u,v]=vertices[edge[2]];
    if(x*2%1||y*2%1||u*2%1||v*2%1)fractional=true;
    if(type)creases.push([type,x,y,u,v]);
    return type;
  });
  let peak=0,heaviest=0;
  const local=Array<number>(256).fill(0);
  const regions=atlas.regions.map(([cell,polygon,base,remove,add],index)=>{
    // 分区按显色面由上到下保存。翻回白色只替换活动纸层，保留下面的固定纸层。
    const stack=cell<0||dots[cell]==='1'?base:add.concat(base.slice(remove));
    if(stack.length>peak){peak=stack.length;heaviest=index;}
    if(cell>=0)local[cell]=Math.max(local[cell],stack.length);
    return {cell,polygon,stack};
  });
  // 每个翻片均在本格内移动，显色区总纸面面积不变。
  const displayMean=Number(atlas.proof.states[0].displayAverage.toFixed(2));
  return {atlas,design,vertices,edgeTypes,creases,regions,local,peak,heaviest,
    displayPeak:Math.max(...local),displayMean,fractional};
}

function exportDesign(model:PixelBoardModel){
  const {atlas,design,vertices,creases,regions,peak,displayPeak,displayMean}=model;
  return {
    format:'oripixel-1',
    paper:{grid:design.grid,front:'白色',back:'像素色',axis:'纸心为原点，向右、向下为正。单位为一个像素边长。',view:'白面朝上标线，折好后从显色面观察。'},
    frame:design.frame,width:atlas.span,pattern:design.pattern,palette:{'0':'白色','1':'像素色'},
    vertices,faces:atlas.faces,creases,tips:atlas.tips,
    regions:regions.map(({polygon,stack})=>[polygon,stack]),outline:atlas.proof.outline,
    definition:{
      vertices:'原纸 x、y 与折后 x、y',faces:'材料面各顶点的编号，编号从 0 开始',
      creases:'线型 1 为边界、2 为山折、3 为谷折，后四项为原纸起点和终点坐标',
      tips:'行优先。纸边尖端 x、y，翻轴斜率，显色时的尖端 x、y，四个活动材料面的编号',
      regions:'分区多边形与从上到下的材料面编号',
    },
    verification:{model:'零厚度静态平折',cells:256,neighbors:480,peak,displayPeak,displayMean,
      notes:'几何和纸层顺序已验证。未验证实际折纸的连续动作、纸厚或耐用度。'},
  };
}

function plateSVG(model:PixelBoardModel,guides:number,label:string):string{
  const {atlas:{n,span,proof},creases,design,peak,displayMean}=model;
  const factors=pixelBoardFactors(n);
  if(guides!==0&&!factors.includes(guides))throw Error('请选择当前原纸对应的定位线。');
  const ink='#113832',green='#165d4e',red='#cf3439',blue='#1e62bf';
  const box=(x:number,y:number,w:number,h:number,fill:string)=>
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" stroke="none" stroke-width="0"/>`;
  const line=(d:string,color:string,width:number,fill='none')=>
    `<path d="${d}" stroke="${color}" stroke-width="${width}" fill="${fill}"/>`;
  const word=(x:number,y:number,text:string,size=26,color=ink,weight=400)=>
    `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}">${text}</text>`;
  const paths=['','','',''];
  for(const [type,x,y,u,v] of creases)paths[type]+=`M${x} ${y}L${u} ${v}`;
  let grid='';
  for(let i=1;i<guides;i++){
    const p=i*n/guides-n/2;
    grid+=`M${p} ${-n/2}v${n} M${-n/2} ${p}h${n}`;
  }
  const contour='M'+proof.outline.map(p=>p.join(' ')).join('L')+'Z';
  const ratio=(1600/span).toFixed(1600%span?1:0)+'%';
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="2240" height="1770" viewBox="0 0 2240 1770" font-family="Microsoft YaHei, Noto Sans CJK SC,sans-serif">';
  svg+=box(0,0,2240,1770,'white')+word(56,73,'16 × 16 向心翻色板',45,ink,700)+word(550,72,n+' 等分  /  '+label,29,green,600);
  svg+=word(1740,72,'白面朝上打线',32,ink,650)+line('M56 98H2182','#ccdcd3',2);
  svg+=`<g transform="translate(836 915)scale(${1560/n})">`+line(grid,'#b2c9c1',.055)+
    line(paths[3],blue,.123)+line(paths[2],red,.123)+line(paths[1],ink,.28)+'</g>';
  svg+=line('M1663 136V1695','#d0ddd6',2);
  svg+=`<g transform="translate(1940 397)scale(${444/span})">`+line(contour,ink,.14,'white');
  const dots=design.pattern.join('');
  for(let j=0;j<256;j++)if(dots[j]==='1')svg+=box(j%16-8,(j>>4)-8,1,1,green);
  for(let i=-8;i<=8;i++)svg+=line(`M-8 ${i}h16M${i} -8v16`,'#b7c9c0',.031);
  svg+='</g>'+word(1722,674,'显色面  /  棋盘占宽 '+ratio,25,green,650);
  svg+=line('M1722 718H2160','#ccdcd3',2)+word(1722,786,'纸张与折向',31,ink,650);
  svg+=word(1722,845,'正面白色，背面为像素色。',24)+word(1722,898,'保持原纸上边朝上。',24);
  svg+=line('M1722 959h60',red,4)+word(1800,967,'山折 M',24,red,600)+line('M1958 959h60',blue,4)+word(2036,967,'谷折 V',24,blue,600);
  svg+=word(1722,1033,'定位顺序　'+factors.join(' → ')+' 等分',24);
  svg+=word(1722,1088,guides?'灰线为 '+guides+' 等分定位线。':'图中未叠加定位线。',24);
  svg+=line('M1722 1140H2160','#ccdcd3',2)+word(1722,1211,'静态平折',31,ink,650);
  svg+=word(1722,1273,'整纸最高 '+peak+' 层',27,green,650)+word(1722,1331,'显色区平均 '+displayMean.toFixed(2)+' 层',25);
  svg+=word(1722,1402,'256 格可分别翻色。',24)+word(1722,1456,'计算采用理想零厚度纸。',24)+word(1722,1510,'实际折叠顺序和纸厚尚未验证。',23,'#955121');
  svg+=line('M1722 1580H2160','#ccdcd3',2)+word(1722,1648,'请与本图案的层序文件一同保存。',23);
  return svg+'</svg>';
}

export function pixelBoardFile(model:PixelBoardModel,format:'cp'|'svg'|'json',guides:number){
  const {n,shape,span}=model.atlas;
  const label=pixelBoardFrameLabel(shape);
  const stem=`向心翻色板-${n}等分-${label.split(' · ')[0]}-${span}格`;
  switch(format){
    case 'cp':return {name:stem+'.cp',text:model.creases.map(edge=>edge.join(' ')).join('\n')+'\n',mime:'application/octet-stream'};
    case 'json':return {name:stem+'.oripixel.json',text:JSON.stringify(exportDesign(model)),mime:'application/json'};
    case 'svg':return {name:stem+'-图纸.svg',text:plateSVG(model,guides,label),mime:'image/svg+xml'};
  }
}
