import type {MazeGrid} from './mazeGrid';

type View = {yaw:number; pitch:number; front:boolean};

export function mazeProjection(grid:MazeGrid, channel:number, view:View):string {
  const {width:w,height:h,rows}=grid;
  const angle=(view.yaw%360 || 0)*Math.PI/180;
  const elevation=Math.min(90,Math.max(10,view.pitch || 10))*Math.PI/180;
  const sin=view.front ? 0 : Math.sin(angle);
  const cos=view.front ? 1 : Math.cos(angle);
  const squash=view.front ? 1 : Math.sin(elevation);
  const height=1/(Number.isFinite(channel) ? Math.max(1,channel) : 1);
  const rise=(view.front ? .5 : Math.cos(elevation))*height;
  const shift=view.front ? rise : 0;
  const number=(n:number)=>Math.round(n*10000)/10000;
  function point(x:number,y:number,top=false) {
    return number(cos*x-sin*y+(top ? shift : 0))+','+number((sin*x+cos*y)*squash-(top ? rise : 0));
  }
  function rect(x:number,y:number,r:number,b:number,top=false) {
    return 'M'+point(x,y,top)+'L'+point(r,y,top)+' '+point(r,b,top)+' '+point(x,b,top)+'Z';
  }
  const half=view.front ? .1 : .045;
  const border=.23;
  const floor=rect(-border,-border,w+border,h+border);
  const dx=Math.abs(cos)*(w+2*border)+Math.abs(sin)*(h+2*border);
  const dy=(Math.abs(sin)*(w+2*border)+Math.abs(cos)*(h+2*border))*squash;
  const pad=.1;
  const bounds=[(cos*w-sin*h-dx)/2-pad,((sin*w+cos*h)*squash-dy)/2-rise-pad,
    dx+shift+2*pad,dy+rise+2*pad].map(number).join(' ');
  const svg=[`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds}" stroke-linejoin="round">`,
    `<path d="${floor}" fill="#fffaf0" stroke="#b9b7a8" stroke-width=".018"/>`];
  if(w&&h){
    const guides=[];
    for(let x=0;x<=w;x++)guides.push(`<polyline points="${point(x,0)} ${point(x,h)}"/>`);
    for(let y=0;y<=h;y++)guides.push(`<polyline points="${point(0,y)} ${point(w,y)}"/>`);
    svg.push(`<g stroke="#dedbce" stroke-width=".012" fill="none">${guides.join('')}</g>`);
  }

  // Subdivide each grid interval into joint and span cells. Their union has
  // no internal vertical faces, including at T junctions and crossings.
  const nx=2*w+1,ny=2*h+1;
  const cells=new Uint8Array(nx*ny);
  let tops='';
  for(let y=0;y<=h;y++) for(let x=0;x<=w;x++) {
    const i=2*(y*nx+x);
    if(x<w && rows[2*y]?.[x]==='-') {
      cells[i]=cells[i+1]=cells[i+2]=1;
      tops+=rect(x-half,y-half,x+1+half,y+half,true);
    }
    if(y<h && rows[2*y+1]?.[x]==='|') {
      cells[i]=cells[i+nx]=cells[i+2*nx]=1;
      tops+=rect(x-half,y-half,x+half,y+1+half,true);
    }
  }
  // A viewing ray traverses monotonically increasing signed grid indices
  // toward the camera. Equal diagonal ranks therefore cannot occlude one another.
  const sx=view.front || sin<0 ? -1 : 1;
  const sy=cos<0 ? -1 : 1;
  const edge=(i:number)=>Math.floor(i/2)+(i%2 ? half : -half);
  function side(x:number,y:number,r:number,b:number) {
    return 'M'+point(x,y)+'L'+point(r,b)+' '+point(r,b,true)+' '+point(x,y,true)+'Z';
  }
  function paint(d:string,color:string) {
    if(d) svg.push(`<path fill="${color}" stroke="${color}" stroke-width=".009" d="${d}"/>`);
  }
  if(tops && rise>1e-10) for(let rank=0;rank<nx+ny-1;rank++) {
    let vertical='',horizontal='';
    for(let u=Math.max(0,rank-ny+1);u<=Math.min(rank,nx-1);u++) {
      const v=rank-u;
      const x=sx>0 ? u : nx-1-u;
      const y=sy>0 ? v : ny-1-v;
      const index=y*nx+x;
      if(!cells[index]) continue;
      if((view.front || Math.abs(sin)>1e-10) && (u===nx-1 || !cells[index+sx])) {
        const a=edge(sx>0 ? x+1 : x);
        vertical+=side(a,edge(y),a,edge(y+1));
      }
      if(Math.abs(cos)>1e-10 && (v===ny-1 || !cells[index+sy*nx])) {
        const b=edge(sy>0 ? y+1 : y);
        horizontal+=side(edge(x),b,edge(x+1),b);
      }
    }
    paint(vertical,'#276966');
    paint(horizontal,'#499b91');
  }
  // Every top lies in the same plane, nearer than any overlapping side.
  paint(tops,'#94d5c4');
  return svg.join('')+'</svg>';
}
