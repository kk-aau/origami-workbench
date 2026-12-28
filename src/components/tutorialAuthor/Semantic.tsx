import {cloneElement,createContext,useCallback,useContext,type ReactElement,type Ref} from 'react';
import type {UIAnchors,AnchorScope} from '../../tutorial/targets/ui';
import {semanticLocator,validSemantic,type SemanticSpec} from '../../tutorial/targets/semantic';

interface Context {registry:UIAnchors;scope:AnchorScope}
export const Registry=createContext<Context|null>(null);
type Child=ReactElement<{ref?:Ref<HTMLElement>}>;
const toggles=new Set(['edit.param.show-grid','edit.param.diagonal-grid','edit.param.snap',
  'edit.param.lock-boundary','edit.param.keep-selection']);
export function Semantic({anchor,role,label,itemKey,currentValue,children}:SemanticSpec & {currentValue?:Pick<SemanticSpec,'anchor'|'label'>;children:Child}){
  const ctx=useContext(Registry),original=children.props.ref;
  const valueAnchor=currentValue?.anchor,valueLabel=currentValue?.label;
  const bind=useCallback((node:HTMLElement|null)=>{
    if(!node)return;
    const dispose=typeof original==='function'?original(node):undefined;if(original&&typeof original==='object')original.current=node;
    const spec:SemanticSpec={anchor,role,label,...itemKey===undefined?{}:{itemKey}};
    // A binary parameter has an actionable checkbox as well as an observable
    // value. Keep old parameter references read-only, including on re-open.
    const toggle=role==='parameter'&&toggles.has(anchor)?anchor.replace('.param.','.toggle.'):undefined;
    const unregisterToggle=ctx&&toggle&&node.matches('input[type=checkbox]')?ctx.registry.register(ctx.scope,toggle,node,{anchor:toggle,label,role:'control'}):undefined;
    const unregister=ctx&&validSemantic(semanticLocator(spec))?ctx.registry.register(ctx.scope,anchor,node,spec):undefined;
    // A selected control can also expose its group's current value for observation.
    const unregisterValue=ctx&&valueAnchor&&valueLabel?ctx.registry.register(ctx.scope,valueAnchor,node,{anchor:valueAnchor,label:valueLabel,role:'parameter'}):undefined;
    return ()=>{unregisterValue?.();unregister?.();unregisterToggle?.();if(typeof dispose==='function')dispose();else if(typeof original==='function')original(null);else if(original)original.current=null;};
  },[ctx,original,anchor,role,label,itemKey,valueAnchor,valueLabel]);
  return ctx?cloneElement(children,{ref:bind}):children;
}
