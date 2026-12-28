import {useEffect,useMemo,useRef,useState} from 'react';
import {HydrangeaLibrary,decodeCatalog,encodeCatalog,unitCP,workUnitSnapshot,makeHydrangeaSolution,sameHydrangeaSolution,
  type HydrangeaCatalog,type HydrangeaLibraryKind,type HydrangeaRelation,type HydrangeaUnit,
  type HydrangeaSolution,type HydrangeaWorkInfo,type HydrangeaWorkUnit,type UnitInput} from '../../app/hydrangeaLibrary';
import {childDepth,parentChoices,relationNames,unitGroups,unitRows} from '../../app/hydrangeaTree';
import {safeName,saveDownload} from '../../app/api';
import {readCreaseSource} from '../../app/projectImportTask';
import {CREASE_FILE_ACCEPT} from '../../app/projectFileRouting';
import {selectProjectFile} from '../../app/selectProjectFile';
import {exportDocument,importDocument} from '../../core/formats';
import type {Doc,FlatFoldResult} from '../../core/types';
import AppDialog from '../AppDialog';
import DiagramEditorCPSourceDialog,{type EditorCPSources} from '../DiagramEditorCPSourceDialog';
import HydrangeaPreview from './HydrangeaPreview';
import HydrangeaDirectory from './HydrangeaDirectory';
import HydrangeaWorkUnits from './HydrangeaWorkUnits';
import HydrangeaLayersDialog from './HydrangeaLayersDialog';
import HydrangeaJoinDialog from './HydrangeaJoinDialog';
import HydrangeaGardenDialog from './HydrangeaGardenDialog';
import {takeJoinReturn,type JoinReturn} from '../../app/hydrangeaJoinReturn';
import {useHydrangeaFold} from './useHydrangeaFold';
import {categoryKey,categorySubset} from '../../app/hydrangeaCategories';
import {encodeUnitBackup,linkedUnits,missingReferenceCategories,publicReference,publicReferences,referenceCategories,referenceNotes,referencePath,
  type HydrangeaReference} from '../../app/hydrangeaReferences';
import HydrangeaCategoryEditor,{type CategoryRequest} from './HydrangeaCategoryEditor';
import {ReferenceCard,ReferenceDirectory,ReferenceInfo,LinkUnitDialog} from './HydrangeaReferences';
import './HydrangeaLibraryDialog.css';

interface Props {
  kind?:HydrangeaLibraryKind;
  initialUnit?:HydrangeaWorkUnit;
  close:()=>void;
  editorCPSources?:EditorCPSources;
  onAdopt:(doc:Doc)=>Promise<void>;
}
type Draft=Omit<UnitInput,'cp'|'depth'>&{cp?:Doc;depth:string};
type Origin={parent:HydrangeaUnit;relation:HydrangeaRelation;category?:never;reference?:never}|
  {parent?:never;relation?:never;category?:string;reference?:HydrangeaReference};
const sides={front:'正面',back:'背面',both:'双面'};
const emptyWork:HydrangeaWorkInfo={author:'',units:[]};
const errorText=(e:unknown)=>e instanceof Error?e.message:'操作失败，请重试。';
function draftOf(kind:HydrangeaLibraryKind,unit?:HydrangeaUnit,{parent,relation,category,reference}:Origin={}):Draft{
  const next=parent?childDepth(parent.depth,relation):null;
  return {category:unit?.category??category,name:unit?.name??reference?.name??'',
    referenceId:kind==='unit'?unit?.referenceId??reference?.id:undefined,
    family:unit?.family??parent?.family??reference?.family??'',notes:unit?.notes??(reference?referenceNotes(reference):''),
    side:unit?.side??parent?.side??'front',
    work:kind==='work'?unit?.work??emptyWork:undefined,swapSides:unit?.swapSides,relation:unit?.relation??relation,
    depth:(unit?.depth??next)?.toString()??'',cp:unit?.cp,parentId:unit?.parentId??parent?.id,solutions:unit?.solutions};
}
function modified(draft:Draft,initial:Draft){
  if((Object.keys(initial) as (keyof Draft)[]).some(key=>key!=='work'&&draft[key]!==initial[key]))return true;
  const a=draft.work,b=initial.work;
  if(!a||!b)return a!==b;
  return a.author!==b.author||a.garden!==b.garden||a.corners!==b.corners||a.manualUnitIds!==b.manualUnitIds||a.units.length!==b.units.length||a.units.some((u,i)=>u.id!==b.units[i].id||
    u.revision!==b.units[i].revision||u.updated!==b.units[i].updated||
    u.source?.category!==b.units[i].source?.category||u.source?.parentRevision!==b.units[i].source?.parentRevision);
}
type RelationChoice={parent:HydrangeaUnit;action:'create'|'attach'};
function ChooseRelation({parent,action,choose,close}:RelationChoice&{choose:(kind:HydrangeaRelation)=>void;close:()=>void}){
  return <AppDialog title={action==='create'?'添加下级':'选择与上级的关系'} size="small" className="hy-relation-dialog" onClose={close}
    footer={<button onClick={close}>取消</button>}>
    <p>以「{parent.name}」为上级，选择变化方式。</p>
    {(['shape','expand'] as const).map(kind=>{
      const depth=childDepth(parent.depth,kind);
      return <button key={kind} type="button" aria-label={relationNames[kind]} className="hy-relation-option"
        onClick={()=>choose(kind)}>
        <svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinejoin="round">
          {kind==='shape'?<>
            <path d="M3 3h26v26H3zM3 3l10 10m6 0L29 3M3 29l10-10m6 0 10 10"/>
            <path d="M16 10l6 6-6 6-6-6zM16 10v12M10 16h12"/>
          </>:<>
            <path d="M9 9h14v14H9zM9 9l14 14M9 23 23 9"/>
            <path d="M2 2h28v28H2zM2 2l7 7M23 9l7-7M2 30l7-7m14 0 7 7"/>
          </>}
        </svg>
        <strong>{relationNames[kind]}</strong>
        <span>{kind==='shape'?'同列显示':'缩进一级'}</span>
        <small>{kind==='shape'?'微调花瓣或花芯，保持整体结构。':'在原有结构上继续向外扩展。'}
          {action==='create'&&depth!==null&&(kind==='shape'?'沿用 ':'默认 ')+depth+' 层。'}</small>
      </button>;
    })}
  </AppDialog>;
}
function solutionTitle({name,layers}:HydrangeaSolution){
  const {solutionIndex,solutionCountExact,solutionCount,relativeConstraints}=layers;
  const total=solutionCountExact??solutionCount;
  return [name,solutionIndex===undefined?'':('第 '+(BigInt(solutionIndex)+1n)+' 解'+(total?' / '+total:'')),
    relativeConstraints?.length?relativeConstraints.length+' 条约束':''].filter(Boolean).join(' · ');
}
function PasteCP({apply,close}:{apply:(doc:Doc,warnings:string[])=>void;close:()=>void}){
  const [text,change]=useState(''),[error,setError]=useState('');
  const input=useRef<HTMLTextAreaElement>(null);
  function load(){
    try{
      const {doc,warnings}=importDocument(text,'cp','粘贴的 CP');
      apply(unitCP(doc),warnings);
    }catch(e){setError(errorText(e));}
  }
  return <AppDialog title="粘贴 CP" initialFocusRef={input} onClose={close} footer={<>
    <button onClick={close}>取消</button><button className="primary" onClick={load} disabled={!text.trim()}>载入 CP</button>
  </>}>
    <label className="hy-paste">每行输入线型和两端坐标，依次为「线型 x1 y1 x2 y2」。
      <textarea ref={input} aria-label="CP 文本" spellCheck={false} value={text}
        placeholder={'1 0 0 100 0\n2 0 0 100 100'} onChange={e=>{change(e.target.value);setError('');}}/>
    </label>
    <p className="muted">1 纸边　2 山折　3 谷折　4 辅助线　·　保留原始坐标，可录入没有纸边的局部折痕。</p>
    {error&&<p role="alert">{error}</p>}
  </AppDialog>;
}

export default function HydrangeaLibraryDialog({kind='unit',initialUnit,close,editorCPSources,onAdopt}:Props){
  const works=kind==='work',noun=works?'作品':'单元',title='紫阳花'+noun+'库';
  const [library]=useState(()=>new HydrangeaLibrary(undefined,kind));
  const [copyForWork,setCopyForWork]=useState<HydrangeaWorkUnit>();
  const [catalog,setCatalog]=useState<HydrangeaCatalog>({entries:[],categories:[]});
  const {entries:units,categories}=catalog;
  const [categoryEditor,manage]=useState<CategoryRequest>();
  const [referenceMode,browse]=useState(false);
  const [designing,setDesigning]=useState<{item?:HydrangeaUnit}>();
  const [joining,setJoining]=useState<{restore?:JoinReturn}>();
  const [linking,link]=useState<HydrangeaReference>();
  const [details,explain]=useState<HydrangeaReference>();
  const personalSelection=useRef<string|undefined>(undefined);
  const linked=useMemo(()=>linkedUnits(units),[units]);
  const [selected,select]=useState<HydrangeaUnit>();
  const [origin,setOrigin]=useState<Origin>({});
  const [choice,setChoice]=useState<RelationChoice>();
  const depthEdited=useRef(false);
  const [draft,setDraft]=useState<Draft>(()=>draftOf(kind));
  const [search,filter]=useState('');
  const [busy,setBusy]=useState(true),[error,setError]=useState(''),[message,inform]=useState('');
  const [source,setSource]=useState<'editor'|'paste'>();
  const [adjusting,adjust]=useState<'front'|'back'>();
  const [prompt,ask]=useState<{title:string;body:string;action:string;confirm:()=>void}>();
  const fileInput=useRef<HTMLInputElement>(null),backupInput=useRef<HTMLInputElement>(null);
  const layout=draft.work?.garden??draft.work?.corners;
  const dirty=modified(draft,draftOf(kind,selected,origin));
  const rows=useMemo(()=>unitRows(units),[units]);
  const parents=useMemo(()=>unitGroups(categories,parentChoices(rows,selected?.id)),[categories,rows,selected]);
  const parentRow=draft.parentId?rows.find(r=>r.unit.id===draft.parentId):undefined;
  const category=parentRow?.category??draft.category;
  const reference=publicReference(draft.referenceId);
  const slot=reference?catalog.referenceSlots?.find(item=>item.referenceId===reference.id):undefined;
  const suggestedPath=!slot&&origin.reference&&reference&&draft.category===categoryKey(referencePath(reference))&&!draft.parentId?
    referencePath(reference):undefined;
  const hasChildren=selected&&units.some(u=>u.parentId===selected.id);
  const preview=useMemo(()=>draft.cp&&{...draft.cp,name:draft.name.trim()||draft.cp.name},[draft.cp,draft.name]);
  const saved=draft.solutions?.[0];
  const {fold,candidate}=useHydrangeaFold(draft.cp,saved);
  const canCapture=!saved&&!!candidate;
  const ready=!!preview&&!!draft.name.trim()&&(dirty||canCapture)&&!busy;
  const suggestions=Array.from(new Set([...units.map(u=>u.family).filter(Boolean),...(works?[]:['经典紫阳花','交叉箱褶','花芯变体','叶片与收边'])]));

  function choose(item?:HydrangeaUnit,from:Origin={}){
    browse(false);select(item);setOrigin(from);depthEdited.current=false;
    setDraft(draftOf(kind,item,from));setError('');inform('');
  }
  function reload(result:HydrangeaCatalog,item=result.entries[0]){
    setCatalog(result);choose(item);filter('');
  }
  function chooseReference(item:HydrangeaReference,asIndex=true){
    protect(()=>{
      if(!referenceMode)personalSelection.current=selected?.id;
      const existing=linked.get(item.id)?.[0];
      const entry=catalog.referenceSlots?.find(r=>r.referenceId===item.id);
      if(existing)choose(existing);
      else choose(undefined,{reference:item,category:entry?entry.category||undefined:categoryKey(referencePath(item))});
      browse(asIndex);
    });
  }
  function showPersonal(){
    protect(()=>choose(selected??units.find(unit=>unit.id===personalSelection.current)??units[0]));
  }
  function buildReferenceCategories(){
    protect(()=>void run(async()=>{
      const additions=missingReferenceCategories(catalog);
      const count=additions.referenceSlots?.length??0;
      const updated=await library.mergeCatalog(additions);
      reload(updated,updated.entries.find(u=>u.id===personalSelection.current));
      inform(count>0?'已收录 '+count+' 条图录名称。已有分类和单元保持不变。':'图录名称已全部收录。');
    }));
  }
  function assignReference(){
    if(!reference||selected||draft.cp||draft.parentId)return;
    void run(async()=>{
      const updated=suggestedPath?await library.mergeCatalog(referenceCategories([reference])):
        await library.assignReference(reference.id,category??'',catalog);
      setCatalog(updated);setOrigin({reference,category});browse(false);filter('');
      inform('已保存「'+reference.name+'」的分类。补充 CP 后可保存单元资料。');
    });
  }
  function commitCategory(title?:string,parentKey?:string){
    const previous=categoryEditor?.previous;
    void run(async()=>{
      if(previous){
        const result=title?await library.relocateCategory(previous,title,parentKey,catalog):await library.removeCategory(previous,catalog);
        reload(result,result.entries.find(u=>u.id===selected?.id));
        inform(title?'分类及下级目录已更新。':'已移除分类，保留其内容及下级目录。');
      }else if(title){
        // Creating a heading is independent of the current, possibly unsaved, CP.
        const result=await library.createCategory(title,catalog,parentKey);
        const key=result.categories.at(-1)!;
        setCatalog(result);
        filter('');
        if(!selected&&!dirty&&!draft.parentId&&!draft.category&&!draft.referenceId){
          setOrigin({category:key});setDraft(old=>({...old,category:key}));
        }
        inform('已创建「'+key+'」。点分类旁的加号可新建'+noun+'。');
      }
      manage(undefined);
    });
  }
  useEffect(()=>{
    let active=true;
    library.catalog().then(data=>{
      if(!active)return;
      if(!works||!initialUnit){reload(data);return;}
      const source=structuredClone(initialUnit);
      setCatalog(data);
      setDraft({...draftOf('work',source),category:undefined,parentId:undefined,relation:undefined,
        work:{author:'',units:[source]}});
      inform('已从单元创建作品草稿。可更换为整张作品 CP，原单元保持不变。');
    },reason=>{if(active)setError(errorText(reason));})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[library,works,initialUnit]);

  async function run(task:()=>Promise<void>){
    if(busy)return;
    setBusy(true);setError('');inform('');
    try{await task();}catch(e){setError(errorText(e));}finally{setBusy(false);}
  }
  function protect(action:()=>void){
    if(busy)return;
    if(!dirty){action();return;}
    ask({title:'放弃未保存的修改？',body:'当前'+noun+'还没有保存。放弃后将丢失这次录入的内容。',action:'放弃修改',confirm:action});
  }
  function edit(changes:Partial<Draft>){
    setDraft(previous=>({...previous,...changes}));setError('');inform('');
  }
  function changeParent(parentId:string,relation?:HydrangeaRelation){
    if(!parentId){
      edit({parentId:undefined,relation:undefined,category:category||undefined});
      return;
    }
    const parent=units.find(unit=>unit.id===parentId);
    if(!parent)return;
    const depth=!selected&&!depthEdited.current&&relation?
      childDepth(parent.depth,relation)?.toString()??'':draft.depth;
    edit({parentId,relation,category:undefined,depth});
  }
  function swapFront(){
    const swapSides=draft.swapSides?undefined:true;
    edit({swapSides});
    inform(swapSides===selected?.swapSides?'已恢复原有正反面。':'已对调正反面。保存后保留，折痕和层序不变。');
  }
  function receive(doc:Doc,warnings:string[]=[]){
    const cp=unitCP(doc);
    setSource(undefined);
    const replace=()=>{
      edit({cp,name:draft.name.trim()?draft.name:cp.name.slice(0,120),solutions:undefined,
        ...(draft.work&&layout?{work:{...draft.work,garden:undefined,corners:undefined,manualUnitIds:undefined}}:{})});
      inform([selected?'已替换预览，保存修改后才会更新库中'+noun+'。':'已载入折痕，可继续填写资料。',...warnings].join(' '));
    };
    if(draft.cp&&(draft.cp!==selected?.cp||saved||layout)){
      ask({title:'替换当前 CP？',body:'新 CP 需要重新计算层序。当前折痕和已有层序方案会从草稿中移除，名称与备注会保留。'+(layout?'替换后将解除花阵布局，仍保留来源单元快照。':''),action:'替换 CP',confirm:replace});
    }else replace();
  }
  function applyLayers(result:FlatFoldResult){
    adjust(undefined);
    try{
      const previous=draft.solutions??(candidate?[candidate]:[]);
      const names=new Set(previous.map(s=>s.name));
      let number=previous.length+1;
      while(names.has('方案 '+number))number++;
      const next=makeHydrangeaSolution('方案 '+number,result);
      const existing=previous.find(s=>sameHydrangeaSolution(s,next));
      if(existing===saved&&saved){inform('当前'+noun+'已经采用此层序。');return;}
      edit({solutions:[existing??next,...previous.filter(s=>s!==existing)]});
      inform('已选用「'+(existing??next).name+'」。保存后会同时保留其他方案。');
    }catch(e){setError(errorText(e));}
  }
  function removeLayers(){
    if(!saved)return;
    ask({title:'移除当前层序方案？',body:'将从草稿中移除「'+saved.name+'」。没有其他方案时会重新求解默认层序。',action:'移除',
      confirm:()=>edit({solutions:draft.solutions!.length>1?draft.solutions!.slice(1):undefined})});
  }
  function save(asNew=false){
    if(!draft.cp||busy)return;
    const cp=draft.cp;
    void run(async()=>{
      const depth=draft.depth.trim()===''?null:Number(draft.depth);
      if(depth!==null&&(!Number.isSafeInteger(depth)||depth<0))throw Error('层数请填写非负整数，也可以留空。');
      const solutions=draft.solutions??(candidate?[candidate]:undefined);
      const data=await library.saveUnit({...draft,depth,cp,solutions},asNew?undefined:selected,suggestedPath);
      reload(data);
      inform(solutions?.length?(asNew?'已另存为新'+noun+'。':noun+'已保存。'):'CP 已保存。平折求解通过后，可再点「保存层序」。');
    });
  }
  function remove(item:HydrangeaUnit){
    ask({title:'删除'+noun+'？',body:'将从本地'+noun+'库删除「'+item.name+'」。'+(works?'单元库中的原单元保持不变。':'已存作品中的单元副本不受影响。'),action:'删除',
      confirm:()=>void run(async()=>{reload(await library.removeUnit(item));inform(noun+'已删除。');})});
  }
  async function read(file:File,backup:boolean){
    if(backup){
      const incoming=decodeCatalog((await file.text()).replace(/^\uFEFF/,''),kind);
      const result=await library.mergeCatalog(incoming);
      reload(result,result.entries.find(u=>u.id===incoming.entries[0]?.id));
      inform('备份已合并，相同'+noun+'只保留一份。');return;
    }
    const {doc,warnings}=await readCreaseSource(file);
    receive(doc,warnings);
  }
  function pick(backup:boolean){
    void run(async()=>{
      const file=await selectProjectFile(backup?backupInput.current:fileInput.current,backup?'project':'crease');
      if(file)await read(file,backup);
    });
  }
  function output(mode:'cp'|'backup'|'work'){
    void run(async()=>{
      const cp=mode==='cp'?exportDocument(preview!,'cp',{cpCoordinates:'original'}):undefined;
      let text:string;
      if(cp)text=cp.text;
      else if(mode==='work'&&selected)text=encodeCatalog(categorySubset(catalog,[selected]),'work');
      else{
        const latest=await library.catalog();
        text=works?encodeCatalog(latest,'work'):encodeUnitBackup(latest);
      }
      const filename=mode==='backup'?title+'.json':safeName(preview!.name)+(cp?'.cp':'.hydrangea.json');
      const result=await saveDownload(new Blob([text],{type:cp?'text/plain':'application/json'}),filename);
      if(result.status==='cancelled')return;
      inform((result.status==='browser'?'已请求浏览器下载。':'文件已保存。')+(cp?.warnings.join(' ')??''));
    });
  }
  const importButtons=<>
    <button disabled={busy} onClick={()=>pick(false)}>{preview?'更换文件':'导入 CP 文件'}</button>
    <button disabled={busy} onClick={()=>setSource('paste')}>粘贴 CP</button>
    {editorCPSources&&<button disabled={busy} onClick={()=>setSource('editor')}>从编辑区获取</button>}
  </>;
  return <AppDialog title={title} size="workspace" className="hy-library" data-hydrangea-library={kind} data-svg-crease-drop=""
    onDrop={e=>{
      const file=e.dataTransfer.files[0];
      if(file&&/\.svg$/i.test(file.name)){
        e.preventDefault();e.stopPropagation();
        if(busy){setError('请等待当前操作完成后再拖入 SVG。');return;}
        void run(()=>read(file,false));
      }
    }}
    bodyClassName="hy-body" onClose={()=>protect(close)} busy={busy} closeDisabled={busy}
    onKeyDown={e=>{
      if(!(e.ctrlKey||e.metaKey)||e.nativeEvent.isComposing)return;
      const key=e.key.toLowerCase();
      if(['s','o','w','n'].includes(key))e.preventDefault();
      if(key==='s'&&!designing&&!joining&&!source&&!prompt&&!adjusting&&!categoryEditor&&!choice&&!copyForWork&&!details&&!linking&&ready)save();
    }}
    footer={<>
      <div className="hy-notice" key={error?'error':'info'} role={error?'alert':'status'}>
        {error||(busy?'正在处理…':message||(dirty?'有未保存的修改':works?'作品独立保存整张 CP、层序和所用单元的副本。':'单元保存在本机。选择单元后可以继续添加下级变体。'))}
      </div>
      {selected&&!works&&<button disabled={busy||dirty} title={dirty?'请先保存本次修改':'复制到作品库，保留原单元'}
        onClick={()=>setCopyForWork(workUnitSnapshot(selected,parentRow?.unit,category))}>存为作品</button>}
      {selected&&<button disabled={busy||!preview||!draft.name.trim()} onClick={()=>save(true)}>另存为新{noun}</button>}
      <button className="primary" disabled={!ready} onClick={()=>save()}>{selected?!dirty&&canCapture?'保存层序':'保存修改':'保存'+noun}</button>
    </>}>
    <div className="hy-list">
      {!works&&<div className="hy-ref-tabs" role="group" aria-label="单元来源">
        <button type="button" disabled={busy} aria-pressed={!referenceMode} onClick={()=>{if(referenceMode)showPersonal();}}>我的单元</button>
        <button type="button" disabled={busy} aria-pressed={referenceMode} onClick={()=>{if(!referenceMode)chooseReference(reference??publicReferences[0]);}}>公开图录 · {publicReferences.length}</button>
      </div>}
      {!works&&<button className="hy-joins-open" type="button" disabled={busy||(!units.length&&!catalog.joins?.length)}
        title="选择两个已保存单元，对照接前、变化和接后 CP。连接记录随全库备份保存。"
        onClick={()=>void run(async()=>{setJoining({restore:await takeJoinReturn()});})}>单元连接 · {catalog.joins?.length??0}</button>}
      {referenceMode?<ReferenceDirectory selected={draft.referenceId} linked={linked} busy={busy}
        onChoose={item=>{if(item.id!==draft.referenceId)chooseReference(item);}} onCategories={buildReferenceCategories}/>:
      <HydrangeaDirectory kind={kind} rows={rows} catalog={catalog} selected={selected} parent={origin.parent}
        selectedReference={!selected?reference?.id:undefined} onReference={item=>chooseReference(item,false)}
        busy={busy} dirty={dirty} search={search} filter={filter}
        onChoose={item=>protect(()=>choose(item))}
        onCreate={title=>protect(()=>{choose(undefined,{category:(title??category)||undefined});filter('');})}
        onChild={()=>{if(selected)setChoice({parent:selected,action:'create'});}}
        onCategory={(previous,parentKey)=>{setError('');manage({previous,parentKey});}}/>}
      <div className="hy-backup">
        <button disabled={busy} onClick={()=>protect(()=>void run(async()=>{
          const data=await library.catalog();reload(data,data.entries.find(u=>u.id===selected?.id));
        }))}>刷新</button>
        <button disabled={busy||dirty} onClick={()=>pick(true)} title={works?'导入单件作品或作品库备份':'合并备份，不覆盖已有单元'}>{works?'导入作品':'导入备份'}</button>
        <button disabled={busy||works&&!units.length&&!categories.length} onClick={()=>output('backup')} title={'备份已保存的分类和'+noun}>备份全库</button>
      </div>
    </div>
    <div className="hy-main">
      {preview?<><div className="hy-row hy-imports">{importButtons}
          {(selected?.work?.garden||selected?.work?.corners)&&<button disabled={busy||dirty} onClick={()=>setDesigning({item:selected})}
            title={dirty?'请先保存作品资料':'修改花位、圈数和间距'}>继续设计</button>}</div>
        <div className="hy-view"><HydrangeaPreview doc={preview} side={draft.side} swapSides={draft.swapSides}
          onSwap={swapFront} fold={fold} onAdjust={adjust} busy={busy}/></div>
        <div className="hy-row hy-export">
          <strong title={preview.name}>{preview.name}</strong>
          <button disabled={busy} onClick={()=>output('cp')}>导出 CP</button>
          {works&&<button disabled={busy||!selected||dirty} onClick={()=>output('work')} title="保存作品后可导出整张 CP、层序方案和单元副本">导出作品</button>}
          <button disabled={busy||dirty} title={dirty?'请先保存'+noun+'再打开副本':'打开独立折痕副本'} onClick={()=>void run(async()=>{
            await onAdopt(unitCP(preview));inform('已打开独立折痕副本。');
          })}>打开折痕副本</button>
        </div>
      </>:reference?<ReferenceCard item={reference} buttons={importButtons}
        associate={units.length&&!busy?()=>protect(()=>link(reference)):undefined}/>:<div className="hy-empty">
        <svg viewBox="0 0 100 100" fill="none" aria-hidden="true">
          <path fill="var(--ui-dialog-surface)" stroke="currentColor" d="M4 4h92v92H4z"/>
          {[0,90,180,270].map(a=><g key={a} transform={'rotate('+a+' 50 50)'}>
            <path d="M50 50 21 21H50L66 34Z" fill="var(--ui-dialog-tint)" stroke="currentColor"/>
            <path d="M21 21 4 4M21 21v29L50 50M50 21V4" stroke="currentColor" strokeDasharray="3 3"/>
          </g>)}
        </svg>
        <h3>{works?'录入完整紫阳花作品':draft.relation?relationNames[draft.relation]:'录入单元折痕'}</h3>
        {parentRow?<p>基于「{parentRow.unit.name}」，录入{draft.relation==='shape'?'整形后':'扩充后'}的完整 CP。</p>:
          <p>{works?'使用整张作品的展开图，查看平折效果并关联所用单元。':'选择一份展开图，查看 CP 和平折结果。'}</p>}
        <div className="hy-row">{importButtons}</div>
        <small>可直接拖入 SVG 折痕图，也支持 .cp、.fold 和工坊折痕工程</small>
      </div>}
    </div>
    <div className="hy-fields">
      <div className="hy-row"><strong>{selected?noun+'资料':'新'+noun}</strong>
        {selected&&<button className="hy-delete" title={hasChildren?'请先移走下级单元':undefined}
          onClick={()=>remove(selected)} disabled={busy||dirty||hasChildren}>删除{noun}</button>}</div>
      {reference&&preview&&<div className="hy-bound-ref">
        <strong>{reference.cfw?'CFW '+reference.cfw+' · ':''}{reference.name}</strong>
        <div><button type="button" disabled={busy} onClick={()=>explain(reference)}>图录出处</button>
          {selected&&<button type="button" disabled={busy} onClick={()=>{edit({referenceId:undefined});browse(false);}}>解除关联</button>}</div>
      </div>}
      <fieldset disabled={busy}>
        <label>{noun}名称<input aria-label={noun+'名称'} placeholder={works?'例如，夏日花环':'例如，紫阳花二层'} maxLength={120} value={draft.name} onChange={e=>edit({name:e.target.value})}/></label>
        {draft.work&&<label>作者<input aria-label="作者" placeholder="设计者或折制者" maxLength={120} value={draft.work.author}
          onChange={e=>edit({work:{...draft.work!,author:e.target.value}})}/></label>}
        <label>所属分类<select aria-label="所属分类" disabled={!!draft.parentId} value={category??''}
          title={works?'选择作品分类':draft.parentId?'下级跟随上级分类，移回顶层后可单独归类':'修改分类会同时移动所有下级'}
          onChange={e=>edit({category:e.target.value||undefined})}>
          <option value="">未分类</option>
          {origin.reference&&!slot&&!categories.includes(categoryKey(referencePath(origin.reference)))&&
            <option value={categoryKey(referencePath(origin.reference))}>{categoryKey(referencePath(origin.reference))}（保存时新建）</option>}
          {categories.map(title=><option key={title} value={title}>{title}</option>)}
        </select></label>
        {reference&&!preview&&!draft.parentId&&<button type="button" onClick={assignReference} disabled={busy||slot?.category===(category??'')}
          title="只保存图录名称的分类，补 CP 后可保存单元资料">{slot?'保存归类':'收录到我的单元'}</button>}
        {!works&&<label>上级单元<select aria-label="上级单元" value={draft.parentId??''}
          onChange={e=>{
            const parent=units.find(u=>u.id===e.target.value);
            if(parent&&!draft.parentId)setChoice({parent,action:'attach'});
            else changeParent(e.target.value,draft.relation);
          }}>
          <option value="">无上级（顶层）</option>
          {parents.map(group=>group.rows.length>0&&<optgroup key={group.title} label={group.title||'未分类'}>
            {group.rows.map(({unit,indent,level})=><option key={unit.id} value={unit.id}>{'　'.repeat(Math.min(indent,10))}{unit.relation==='shape'?'◇ ':level?'└ ':''}{unit.name}</option>)}
          </optgroup>)}
        </select></label>}
        {draft.parentId&&<label>与上级的关系<select aria-label="与上级的关系" value={draft.relation??''}
          onChange={e=>changeParent(draft.parentId!,e.target.value as HydrangeaRelation)}>
          {!draft.relation&&<option value="" disabled>未标注</option>}
          <option value="shape">{relationNames.shape}</option>
          <option value="expand">{relationNames.expand}</option>
        </select></label>}
        <label>系列<input aria-label="系列" list={'hy-families-'+kind} placeholder="选择或输入系列" maxLength={80} value={draft.family} onChange={e=>edit({family:e.target.value})}/></label>
        <datalist id={'hy-families-'+kind}>{suggestions.map(s=><option value={s} key={s}/>)}</datalist>
        <div className="hy-pair">
          <label>层数<input aria-label="层数" type="number" min={0} step={1} placeholder="未标注" value={draft.depth} onChange={e=>{depthEdited.current=true;edit({depth:e.target.value});}}/></label>
          <label>观赏面<select aria-label="观赏面" value={draft.side} onChange={e=>edit({side:e.target.value as UnitInput['side']})}>
            {Object.entries(sides).map(([id,name])=><option key={id} value={id}>{name}</option>)}
          </select></label>
        </div>
        {preview&&<div className="hy-solutions">
          <div>层序方案{saved?' · '+draft.solutions!.length:''}</div>
          {saved?<div>
            <select aria-label="层序方案" value="0" onChange={e=>{
              const list=draft.solutions!,index=Number(e.target.value);
              edit({solutions:[list[index],...list.filter((_,i)=>i!==index)]});
            }}>{draft.solutions!.map((s,i)=><option value={i} key={i}>{solutionTitle(s)}</option>)}</select>
            <button type="button" aria-label="移除当前层序方案" onClick={removeLayers}>移除</button>
          </div>:<span>{candidate?solutionTitle(candidate):'等待有效平折结果'}</span>}
        </div>}
        {draft.work&&<HydrangeaWorkUnits units={draft.work.units} disabled={busy}
          required={layout&&new Set(layout.cells.flat().map(cell=>cell.unitId))}
          onChange={units=>edit({work:{...draft.work!,units}})}/>}
        <label>备注<textarea aria-label="备注" maxLength={4000} rows={3} value={draft.notes}
          placeholder={works?'记录纸张、排布、收边、创作说明或实折结果…':'记录花心位置、留边格数、花瓣翻出方向或实折结果…'} onChange={e=>edit({notes:e.target.value})}/></label>
      </fieldset>
      {!works&&<p>{draft.parentId?'下级单元跟随上级分类。选择「无上级」后可单独归类。':'更改分类会移动整条分支，保留折痕和层序。'}</p>}
      {dirty&&<button disabled={busy} onClick={()=>protect(()=>choose(selected,origin))}>撤销本次录入</button>}
    </div>
    {designing&&<HydrangeaGardenDialog initial={designing.item} editorCPSources={editorCPSources} onAdopt={onAdopt}
      onSaved={(next,item)=>{reload(next,item);inform('已保存花阵布局、层序和单元快照。');}}
      onClose={()=>setDesigning(undefined)}/>}
    {[false,true].map(backup=><input type="file" hidden key={String(backup)} ref={backup?backupInput:fileInput}
      aria-label={noun+(backup?'库备份文件':'折痕文件')} accept={backup?'.json':CREASE_FILE_ACCEPT}
      onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void run(()=>read(file,backup));}}/>)}
    {choice&&<ChooseRelation {...choice} close={()=>setChoice(undefined)} choose={relation=>{
      setChoice(undefined);
      if(choice.action==='attach')changeParent(choice.parent.id,relation);
      else protect(()=>{choose(undefined,{parent:choice.parent,relation});filter('');});
    }}/>}
    {copyForWork&&<HydrangeaLibraryDialog kind="work" initialUnit={copyForWork} editorCPSources={editorCPSources}
      onAdopt={onAdopt} close={()=>setCopyForWork(undefined)}/>}
    {linking&&<LinkUnitDialog item={linking} rows={rows} close={()=>link(undefined)} apply={item=>{
      choose(item);setDraft({...draftOf('unit',item),referenceId:linking.id});link(undefined);
      inform('已选择「'+item.name+'」，保存后将关联「'+linking.name+'」。');
    }}/>}
    {details&&<AppDialog title={details.name} onClose={()=>explain(undefined)} size="small">
      <strong>{details.original}</strong><p>{details.note}</p>
      {details.cfw&&<p>CFW {details.cfw} · 2017 年版第 {details.pages} 页</p>}
      <ReferenceInfo item={details}/>
    </AppDialog>}
    {categoryEditor&&<HydrangeaCategoryEditor catalog={catalog} {...categoryEditor} works={works} busy={busy} error={error} commit={commitCategory}
      close={()=>{manage(undefined);setError('');}}/>}
    {source==='paste'&&<PasteCP apply={receive} close={()=>setSource(undefined)}/>}
    {joining&&!works&&<HydrangeaJoinDialog library={library} catalog={catalog} selected={selected}
      restore={joining.restore} editorCPSources={editorCPSources} onClose={()=>setJoining(undefined)}
      onChange={next=>{setCatalog(next);inform('连接记录已同步。');}}
      onAdopt={async doc=>{if(dirty)throw Error('请先返回单元库保存当前单元的修改。');await onAdopt(doc);setJoining(undefined);}}/>}
    {source==='editor'&&editorCPSources&&<DiagramEditorCPSourceDialog sources={editorCPSources} target={'紫阳花'+noun}
      onClose={()=>setSource(undefined)} onApply={doc=>receive(doc)}/>}
    {adjusting&&fold.result?.layers.status==='solved'&&<HydrangeaLayersDialog result={fold.result} swapSides={draft.swapSides}
      side={adjusting} close={()=>adjust(undefined)} apply={applyLayers}/>}
    {prompt&&<AppDialog title={prompt.title} size="small" onClose={()=>ask(undefined)}
      footer={<><button onClick={()=>ask(undefined)}>取消</button>
        <button className="is-danger" onClick={()=>{ask(undefined);prompt.confirm();}}>{prompt.action}</button></>}>
      <p className="ui-dialog-message">{prompt.body}</p>
    </AppDialog>}
  </AppDialog>;
}
