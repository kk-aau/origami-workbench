import type {XY} from './model';
import type {Item,Link} from './nodeCommands';

type Positions=Record<string,XY>;
const height=(item:Item)=>48+(item.variable?36:0)+item.ports.length*36;

/** Project the actual formula graph without persisting positions. Document
 * order is stable within a column, including forward variable references. */
export function nodeLayout(items:Item[],links:Link[],saved:Positions){
  const positions:Positions={};
  const parents=new Map<string,string[]>(),connected=new Set<string>();
  for(const {source,target} of links){
    const from='v:'+source;
    connected.add(from);connected.add(target);
    const inputs=parents.get(target)??[];
    inputs.push(from);
    parents.set(target,inputs);
  }

  // Variables are acyclic and limited to 256 by the expression parser.
  const levels=new Map<string,number>();
  function level(id:string):number{
    const known=levels.get(id);
    if(known!==undefined)return known;
    let col=0;
    for(const parent of parents.get(id)??[])col=Math.max(col,level(parent)+1);
    levels.set(id,col);
    return col;
  }
  const columns:Item[][]=[];
  for(const item of items)if(connected.has(item.id))(columns[level(item.id)]??=[]).push(item);
  const step=connected.size?364:288;
  const occupied=new Map<number,{y:number;bottom:number}[]>();
  for(const item of items)if(saved[item.id]){
    const [x,y]=saved[item.id];
    positions[item.id]=[x,y];
    for(const col of new Set([Math.floor(x/step),Math.ceil(x/step)])){
      if(Math.abs(x-col*step)>=244)continue;
      const column=occupied.get(col)??[];
      column.push({y,bottom:y+height(item)});
      occupied.set(col,column);
    }
  }
  for(const column of occupied.values())column.sort((a,b)=>a.y-b.y);
  const cursor=new Map<number,number>();
  function place(item:Item,col:number){
    if(positions[item.id])return;
    const h=height(item);
    let y=cursor.get(col)??0;
    for(const rect of occupied.get(col)??[]){
      if(y+h+20<=rect.y)break;
      y=Math.max(y,rect.bottom+20);
    }
    positions[item.id]=[col*step,y];
    cursor.set(col,y+h+20);
  }

  // Keep all consumers in the same column, even if the face group is
  // taller than the viewport. An unrelated point must never sit in a wire.
  const heights=columns.map(column=>column.reduce((sum,item)=>sum+height(item)+20,0));
  const tallest=Math.max(0,...heights);
  columns.forEach((column,col)=>{
    cursor.set(col,Math.min(160,(tallest-heights[col])/2));
    for(const item of column)place(item,col);
  });
  let output=columns.length||(items.some(i=>i.op)?2:1);
  for(const item of items){
    if(positions[item.id])continue;
    if((connected.size||!item.variable)&&(cursor.get(output)??0)>500)output++;
    place(item,connected.size?output:item.op?1:item.variable?0:output);
  }
  return {positions,connected};
}
