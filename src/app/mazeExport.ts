import {exportDocument} from '../core/formats';
import ear from 'rabbit-ear';
import {exportFoldInterchange} from '../core/foldInterchange';
import {validateDoc, type Doc, type Point} from '../core/types';
import {readMazeGrid, type MazeGrid} from './mazeGrid';

export function mazeGridSVG(grid:MazeGrid):string {
  const {width,height,rows}=readMazeGrid(grid.rows);
  const lines:string[]=[];
  rows.forEach((row,i)=>{
    const y=Math.floor(i/2);
    for(let x=0;x<row.length;x++) if(row[x]!=='x')
      lines.push(`<line x1="${x}" y1="${y}" x2="${x+1-i%2}" y2="${y+i%2}"/>`);
  });
  const guide=[];
  if(width)for(let y=0;y<=height;y++)guide.push('M0 '+y+'H'+width);
  if(height)for(let x=0;x<=width;x++)guide.push('M'+x+' 0V'+height);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${(width+1)*32}" height="${(height+1)*32}" viewBox="-0.5 -0.5 ${width+1} ${height+1}" stroke="#000000" stroke-width="0.12" stroke-linecap="round"><path d="${guide.join('')}" stroke-width=".036" stroke="#bdccc7" fill="none"/>${lines.join('')}</svg>`;
}

export function mazeCPSVG(doc:Doc,simulator=false):string {
  validateDoc(doc);
  const {width,height}=doc.paper;
  const lines=doc.segments.map(({a,b,angle,assignment})=>{
    const color=assignment==='M'?'#ff0000':assignment==='V'?'#0000ff':'#000000';
    const half=Math.abs(angle??0)===90;
    const thickness=half?0.12:0.24;
    return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width="${thickness}" opacity="${simulator&&half?0.5:1}"/>`;
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}mm" height="${height}mm" viewBox="0 0 ${width} ${height}">${lines.join('\n')}</svg>`;
}

// mazeFold already splits creases at junctions and shares exact tile coordinates.
// Reuse Rabbit Ear's planar walk without another general intersection pass.
export function mazeFoldFile(doc:Doc):string {
  validateDoc(doc);
  const vertices_coords:Point[]=[],ids=new Map<string,number>();
  function vertex(p:Point){
    const key=p.join(',');
    const id=ids.get(key);
    if(id!==undefined)return id;
    ids.set(key,vertices_coords.length);
    return vertices_coords.push(p)-1;
  }
  const edges_vertices=doc.segments.map(({a,b}):[number,number]=>[vertex(a),vertex(b)]);
  const {faces_vertices,faces_edges}=ear.graph.makePlanarFaces({vertices_coords,edges_vertices});
  const incidence=new Uint8Array(edges_vertices.length);
  for(const face of faces_edges) for(const e of face) incidence[e]++;
  if(faces_vertices.length!==edges_vertices.length-vertices_coords.length+1 ||
     doc.segments.some((s,e)=>incidence[e]!== (s.assignment==='B'?1:2)))
    throw Error('迷宫折痕无法组成完整纸面。');
  return JSON.stringify(exportFoldInterchange({
    file_spec:1.2,file_creator:'折纸工坊',file_title:doc.name,
    frame_classes:['creasePattern'],frame_attributes:['2D'],frame_unit:'mm',
    vertices_coords,edges_vertices,faces_vertices,faces_edges,
    edges_assignment:doc.segments.map(s=>s.assignment),
    edges_foldAngle:doc.segments.map(s=>s.angle??0),
    zhezhi_paper:doc.paper,
  }));
}

export type MazeCPFormat='fold'|'cp'|'print'|'simulator';
export function mazeCreaseFile(doc:Doc,format:MazeCPFormat){
  switch(format){
    case 'fold':return {text:mazeFoldFile(doc),mime:'application/json',suffix:'.fold'};
    case 'cp':return {text:exportDocument(doc,'cp',{cpCoordinates:'original'}).text,mime:'text/plain',suffix:'.cp'};
    case 'print':return {text:mazeCPSVG(doc),mime:'image/svg+xml',suffix:'-折痕.svg'};
    case 'simulator':return {text:mazeCPSVG(doc,true),mime:'image/svg+xml',suffix:'-模拟.svg'};
  }
}
