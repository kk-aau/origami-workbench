import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import ts from 'typescript';
import {decide,confirmWorkbench,decisionPending} from '../../src/ui/decisions';
import {installDialogKeyGuard} from '../../src/components/AppDialog';

test('未挂载的确认窗口和已取消的请求不能授权删除或关闭',async()=>{
  const options={title:'保留编辑？',accept:'放弃',save:'保存'};
  assert.equal(await decide('未保存',options),'cancel');
  assert.equal(await confirmWorkbench('未保存',{...options,signal:AbortSignal.abort()}),false);
  assert.equal(decisionPending(),false);
});

test('模态窗口失焦时键盘仍属于弹窗，关闭后恢复画布快捷键',()=>{
  const win=new EventTarget(),dialogs=[{open:false,matches:(selector:string)=>selector===':modal'}];
  const doc={defaultView:win,body:win,getElementsByTagName:()=>dialogs} as unknown as Document;
  const dispose=installDialogKeyGuard(doc);
  let count=0;
  win.addEventListener('keydown',()=>{count++;});
  function key(){
    const event=new Event('keydown',{cancelable:true});
    win.dispatchEvent(event);
    assert.equal(event.defaultPrevented,false,'保留弹窗的原生取消及焦点导航');
  }
  key();assert.equal(count,1);
  dialogs[0].open=true;key();assert.equal(count,1);
  dialogs[0].open=false;key();assert.equal(count,2);
  dispose();dialogs[0].open=true;key();assert.equal(count,3);
});

// An unawaited confirmation is truthy even if its eventual result is false.
// Exercise the real call sites, including the chained callbacks on the graph.
test('React 业务层不调用同步确认框，异步决定必须等待或显式转交调用者',()=>{
  const failures:string[]=[];
  const guarded=new Set(['confirmWorkbench','confirmWorkspace','decide','approveModelDiscard','approveReplace']);
  function handlesResult(call:ts.CallExpression){
    let expr:ts.Expression=call;
    while(ts.isBinaryExpression(expr.parent)&&expr.parent.right===expr&&
      expr.parent.operatorToken.kind===ts.SyntaxKind.BarBarToken)expr=expr.parent;
    const parent=expr.parent;
    if(ts.isAwaitExpression(parent)||ts.isReturnStatement(parent)||ts.isArrowFunction(parent))return true;
    return ts.isPropertyAccessExpression(parent)&&parent.name.text==='then'&&ts.isCallExpression(parent.parent);
  }
  for(const name of readdirSync('src',{recursive:true,encoding:'utf8'})){
    if(!name.endsWith('.tsx'))continue;
    const source=readFileSync('src/'+name,'utf8');
    if(!/confirm|approve|decide/.test(source)&&name!=='App.tsx')continue;
    const file=ts.createSourceFile(name,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
    // A local "confirm" can be a toolbar's submit command or a component prop.
    // Bind only this file so a global browser confirm has no local declaration.
    let checker:ts.TypeChecker|undefined;
    function browserConfirm(expr:ts.Expression){
      if(!checker){
        const options={noLib:true,noResolve:true,types:[]};
        const host=ts.createCompilerHost(options);
        host.getSourceFile=()=>file;
        checker=ts.createProgram([name],options,host).getTypeChecker();
      }
      return !checker.getSymbolAtLocation(expr)?.declarations?.length;
    }
    function check(node:ts.Node){
      if(ts.isCallExpression(node)){
        const key=node.expression.getText(file);
        if(['window.confirm','window.desktop.confirm','confirmAction'].includes(key)||(key==='confirm'&&browserConfirm(node.expression))||
          ((guarded.has(key)||(name==='App.tsx'&&key==='replace'))&&!handlesResult(node))){
          failures.push(name+':'+(1+file.getLineAndCharacterOfPosition(node.getStart()).line)+' '+key);
        }
      }
      ts.forEachChild(node,check);
    }
    check(file);
  }
  assert.deepEqual(failures,[]);
});

