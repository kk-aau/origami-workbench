/** Legacy synchronous adapter for older, stand-alone hosts. React commands use
 * confirmWorkbench() and await the decision before changing the document. */
export function confirmAction(message:string):boolean {
  try {return (window.desktop?.confirm ? window.desktop.confirm(message) : window.confirm(message))===true;}
  catch {return false;}
}
