import {layoutTree22,newDesign22,writeDesign22,writeTree22} from './document';
import type {Candidate22,Crease22,Design22,Material22,Sketch22} from './protocol';
import {creaseDoc22} from './creaseDoc';
import {exportDocument} from '../../core/formats';

export type File22='design'|'tree'|'fold'|'cp'|'project'|'svg';
export type Example22='four'|'six'|'unequal';
/** A portable selection is a snapshot, not an assertion of catalogue identity.
 * Check its full geometry before borrowing a search score or selected state. */
export function sameCandidate22(a:Candidate22|undefined,b:Candidate22|undefined){
  if(a===b)return true;
  if(!a||!b||a.id!==b.id||a.n!==b.n||a.symmetry!==b.symmetry)return false;
  const equal=(x:number[][],y:number[][])=>x.length===y.length&&x.every((v,i)=>
    v.length===y[i].length&&v.every((num,j)=>num===y[i][j]));
  return equal(a.tree,b.tree)&&equal(a.cp,b.cp)&&equal(a.tiles,b.tiles);
}
export function example22(kind:Example22):Sketch22{
  if(kind==='six')return layoutTree22([[0,1,2],[0,2,2],[0,3,1.5],[0,4,1.25],[1,5,1.25],[1,6,1.5],[1,7,2]]);
  return layoutTree22([[0,1,2],[0,2,kind==='four'?2:3],[0,3,2],[0,4,kind==='four'?2:3]]);
}
export function initial22():Design22{
  return {...newDesign22(),tree:example22('four')};
}
export function assignment22(candidate:Candidate22,material:Material22):Crease22[]{
  const segments=material.doc.segments,width=material.doc.paper.width;
  if(material.layers!=='solved'||material.geometry!=='ready'||!material.cells||
     segments.length!==candidate.cp.length||!(width>0)||material.doc.paper.height!==width)throw Error('层序证据不完整，已保留原稿。');
  return candidate.cp.map(([type,x,y,u,v],i)=>{
    const s=segments[i];
    const assigned=({B:1,M:2,V:3,F:4,U:0,A:0} as const)[s.assignment];
    if(!assigned||(type===1||type===4?assigned!==type:assigned!==2&&assigned!==3)||
      s.a[0]!==x*width||s.a[1]!==y*width||s.b[0]!==u*width||s.b[1]!==v*width)
      throw Error('配山谷结果未保持原纸对应，已保留原稿。');
    return [assigned,x,y,u,v];
  });
}

export const name22=(tree:Sketch22)=>'22.5°树形图-'+tree.nodes.length+'点';
export function output22(kind:File22,d:Design22,choice?:Candidate22){
  const name=name22(d.tree);
  const file=(suffix:string,text:string,mime='application/json')=>({name:name+suffix,text,mime});
  if(kind==='design')return file('.explori.json',writeDesign22({...d,choice:d.choice??choice}));
  if(kind==='tree')return {name:'explori_tree.json',text:writeTree22(d.tree),mime:'application/json'};
  if(!choice)throw Error('请先选定一个基形。');
  const doc=creaseDoc22(d.assigned?{...choice,cp:d.assigned}:choice,d.paperWidth);
  if(kind==='svg'){
    const scale=d.paperWidth;
    const lines=doc.segments.map(s=>{
      const color={B:'#172e29',M:'#c33131',V:'#2156c1',U:'#9259bc',F:'#829189',A:'#89938a'}[s.assignment];
      const dash=s.assignment==='V'?' stroke-dasharray="4 2"':s.assignment==='U'?' stroke-dasharray="1 2"':'';
      return '<line x1="'+s.a[0]+'" y1="'+s.a[1]+'" x2="'+s.b[0]+'" y2="'+s.b[1]+'" stroke="'+color+'" data-assignment="'+s.assignment+'"'+dash+'/>';
    });
    return file('.svg','<svg xmlns="http://www.w3.org/2000/svg" width="'+scale+'mm" height="'+scale+
      'mm" viewBox="0 0 '+scale+' '+scale+'"><g fill="none" stroke-width="'+scale/1000+'">'+lines.join('')+'</g></svg>','image/svg+xml');
  }
  if(kind==='project')return file('.zhezhi.json',exportDocument(doc,'json').text);
  if(kind==='fold')return file('.fold',exportDocument(doc,'fold').text);
  return file('.cp',exportDocument(doc,'cp',{cpCoordinates:'original'}).text,'text/plain');
}

