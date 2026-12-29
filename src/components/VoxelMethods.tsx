import {useMemo,useState} from 'react';
import {voxelPlan,type VoxelMethod} from '../app/voxelPlan';
import {methodNames,type ReliefDesign} from '../app/reliefDesign';
const notes={
  naive:'每次凸出一块。相邻方块也各自分配折褶。',
  pleat:'同批、同行或同列的方块共用折褶，保留每块的侧壁。',
  side:'相邻且朝向一致的方块可共用侧面，成片凸出，比较分组后选择用纸较少的方案。',
};

interface Props{
  design:ReliefDesign;
  disabled:boolean;
  layered:boolean;
  supported:boolean;
  choose:(method?:VoxelMethod,terrain?:boolean)=>void;
}
export default function VoxelMethods({design,disabled,layered,choose,supported}:Props){
  const [open,expand]=useState(false);
  const {grid,strategy,forceTerrain}=design;
  const current=strategy??(grid.gaps?'side':undefined);
  const compare=!supported&&(!!current||layered||open);
  const methods=useMemo(()=>{
    if(!compare)return [];
    return (Object.keys(methodNames) as VoxelMethod[]).map(id=>{
      try{
        const {cols,rows,steps}=voxelPlan(grid,id);
        return {id,size:cols+' × '+rows,batches:steps.length,area:cols*rows};
      }catch{return {id,size:'未连通',batches:0,area:0};}
    });
  },[compare,grid]);
  if(supported)return <div className="relief-efficiency">悬空放置 · 自动生成支撑折痕</div>;
  const area=methods.find(m=>m.id===current)?.area;
  return <>
    <div className="maze-switch" role="group" aria-label="凸出折法">
      <button aria-pressed={!strategy&&!forceTerrain} disabled={disabled} onClick={()=>choose()}>自动</button>
      <button aria-pressed={!!strategy} disabled={disabled} onClick={()=>{expand(true);choose(strategy??'side');}}>凸出法</button>
      <button aria-pressed={forceTerrain} disabled={disabled||!!grid.gaps}
        title={grid.gaps?'正交地形不支持底部留空，请选择凸出法':'适合各列实心的连续高度'}
        onClick={()=>choose(undefined,true)}>正交地形</button>
    </div>
    {!layered&&!current&&<button className="relief-comparison" aria-expanded={compare} onClick={()=>expand(!open)}>
      {open?'收起折法对比':'比较三种凸出法'}</button>}
    {compare&&<div className="relief-methods" role="group" aria-label="三种凸出法用纸对比">
      <div><span>方案</span><span>纸宽 × 高（格）</span><span>批次</span></div>
      {methods.map(({id,size,batches,area})=><button type="button" key={id} aria-label={methodNames[id]}
        data-method={id} data-area={area} title={notes[id]} aria-pressed={current===id}
        disabled={disabled} onClick={()=>choose(id)}>
        <span>{methodNames[id]}</span><span>{size}</span><span>{batches||'—'}</span>
      </button>)}
      <p className="maze-sub">{current?notes[current]:'选择任一折法，按相同的方块边长比较展开纸张。'}
        {area&&methods[0].area>area?'方块等大时，比逐块凸出省纸 '+Number((100*(1-area/methods[0].area)).toFixed(1))+'%。':''}
      </p>
    </div>}
  </>;
}
