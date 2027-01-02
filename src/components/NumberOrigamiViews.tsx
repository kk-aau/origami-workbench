import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {NumberOrigamiModel} from '../app/numberOrigamiPaper';
import type {NumberShortcutEdge} from '../app/numberOrigamiShortcutGuide';
import {numberSubdivisionGuides,type NumberMark} from '../app/numberOrigamiMarking';
import type {useNumberMarking} from './NumberMarkingGuide';
import {nearestNumberSlant,numberFoldPositions} from '../app/numberOrigamiDisplay';
import {numberPaperGuide as paper} from '../app/numberOrigamiPaperGuide';
import {numberBackLabel} from '../app/numberOrigamiBack';
import type {View} from './useNumberOrigamiTool';

const colors={B:'#263b31',M:paper.mountain,V:paper.valley};
const shortcutColor='#ed8018';

// Walk each contiguous run clockwise around the cell. Adjacent triangles
// share one contour, and all cells of one colour use a single SVG fill.
function cellPath(x:number,y:number,mask:number){
  if(mask===15)return 'M'+x+' '+y+'h1v1h-1Z';
  const corner=(index:number)=>(x+[0,1,1,0][index%4])+' '+(y+[0,0,1,1][index%4]);
  const filled=(index:number)=>mask&(1<<(index%4));
  let path='';
  for(let i=0;i<4;i++){
    if(!filled(i)||filled(i+3))continue;
    path+='M'+(x+.5)+' '+(y+.5)+'L'+corner(i);
    for(let j=i;j<i+4&&filled(j);j++)path+='L'+corner(j+1);
    path+='Z';
  }
  return path;
}

export function Target({rows,text}:{rows:string[];text:string}){
  const path=rows.map((row,y)=>Array.from(row,(c,x)=>c==='.'?'':cellPath(x,y,c==='#'?15:parseInt(c,16))).join('')).join('');
  return <svg role="img" aria-label={'目标字形 '+text} viewBox={'0 0 '+rows[0].length+' '+rows.length}>
    <path d={path} fill="currentColor"/>
  </svg>;
}

function depthColor(depth:number){
  if(depth>20)return '#c64a28';
  const t=(depth-1)/19;
  return 'rgb('+[235-205*t,245-144*t,228-148*t].map(Math.round).join(',')+')';
}
export function FoldedSurface({model,view,shortcut,cells}:{
  model:NumberOrigamiModel;view:View;shortcut?:NumberShortcutEdge;cells?:readonly {x:number;y:number}[];
}){
  const {width,height,triangles,seams}=model.surface;
  const depth=view==='depth';
  const regions=model.oblique?.regions;
  const paths=useMemo(()=>{
    if(view==='back'){
      const back=model.back;
      if(!back||back.dark.length!==(regions??triangles).length)return null;
      const full=back.dark.every(Boolean);
      // Turn the sheet over left to right. The last face and its underside
      // have already been identified for every region, including slivers.
      const ink=full?'':regions?regions.map((piece,i)=>back.dark[i]?
        [piece.polygon,...piece.holes].map(ring=>'M'+ring.join('L')+'Z').join(''):'').join(''):
        triangles.map((p,i)=>back.dark[i]?cellPath(p.x,p.y,1<<p.d):'').join('');
      return <g transform={'translate('+width+' 0) scale(-1 1)'}>
        <title>{numberBackLabel(back)}</title>
        <rect width={width} height={height} fill={full?paper.ink:paper.background}/>
        {ink&&<path d={ink} fill={paper.ink} fillRule="evenodd"/>}
        <rect width={width} height={height} fill="none" stroke="#a0b0a8" strokeWidth={1.5} vectorEffect="non-scaling-stroke"/>
      </g>;
    }
    if(depth&&regions){
      const contours=new Map<number,string>();
      for(const {polygon,holes,depth:layers} of regions){
        const path=[polygon,...holes].map(ring=>'M'+ring.join('L')+'Z').join('');
        contours.set(layers,(contours.get(layers)??'')+path);
      }
      return Array.from(contours,([layers,path])=>
        <path key={layers} d={path} fill={depthColor(layers)} fillRule="evenodd"><title>{layers+' 层'}</title></path>);
    }
    // Missing sectors are off the paper, including gaps inside its bounding box.
    const stride=Math.ceil(width);
    const groups=new Map<string,Map<number,number>>();
    for(const piece of triangles){
      const fill=depth?depthColor(piece.depth):piece.dark?paper.ink:paper.background;
      if(!groups.has(fill))groups.set(fill,new Map());
      const cells=groups.get(fill)!,index=piece.y*stride+piece.x;
      cells.set(index,(cells.get(index)??0)|(1<<piece.d));
    }
    return Array.from(groups,([fill,cells])=>{
      const path=Array.from(cells,([index,mask])=>cellPath(index%stride,Math.floor(index/stride),mask)).join('');
      return <path key={fill} d={path} fill={fill}/>;
    });
  },[triangles,width,height,depth,regions,view,model.back]);
  const boundaries=useMemo(()=>view==='seams'?seams.map(([x1,y1,x2,y2])=>'M'+x1+' '+y1+'L'+x2+' '+y2).join(''):'',[seams,view]);
  return <svg role="img" aria-label={(depth?'层厚图 ':view==='back'?'折后背面 ':view==='seams'?'纸面接缝 ':'折后显色 ')+model.text}
    viewBox={'0 0 '+width+' '+height} shapeRendering="geometricPrecision">
    {paths}
    {boundaries&&<path d={boundaries} fill="none" stroke="#a3b1ab" strokeWidth={.85} vectorEffect="non-scaling-stroke"/>}
    {view==='color'&&cells?.map(({x,y})=><g key={x+'-'+y} className="gen-family-cell" fill="none">
      <title>换色格（{x}, {y}）</title>
      <rect x={x+.1} y={y+.1} width={.8} height={.8} rx={.1} stroke="white" strokeWidth={.2}/>
      <rect x={x+.1} y={y+.1} width={.8} height={.8} rx={.1} stroke={shortcutColor} strokeWidth={.12}/>
    </g>)}
    {view==='color'&&shortcut&&<g strokeLinecap="round" fill="none">
      <line x1={shortcut.edge[0]} y1={shortcut.edge[1]} x2={shortcut.edge[2]} y2={shortcut.edge[3]}
        vectorEffect="non-scaling-stroke" stroke="white" strokeWidth={5}/>
      <line className="gen-shortcut-edge" x1={shortcut.edge[0]} y1={shortcut.edge[1]} x2={shortcut.edge[2]} y2={shortcut.edge[3]}
        vectorEffect="non-scaling-stroke" stroke={shortcutColor} strokeWidth={3}/>
    </g>}
  </svg>;
}

// Draw in CSS pixels after translating to the paper origin. The construction
// is a view overlay only, beneath the actual M/V paths and independent of DPR.
function drawMark(ctx:CanvasRenderingContext2D,mark:NumberMark,spacing:number,side:number){
  const color='#7544b7';
  const x=mark.point[0]*spacing,y=mark.point[1]*spacing;
  const radius=Math.min(9,Math.max(5,spacing*.24));
  ctx.save();
  ctx.lineCap='round';
  ctx.beginPath();
  for(const [x1,y1,x2,y2] of mark.guides){
    ctx.moveTo(x1*spacing,y1*spacing);
    ctx.lineTo(x2*spacing,y2*spacing);
  }
  ctx.strokeStyle='white';ctx.lineWidth=4;ctx.stroke();
  ctx.setLineDash([4,3]);
  ctx.strokeStyle=color;ctx.lineWidth=2;ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();ctx.arc(x,y,radius,0,2*Math.PI);
  ctx.fillStyle='#7544b729';ctx.fill();
  ctx.strokeStyle='white';ctx.lineWidth=5;ctx.stroke();
  ctx.strokeStyle=color;ctx.lineWidth=2.5;ctx.stroke();
  ctx.font='bold 13px Consolas, monospace';
  ctx.textAlign=x<side/2?'left':'right';
  ctx.textBaseline='middle';
  const tx=x+(x<side/2?1:-1)*(radius+3),ty=y+(y<side/2?1:-1)*(radius+4);
  ctx.strokeStyle='white';ctx.lineWidth=4;ctx.strokeText(mark.id,tx,ty);
  ctx.fillStyle=color;ctx.fillText(mark.id,tx,ty);
  ctx.restore();
}

export function Creases({model,workspace=false,shortcut,marking,showBack=false}:{
  model:NumberOrigamiModel;workspace?:boolean;shortcut?:NumberShortcutEdge;
  showBack?:boolean;
  marking?:Pick<ReturnType<typeof useNumberMarking>,'active'|'focus'>;
}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const [grid,setGrid]=useState(true);
  const local=model.markingDivisions!==undefined&&model.markingDivisions>model.divisions;
  const [hint,setHint]=useState('');
  const gridOn=useRef(grid);
  const backing=useRef(showBack);
  const tracked=useRef(shortcut);
  const mark=useRef(marking?.active);
  const follow=useRef<'focus'|'reveal'|undefined>(undefined);
  const controls=useRef<{zoom:(factor:number)=>void;reset:()=>void;redraw:()=>void} | null>(null);
  const [percent,setPercent]=useState(100);
  useLayoutEffect(()=>{
    gridOn.current=grid;
    backing.current=showBack;
    tracked.current=shortcut;
    controls.current?.redraw();
  },[grid,shortcut,showBack]);
  useLayoutEffect(()=>{
    mark.current=marking?.active;
    follow.current=marking?.focus?'focus':'reveal';
    controls.current?.redraw();
  },[marking?.active,marking?.focus]);
  useLayoutEffect(()=>{
    const el=canvas.current!,ctx=el.getContext('2d')!;
    const positions=model.oblique?numberFoldPositions(model):undefined;
    // Keep the original scale. Only subdivide the cells used by the CP.
    const halves=new Path2D();
    if(local)for(const [x1,y1,x2,y2] of numberSubdivisionGuides(model)){
      halves.moveTo(x1,y1);halves.lineTo(x2,y2);
    }
    const paths={B:new Path2D(),M:new Path2D(),V:new Path2D()};
    for(const {assignment,a,b} of model.doc.segments){
      if(assignment!=='B'&&assignment!=='M'&&assignment!=='V')continue;
      const path=paths[assignment];
      path.moveTo(a[0],a[1]);path.lineTo(b[0],b[1]);
    }
    let zoom=1,x=0,y=0,frame=0;
    let drag:{id:number;x:number;y:number}|undefined;
    let pointer:{x:number;y:number}|undefined;
    let view={left:0,top:0,scale:1},highlight:ReturnType<typeof nearestNumberSlant>;
    function locate(){
      return gridOn.current&&positions&&pointer&&!drag
        ?nearestNumberSlant(positions.lines,pointer.x-view.left,pointer.y-view.top,view.scale):undefined;
    }
    function draw(){
      frame=0;
      const w=el.clientWidth,h=el.clientHeight,dpr=window.devicePixelRatio||1;
      if(!w||!h)return;
      const width=Math.round(w*dpr),height=Math.round(h*dpr);
      if(el.width!==width||el.height!==height){el.width=width;el.height=height;}
      const fit=Math.max(1,Math.min(w,h)-(workspace?Math.min(86,Math.max(46,Math.min(w,h)*.105)):34));
      const selected=mark.current;
      if(selected&&follow.current){
        // Stepping through the list keeps the user's magnification. Only an
        // explicit location request zooms in, to roughly five visible cells.
        if(follow.current==='focus')zoom=Math.max(zoom,model.divisions/5);
        const dx=(selected.point[0]/model.divisions-.5)*fit*zoom;
        const dy=(selected.point[1]/model.divisions-.5)*fit*zoom;
        if(follow.current==='focus'||Math.abs(dx+x)>w/2-30||Math.abs(dy+y)>h/2-30){
          x=-dx;y=-dy;
        }
      }
      follow.current=undefined;
      const side=fit*zoom,scale=side/model.doc.paper.width;
      const limit=(side-fit)/2;
      x=Math.min(limit,Math.max(-limit,x));y=Math.min(limit,Math.max(-limit,y));
      ctx.setTransform(dpr,0,0,dpr,0,0);
      ctx.clearRect(0,0,w,h);
      const left=(w-side)/2+x,top=(h-side)/2+y,grid=gridOn.current;
      ctx.translate(left,top);
      ctx.save();
      if(workspace){
        ctx.shadowColor='rgba(23,51,40,.16)';ctx.shadowBlur=14*dpr;ctx.shadowOffsetY=4*dpr;
      }
      ctx.fillStyle=paper.background;ctx.fillRect(0,0,side,side);
      ctx.restore();
      if(backing.current&&model.back?.panel){
        const [l,t,r,b]=model.back.panel,unit=side/model.divisions;
        ctx.save();
        ctx.fillStyle='rgba(41,158,124,.18)';
        ctx.fillRect(l*unit,t*unit,(r-l)*unit,(b-t)*unit);
        ctx.restore();
      }
      if(grid){
        const n=model.divisions,spacing=side/n;
        const step=spacing>=24?1:n%4===0?4:n%3===0?3:n%5===0?5:2;
        ctx.font=workspace?'11px Consolas, monospace':'10px Consolas, monospace';
        ctx.fillStyle=getComputedStyle(el).color||'#687672';
        for(let i=0;i<=n;i++){
          const at=i*spacing,major=i%step===0||i===n;
          if(i&&i!==n){
            ctx.strokeStyle=major?'#b7c9c4':'#dfe7e4';ctx.lineWidth=major ? .8 : .55;
            ctx.beginPath();ctx.moveTo(at,0);ctx.lineTo(at,side);ctx.moveTo(0,at);ctx.lineTo(side,at);ctx.stroke();
          }
          if(major){
            ctx.textAlign='center';ctx.fillText(String(i),at,workspace?-8:-4);
            ctx.textAlign='right';ctx.fillText(String(i),workspace?-8:-3,at+3);
          }
        }
      }
      if(selected){
        const spacing=side/model.divisions;
        if(local){
          ctx.save();ctx.scale(spacing,spacing);
          ctx.strokeStyle='#9160be';ctx.lineWidth=1.2/spacing;
          ctx.setLineDash([3/spacing,2/spacing]);ctx.stroke(halves);
          ctx.restore();
        }
        drawMark(ctx,selected,spacing,side);
      }
      ctx.scale(scale,scale);
      // Draw the hollow location marks under the CP so every crease stays
      // continuous. Limit their screen radius even at high magnification.
      if(grid&&positions){
        const radius=Math.min(5,Math.max(2.5,side/model.divisions*.18))/scale;
        ctx.strokeStyle=paper.ink;ctx.lineWidth=1.2/scale;
        ctx.beginPath();
        for(const [px,py] of positions.pins){
          ctx.moveTo(px+radius,py);
          ctx.arc(px,py,radius,0,2*Math.PI);
        }
        ctx.stroke();
      }
      // Use the same CSS-pixel transform as the canvas, independent of DPR.
      view={left,top,scale};
      highlight=locate();
      setHint(highlight?.hint??'');
      // Keep the paper's M/V strokes on top. Changing the selected edge
      // only schedules a redraw and preserves the existing pan and zoom.
      if(tracked.current){
        const unit=model.doc.paper.width/model.divisions;
        ctx.save();
        ctx.lineCap='round';
        ctx.beginPath();
        for(const [,x1,y1,x2,y2] of tracked.current.folds){
          ctx.moveTo(x1*unit,y1*unit);ctx.lineTo(x2*unit,y2*unit);
        }
        ctx.strokeStyle='white';ctx.lineWidth=9/scale;ctx.stroke();
        ctx.strokeStyle=shortcutColor;ctx.lineWidth=6/scale;ctx.stroke();
        ctx.restore();
      }
      if(highlight){
        ctx.strokeStyle=colors[highlight.assignment];ctx.lineWidth=2.5/scale;
        ctx.beginPath();ctx.moveTo(...highlight.a);ctx.lineTo(...highlight.b);ctx.stroke();
      }
      for(const key of ['M','V','B'] as const){
        ctx.strokeStyle=colors[key];
        ctx.lineWidth=(key==='B'?1.4:Math.min(1.2,Math.max(.5,side/model.divisions*.16)))/scale;
        ctx.stroke(paths[key]);
      }
      setPercent(Math.round(100*zoom));
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
    function magnify(factor:number,cx=0,cy=0){
      const next=Math.max(1,Math.min(Math.max(16,model.divisions),zoom*factor));
      x=cx+(x-cx)*next/zoom;y=cy+(y-cy)*next/zoom;zoom=next;
      schedule();
    }
    function wheel(event:WheelEvent){
      event.preventDefault();
      const rect=el.getBoundingClientRect();
      magnify(Math.exp(-event.deltaY*(event.deltaMode ? .05 : .002)),event.clientX-rect.left-rect.width/2,event.clientY-rect.top-rect.height/2);
    }
    function down(event:PointerEvent){
      if(event.button!==0||drag)return;
      el.setPointerCapture(event.pointerId);
      leave();
      drag={id:event.pointerId,x:event.clientX,y:event.clientY};
    }
    function move(event:PointerEvent){
      if(!drag&&positions&&gridOn.current&&event.pointerType!=='touch'){
        pointer={x:event.offsetX,y:event.offsetY};
        if(locate()!==highlight)schedule();
        return;
      }
      if(drag?.id!==event.pointerId)return;
      x+=event.clientX-drag.x;y+=event.clientY-drag.y;
      drag.x=event.clientX;drag.y=event.clientY;schedule();
    }
    function leave(){if(pointer){pointer=undefined;schedule();}}
    function release(){drag=undefined;}
    const observer=new ResizeObserver(schedule);
    observer.observe(el);
    const theme=new MutationObserver(schedule);
    theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
    controls.current={zoom:magnify,reset:()=>{x=y=0;zoom=1;schedule();},redraw:schedule};
    el.addEventListener('wheel',wheel,{passive:false});
    el.addEventListener('pointerdown',down);
    el.addEventListener('pointermove',move);
    el.addEventListener('pointerleave',leave);
    el.addEventListener('lostpointercapture',release);
    return ()=>{
      controls.current=null;observer.disconnect();theme.disconnect();cancelAnimationFrame(frame);
      el.removeEventListener('wheel',wheel);el.removeEventListener('pointerdown',down);
      el.removeEventListener('pointermove',move);el.removeEventListener('pointerleave',leave);
      el.removeEventListener('lostpointercapture',release);
    };
  },[model,workspace,local]);
  const locating=!!(model.oblique&&grid&&hint);
  return <div className="no-creases">
    <div className="no-toolbar">
      <strong>折痕图</strong>
      {workspace&&<span className="no-size">{model.divisions} × {model.divisions}{local?' · 局部对半':''}</span>}
      <button className="ui-button" aria-pressed={grid} onClick={()=>setGrid(v=>!v)}
        title={model.oblique?'显示定位网格和非 45° 斜线端点，不会写入 CP':'定位参考线，不会写入 CP'}>网格</button>
      {!workspace&&<><span className="no-mountain">山折</span><span className="no-valley">谷折</span></>}
      <button className="ui-button" aria-label="缩小折痕图" disabled={percent===100} onClick={()=>controls.current?.zoom(.8)}>−</button>
      <button className="ui-button" aria-label="还原折痕图" title="还原视图" onClick={()=>controls.current?.reset()}>{percent}%</button>
      <button className="ui-button" aria-label="放大折痕图" onClick={()=>controls.current?.zoom(1.25)}>＋</button>
    </div>
    <canvas ref={canvas} aria-label="折痕图，滚轮缩放，拖动平移" data-mark={marking?.active?.id}
      title={locating?undefined:'滚轮缩放，拖动平移，点击百分比还原'}/>
    <div className="no-legend" style={{position:'relative',visibility:locating?'hidden':undefined}}>
      {locating&&<output style={{position:'absolute',inset:0,visibility:'visible',display:'grid',placeItems:'center',
        textAlign:'center',fontVariantNumeric:'tabular-nums',pointerEvents:'none'}}>{hint}</output>}
      <span className="no-face" title="用一张正方形双色纸，想显示数字笔画的颜色朝上，背景颜色朝下。"><i style={{background:paper.ink}}/>{paper.instruction}</span>
      <span className="no-back"><i style={{background:paper.background}}/>{paper.opposite}朝下</span>
      {grid&&model.oblique&&<span title="指向非 45° 斜线，查看端点格坐标和与水平线的夹角"><i style={{width:10,height:10,border:'1.5px solid '+paper.ink,borderRadius:'50%'}}/>非 45° 端点</span>}
      {workspace&&<><span className="no-mountain">山折 M</span><span className="no-valley">谷折 V</span></>}
    </div>
  </div>;
}
