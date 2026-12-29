import {useRef,useState} from 'react';
import {RELIEF_HEIGHT,type ReliefGrid} from '../app/reliefGrid';
import {reliefText} from '../app/reliefText';
import AppDialog from './AppDialog';
import './MazeDialogs.css';

export type ReliefFormat='json'|'fold'|'obj'|'cp'|'print'|'simulator'|'view';
const formats:readonly [ReliefFormat,string,string,string][]=[
  ['fold','折痕与折角','FOLD','将展开纸面、山谷、目标折角与毫米尺寸一起保存。'],
  ['obj','折后纸面','OBJ','按折痕反算的纸面网格，含折回的底层，单位为毫米。'],
  ['print','打印折痕图','SVG','保留当前折线配色、顶面着色及纸张尺寸。'],
  ['simulator','模拟器折痕图','SVG','使用红蓝线和透明度表示山谷与目标折角。'],
  ['cp','折痕图','CP','只导出纸边与折痕，省略单位和目标折角。'],
  ['view','方块视图','SVG','保存当前角度的设计示意，数字为每格层数。'],
];
export function ReliefExportDialog({close,save}:{close:()=>void;save:(format:ReliefFormat)=>void}){
  return <AppDialog className="maze-dialog" title="导出立方体凸出" onClose={close}>
    <div className="maze-formats">{formats.map(([id,title,ext,detail])=>
      <button type="button" key={id} data-relief-export={id} aria-label={title+' '+ext}
        onClick={()=>{close();save(id);}}>
        <strong>{title}</strong><small>{detail}</small><span>{ext}</span>
      </button>)}</div>
  </AppDialog>;
}

export function ReliefTextDialog({level,close,apply}:{level:number;close:()=>void;apply:(grid:ReliefGrid)=>void}){
  const [raw,edit]=useState('6.849'),[height,setHeight]=useState(String(level)),[error,fail]=useState('');
  const input=useRef<HTMLTextAreaElement>(null);
  function create(){
    try{apply(reliefText(raw,Number(height)));close();}
    catch(e){fail(e instanceof Error?e.message:'请检查输入。');}
  }
  return <AppDialog className="maze-dialog" title="文字转方块" initialFocusRef={input} onClose={close}
    footer={<><button onClick={close}>取消</button><button className="primary" onClick={create}>应用到网格</button></>}>
    <label className="maze-link-field">文字
      <textarea ref={input} rows={3} spellCheck={false} value={raw} maxLength={4096}
        onChange={e=>{edit(e.target.value);fail('');}} onFocus={e=>e.target.select()}/>
    </label>
    <label className="maze-link-field">文字高度
      <input type="number" min={1} max={RELIEF_HEIGHT} value={height} onChange={e=>{setHeight(e.target.value);fail('');}}/>
    </label>
    {error?<p role="alert">{error}</p>:<p>输入数字、英文字母或常用标点。每字占 3 × 5 格，应用后可逐格修改或撤销。</p>}
  </AppDialog>;
}
