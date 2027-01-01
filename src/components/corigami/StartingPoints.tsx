import {useMemo} from 'react';
import type {DesignKind} from '../../app/baseDesign';
import {inspirationExamples} from '../../app/corigami/inspirationIdeas';
import type {CoTree} from '../../app/corigami/protocol';
import {Sketch} from './Inspiration';
import './StartingPoints.css';

interface Props {
  onIdeas:()=>void;
  onUse:(tree:CoTree,name:string)=>void;
  onLegacy?:(kind:DesignKind)=>void;
}
export function StartingPoints({onIdeas,onUse,onLegacy}:Props){
  const ideas=useMemo(()=>inspirationExamples().filter(item=>['三叉','双分叉','小猫','飞鸟','跳蛙','蝴蝶'].includes(item.name)),[]);
  return <section className="co-starts" aria-label="从示例开始">
    <header><h2>从示例开始</h2>
      <button type="button" onClick={onIdeas} title="查看全部示例或按文字描述生成骨架">创意骨架</button>
    </header>
    <div className="co-starters">
      {ideas.map(idea=><button type="button" key={idea.name} title={'新建'+idea.name+'骨架 · '+idea.source}
        onClick={()=>onUse(idea.tree,idea.name)}>
        <Sketch tree={idea.tree} small/>
        <span>{idea.name}<small>{idea.tree.edges.length} 枝</small></span>
      </button>)}
    </div>
    <div className="co-other-starts">
      {onLegacy?<><button onClick={()=>onLegacy('tree')}>树形示例</button>
        <button onClick={()=>onLegacy('box')}>方格示例</button></>:<small>传统树形与方格布局工具可在桌面版中使用。</small>}
      <button onClick={onIdeas}>更多示例与文字生成 →</button>
    </div>
  </section>;
}
