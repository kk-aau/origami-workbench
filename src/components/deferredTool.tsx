import {useEffect,useState,type ComponentType} from 'react';
import AppDialog from './AppDialog';

/** A module belongs to the application. A pending view belongs to its opener.
 * Dropping that view never mounts a late dialog or replaces the workspace. */
export function deferredTool<P extends {onClose:()=>void}>(
  load:()=>Promise<{default:ComponentType<P>}>,title='参数工具',
) {
  let loaded:ComponentType<P>|undefined;
  let loading:Promise<ComponentType<P>>|undefined;
  function getTool(){
    loading??=load().then(module=>loaded=module.default).finally(()=>{loading=undefined;});
    return loading;
  }
  return function DeferredTool(props:P) {
    const [View,setView]=useState(()=>loaded);
    const [failure,setFailure]=useState('');
    const [attempt,retry]=useState(0);
    useEffect(()=>{
      if(View)return;
      let current=true;
      getTool().then(component=>{
        if(current)setView(()=>component);
      },error=>{
        if(current)setFailure(error instanceof Error&&error.message?error.message:'组件加载失败');
      });
      return ()=>{current=false;};
    },[View,attempt]);
    if(View)return <View {...props}/>;
    return <AppDialog size="small" title={title} onClose={props.onClose}
      footer={<>
        <button type="button" onClick={props.onClose}>{failure?'关闭':'取消'}</button>
        {failure&&<button type="button" className="primary" onClick={()=>{setFailure('');retry(n=>n+1);}}>重试</button>}
      </>}>
      {failure?<div role="alert">暂时无法打开{title}，当前工程已保留。<details><summary>错误详情</summary>{failure}</details></div>
        :<div role="status">正在打开{title}…</div>}
    </AppDialog>;
  };
}
