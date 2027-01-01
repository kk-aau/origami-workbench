import {useMemo} from 'react';
import {branchLabels} from '../../app/corigami/feedback';
import {layoutArea,pathBudget,type Profile} from '../../app/corigami/material';
import {regionSelection} from '../../app/corigami/paper';
import {edgeKey,type CoRegion,type CoSelection,type CoSolution,type CoTree} from '../../app/corigami/protocol';

interface Props {
  tree:CoTree;solution:CoSolution;selection:CoSelection;paperWidth:number;
  profile?:Profile;level?:number;disabled:boolean;
  onRegion:(value:CoSelection)=>void;onLevel:(value?:number)=>void;
}
const regionName:Record<CoRegion['kind'],string>={flap:'纸瓣',river:'河道',reserved:'预留区'};
const num=(n:number)=>Number(n.toFixed(4));
export default function Material({tree,solution,selection,paperWidth,profile,level,disabled,onRegion,onLevel}:Props){
  const {base}=solution;
  const treeInfo=useMemo(()=>pathBudget(tree),[tree]);
  const names=useMemo(()=>branchLabels(tree),[tree]);
  const edges=useMemo(()=>new Map(tree.edges.map(e=>[edgeKey(e),e])),[tree]);
  const {regions,grid}=base;
  const step=paperWidth/grid;
  const mm=(v:number)=>Number((v*step).toPrecision(5))+' mm';
  const selected=selection.region??regions.findIndex(r=>r.sticks.includes(selection.stick??''));
  const part=regions[selected];
  const range=profile?.ranges[selected];
  const span=range?num(range.max-range.min):null;
  const keys=part?.sticks??[];
  const edge=keys.length===1?edges.get(keys[0]):undefined;
  const length=keys.reduce((sum,id)=>sum+(edges.get(id)?.length??0),0);
  const title=(r:CoRegion,i:number)=>regionName[r.kind]+' '+(i+1)+(r.sticks.length?
    ' · '+r.sticks.map(k=>names.get(k)??k).join(' / '):'');
  return <section className="co-material" aria-label="基形配纸分析">
    <h3>原纸分配</h3>
    <div className="co-material-summary">
      <span>{grid} 等分 · 每格 {mm(1)}</span>
      <span>{treeInfo?.tips??'—'} 个末端 · {regions.filter(r=>r.kind==='flap').length} 个纸瓣 · {regions.filter(r=>r.kind==='river').length} 条河道</span>
    </div>
    <select aria-label="配纸区域" value={selected} disabled={disabled} onChange={event=>{
      const id=Number(event.currentTarget.value);
      onRegion(id<0?{}:regionSelection(base,tree,id));
    }}>
      <option value={-1}>选择纸瓣、河道或预留区</option>
      {regions.map((r,i)=><option key={i} value={i}>{title(r,i)}</option>)}
    </select>
    {part?<div className="co-material-detail">
      <dl className="co-facts">
        {keys.length>0&&<><dt>名义枝长{keys.length>1?'合计':''}</dt><dd>{length} 格 · {mm(length)}</dd></>}
        {!!part.rects.length&&<><dt>布局占纸</dt><dd>{num(layoutArea(part.rects,grid))} 格²</dd></>}
        {part.kind==='flap'&&edge&&<><dt>请求枝宽</dt><dd>{edge.width} 格</dd></>}
        <dt>基形横跨</dt><dd>{span!=null?span+' 格 · '+mm(span):'无可核对高程'}</dd>
      </dl>
      {keys.length>1&&<p>这 {keys.length} 段骨枝共用同一区域。分割骨枝可以增加关节，新增纸尖还需要分叉和相应的纸。</p>}
      {part.kind==='river'&&<p>河道隔开两组纸尖。看带子横向的宽度，沿弯道量出的总长不能当作河宽。</p>}
      {part.kind==='reserved'&&<p>这块纸保留给布局过渡。预留区不单独形成一个末端。</p>}
      {part.kind==='flap'&&edge&&span!=null&&edge.width>span+1e-6&&<p className="co-width-note">横跨小于请求枝宽。到高级选项检查层移结构，并核对该枝和预留区。</p>}
      {part.kind==='flap'&&edge&&edge.width===1&&<p>改变骨长会重新分配原纸。若只想改变指向，请改方位角或仰角。</p>}
      <small>占纸按纸内布局矩形的并集计算。横跨取关联整面在基形等高方向上的投影跨度，各截面可能不同宽。</small>
    </div>:<p>在图中点一根骨枝，或从上方选区查它占了多少纸。相邻骨枝可以共用一片纸瓣。</p>}
    <h3>高程对照</h3>
    {profile?<><div className="co-levels" role="group" aria-label="突出等高线">
      <button type="button" disabled={disabled} aria-pressed={level==null} onClick={()=>onLevel()}>关闭</button>
      {[...profile.levels.keys()].sort((a,b)=>a-b).map(h=>
        <button type="button" key={h} disabled={disabled} aria-pressed={h===level} onClick={()=>onLevel(h)}
          title={'高程 '+h+' 格，共 '+profile.levels.get(h)!.length+' 段'}>{num(h)} 格</button>)}
    </div><p>{level!=null?'已突出 '+profile.levels.get(level)?.length+' 段。':''}以折后基形的轴为零，正负方向由求解标记确定。相同高程可以同时有山折和谷折。</p></>:
      <p>本次基形没有足够的等高线可供复核。旧工程可以另存后重新生成。</p>}
    {treeInfo&&<details><summary>最长的尖到尖路径 · {treeInfo.length} 格</summary>
      <p>把两端之间的骨长逐段相加，得到 {mm(treeInfo.length)} 的名义路径。它用于比较分支比例，不能替代原纸位置和层序检查。</p>
      <ol>{treeInfo.path.map(id=><li key={id}>{names.get(id)} · {edges.get(id)?.length} 格</li>)}</ol>
    </details>}
  </section>;
}
