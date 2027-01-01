import {useRef,useState} from 'react';
import {RELIEF_HEIGHT,type ReliefGrid} from '../app/reliefGrid';
import {reliefText} from '../app/reliefText';
import {letterText} from '../app/reliefLetterDesign';
import AppDialog from './AppDialog';
import './MazeDialogs.css';

export type ReliefFormat='json'|'fold'|'obj'|'cp'|'print'|'simulator'|'view';
const formats:readonly [ReliefFormat,string,string,string][]=[
  ['fold','折痕与折角','FOLD','三维首选。保存展开纸面、山谷、目标折角与毫米尺寸。'],
  ['obj','折后纸面','OBJ','按折痕反算的纸面网格，含折回的底层，单位为毫米。'],
  ['print','打印折痕图','SVG','保留当前折线配色、顶面着色及纸张尺寸。'],
  ['simulator','模拟器折痕图','SVG','使用红蓝线和透明度表示山谷与目标折角。'],
  ['cp','折痕图','CP','只保留线位和山谷，不含折角和单位。三维请用 FOLD。'],
  ['view','方块视图','SVG','保存当前角度的设计示意，数字为每格层数。'],
];
export function ReliefExportDialog({close,save,letter}:{close:()=>void;save:(format:ReliefFormat)=>void;letter?:string}){
  return <AppDialog className="maze-dialog" title={letter?'导出浮雕字':'导出立方体凸出'} onClose={close}>
    <div className="maze-formats">{formats.map(([id,label,ext,description])=>{
      const outline=letter&&id==='view';
      const title=outline?'目标轮廓':label;
      const help=letter&&id==='print'?'转折处折线密集，建议放大检查再打印。保留目标折角请导出 FOLD。':description;
      return <button type="button" key={id} data-relief-export={id} aria-label={title+' '+ext}
          onClick={()=>{close();save(id);}}>
        <strong>{title}</strong><small>{outline?'保存当前文字或自绘图案的正面轮廓。':help}</small><span>{ext}</span>
      </button>;
    })}</div>
  </AppDialog>;
}

export function ReliefTextDialog({level,initial,close,apply,applyLetter}:{
  level:number;initial?:string;close:()=>void;apply:(grid:ReliefGrid)=>void;applyLetter:(raw:string)=>void;
}){
  const [raw,edit]=useState(initial??'6.849'),[height,setHeight]=useState(String(level)),[error,fail]=useState('');
  const [blocks,setBlocks]=useState(false);
  const normalized=letterText(raw);
  const english=!!normalized&&normalized!=='爱';
  const letter=!!normalized&&!(english&&blocks);
  const input=useRef<HTMLTextAreaElement>(null);
  function create(){
    try{
      if(letter)applyLetter(raw);
      else apply(reliefText(raw,Number(height)));
      close();
    }
    catch(e){fail(e instanceof Error?e.message:'请检查输入。');}
  }
  return <AppDialog className="maze-dialog relief-text-dialog" title="文字转方块" initialFocusRef={input} onClose={close}
    footer={<><button onClick={close}>取消</button><button className="primary" onClick={create}>
      {letter?'生成连续斜笔':'应用到网格'}
    </button></>}>
    <label className="maze-link-field">文字
      <textarea ref={input} rows={3} spellCheck={false} value={raw} maxLength={4096} placeholder="输入英文单词、爱、数字或标点"
        onChange={e=>{
          const next=e.target.value;
          if(!letterText(next)||next.trim()==='爱')setBlocks(false);
          edit(next);fail('');
        }} onFocus={e=>e.target.select()}/>
    </label>
    <div className="maze-link-actions" aria-label="连续笔画示例" role="group">
      {['V','LOVE','爱'].map(text=><button type="button" key={text} onClick={()=>{
        edit(text);setBlocks(false);fail('');input.current?.focus();
      }}>填入「{text}」</button>)}
    </div>
    {english&&<div className="relief-text-style" role="group" aria-label="英文字形">
      <button type="button" aria-pressed={!blocks} onClick={()=>{setBlocks(false);fail('');}}>连续斜笔</button>
      <button type="button" aria-pressed={blocks} onClick={()=>{setBlocks(true);fail('');}}>3 × 5 方块字</button>
    </div>}
    {!letter&&<label className="maze-link-field">文字高度
      <input type="number" min={1} max={RELIEF_HEIGHT} value={height} onChange={e=>{setHeight(e.target.value);fail('');}}/>
    </label>}
    {error?<p role="alert">{error}</p>:<p aria-live="polite">{letter?
      (english?'字母采用大写轮廓。':'已切换到「爱」的连续斜笔浮雕。')+'生成后可调整凸起高度和纸宽。静态重建，尚未确认层序和实折。':
      english?'每个字母占 3 × 5 格，应用后可逐格修改。':
      '数字和标点使用 3 × 5 方块字。输入英文字母、英文词或单字「爱」，默认生成连续笔画浮雕。'}</p>}
  </AppDialog>;
}
