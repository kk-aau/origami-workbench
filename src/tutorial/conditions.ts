import type {Condition} from './contracts';
import {compareValue,type Truth} from './graphFlow';

export class ConditionProgress {
  private readonly children:ConditionProgress[];
  private cursor=0;
  private latched=false;
  private observed=false;
  private truth:Truth='unknown';
  constructor(private readonly node:Condition,private readonly live:ReadonlySet<string>,private readonly graph=false,private readonly readValue:(id:string)=>unknown=()=>undefined){
    this.children=node.op==='leaf'?[]:node.children.map(c=>new ConditionProgress(c,live,graph,readValue));
  }
  update(changes:ReadonlyMap<string,boolean>,states:ReadonlyMap<string,boolean>,consume:boolean){
    return this.evaluate(changes,states,consume)===true;
  }
  evaluate(changes:ReadonlyMap<string,boolean>,states:ReadonlyMap<string,boolean>,consume:boolean):Truth{
    const c=this.node;let result:Truth;
    if(c.op==='leaf'){
      if(c.comparison)result=compareValue(c.comparison,this.readValue(c.moduleId));
      else if(this.live.has(c.moduleId))result=states.get(c.moduleId)??(this.graph?'unknown':false);
      else{
        if(consume&&changes.has(c.moduleId)){this.observed=true;if(changes.get(c.moduleId))this.latched=true;}
        result=this.graph&&!this.observed?'unknown':this.latched;
      }
    }else if(c.op==='sequence'){
      const child=this.children[this.cursor];
      if(child&&consume&&child.evaluate(changes,states,true)===true&&child.touched(changes))this.cursor++;
      result=this.cursor===this.children.length;
    }else{
      const values=this.children.map(child=>child.evaluate(changes,states,consume));
      if(c.op==='not')result=values[0]==='unknown'?'unknown':!values[0];
      else if(c.op==='all')result=values.includes(false)?false:values.includes('unknown')?'unknown':true;
      else result=values.includes(true)?true:values.includes('unknown')?'unknown':false;
    }
    this.truth=result;return result;
  }
  snapshot(states:ReadonlyMap<string,boolean>):{op:string;moduleId?:string;met?:boolean;truth?:Truth;cursor?:number;children?:ReturnType<ConditionProgress['snapshot']>[]}{
    const detail=this.graph?{truth:this.truth,met:this.truth===true}:{};
    if(this.node.op==='leaf')return {op:'leaf',moduleId:this.node.moduleId,met:this.live.has(this.node.moduleId)?states.get(this.node.moduleId)===true:this.latched,...detail};
    return {op:this.node.op,...detail,...this.node.op==='sequence'?{cursor:this.cursor}:{},children:this.children.map(c=>c.snapshot(states))};
  }
  private touched(changes:ReadonlyMap<string,boolean>):boolean{return this.node.op==='leaf'?(this.graph?changes.has(this.node.moduleId):changes.get(this.node.moduleId)===true):this.children.some(c=>c.touched(changes));}
}
