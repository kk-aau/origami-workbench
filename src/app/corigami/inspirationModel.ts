import {readStickFigure} from './inspiration';
import type {CoIdea} from './inspirationIdeas';

interface TextOptions {
  expectedInputs:{type:'text';languages:string[]}[];
  expectedOutputs:{type:'text';languages:string[]}[];
}
interface LocalModel {
  availability(options:TextOptions):Promise<string>;
  create(options:TextOptions&{signal:AbortSignal}):Promise<{
    prompt(text:string,options:{signal:AbortSignal;responseConstraint:object}):Promise<string>;
    destroy():void;
  }>;
}
const schema={
  type:'object',required:['name','root','children'],properties:{
    name:{type:'string'},root:{type:'string'},children:{type:'array',items:{
      type:'object',required:['name','start','end','length','azimuth_angle','elevation_angle'],
      properties:{
        name:{type:'string'},start:{type:'string'},end:{type:'string'},
        length:{type:'integer',minimum:1},azimuth_angle:{type:'number',minimum:-180,maximum:180},
        elevation_angle:{type:'number',minimum:-90,maximum:90},
      },
    }},
  },
};

// Call only from an explicit user action. Never open a session for a model
// whose availability is "downloadable", "downloading" or unknown.
export async function modelIdea(text:string,signal:AbortSignal,
  model:LocalModel|undefined=(window as Window&{LanguageModel?:LocalModel}).LanguageModel):Promise<CoIdea>{
  if(!model?.availability||!model?.create)throw new Error('当前环境未提供本机 AI，可使用本机规则或示例。');
  const chinese=/\p{Script=Han}/u.test(text);
  const options:TextOptions={
    expectedInputs:[{type:'text',languages:chinese?['en','zh']:['en']}],
    expectedOutputs:[{type:'text',languages:['en']}],
  };
  signal.throwIfAborted();
  const state=await model.availability(options);
  signal.throwIfAborted();
  if(state!=='available')throw new Error('没有可直接使用的本机模型，未发起下载。'+(chinese?'可尝试英文描述。':''));
  const session=await model.create({...options,signal});
  try{
    signal.throwIfAborted();
    const raw=await session.prompt(
      'Design a simple 3D origami stick figure as a connected tree with at least 3 leaf joints. '+
      'Return JSON. Children are sticks. Root is the name of the first stick. Each stick has a unique name '+
      'and joint names start and end. Attach each later stick to an existing joint and end at a new joint. '+
      'Lengths in grid units, usually 1 to 5. Azimuth is degrees from +Z (forward) to +X (right), elevation is degrees up. '+
      'Subject: '+JSON.stringify(text),{signal,responseConstraint:schema});
    signal.throwIfAborted();
    let value:unknown;
    try{value=JSON.parse(raw);}catch{throw new Error('本机 AI 未返回有效的 JSON 骨架。');}
    const tree=readStickFigure(value);
    const degree=tree.nodes.map(()=>0);
    for(const {n1,n2} of tree.edges){degree[n1]++;degree[n2]++;}
    if(degree.filter(d=>d===1).length<3)throw new Error('本机 AI 返回的骨架少于三个末端，请调整描述。');
    const name=(value as {name?:unknown}).name;
    return {tree,name:typeof name==='string'&&name.trim()?name.trim():'本机 AI 草图',source:'本机 AI'};
  }finally{session.destroy();}
}
