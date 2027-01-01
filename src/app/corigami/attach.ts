import {readStickFigure} from './inspiration';
import {currentSolution,edgeKey,operationKey,sourceKey,type CoDocument} from './protocol';

/** Pair a standalone imported pose and a separate StickFigure by exact names.
 * A region may hold several sticks, but each named stick must have one owner.
 * The saved pose contains neither the solver state nor an operation history. */
export function attachSkeleton(doc:CoDocument,raw:unknown):CoDocument {
  const pose=currentSolution(doc);
  if(!pose||pose.strategy!=='import')throw Error('请先打开有效的 COrigami 双帧姿态。');
  if(doc.manual)throw Error('当前姿态已有手改，请从原始姿态另建关联副本。');
  if(doc.tree.nodes.length||doc.tree.edges.length||doc.tree.root!==null||doc.tree.nextId!==0)
    throw Error('当前文档已有骨架或骨架编辑记录，不能再次关联。');
  if(doc.operations.length||pose.operationKey!==operationKey([])||pose.shaped||pose.state!==undefined||
      pose.seams!==undefined||pose.moves!==undefined)
    throw Error('当前文档已有布局或整形记录，请从原始姿态另建关联副本。');

  // readStickFigure validates the names and the entire graph and returns edges
  // in children order, independently of the order of the regions in the FOLD.
  const tree=readStickFigure(raw);
  const {children}=raw as {children:{name:string}[]};
  const keys=new Map(children.map(({name},i)=>[name,edgeKey(tree.edges[i])]));
  const seen=new Set<string>();
  const base=structuredClone(pose.base);
  for(const [index,region] of base.regions.entries()){
    if(!region.sticks.length&&region.kind!=='reserved')throw Error('姿态区域 '+index+' 缺少骨枝名。');
    region.sticks=region.sticks.map(name=>{
      const key=keys.get(name);
      if(!key)throw Error('骨架中缺少姿态所用的骨枝「'+name+'」。');
      if(seen.has(name))throw Error('姿态中的骨枝「'+name+'」重复关联，无法确定对应区域。');
      seen.add(name);
      return key;
    });
  }
  for(const name of keys.keys())if(!seen.has(name))throw Error('姿态中缺少骨枝「'+name+'」的对应区域。');

  return {...doc,tree,operations:[],solution:{
    strategy:'import',base,global:null,sourceKey:sourceKey(tree,doc.strategy),operationKey:operationKey([]),
    warnings:['本副本按骨枝名关联了导入姿态，未核实骨架尺寸与姿态是否一致。没有整形步骤，修改骨架后需重新生成。'],
  }};
}
