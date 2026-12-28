import {useLayoutEffect,useState,type ComponentProps} from 'react';
import {defaultModelColors} from '../../app/modelColors';
import {unitPaperSide} from '../../app/hydrangeaLibrary';
import type {Doc,FlatFoldResult} from '../../core/types';
import type {HydrangeaFoldState} from './useHydrangeaFold';
import {TessFlatDrawing} from '../TessFlatPane';
import './HydrangeaFold.css';

type Props={doc:Doc;side:'front'|'back'|'both';swapSides?:boolean;onSwap?:()=>void;onVerified?:(r:FlatFoldResult|undefined)=>void;
  renderFoldOverlay?:ComponentProps<typeof TessFlatDrawing>['renderOverlay'];
  fold:HydrangeaFoldState;onAdjust?:(side:'front'|'back')=>void;busy:boolean};
const colors=defaultModelColors();

function Verified({result,notify}:{result:FlatFoldResult;notify:NonNullable<Props['onVerified']>}){
  useLayoutEffect(()=>{notify(result);return ()=>notify(undefined);},[notify,result]);
  return null;
}

export default function HydrangeaFold({doc,side,swapSides=false,onSwap,fold,onAdjust,busy,onVerified,renderFoldOverlay}:Props){
  const {boundary,stop,result,retry:again}=fold;
  const [fit,refit]=useState(0);
  const input=doc.segments;
  const total=result?.layers.solutionCountExact??result?.layers.solutionCount;
  const index=result?.layers.solutionIndex;
  const [view,setView]=useState<{input:Doc['segments'];side:Props['side'];back:boolean}>();
  const back=view?.input===input&&view.side===side?view.back:side==='back';
  const camera=unitPaperSide(back?'back':'front',swapSides);
  const status=(message:string,stop?:()=>void,pending=false)=><div className="hyd-fold-status" role="status">
    <span>{message}</span>
    {boundary&&(!pending||stop)&&<button type="button" onClick={stop??again}>{stop?'停止':'重试'}</button>}
  </div>;
  return <section className="hyd-fold" aria-label="平折结果">
    <div className="hyd-fold-heading"><strong>平折结果</strong>
      {onSwap&&<button type="button" disabled={busy||result?.layers.status!=='solved'}
        title={back?'把当前显示的一面定为正面，另一面定为背面':'交换正反面定义，保留原有山谷线和层序'}
        onClick={()=>{onSwap();setView({input,side,back:false});}}>{back?'设为正面':'对调正反面'}</button>}
      {onAdjust&&<button type="button" disabled={busy||result?.layers.status!=='solved'} onClick={()=>onAdjust(back?'back':'front')}>调整层序</button>}
    </div>
    <div className="hyd-fold-stage">
      {!boundary?status('缺少纸张边界，暂时无法平折。'):
        !result?status('正在计算平折与层序…',stop,true):
        result.geometry.status!=='ready'?status(result.geometry.message||'平折几何未通过验证。'):
        result.layers.status!=='solved'?status(result.layers.message||'层序未确认。'):
        <TessFlatDrawing standalone result={result} back={camera==='back'} xray={false} fit={fit}
          rotation={0} colors={colors} renderOverlay={renderFoldOverlay} renderReadout={({opaque,issue,cancel})=>
            opaque?(onVerified?<Verified result={result} notify={onVerified}/>:null):status(issue||(cancel?'正在验证纸面遮挡…':'纸面遮挡未确认。'),cancel)}/>}
    </div>
    <div className="hyd-fold-caption">
      {result?.layers.status==='solved'&&[result.geometry.faces.length+' 个纸面',
        index!==undefined?'第 '+(BigInt(index)+1n)+' 解'+(total?' / '+total:''):'层序已求解',
        result.layers.relativeConstraints?.length?result.layers.relativeConstraints.length+' 条约束':'',
        swapSides?'正反已对调':''].filter(Boolean).join(' · ')}
    </div>
    <div className="hyd-fold-tools">
      <button type="button" aria-pressed={!back} onClick={()=>setView({input,side,back:false})}>正面</button>
      <button type="button" aria-pressed={back} onClick={()=>setView({input,side,back:true})}>背面</button>
      <button type="button" onClick={()=>refit(n=>n+1)} disabled={result?.layers.status!=='solved'}>适合窗口</button>
    </div>
  </section>;
}
