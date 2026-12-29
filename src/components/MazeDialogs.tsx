import {useRef,useState} from 'react';
import AppDialog from './AppDialog';
import {mazeLink,type MazeCamera,type MazeDesign} from '../app/mazeDesign';
import type {MazeCPFormat} from '../app/mazeExport';
import './MazeDialogs.css';

export type MazeFormat=MazeCPFormat|'json'|'walls'|'view';
const outputs:readonly [MazeFormat,string,string,string][]=[
  ['fold','折痕与折角','FOLD','保留毫米坐标、山谷、纸面和目标折角。'],
  ['cp','折痕图','CP','用于交换折线。此格式不保留 90° 折角和单位。'],
  ['print','打印折痕图','SVG','按纸张尺寸绘制，线宽区分 90° 与 180°。'],
  ['simulator','模拟器折痕图','SVG','用颜色和透明度标记山谷与折角。'],
  ['walls','墙线平面图','SVG','保留当前文字或自由绘制的墙线。'],
  ['view','立体视图','SVG','导出当前观察角度下的墙体示意。'],
];
export function MazeExportDialog({close,save}:{close:()=>void;save:(format:MazeFormat)=>void}){
  return <AppDialog className="maze-dialog" title="导出折纸迷宫" onClose={close}>
    <div className="maze-formats">{outputs.map(([id,title,extension,detail])=>
      <button type="button" key={id} data-maze-export={id} aria-label={title+' '+extension}
        onClick={()=>{close();save(id);}}>
        <strong>{title}</strong><small>{detail}</small><span>{extension}</span>
      </button>)}</div>
  </AppDialog>;
}

export function MazeLinkDialog({design,camera,close,load,valid}:{
  design:MazeDesign;camera:MazeCamera;close:()=>void;load:(raw:string)=>void;valid:boolean;
}){
  const [raw,edit]=useState(''),[problem,fail]=useState(''),[notice,notify]=useState('');
  const input=useRef<HTMLTextAreaElement>(null),link=useRef<HTMLInputElement>(null);
  function apply(){
    try{load(raw);close();}catch(e){fail(e instanceof Error?e.message:'链接无效。');}
  }
  async function copy(){
    const field=link.current;if(!field)return;
    field.focus();field.select();
    try{await navigator.clipboard.writeText(field.value);notify('链接已复制。');}
    catch{notify('已选中链接，按 Ctrl+C 复制。');}
  }
  return <AppDialog className="maze-dialog" title="导入与分享" initialFocusRef={input} onClose={close}
    footer={<><button type="button" onClick={close}>关闭</button>
      <button className="primary" disabled={!raw.trim()} onClick={apply}>导入链接</button></>}>
    <label className="maze-link-field">粘贴原站链接或墙线编码
      <textarea rows={3} ref={input} spellCheck={false} placeholder="https://erikdemaine.org/fonts/maze/?text=123" value={raw}
        onChange={e=>{edit(e.target.value);fail('');}}/>
    </label>
    {problem?<p role="alert">{problem}</p>:<p>在本地解析 text 和 maze 参数。导入后可以撤销。</p>}
    {valid&&<><label className="maze-link-field">当前图案的原站链接
      <input ref={link} readOnly onFocus={e=>e.target.select()} value={mazeLink(design,camera.front)}/>
    </label><div className="maze-link-actions"><button onClick={copy}>复制链接</button><span role="status">{notice}</span></div>
    <p>{design.lecture?'原站不支持讲义三岔口，链接只分享墙线。请保存设计以保留讲义折法和参数。':
      '链接包含当前图案、通道比例与锁角选项。保存设计可同时保留文字和手绘稿。'}</p></>}
  </AppDialog>;
}
