import type {CoCheck} from '../../app/corigami/verify';
import type {CoSolution,CoMesh} from '../../app/corigami/protocol';
import {meshQuality} from '../../app/corigami/mesh';
import type {Doc} from '../../core/types';

interface Props {
  solution:CoSolution;
  manual:boolean;
  mesh?:CoMesh;
  check?:CoCheck;
  onVerify:()=>void;
  onExport:()=>void;
  onAdopt:(doc:Doc)=>void;
  disabled:boolean;
  paperWidth:number;
}
export function errorMm(v:number){
  return v<1e-8?'< 0.00000001':Number(v.toPrecision(4)).toString();
}
function Result({result,onExport,onAdopt,disabled,manual}:Omit<Props,'solution'|'paperWidth'|'onVerify'|'check'>&{result:CoCheck}){
  const q=result, original=q.variant==='original';
  const title=original?(manual?'当前手改 CP':'原始基形'):q.variant==='merged'?'合并共线副本':'格线复原副本';
  return <>
    {!original&&<section className="co-check-alternate">
      <strong>原图未通过</strong>
      <p>{q.original.message}</p>
      <p>以下仅适用于{title}。{q.maxMove>0&&'最大移点 '+errorMm(q.maxMove)+' mm。'}
        {!!q.merged&&'合并 '+q.merged+' 段。'}{!!q.omittedFlat&&'略去 '+q.omittedFlat+' 个 0° 标记。'}原图未变。</p>
    </section>}
    <h3>{title}</h3>
    <dl className="co-facts">
      <dt>平折几何</dt><dd>{q.geometry==='ready'?'通过':'未通过'}</dd>
      <dt>静态层序</dt><dd>{q.layers==='solved'?'已求得':q.layers==='no-solution'?'未找到解':'未确认'}</dd>
      <dt>材料纸面</dt><dd>{q.faces}</dd>
      {q.preview&&<><dt>最厚处</dt><dd>{q.preview.maxDepth} 层</dd>
        <dt>核验分区</dt><dd>{q.preview.verifiedCells}</dd></>}
    </dl>
    {q.preview&&<svg className="co-flat-thumb" viewBox={q.preview.viewBox} role="img" aria-label="经工坊验证的平折纸面">
      {q.preview.paths.map(({face,d,front},i)=><path key={face+'-'+i} d={d} className={front?'co-front':'co-back'} fillRule="nonzero" vectorEffect="non-scaling-stroke"/>)}
    </svg>}
    <p>{q.message}</p>
    {q.layers==='solved'&&<p>这里核对了一份合法层序。送到编辑器后重算，可能选到另一份层序。</p>}
    {!original&&<div className="co-action-pair">
      <button disabled={disabled} onClick={onExport}>导出{title}</button>
      <button disabled={disabled} onClick={()=>onAdopt(q.doc)}>送副本到折痕编辑</button>
    </div>}
  </>;
}
export default function Inspection({solution,check,onVerify,onExport,onAdopt,disabled,paperWidth,mesh,manual}:Props){
  const file=solution.strategy==='import';
  const quality=mesh&&meshQuality(mesh,paperWidth);
  const missing=manual?!mesh:file&&!solution.base.baseAngles?.some(v=>v!==0);
  return <div className="co-inspection">
    <h3>{manual?'手改稿平折':'基形平折'}</h3>
    <p>{manual?'按手改稿的折角检查。空间折角不会改成 180°。':file?'按文件记录的基形角验证。':'对原始山谷和展开图独立求解。'}{!manual&&solution.shaped?'整形后的空间折角保留。':''}</p>
    <button className="primary" disabled={disabled||missing} onClick={onVerify}>{manual?'验证手改稿':check?'重新验证基形':'验证平折'}</button>
    {check?<Result result={check} manual={manual} disabled={disabled} onAdopt={onAdopt} onExport={onExport}/>:<p>{missing?(manual?'手改稿尚未闭合。':'导入文件缺少有效基形角。'):'工坊尚未验证这张图。'}</p>}
    <h3>计算记录</h3>
    <dl className="co-facts">
      <dt>布局</dt><dd>{file?'双帧文件':solution.strategy==='stack'?'堆叠':'紧凑'}</dd>
      <dt>生成时的基形检查</dt><dd>{solution.global===true?'通过':solution.global===false?'未通过':'未确认'}</dd>
      <dt>纸张等分</dt><dd>{solution.base.grid}</dd>
      <dt>{file?'原文件边数':'原始基形边数'}</dt><dd>{solution.base.edges.length}</dd>
      {quality&&<><dt>当前最大边长差</dt><dd>{errorMm(quality.maxError)} mm</dd></>}
    </dl>
    {solution.warnings.map((w,i)=><p key={i}>{w}</p>)}
    <p>显示姿态不代表整段运动无穿插。静态核验不含纸厚和手折步骤。</p>
  </div>;
}

