import {Semantic} from './tutorialAuthor/Semantic';

const paths={
  paper:'M5 2.75h9L19 8v13.25H5z M14 3v5h5 M8.5 16.5l3.5-4 3.5 4z',
  grid:'M3.5 3.5h17v17h-17z M9.2 3.5v17m5.6-17v17M3.5 9.2h17m-17 5.6h17',
  style:'M3 7h18M3 12h5m3 0h2m3 0h5M3 17h3m4 0h4m4 0h3',
  image:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2ZM3 17l5-5 4 4 4-5 5 6M14 8a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0Z',
  options:'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  reset:'M4 10a8 8 0 1 1 1.5 7M4 4v6h6',
  expand:'m6 9 6 6 6-6',
  upload:'M12 16V3m-5 5 5-5 5 5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  add:'M12 5v14M5 12h14',
  edit:'M4 16 16 4q1.5-1.5 3 0l1 1q1.5 1.5 0 3L8 20l-5 1zM14 6l4 4M13 20h8',
  more:'M5 12h.1M12 12h.1M19 12h.1',
  search:'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM15.5 15.5 21 21',
  book:'M12 6Q8 3 2.5 5v14q5.5-2 9.5 1 4-3 9.5-1V5Q16 3 12 6Zm0 0v14',
  lesson:'M4 4h16q1 0 1 1v12H3V5q0-1 1-1ZM10 8l5 2.5-5 2.5ZM8 21h8M12 17v4',
  nodes:'M3 3h7v6H3zM14 15h7v6h-7zM10 6h5a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h5',
  types:'M3 7h18M3 12h5m3 0h4m3 0h3M3 17h8m4 0h6',
  selection:'M4 4l16 7-7 2-2 7zM14 14l6 6',
  drawing:'M5 17 17 5M2.5 16h5v5h-5zM16.5 3h5v5h-5z',
  advanced:'M18 13a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM11 13 21 3m-5 0h5v5',
  deletion:'m4 13 10-10 7 7-10 10H8l-5-5zm4-4 7 7M11 20h10',
  'copy-move':'M9 9h11v11H9zM5 15H4V4h11v1',
  transform:'M3 7h17m-5-4 5 4-5 4M21 17H4m5-4-5 4 5 4',
  repair:'M15 4a6 6 0 0 0-7 7L3 16a3 3 0 0 0 5 4l5-6a6 6 0 0 0 7-7l-4 4-3-3Z',
  marks:'M3 5h18v12H10l-5 4v-4H3zM7 9h10M7 13h6',
  generation:'M12 2l9 5v10l-9 5-9-5V7zM12 2v10M3 17l9-5 9 5',
  measurement:'m3 15 12-12 6 6-12 12ZM7 11l2 2m1-5 2 2m1-5 2 2',
  checks:'M20 12a8 8 0 1 1-8-8M9 11l3 3 9-10',
  group:'M3 5h7l2 2h9v12H3z',
};
export function ToolCategoryIcon({group}:{group:string}){
  return <CanvasGlyph name={Object.hasOwn(paths,group)?group as keyof typeof paths:'group'}/>;
}
export function CanvasGlyph({name}:{name:keyof typeof paths}){
  return <svg className={'canvas-glyph glyph-'+name} width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"
    fill="none" stroke="currentColor" strokeWidth={name==='more'?3.3:1.7} strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>;
}

export function CanvasSectionTitle({icon,label,anchor,collapsed,bodyId,toggle}:{
  icon:keyof typeof paths;label:string;anchor?:string;collapsed:boolean;bodyId:string;toggle:()=>void;
}){
  const control=<button type="button" className="canvas-section-toggle" aria-expanded={!collapsed} aria-controls={bodyId} onClick={toggle}>
    <CanvasGlyph name={icon}/>{label}<CanvasGlyph name="expand"/>
  </button>;
  return <h3>{anchor?<Semantic anchor={anchor} role="control" label={label}>{control}</Semantic>:control}</h3>;
}
