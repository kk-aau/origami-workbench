import {createContext} from 'react';

// Only direct practice portals cover the normal workbench. Mark that one root
// on mount so changes inside a large CP never restyle the entire document.
const covers=new WeakMap<Element,Set<HTMLElement>>();
export function coverWorkbench(node:HTMLElement|null){
  if(!node||node.parentNode!==node.ownerDocument.body)return;
  const root=node.ownerDocument.getElementById('root');if(!root||root===node)return;
  const active=covers.get(root)??new Set<HTMLElement>();covers.set(root,active);active.add(node);root.setAttribute('data-covered-by-practice','');
  return ()=>{active.delete(node);if(!active.size){covers.delete(root);root.removeAttribute('data-covered-by-practice');}};
}
export const PracticeContext=createContext(false);
export const EditToolScope=createContext<{active:boolean;documentRef:string;windowId:string}|undefined>(undefined);
