import {buildFold} from '../core/geometry';
import {exportFoldInterchange} from '../core/foldInterchange';
import {validateDoc,type Doc,type FoldGraph,type Point} from '../core/types';
import type {ReliefGrid,ReliefTop} from './reliefGrid';

export function reliefFoldFile(doc:Doc,graph:FoldGraph=buildFold(doc).graph):string {
  validateDoc(doc);
  if(!graph.faces_vertices?.length)throw Error('凸出折痕没有形成纸面。');
  // Keep the standard CP graph compact. Neighbour tables can be reconstructed.
  const {
    vertices_coords,edges_vertices,edges_assignment,edges_foldAngle,faces_vertices,faces_edges}=graph;
  return JSON.stringify(exportFoldInterchange({
    file_spec:1.2,file_creator:'折纸工坊',file_title:doc.name,frame_classes:['creasePattern'],frame_attributes:['2D'],frame_unit:'mm',
    vertices_coords,edges_vertices,edges_assignment,edges_foldAngle,faces_vertices,faces_edges,
    zhezhi_paper:doc.paper,
  }));
}

export function reliefOBJ({vertices,faces}:{vertices:[number,number,number][];faces:number[][]}):string {
  // Coincident vertices may belong to separate paper layers. Keep their original indices.
  const lines=['# Units: mm','o FoldedPaper'];
  if(!faces.length)throw Error('缺少折后纸面。');
  for(const p of vertices){
    if(p.length!==3||!p.every(Number.isFinite))throw Error('折后坐标无效。');
    // Number.toString() erases the sign of -0. Preserve every coordinate
    // so re-reading the OBJ recovers exactly the verified vertex buffer.
    lines.push('v '+p.map(n=>Object.is(n,-0)?'-0':String(n)).join(' '));
  }
  for(const face of faces){
    if(face.length<3||face.some(i=>!Number.isInteger(i)||i<0||i>=vertices.length))
      throw Error('折后面索引无效。');
    lines.push('f '+face.map(i=>i+1).join(' '));
  }
  return lines.join('\n')+'\n';
}

export function reliefStroke(angle:number,extended:boolean):string {
  if(!angle)return '#000000';
  if(!extended)return angle<0?'#ff0000':'#0000ff';
  if(angle<0)return angle<=-179.99?'#bd1637':'#ee6617';
  if(angle<100)return '#00877b';
  if(angle<120)return '#1581ce';
  if(angle<150)return '#8246c4';
  return '#243bc2';
}

export function reliefCreaseSVG(doc:Doc,tops:ReliefTop[],grid:ReliefGrid,
  {extended,color,simulator=false}:{extended:boolean;color:string|null;simulator?:boolean}):string {
  const polygons=!simulator&&color?tops.filter(t=>grid.cells[t.y]?.[t.x]).map(t=>t.points):[];
  return reliefPaperSVG(doc,polygons,{extended,color,simulator});
}

export function reliefPaperSVG(doc:Doc,polygons:Point[][],
  {extended,color,simulator=false}:{extended:boolean;color:string|null;simulator?:boolean}):string {
  validateDoc(doc);
  const {width,height}=doc.paper;
  const svg=[`<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">`];
  if(!simulator&&color){
    if(!/^#[a-f0-9]{6}$/i.test(color))throw Error('顶面颜色须为六位十六进制色值。');
    for(const points of polygons){
      const coords=points.map(([u,v])=>{
        if(!Number.isFinite(u)||!Number.isFinite(v))throw Error('顶面坐标无效。');
        return `${u},${v}`;
      });
      svg.push(`<polygon points="${coords.join(' ')}" fill="${color}"/>`);
    }
  }
  for(const {a,b,angle} of doc.segments){
    const degrees=angle??0;
    const stroke=reliefStroke(degrees,!simulator&&extended);
    const opacity=simulator&&degrees?Math.abs(degrees)/180:1;
    const thickness=degrees&&Math.abs(degrees)<180?0.15:0.25;
    svg.push(`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${stroke}" stroke-width="${thickness}" opacity="${opacity}"/>`);
  }
  svg.push('</svg>');
  return svg.join('\n');
}
