/** The desktop host presents a modal decision while replacement callbacks wait. */
export function confirmAction(message:string):boolean {
  try {return (window.desktop?.confirm ? window.desktop.confirm(message) : window.confirm(message))===true;}
  catch {return false;}
}
