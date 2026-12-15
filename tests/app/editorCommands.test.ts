import test from 'node:test';
import assert from 'node:assert/strict';
import {createEditorState, editorCommand, editorShortcut, type EditorCommand, type EditorState} from '../../src/app/editorCommands';
import {blankDoc,line} from '../../src/app/state';
import {defaultDisplayLayers} from '../../src/app/displayLayers';
import {defaultToolShortcuts} from '../../src/app/toolShortcuts';
import {recordedStroke} from '../../src/components/tutorialAuthor/recordingGeometry';
import {editBusiness} from '../../src/components/tutorialAuthor/useEditBusiness';
import {subscribeBusiness} from '../../src/tutorial/business';
import {applyPracticeCommand,forwardPracticeCommand} from '../../src/components/tutorialAuthor/practiceCommand';
import {AuthorRecording} from '../../src/tutorial/author/recording';
import {recordingCandidates} from '../../src/tutorial/author/recordingCandidates';
import {materialSlitFixture} from '../fixtures/materialModel';

const options={layers:defaultDisplayLayers(),keepSelection:true};
const daily={scope:'editor',localCP:true} as const, practice={scope:'practice'} as const;
const fixture=()=>{
  const doc=blankDoc('源工程',100,100);
  doc.segments.push({...line([50,20],[50,80],'M'),id:'old',angle:-72});
  return doc;
};
function apply(s:EditorState,command:EditorCommand){
  const result=editorCommand(s,command,options);
  assert.equal(result.status,'applied');
  return result.state;
}
test('日常、隔离练习与录制使用同一交叉切分结果，本笔证据只含新谷折',()=>{
  const original=fixture(),unchanged=structuredClone(original);
  const source=apply(createEditorState(original,daily,4),{type:'select',segments:new Set(['old'])});
  const drawing=line([90,50],[10,50],'V');
  const results=[source,createEditorState(original,practice,4)].map(start=>{
    const tool=apply(start,{type:'tool',tool:'line'});
    const preset=apply(tool,{type:'assignment',assignment:'V'});
    assert.equal(preset.history,start.history);
    const r=editorCommand(preset,{type:'draw',line:drawing},options);
    assert.equal(r.status,'applied');
    assert.equal(r.state.history.past.length,1);
    const pieces=r.state.history.present.segments;
    const family=pieces.filter(s=>s.assignment==='V');
    assert.equal(family.length,2);
    assert.deepEqual(r.stroke?.members,family.map(s=>s.id));
    const fact=recordedStroke(start.history.present,drawing,r.stroke!.members,r.state.history.present);
    assert.deepEqual(fact?.members,family.map(s=>s.id));
    assert.notEqual(fact?.before,fact?.after);
    assert.equal(recordedStroke(start.history.present,drawing,[...r.stroke!.members,'old::split:2'],r.state.history.present),undefined);
    assert.deepEqual(pieces.filter(s=>s.assignment==='M').map(s=>s.angle),[-72,-72]);
    const undo=apply(r.state,{type:'undo'}),redo=apply(undo,{type:'redo'});
    assert.equal(undo.history.present,start.history.present);
    assert.equal(redo.history.present,r.state.history.present);
    assert.equal(redo.history.marks,r.state.history.marks);
    return r.state;
  });
  assert.deepEqual(results[0].history.present,results[1].history.present);
  assert.equal(results[0].selected.size,2);
  assert.equal(results[1].selected.size,0);
  assert.equal(source.history.past.length,0);
  assert.deepEqual([...source.selected],['old']);
  assert.deepEqual(original,unchanged);
});
test('不把无变化、普通提交、禁止命令、无效线段或被拒绝的历史误报为新画线',()=>{
  const initial=createEditorState(fixture(),practice,4),s=apply(initial,{type:'tool',tool:'line'}),doc=s.history.present;
  const reject=(command:EditorCommand,status:string)=>{
    const r=editorCommand(s,command,options);
    assert.equal(r.status,status);
    assert.equal(r.state,s);
    assert.equal(r.stroke,undefined);
  };
  reject({type:'tool',tool:'line'},'unchanged');
  reject({type:'assignment',assignment:'M'},'unchanged');
  reject({type:'undo'},'unchanged');
  reject({type:'commit',doc:{...doc}},'unchanged');
  reject({type:'draw',line:line([1,1],[1,1],'M')},'error');
  reject({type:'draw',line:line([1,1],[2,2],'V')},'error');
  reject({type:'tool',tool:'localcp'},'denied');
  reject({type:'tool',tool:'regionalswap'},'denied');
  reject({type:'replace',doc:blankDoc()},'denied');
  reject({type:'adopt',doc:blankDoc()},'denied');
  const rename=editorCommand(s,{type:'commit',doc:{...doc,name:'仅名称'}},options);
  assert.equal(rename.status,'applied');
  assert.equal(rename.stroke,undefined);
  const stale={...s,history:{...s.history,marks:{...s.history.marks,present:[{} as never]}}};
  const refused=editorCommand(stale,{type:'draw',line:line([10,10],[20,20],'M')},options);
  assert.equal(refused.status,'error');
  assert.equal(refused.state,stale);
  assert.equal(refused.stroke,undefined);
});

test('日常及练习使用同一快捷键路由，忽略输入法、已处理事件和重复工具键',()=>{
  const bindings=defaultToolShortcuts();
  const key=(key:string,modifiers={})=>editorShortcut({key,ctrlKey:false,metaKey:false,altKey:false,shiftKey:false,...modifiers},bindings);
  assert.deepEqual(key('l'),{type:'tool',tool:'line'});
  assert.deepEqual(key('2'),{type:'assignment',assignment:'V'});
  assert.deepEqual(key('z',{metaKey:true}),{type:'undo'});
  assert.deepEqual(key('Z',{ctrlKey:true,shiftKey:true}),{type:'redo'});
  assert.deepEqual(key('y',{ctrlKey:true}),{type:'redo'});
  assert.deepEqual(key('a',{ctrlKey:true}),{type:'all'});
  assert.deepEqual(key('a',{metaKey:true,shiftKey:true}),{type:'clear'});
  assert.deepEqual(key('Backspace'),{type:'delete'});
  assert.deepEqual(key('Delete'),{type:'delete'});
  assert.deepEqual(key('Escape'),{type:'clear'});
  assert.equal(key('Escape',{defaultPrevented:true}),undefined);
  assert.equal(key('l',{repeat:true}),undefined);
  assert.equal(key('Delete',{isComposing:true}),undefined);
  assert.equal(key('z',{ctrlKey:true,altKey:true}),undefined);
  const plain={key:'l',ctrlKey:false,metaKey:false,shiftKey:false,altKey:false};
  assert.deepEqual(editorShortcut(plain,bindings,true),{type:'command-input',character:'l'});
  assert.deepEqual(editorShortcut({...plain,key:'L',shiftKey:true},{...bindings,'tool:pan':'Shift+L'},true),{type:'tool',tool:'pan'});
  assert.deepEqual(editorShortcut({...plain,key:'2'},bindings,true),{type:'assignment',assignment:'V'});
  const doc=fixture();
  const run=(access:EditorState['access'])=>{
    const s=apply(apply(createEditorState(doc,access,4),key('l')!),key('2')!);
    const drawn=apply(s,{type:'draw',line:{...line([90,50],[10,50],'V'),id:'valley'}});
    assert.equal(apply(drawn,key('z',{ctrlKey:true})!).history.present,doc);
    assert.equal(drawn.history.past.length,1);
    return drawn.history;
  };
  assert.deepEqual(run(daily),run(practice));
});

test('隐藏层和边界不随全选删除，撤销只恢复当前工作区，选区清理保留点选顺序',()=>{
  const doc=fixture();
  doc.segments.push({...line([10,10],[20,20],'A'),id:'aux'});
  doc.objects=[{kind:'circle',id:'circle',center:[10,10],radius:3,color:'#367d86'}];
  const visible={...options,layers:{...options.layers,auxiliary:false}};
  for(const access of [daily,practice]){
    const s=createEditorState(doc,access,4);
    const selected=apply(s,{type:'select',segments:new Set(['aux','old','absent']),circles:new Set(['circle'])});
    assert.deepEqual([...selected.selected],['aux','old']);
    const locked=apply(selected,{type:'lock',enabled:true});
    const all=editorCommand(locked,{type:'all'},visible).state;
    assert.deepEqual([...all.selected],['old']);
    assert.equal(all.selectedCircles.size,0);
    const result=editorCommand(locked,{type:'delete'},visible);
    assert.equal(result.status,'applied');
    assert.deepEqual(result.state.history.present.segments,doc.segments.filter(s=>s.id!=='old'));
    assert.deepEqual(result.state.history.present.objects,doc.objects);
    assert.equal(result.state.selected.size,0);
    assert.equal(result.state.selectedCircles.size,0);
    assert.equal(apply(result.state,{type:'undo'}).history.present,doc);
    assert.equal(s.history.past.length,0);
  }
});

test('边界删除经确认后只应用于当时的工作区快照，等待时切选区或切工程即取消',()=>{
  const doc=fixture(),s=apply(createEditorState(doc,daily,4),{type:'select',segments:new Set([doc.segments[0].id])});
  const pending=editorCommand(s,{type:'delete'},options);
  assert.equal(pending.status,'confirm-boundary');
  assert.equal(pending.state,s);
  const approved={type:'delete',approvedFrame:pending.state} as const;
  const result=apply(s,approved);
  assert.equal(result.history.present.segments.length,doc.segments.length-1);
  assert.equal(apply(result,{type:'undo'}).history.present,doc);
  for(const changed of [apply(s,{type:'all'}),apply(s,{type:'replace',doc:fixture()})]){
    const cancelled=editorCommand(changed,approved,options);
    assert.equal(cancelled.status,'cancelled');
    assert.equal(cancelled.state,changed);
    assert.equal(changed.history.past.length,0);
  }
});

test('工具能力按实例校验，山谷互换只应用一次，锁定纸边拒绝覆盖',()=>{
  const doc=fixture(),browser=createEditorState(doc,{scope:'editor',localCP:false},4);
  assert.equal(editorCommand(browser,{type:'tool',tool:'localcp'},options).status,'denied');
  assert.equal(apply(createEditorState(doc,daily,4),{type:'tool',tool:'localcp'}).tool,'localcp');
  const selected=apply(browser,{type:'select',segments:new Set(['old'])});
  const swap=editorCommand(selected,{type:'tool',tool:'regionalswap'},options);
  assert.equal(swap.status,'swap-selection');
  assert.equal(swap.state,selected);
  const drawing=apply(apply(selected,{type:'tool',tool:'line'}),{type:'tool',tool:'regionalswap'});
  assert.equal(drawing.tool,'line');
  assert.equal(drawing.drawingSwap,true);
  const drawn=apply(drawing,{type:'draw',line:line([10,10],[20,20],'V',60)});
  assert.equal(drawn.history.present.segments.at(-1)?.angle,60);
  assert.equal(drawn.history.present.segments.find(s=>s.id==='old')?.angle,-72);
  assert.equal(apply(drawn,{type:'tool',tool:'select'}).drawingSwap,false);
  const locked=apply(drawn,{type:'lock',enabled:true});
  const refused=editorCommand(locked,{type:'draw',line:line([0,0],[100,0],'V')},options);
  assert.equal(refused.status,'error');
  assert.equal(refused.state,locked);
  assert.equal(refused.stroke,undefined);
});

test('练习网格、吸附、选区及历史均与原工程独立，显示开关不会覆盖全画布范围',()=>{
  const doc=fixture(),source=apply(createEditorState(doc,daily,4),{type:'all'});
  let p=createEditorState(doc,practice,8);
  const commands:EditorCommand[]=[{type:'scope',scope:'canvas'},{type:'grid',enabled:true},{type:'divisions',value:1000},
    {type:'snap',enabled:false},{type:'diagonal',enabled:true},{type:'lock',enabled:true},{type:'all'}];
  for(const command of commands)p=editorCommand(p,command,options).state;
  assert.deepEqual([p.gridScope,p.divisions,p.snap,p.diagonalGrid],['canvas',512,false,true]);
  assert.deepEqual([source.gridScope,source.divisions,source.snap,source.diagonalGrid],['paper',4,true,false]);
  assert.equal(p.history.past.length,0);
  assert.equal(source.selected.size,doc.segments.length);
  assert.deepEqual([...p.selected],['old']);
  const off=apply(p,{type:'grid',enabled:false});
  assert.equal(off.gridScope,'off');
  assert.equal(apply(off,{type:'grid',enabled:true}).gridScope,'paper');
  const removed=apply(p,{type:'delete'});
  assert.equal(removed.history.present.segments.length,4);
  assert.equal(source.history.present.segments.length,5);
  assert.equal(source.history.future.length,0);
});

test('模拟指针、伪造事件对象和无输入的程序操作都不能冒充学员，改名没有画线回执',()=>{
  const initial=createEditorState(fixture(),practice,4);
  let frame=apply(initial,{type:'tool',tool:'line'});
  const observer=editBusiness('practice',()=>frame),events:string[]=[];
  const end=subscribeBusiness('practice',kind=>events.push(kind));
  try{
    const draw:EditorCommand={type:'draw',line:line([10,50],[90,50],'M')};
    const result=editorCommand(frame,draw,options),before=frame;
    frame=result.state;
    for(const input of [undefined,new Event('pointerup'),{isTrusted:true,type:'pointerup',composedPath:()=>[]} as unknown as Event]){
      observer.observe(before,draw,result,input);
      assert.equal(observer.host.read('drawReceipt'),null);
    }
    const rename:EditorCommand={type:'commit',doc:{...frame.history.present,name:'新名称'}};
    const renamed=editorCommand(frame,rename,options);
    frame=renamed.state;
    observer.observe(result.state,rename,renamed,new Event('click'));
    assert.equal(observer.host.read('drawReceipt'),null);
    assert.deepEqual(events,[]);
    const segments=observer.host.read('segments') as {a:number[]}[];
    segments[0].a[0]=900;
    assert.equal(frame.history.present.segments[0].a[0],0);
    assert.equal(initial.history.present.segments[0].a[0],0);
  }finally{end();}
});

test('共享提交入口验证材料操作，不能用普通提交删除切口的一侧或伪造重放结果',()=>{
  const {source,banks}=materialSlitFixture(),original=structuredClone(source);
  const partial={...source,segments:source.segments.filter((_,i)=>i!==banks[0])};
  for(const access of [daily,practice]){
    const s=createEditorState(source,access,4);
    const result=editorCommand(s,{type:'commit',doc:partial},options);
    assert.equal(result.status,'error');
    assert.equal(result.state,s);
    const forged=editorCommand(s,{type:'commit',doc:{...source,name:'与意图无关的修改'},
      intent:{kind:'material-copy',segmentIds:source.segments.map(s=>s.id),placements:[{dx:600,dy:0,rotation:0,scale:1,mirror:'none'}]}},options);
    assert.equal(forged.status,'error');
    assert.equal(forged.state,s);
    assert.equal(s.history.past.length,0);
  }
  assert.deepEqual(source,original);
});

test('标记撤销保持线段，整帧撤销恢复匹配标记历史，替换工程清除旧选区与两类历史',()=>{
  const doc=fixture(),s=apply(createEditorState(doc,daily,4),{type:'select',segments:new Set(['old'])});
  const marked=apply(s,{type:'commit',doc:{...doc,objects:[{kind:'mark',id:'mark',a:[5,5],b:[10,10],color:'#112233'}]}});
  const drawn=apply(apply(marked,{type:'tool',tool:'line'}),{type:'draw',line:line([10,10],[40,40],'M')});
  const noMarks=apply(drawn,{type:'markundo'});
  assert.deepEqual(noMarks.history.present.segments,drawn.history.present.segments);
  assert.deepEqual(noMarks.history.present.objects,[]);
  assert.equal(apply(noMarks,{type:'undo'}).history.marks,drawn.history.marks);
  const replacement=apply(noMarks,{type:'replace',doc:blankDoc()});
  assert.equal(replacement.history.past.length,0);
  assert.equal(replacement.history.marks.future.length,0);
  assert.equal(replacement.selected.size,0);
});

test('宿主撤销实际入栈后撤回录制绘线和引用，不允许重放或自行构造菜单命令',()=>{
  const session=new AuthorRecording('record',{draftId:'draft',revision:1},'edit',()=>{});
  const id=session.documents.edit,doc=fixture(),win=new EventTarget(),learner:string[]=[];
  const stop=subscribeBusiness(id,kind=>learner.push(kind));
  const source={workspace:'edit' as const,document:'practice',hash:'a'.repeat(64),viewports:['edit-canvas']};
  let frame=apply(createEditorState(doc,practice,4),{type:'tool',tool:'line'});
  const current=()=>frame,observer=editBusiness(id,current);
  function dispatch(command:EditorCommand){
    const old=frame,result=editorCommand(frame,command,options);
    frame=result.state;
    observer.observe(old,command,result);
    return result;
  }
  const receiver={current,dispatch,recording:session,id,explain:()=>{}};
  let saved:Event|undefined;
  win.addEventListener('tutorial-practice-command',event=>{
    saved=event;
    applyPracticeCommand(event,receiver);
    applyPracticeCommand(event,receiver);
  });
  const previous=Object.getOwnPropertyDescriptor(globalThis,'window');
  Object.defineProperty(globalThis,'window',{value:win,configurable:true});
  try{
    session.resume();
    forwardPracticeCommand('undo');
    assert.equal(session.facts.length,0);
    const stroke=line([10,50],[90,50],'M'),draw=dispatch({type:'draw',line:stroke});
    const fact=recordedStroke(doc,stroke,draw.stroke!.members,frame.history.present)!;
    session.add('edit','edit-canvas','draw',fact);
    session.add('edit','edit-canvas','selection',{kind:'selection',members:fact.members});
    assert.deepEqual(recordingCandidates(session.facts,[source]).map(c=>c.include),[true,true]);
    win.dispatchEvent(new CustomEvent('tutorial-practice-command',{detail:'undo'}));
    receiver.id='other';forwardPracticeCommand('undo');receiver.id=id;
    session.activeArea='diagram';forwardPracticeCommand('undo');session.activeArea='edit';
    assert.equal(frame,draw.state);
    assert.equal(session.facts.length,2);
    forwardPracticeCommand('undo');
    assert.equal(frame.history.present,doc);
    assert.deepEqual(session.facts.at(-1)?.action,{kind:'undo',before:fact.after,after:fact.before});
    win.dispatchEvent(saved!);
    win.dispatchEvent(new CustomEvent('tutorial-practice-command',{detail:'redo'}));
    assert.equal(frame.history.present,doc);
    assert.equal(session.facts.length,3);
    session.pause();
    forwardPracticeCommand('redo');
    assert.equal(frame.history.present,doc);
    session.resume();
    forwardPracticeCommand('redo');
    assert.equal(frame.history.present,draw.state.history.present);
    assert.deepEqual(session.facts.at(-1)?.action,{kind:'redo',before:fact.before,after:fact.after});
    session.stop();
    forwardPracticeCommand('undo');
    assert.equal(frame.history.present,draw.state.history.present);
    const rows=recordingCandidates(session.page(0).rows,[source]);
    assert.deepEqual(rows.map(row=>row.fact.action.kind),['draw','selection','undo','boundary','boundary','redo']);
    assert.ok(rows.every(row=>!row.include));
    assert.deepEqual(learner,[]);
  }finally{
    stop();session.cancel();
    if(previous)Object.defineProperty(globalThis,'window',previous);
    else Reflect.deleteProperty(globalThis,'window');
  }
});
