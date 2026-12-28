import {XMLParser,XMLValidator} from 'fast-xml-parser';
import {defaultAngle,validateDoc,type Doc,type DrawingObject,type ImportResult,type Point,type Segment} from './types';
import {segmentPaperSize} from './exchangeCoordinates';
import {svgMultiply,svgNumbers,svgPathLines,svgPoint,svgTransform,type SVGMatrix} from './svgStraightLines';
import {strokeColor,svgAssignment,svgStyleRules,type SVGAttributes} from './svgCreaseStyle';

type Node={ [tag:string]:unknown; ':@'?:SVGAttributes };
const key=(node:Node)=>Object.keys(node).find(k=>k!==':@')??'';
const tag=(node:Node)=>key(node).split(':').at(-1)!;
function children(node:Node):Node[]{
  const body=node[key(node)];return Array.isArray(body)?body:[];
}
const drawingTags=new Set(['line','path','polygon','polyline','rect','circle','ellipse']);
const mm:Record<string,number>={mm:1,cm:10,q:.25,in:25.4,pt:25.4/72,pc:25.4/6};
const lengthToken=/^([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)(mm|cm|q|in|pt|pc|px|%)?$/i;
function dimension(value:string){
  const parts=lengthToken.exec(value.trim());
  if(!parts||!Number.isFinite(Number(parts[1])))throw Error('SVG 长度或坐标无效。');
  return {n:Number(parts[1]),unit:(parts[2]??'').toLowerCase()};
}

/** Unitless crease exports (notably CPEditor) have drawing coordinates, not
 * a promised physical paper size. Preserve their origin, scale and y axis. */
function coordinateSystem(attrs:SVGAttributes){
  const view=attrs.viewBox===undefined?undefined:svgNumbers(attrs.viewBox);
  if(view&&(view.length!==4||view[2]<=0||view[3]<=0))throw Error('SVG 的 viewBox 范围无效。');
  const sizes=[attrs.width,attrs.height].map(v=>v===undefined?undefined:dimension(v));
  const scales=sizes.map((s,i)=>{
    if(!s)return;
    if(s.n<=0)throw Error('SVG 宽高必须大于零。');
    if(mm[s.unit])return view?s.n*mm[s.unit]/view[i+2]:25.4/96;
  });
  const physical=scales[0]!==undefined||scales[1]!==undefined;
  let sx=scales[0]??scales[1]??1,sy=scales[1]??sx;
  const preserve=attrs.preserveAspectRatio??'';
  if(sx!==sy&&!/\bnone\b/.test(preserve))sx=sy=/\bslice\b/.test(preserve)?Math.max(sx,sy):Math.min(sx,sy);
  function coord(value:string|undefined,axis:0|1,required=false){
    if(value===undefined&&!required)return 0;
    if(value===undefined)throw Error('SVG 图形缺少必要的尺寸。');
    const {n,unit}=dimension(value);
    if(unit==='%'){
      const s=sizes[axis],size=view?.[axis+2]??(s&&s.unit!=='%'?s.n*(mm[s.unit]??1)/(axis?sy:sx):undefined);
      if(!size)throw Error('SVG 百分比坐标缺少参考宽高。');
      return n*size/100;
    }
    return n*(mm[unit]?mm[unit]*96/25.4:1);
  }
  return {matrix:[sx,0,0,sy,0,0] as SVGMatrix,coord,physical};
}

function parseSVG(text:string){
  const xml=text.replace(/^\uFEFF/,'').trim();
  if(!xml||/<!ENTITY\b|<!DOCTYPE[^>]*\[/i.test(xml))throw Error('SVG 为空或包含不支持的实体声明。');
  if(XMLValidator.validate(xml)!==true)throw Error('SVG 的 XML 结构无效，请检查文件是否完整。');
  const parser=new XMLParser({preserveOrder:true,ignoreAttributes:false,attributeNamePrefix:'',
    ignoreDeclaration:true,ignorePiTags:true,processEntities:false,parseTagValue:false,parseAttributeValue:false});
  const roots=(parser.parse(xml) as Node[]).filter(n=>key(n)!=='#text');
  if(roots.length!==1||tag(roots[0])!=='svg')throw Error('未找到有效的 SVG 根图形。');
  return roots[0];
}

export function importSVGCreases(text:string,name='导入折痕图'):ImportResult{
  const root=parseSVG(text);
  const {coord,matrix,physical}=coordinateSystem(root[':@']??{});
  const sheets:string[]=[];
  const pending=[root];
  while(pending.length){
    const node=pending.pop()!;
    if(tag(node)==='style')sheets.push(children(node).map(c=>c['#text']??'').join(''));
    const body=children(node);
    for(let i=body.length-1;i>=0;i--)pending.push(body[i]);
  }
  const styles=svgStyleRules(sheets),segments:Segment[]=[],objects:DrawingObject[]=[],warnings:string[]=[];
  let unknown=0,ignored=0,collapsed=0;
  function visit(node:Node,parent:ReturnType<typeof styles.resolve>,base:SVGMatrix){
    const t=tag(node),attrs=node[':@']??{};
    if(t==='#text'||attrs['data-export-grid']!==undefined||attrs['data-crease-vertex']!==undefined||
      attrs['data-cp-annotation']!==undefined)return;
    const group=node===root||t==='g'||t==='a';
    if(!group&&!drawingTags.has(t)){if(['image','text','use','svg','foreignObject'].includes(t))ignored++;return;}
    const style=styles.resolve(t,attrs,parent);
    if(style.display==='none'||parseFloat(style.opacity??'1')<=0)return;
    const transform=attrs.transform?svgMultiply(base,svgTransform(attrs.transform)):base;
    if(group){
      for(const child of children(node))visit(child,style,transform);
      return;
    }
    if(style.visibility==='hidden'||style.visibility==='collapse')return;
    const color=strokeColor(style);if(color===null)return;
    const assignment=svgAssignment(color,attrs['data-cp-assignment']);
    const angleValue=attrs['data-cp-angle'];
    const angle=angleValue===undefined?defaultAngle(assignment):angleValue==='null'?null:Number(angleValue);
    if(angleValue!==undefined&&!angleValue.trim())throw Error('SVG 包含空的折角标记。');
    const add=(a:Point,b:Point)=>{
      const start=svgPoint(transform,a),end=svgPoint(transform,b);
      if(start[0]===end[0]&&start[1]===end[1]){collapsed++;return;}
      if(assignment==='U'&&!attrs['data-cp-assignment'])unknown++;
      segments.push({id:'svg-'+(segments.length+1),a:start,b:end,assignment,angle,
        ...(assignment==='A'&&color?{displayColor:color}:{})});
    };
    if(t==='line'){
      add([coord(attrs.x1,0),coord(attrs.y1,1)],[coord(attrs.x2,0),coord(attrs.y2,1)]);
    }else if(t==='rect'){
      if(coord(attrs.rx,0)||coord(attrs.ry,1))throw Error('SVG 包含圆角矩形，请先转成直线折痕。');
      const x=coord(attrs.x,0),y=coord(attrs.y,1),w=coord(attrs.width,0,true),h=coord(attrs.height,1,true);
      if(!(w>0&&h>0))throw Error('SVG 矩形尺寸无效。');
      const corners:Point[]=[[x,y],[x+w,y],[x+w,y+h],[x,y+h]];
      for(let i=0;i<4;i++)add(corners[i],corners[(i+1)%4]);
    }else if(t==='polyline'||t==='polygon'){
      const numbers=svgNumbers(attrs.points??'');
      if(numbers.length<(t==='polygon'?6:4)||numbers.length%2)throw Error('SVG 多边形或折线的坐标不完整。');
      for(let i=2;i<numbers.length;i+=2)add([numbers[i-2],numbers[i-1]],[numbers[i],numbers[i+1]]);
      if(t==='polygon'&&(numbers.at(-2)!==numbers[0]||numbers.at(-1)!==numbers[1]))
        add([numbers.at(-2)!,numbers.at(-1)!],[numbers[0],numbers[1]]);
    }else if(t==='path'){
      for(const [a,b] of svgPathLines(attrs.d??''))add(a,b);
    }else{
      const rx=coord(t==='circle'?attrs.r:attrs.rx,0,true),ry=t==='circle'?rx:coord(attrs.ry,1,true);
      const [a,b,c,d]=transform,r=Math.hypot(a,b)*rx,other=Math.hypot(c,d)*ry;
      if(!(r>0&&other>0)||Math.abs(r-other)>1e-9*r||Math.abs(a*c+b*d)>1e-9*Math.hypot(a,b)*Math.hypot(c,d))
        throw Error('SVG 包含非圆形的椭圆，请先转换成直线折痕。');
      objects.push({id:'svg-circle-'+(objects.length+1),kind:'circle',color:color||'#60938d',radius:r,
        center:svgPoint(transform,[coord(attrs.cx,0),coord(attrs.cy,1)])});
    }
  }
  visit(root,{},matrix);
  if(!segments.length&&!objects.length)throw Error('SVG 中没有可编辑的折痕线或辅助圆。请使用带描边的线段、折线或直线路径。');
  const paper=segmentPaperSize(segments);
  if(!segments.length&&objects.length){
    const extents=objects.flatMap(o=>o.kind==='circle'?[
      {a:[o.center[0]-o.radius,o.center[1]-o.radius],b:[o.center[0]+o.radius,o.center[1]+o.radius],assignment:'A'} as Segment]:[]);
    Object.assign(paper,segmentPaperSize(extents));
  }
  const doc:Doc={name,paper,segments,...(objects.length?{objects}:{}),metadata:{sourceFormat:'svg'}};
  validateDoc(doc);
  if(!physical)warnings.push('SVG 未声明物理尺寸，已保留原坐标，每单位按 1 mm 显示。');
  if(unknown)warnings.push(unknown+' 条线无法根据颜色判断山谷，已记为未指定。');
  if(styles.ignored)warnings.push('部分复杂样式选择器未应用，请核对线型。');
  if(ignored)warnings.push('只读取静态折痕，跳过了 '+ignored+' 个文字、图像或引用对象。');
  if(collapsed)warnings.push('跳过了 '+collapsed+' 条零长度线段。');
  return {doc,warnings};
}
