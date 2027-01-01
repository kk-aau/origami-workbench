import {createRef,forwardRef,useImperativeHandle,useLayoutEffect,useRef,useState,type ComponentType,type RefAttributes} from 'react';
import type {WorkspaceDocumentStatus} from '../app/documentRuntime';
import type {NumberOrigamiModel} from '../app/numberOrigamiPaper';
import type {GridGlyph,GridSize} from '../app/hanziGrid';
import {copyShape} from '../app/hanziGridShape';
import {generationDropName,generationFileTool,generationState,type GenerationToolId} from '../app/generationTools';
import {selectProjectFile} from '../app/selectProjectFile';
import GenerationToolIcon from './GenerationToolIcon';
import type {ExportSaveResult} from '../app/api';
import NumberGenerator from './NumberGenerator';
import HanziGridGenerator from './HanziGridGenerator';
import PixelBoardGenerator from './PixelBoardGenerator';
import ReliefGenerator from './ReliefGenerator';
import MazeGenerator from './MazeGenerator';
import ExploriGenerator from './ExploriGenerator';
import type {Doc} from '../core/types';
import './GenerationWorkspace.css';
import './GenerationPicker.css';

export interface GenerationHandle {
  status:()=>WorkspaceDocumentStatus;
  pending:()=>{count:number;canSaveOnClose:boolean;ownerName?:string};
  saveOwner:()=>string|undefined;
  save:()=>Promise<void>;
  exportCP:()=>Promise<void>;
  newDesign:()=>Promise<void>;
  open:(file?:File)=>Promise<void>;
  home?:()=>void;
  savePending?:()=>Promise<void>;
  acceptsDrop?:(file:File)=>boolean;
  canImportGlyph?:()=>boolean;
  importGlyph?:(glyph:GridGlyph,size:GridSize)=>void;
}

export interface GlyphTransfer {
  send:(glyph:GridGlyph,size:GridSize)=>void;
  blocked:string;
}

export interface GenerationProps {
  active:boolean;
  native:boolean;
  onSave:(model:NumberOrigamiModel,design?:boolean,onSaved?:(result:ExportSaveResult)=>void)=>Promise<string>;
  onSaveGridFile:(file:{name:string;text:string;mime:string},design:boolean)=>Promise<ExportSaveResult>;
  onAdopt:(model:NumberOrigamiModel)=>Promise<boolean>;
  onDesignTransfer?:(doc:Doc,target:'edit'|'sim')=>Promise<boolean>;
  glyphTransfer?:GlyphTransfer;
  onStatus:()=>void;
}

type Tool={id:GenerationToolId;title:string;blurb:string;component:ComponentType<GenerationProps&RefAttributes<GenerationHandle>>};
const tools:readonly Tool[]=[
  {id:'digits',title:'横向四字生成',blurb:'输入四位数字，生成横排双色折痕图',component:NumberGenerator},
  {id:'hanzi-grid',title:'汉字网格',blurb:'将汉字转成网格，按笔画修整字形',component:HanziGridGenerator},
  {id:'pixel-board',title:'向心翻色板',blurb:'绘制 16 × 16 像素图案，查看纸层',component:PixelBoardGenerator},
  {id:'maze',title:'折纸迷宫',blurb:'用文字或墙线生成立体迷宫',component:MazeGenerator},
  {id:'relief',title:'立方体凸出',blurb:'堆叠方块，生成多层浮雕折痕',component:ReliefGenerator},
  {id:'explori',title:'22.5° 树形图',blurb:'绘制树形图，查找匹配的折痕图',component:ExploriGenerator},
];
function makeRefs(){
  return {digits:createRef<GenerationHandle>(),'hanzi-grid':createRef<GenerationHandle>(),'pixel-board':createRef<GenerationHandle>(),
    maze:createRef<GenerationHandle>(),relief:createRef<GenerationHandle>(),explori:createRef<GenerationHandle>()};
}

const GenerationWorkspace=forwardRef<GenerationHandle,GenerationProps>(function GenerationWorkspace(props,ref){
  const [tool,setTool]=useState<Tool>();
  const [visited,setVisited]=useState<Tool[]>([]);
  const [handles]=useState(makeRefs);
  const [marks,setMarks]=useState<Record<string,string>>({});
  const [feedback,setFeedback]=useState('');
  const [picking,setPicking]=useState(false);
  const [glyphBlock,setGlyphBlock]=useState('');
  const opening=useRef(false);
  const picker=useRef<HTMLInputElement>(null);
  const enterFile=useRef<{id:GenerationToolId;file:File}|undefined>(undefined);
  const enterGlyph=useRef<{glyph:GridGlyph;size:GridSize}|undefined>(undefined);
  const current=()=>tool?handles[tool.id].current:null;
  const statuses=()=>tools.flatMap(({id})=>{
    const item=handles[id].current;
    return item?[{id,status:item.status(),pending:item.pending()}]:[];
  });
  const summary=()=>generationState(statuses(),tool?.id);
  function reliefBlock(){
    const relief=handles.relief.current;
    if(relief?.status().busy)return '立方体凸出正在处理，请稍后再送入。';
    if(relief?.canImportGlyph?.()===false)return '请先在立方体凸出中闭合或取消当前轮廓。';
    return '';
  }
  const sync=()=>{
    const flags:Record<string,string>={};
    for(const {id,status} of statuses())if(status.busy||status.dirty)flags[id]=status.busy?'处理中':'未保存';
    setMarks(last=>tools.every(t=>last[t.id]===flags[t.id])?last:flags);
    setGlyphBlock(reliefBlock());
    props.onStatus();
  };
  const home=()=>{setFeedback('');setTool(undefined);};
  function select(item:Tool){
    if(item===tool||picking)return;
    setFeedback('');
    setVisited(previous=>previous.includes(item)?previous:[...previous,item]);
    setTool(item);
  }
  function sendGlyph(glyph:GridGlyph,size:GridSize){
    if(!props.active||tool?.id!=='hanzi-grid'||picking||opening.current||current()?.status().busy||reliefBlock())return;
    enterGlyph.current={glyph:{char:glyph.char,source:glyph.source,...copyShape(glyph)},size};
    select(tools.find(item=>item.id==='relief')!);
  }
  async function open(file?:File){
    if(!file&&tool){await current()?.open();return;}
    if(opening.current)return;
    opening.current=true;setPicking(true);setFeedback('');
    try{
      const input=file??await selectProjectFile(picker.current,'project');
      if(!input)return;
      const id=generationFileTool(await input.text(),input.name);
      const next=tools.find(t=>t.id===id);
      if(!next)throw Error('请选择创作工具保存的设计 JSON 文件，或 ExplOri 的 explori_tree.json。');
      if(handles[next.id].current?.status().busy)throw Error('该工具正在处理，请稍后再打开。');
      if(next===tool){await current()?.open(input);return;}
      enterFile.current={id:next.id,file:input};
      select(next);
    }catch(e){
      const message=e instanceof Error?e.message:String(e);
      if(tool&&file)throw e;
      setFeedback(message);
    }finally{opening.current=false;setPicking(false);}
  }
  useImperativeHandle(ref,()=>({
    status:()=>{const {status}=summary();return {...status,busy:opening.current||status.busy};},
    pending:()=>summary().pending,
    saveOwner:()=>current()?.saveOwner(),
    save:async()=>{await current()?.save();},
    savePending:async()=>{
      const id=summary().saveTool;
      if(id)await handles[id].current?.save();
    },
    exportCP:async()=>{await current()?.exportCP();},
    newDesign:async()=>{if(tool)await current()?.newDesign();else setFeedback('请先选择要使用的工具。');},
    open,home,
    acceptsDrop:file=>generationDropName(file.name),
  }));
  useLayoutEffect(()=>{
    sync();
    const entry=enterGlyph.current;
    enterGlyph.current=undefined;
    if(entry&&tool?.id==='relief'&&!reliefBlock()){
      handles.relief.current?.importGlyph?.(entry.glyph,entry.size);
    }
    if(!tool||enterFile.current?.id!==tool.id)return;
    const {file}=enterFile.current;
    enterFile.current=undefined;
    void current()?.open(file);
  },[tool,picking]);
  return <section className="generation" aria-label="创作工具" data-tool={tool?.id??'home'}>
    <input type="file" ref={picker} hidden accept=".json,.oripixel.json,.hanzi-grid.json,.zhezhi.json,.maze.json,.relief.json,.explori.json" aria-label="打开创作工具设计"
      onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f)void open(f);}}/>
    {!tool?<div className="gen-picker">
      <div className="gen-picker-inner">
        <header>
          <h1>创作工具</h1>
          <button type="button" className="gen-open" disabled={picking} onClick={()=>void open()} title="打开设计（Ctrl+O）">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" aria-hidden="true"><path d="M3 19V5h6l2 3h9v4M3 19l4-8h15l-4 8H3Z"/></svg>
            打开设计
          </button>
        </header>
        <nav className="gen-launcher" aria-label="选择创作工具">
          {tools.map(t=><button type="button" key={t.id} data-launch={t.id} aria-label={t.title} onClick={()=>select(t)} disabled={picking}>
            <span className="gen-tile-art"><GenerationToolIcon id={t.id}/></span>
            <span className="gen-tool-copy">
              <strong>{t.title}{marks[t.id]&&<small>{marks[t.id]}</small>}</strong>
              <span>{t.blurb.split(/(?<=，)/).map(phrase=><span key={phrase}>{phrase}</span>)}</span>
            </span>
          </button>)}
        </nav>
        {feedback&&<p role="alert">{feedback}</p>}
      </div>
    </div>:<header className="gen-header">
      <button className="gen-back" onClick={home} aria-label="返回工具列表" title="返回工具列表">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M19 12H5m6-6-6 6 6 6"/></svg>
        创作工具
      </button>
      <div className="gen-tools" aria-label="选择生成工具">
        {tools.map(item=><button key={item.id} type="button" aria-label={item.title}
          aria-pressed={item===tool} onClick={()=>select(item)}>
          <GenerationToolIcon id={item.id}/>{item.title}
          {marks[item.id]&&<span className="gen-tool-dot" title={marks[item.id]} aria-label={marks[item.id]}/>}
        </button>)}
      </div>
    </header>}
    {visited.map(({id,component:Panel})=>{
      const selected=id===tool?.id;
      return <div key={id} style={{display:selected?'contents':'none'}}>
        <Panel {...props} active={selected&&props.active} ref={handles[id]} onStatus={sync}
          glyphTransfer={id==='hanzi-grid'?{send:sendGlyph,blocked:picking?'正在打开文件，请稍后再送入。':glyphBlock}:undefined}/>
      </div>;
    })}
  </section>;
});
export default GenerationWorkspace;
