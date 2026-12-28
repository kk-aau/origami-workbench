import {evaluateScalar} from '../../app/pattern/expressions';
import {useLayoutEffect,useRef,useState} from 'react';
import {defaultTileTwists,type TessPaperSpec} from '../../app/tessellationParameters';
import type {ArraySpec,EditorProps,FoldSpec,Mesh,TileSettings,Vertex} from '../../app/pattern/model';
import {changeMethod,independent,methodLabels as methods} from '../../app/pattern/methods';
import {editSpiral,halfPitch} from '../../app/pattern/fieldEditing';
import type {DesignControlsProps} from '../../app/pattern/fieldTypes';
import {FieldDefaults,FieldSelection} from './PatternFieldControls';
import {Choice,Field,FieldsContext,Section,Switch,fmt} from './PatternFields';
import {Relations,Variables,pointName} from './PatternRelations';
import '../CanvasSettingsPanel.css';
import './PatternInspector.css';

type Props=EditorProps&{
  design?:DesignControlsProps;
  onPreview?:(doc:EditorProps['doc']|undefined)=>void;
  spiralInfo?:{ratio:number;turn:number;residual:number};dof?:number;residual?:number;
};

function slider(props:Props,min:number,max:number,step:number,next:(value:number)=>Props['doc'],skipZero=false){
  return {min,max,step,skipZero,preview:(v?:number)=>props.onPreview?.(v===undefined?undefined:next(v))};
}

function Arrangement(props:Props){
  const {doc,commit,spiralInfo,values}=props;
  const {array:a,spiral:s}=doc;
  function edit(patch:Partial<ArraySpec>){commit({...doc,array:{...a,...patch}});}
  if(doc.source==='spiral'){
    const woven=doc.fold.method==='weave';
    const follows=woven&&halfPitch(s,values);
    function spiral(patch:Partial<typeof s>){commit(editSpiral(doc,values,patch));}
    function range(key:'arms'|'shift'|'layers'|'turn',min:number,max:number,step=1){
      return slider(props,min,max,step,v=>editSpiral(doc,values,{[key]:v}));
    }
    let turnMax=0;
    try{
      const limit=360/(evaluateScalar(s.arms,values)*(evaluateScalar(s.shift,values)+1));
      if(Number.isFinite(limit)&&limit<=120)turnMax=(Math.ceil(limit*100)-1)/100;
    }catch{/* The corresponding formula field reports the error. */}
    const layersMax=Math.max(24,typeof s.layers==='number'?s.layers:0);
    return <Section label="螺旋递推" icon="advanced">
      {woven&&(follows?<small>{typeof s.turn==='string'?'步进角由公式控制。':'修改臂数时，步进角随之调整为半个臂距。'}</small>:
        <div className="pi-field-fix">
          <small>编织需要零错层和半臂步进角，关闭共线反求与三角细分。</small>
          {typeof s.turn==='number'&&typeof s.shift==='number'&&typeof s.arms==='number'&&s.arms>=5?
            <button type="button" onClick={()=>spiral({turn:180/Number(s.arms),shift:0,align:false,subdivide:false})}>匹配风筝网</button>:
            <small>请核对臂数和已绑定的公式。</small>}
        </div>)}
      <Field label="臂数 m" hint={woven?'风筝编织使用 5 至 24 臂':'3 至 24 的整数'} slider={range('arms',woven?5:3,24)} value={s.arms} onValue={arms=>spiral({arms})}/>
      <Field label="错层 n" hint="非负整数，跨层数为 n + 1" slider={range('shift',0,21)} value={s.shift} onValue={shift=>spiral({shift})}/>
      <Field label="递推层数" hint={woven?'风筝编织至少 3 层，可输入更大的层数':'正整数，输入更大层数可扩展滑条范围'} slider={range('layers',woven?3:1,layersMax)} value={s.layers} onValue={layers=>spiral({layers})}/>
      <Switch label="三点共线反求" value={s.align} onValue={align=>spiral({align})}/>
      {s.align?<div className="pi-row"><span>步进角 θ</span><output>{spiralInfo?fmt(spiralInfo.turn)+'°':'待求解'}</output></div>
        :<Field label="步进角 θ (°)" hint="大于 0° 且小于 360° / [m × (n + 1)]" slider={turnMax>.01?range('turn',.01,turnMax,.01):undefined} value={s.turn} onValue={turn=>spiral({turn})}/>}
      <div className="pi-row"><span>逐层缩放 S</span><output>{spiralInfo?fmt(spiralInfo.ratio):'待求解'}</output></div>
      {spiralInfo&&<small>几何复核残差 {spiralInfo.residual.toExponential(2)}</small>}
      <Switch label="三角细分" value={s.subdivide} onValue={subdivide=>spiral({subdivide})}/>
      <small>递推到指定层数后，以过渡面和中心多边形补心。</small>
    </Section>;
  }
  const grid=a.kind==='grid';
  return <Section label="排列" icon="grid">
    <Choice label="阵列方式" options={{single:'单元',grid:'周期格阵',radial:'旋转阵列',spiral:'相似递推'}} value={a.kind} onValue={kind=>edit({kind})}/>
    {grid&&<>
      <Field label="列数" value={a.columns} onValue={columns=>edit({columns})}/>
      <Field label="行数" value={a.rows} onValue={rows=>edit({rows})}/>
      {(['u','v'] as const).map(dir=><div key={dir} className="pi-pair">
        {(['x','y'] as const).map(axis=>{
          const key=`${dir}${axis}` as const;
          return <Field key={key} label={key.toUpperCase().split('').join(' · ')} value={a[key]} onValue={v=>edit({[key]:v})}/>;
        })}
      </div>)}
    </>}
    {(a.kind==='radial'||a.kind==='spiral')&&<>
      <Field label="中心 X" value={a.cx} onValue={cx=>edit({cx})}/>
      <Field label="中心 Y" value={a.cy} onValue={cy=>edit({cy})}/>
      <Field label="重复次数" value={a.count} onValue={count=>edit({count})}/>
      <Field label="步进角 (°)" value={a.turn} onValue={turn=>edit({turn})}/>
      {a.kind==='spiral'&&<Field label="步进缩放" hint="大于 0" value={a.scale} onValue={scale=>edit({scale})}/>}
    </>}
    {a.kind!=='single'&&<Switch label={grid?'隔列镜像':'交替镜像'} value={a.mirror} onValue={mirror=>edit({mirror})}/>}
  </Section>;
}

function Generation(props:Props){
  const {doc,commit}=props;
  const {fold:f,array:a}=doc,m=f.method;
  function edit(patch:Partial<FoldSpec>){commit({...doc,fold:{...f,...patch}});}
  function range(key:'angle'|'scale'|'width',min:number,max:number,step=.01){
    return slider(props,min,max,step,v=>({...doc,fold:{...f,[key]:v}}),key==='angle');
  }
  return <Section label="折法" icon="generation">
    <label className="pi-field"><span>生成方法</span>
      <select aria-label="生成方法" value={m} onChange={e=>commit(changeMethod(doc,e.target.value as FoldSpec['method']))}>
        <optgroup label="母网折法">
          {(['local','weave','uniform','tile','dual','flagstone','tiling'] as const).map(k=><option key={k} value={k}>{methods[k]}</option>)}
        </optgroup>
        <optgroup label="独立构造">
          {(['woven','pleat'] as const).map(k=><option key={k} value={k}>{methods[k]}</option>)}
        </optgroup>
      </select>
    </label>
    {(m==='local'||m==='weave')&&<FieldDefaults {...props}/>}
    {independent(m)&&<>
      <small>独立生成，不读取母网。行列数仅用于当前折法。</small>
      <Field label="列数" hint={m==='woven'?'2 至 6 的整数':'2 至 13 的整数'} value={a.columns} onValue={columns=>commit({...doc,array:{...a,columns}})}/>
      <Field label="行数" hint={m==='woven'?'2 至 6 的整数':'2 至 13 的整数'} value={a.rows} onValue={rows=>commit({...doc,array:{...a,rows}})}/>
    </>}
    {(m==='uniform'||m==='dual')&&<>
      <Field label="扭转角 (°)" hint="绝对值 0.1° 至 80°" slider={range('angle',-80,80,.1)} value={f.angle} onValue={angle=>edit({angle})}/>
      <Field label="扭转缩放" hint={m==='dual'?'0.2 至 0.85':'0.1 至 0.85'} slider={range('scale',m==='dual'?.2:.1,.85)} value={f.scale} onValue={scale=>edit({scale})}/>
    </>}
    {m==='pleat'&&<Field label="左边界角 (°)" value={f.angle} onValue={angle=>edit({angle})}/>}
    {(m==='tile'||m==='flagstone'||m==='woven'||m==='pleat')&&<Field
      label={{tile:'全局褶宽比',flagstone:'铺石褶宽',woven:'编织带宽',pleat:'最短边长'}[m]}
      hint={m==='tile'?'0.05 至 0.8':m==='pleat'?'0.00001 至 1000':'0.1 至 0.45'} slider={m==='pleat'?undefined:m==='tile'?range('width',.05,.8):range('width',.1,.45)} value={f.width} onValue={width=>edit({width})}/>}
    {m==='tile'&&<small>最多 36 面。选中面可设置局部褶带与山谷。</small>}
    {m==='tile'&&f.seamOrder&&<div className="pi-row">
      <span>{f.seamOrder==='rows'?'按行':'按列'}分配自动接缝</span>
      <button type="button" className="pi-link" onClick={()=>{const fold={...f};delete fold.seamOrder;commit({...doc,fold});}}>恢复原顺序</button>
    </div>}
    {m==='tiling'&&<small>仅输出母网辅助线，无山谷折痕。</small>}
  </Section>;
}

function Paper(props:Props){
  const {doc,commit}=props;
  const {method,paper}=doc.fold;
  const fit=paper?paper.fit??'extend':'original';
  const originalOnly=method==='pleat'||method==='local'||method==='weave';
  const canExtend=doc.source==='sketch'&&doc.array.kind==='grid'&&['uniform','tile','tiling'].includes(method);
  function edit(next?:TessPaperSpec){
    const fold={...doc.fold};
    if(next)fold.paper=next;
    else delete fold.paper;
    commit({...doc,fold});
  }
  function range(key:'sides'|'margin'|'aspect',min:number,max:number,step=.01){
    return slider(props,min,max,step,v=>({...doc,fold:{...doc.fold,paper:{...paper!,[key]:v}}}));
  }
  return <Section label="纸张" icon="paper">
    <Choice label="纸张适配" value={fit} options={{original:'原边界',inscribed:'内切',extend:'外延'}}
      disabled={originalOnly?['inscribed','extend']:canExtend?[]:['extend']}
      onValue={mode=>edit(mode==='original'?undefined:{...paper??{shape:'square',margin:.1},fit:mode})}/>
    {originalOnly?<>
      <small role={paper?'alert':undefined}>{methods[method]}仅支持原边界。</small>
      {paper&&<button type="button" onClick={()=>edit()}>切回原边界</button>}
    </>:
      fit==='extend'&&!canExtend?<small role="alert">外延需要周期格阵和统一扭转、逐块扭转或母网排布。</small>:
      fit==='inscribed'?<small>内切将裁去外围图样。</small>:
      !canExtend&&<small>外延适用于周期格阵的扭转或母网排布。</small>}
    {paper&&!originalOnly&&<>
      <Choice label="纸形" value={paper.shape} options={{square:'正方形',rectangle:'长方形',regular:'正多边形'}}
        onValue={shape=>edit({shape,margin:paper.margin,fit:paper.fit??'extend'})}/>
      {paper.shape==='rectangle'&&<Field label="宽高比" numeric slider={range('aspect',.2,5)} value={paper.aspect??1} hint="0.2 至 5" onValue={v=>edit({...paper,aspect:Number(v)})}/>}
      {paper.shape==='regular'&&<Field label="边数" numeric slider={range('sides',3,12,1)} value={paper.sides??6} hint="3 至 12 的整数" onValue={v=>edit({...paper,sides:Number(v)})}/>}
      <Field label="边距" numeric slider={range('margin',.02,fit==='inscribed'?.45:1)} value={paper.margin} hint={fit==='inscribed'?'0.02 至 0.45':'0.02 至 1'} onValue={v=>edit({...paper,margin:Number(v)})}/>
    </>}
  </Section>;
}

function SketchSelection({doc,commit,selection,coords,select,mesh}:Props){
  const ids=new Set(selection),points=doc.points.filter(p=>ids.has(p.id));
  if(points.length&&points.length===ids.size){
    const one=points.length===1,p=points[0],xy=coords[p.id];
    function update(patch:Partial<Vertex>){
      commit({...doc,points:doc.points.map(p=>{
        if(!ids.has(p.id))return p;
        const pos=coords[p.id];
        if(!patch.locked||!pos)return {...p,...patch};
        // Pin the solved position visible on the canvas. Formula axes retain their drivers.
        return {...p,locked:true,x:typeof p.x==='number'?pos[0]:p.x,y:typeof p.y==='number'?pos[1]:p.y};
      })});
    }
    return <Section label={one?'点 '+pointName(doc,p.id):points.length+' 个点'} icon="selection">
      {one?<><Field label="X 坐标" value={p.x} disabled={p.locked} onValue={x=>update({x})}/>
        <Field label="Y 坐标" value={p.y} disabled={p.locked} onValue={y=>update({y})}/>
        {xy&&((typeof p.x==='number'&&p.x!==xy[0])||(typeof p.y==='number'&&p.y!==xy[1]))&&
          <small>求解位置 ({fmt(xy[0])}, {fmt(xy[1])})，应用求解后写入坐标。</small>}
        <Switch label="锁定坐标" value={!!p.locked} onValue={locked=>update({locked})}/>
        {(typeof p.x==='string'||typeof p.y==='string')&&<small>锁定会阻止手动移动，公式坐标仍随变量更新。</small>}
      </>:<>
        <small>{selection.map(id=>pointName(doc,id)).join(' → ')} · 已锁定 {points.filter(point=>point.locked).length} 个点</small>
        <div className="pi-pair">
          <button type="button" disabled={points.every(p=>p.locked)} aria-label="锁定所选点" onClick={()=>update({locked:true})}>全部锁定</button>
          <button type="button" disabled={points.every(p=>!p.locked)} aria-label="解锁所选点" onClick={()=>update({locked:false})}>全部解锁</button>
        </div>
      </>}
    </Section>;
  }
  if(ids.size!==1){
    const faces=selection.filter(id=>doc.faces.some(f=>f.id===id)||mesh?.faceIds.includes(id));
    return <Section label={'已选 '+ids.size+' 项'} icon="selection">
      {!!points.length&&<button type="button" aria-label="仅选择选区中的点" onClick={()=>select(selection.filter(id=>points.some(p=>p.id===id)))}>仅选 {points.length} 个点</button>}
      {!!faces.length&&faces.length<ids.size&&<button type="button" aria-label="仅选择选区中的面" onClick={()=>select(faces)}>仅选 {faces.length} 个面</button>}
      {!points.length&&!faces.length&&<small>单选线或圆可查看构造点。</small>}
    </Section>;
  }
  const edge=doc.edges.find(e=>ids.has(e.id)),circle=doc.circles.find(c=>ids.has(c.id));
  if(!edge&&!circle){
    const face=doc.faces.find(f=>ids.has(f.id));
    return face?<Section label="源面" icon="selection">
      <small>修正母网后可编辑面组与实例覆盖。</small>
      <button type="button" aria-label="选择源面顶点" onClick={()=>select(face.points)}>选择 {face.points.length} 个顶点</button>
    </Section>:null;
  }
  const a=edge?.a??circle!.center,b=edge?.b??circle!.through;
  const from=coords[a],to=coords[b];
  const faces=doc.faces.filter(f=>f.points.some((p,i)=>{
    const q=f.points[(i+1)%f.points.length];
    return p===a&&q===b||p===b&&q===a;
  }));
  return <Section label={circle?'参考圆':edge?.kind==='line'?'构造直线':'线段'} icon="drawing">
    {[a,b].map((id,i)=>{
      const label=circle?(i?'圆周点':'圆心'):(i?'终点':'起点'),xy=coords[id];
      return <div className="pi-row" key={id}>{label}
        <button type="button" className="pi-link" aria-label={'选择'+label+' '+pointName(doc,id)} onClick={()=>select([id])}>
          {pointName(doc,id)} {xy&&'('+fmt(xy[0])+', '+fmt(xy[1])+')'}
        </button>
      </div>;
    })}
    {from&&to&&<div className="pi-row">{circle?'半径':'端点距离'}<output>{fmt(Math.hypot(to[0]-from[0],to[1]-from[1]))}</output></div>}
    {edge?.kind==='segment'?<div className="pi-row">源单元接缝<span>{['未成面','外边界','两面共边'][faces.length]??'非流形'}</span></div>:
      <small>{circle?'参考圆用于构造，不参与面划分。':'分割面时延伸至现有面边界。'}</small>}
    <button type="button" aria-label="选择两点添加约束" onClick={()=>select([a,b])}>选择两点添加约束</button>
  </Section>;
}

const spiralTypes:Record<string,string>={
  'spiral-cell':'递推四边形','spiral-inner':'内三角形','spiral-outer':'外三角形','spiral-cap':'补心过渡面','spiral-center':'中心面',
};

function FaceSelection({doc,mesh,commit,indices,selection}:Props&{mesh:Mesh;indices:number[]}){
  const {fold}=doc,{overrides}=fold;
  const sourceSelected=selection.every(id=>mesh.sourceIds.includes(id));
  const [group,setGroup]=useState(sourceSelected);
  const grouped=indices.some(i=>mesh.sourceIds[i]!==mesh.faceIds[i]);
  const bySource=grouped&&group;
  const keys=bySource?mesh.sourceIds:mesh.faceIds;
  const targets=new Map(indices.map(i=>[keys[i],bySource?keys.indexOf(keys[i]):i]));
  const first=indices[0],sourceId=mesh.sourceIds[first];
  const caption=doc.source==='spiral'?spiralTypes[sourceId]:'源面 '+(1+doc.faces.findIndex(f=>f.id===sourceId));
  const has=(key:string)=>Object.hasOwn(overrides,key);
  const defaults=defaultTileTwists(mesh.faces);
  const entries=[...targets].map(([id,i])=>{
    const source=mesh.sourceIds[i];
    const fallback:TileSettings={width:fold.width,offset:0,tilt:defaults[i].tilt!,assignment:'auto'};
    return {id,value:has(id)?overrides[id]:has(source)?overrides[source]:fallback};
  });
  const selected=entries[0].value;
  const mixed=(key:keyof TileSettings)=>entries.some(e=>e.value[key]!==selected[key]);
  const local=entries.filter(e=>has(e.id)).length;
  const scope=bySource?'面组':grouped?'实例':'面';
  const inherited=bySource?0:[...targets.values()].filter(i=>!has(mesh.faceIds[i])&&has(mesh.sourceIds[i])).length;
  const affected=bySource?mesh.sourceIds.filter((id,i)=>targets.has(id)&&!has(mesh.faceIds[i])).length:entries.length;
  function change(patch?:Partial<TileSettings>){
    const next={...overrides};
    for(const {id,value} of entries){
      if(patch)next[id]={...value,...patch};
      else delete next[id];
    }
    commit({...doc,fold:{...fold,overrides:next}});
  }
  return <Section icon="selection" label={indices.length===1?'面 '+(first+1):'已选 '+indices.length+' 个面'}>
    {indices.length===1&&<div className="pi-row" title={mesh.faceIds[first]}>{caption}<span>{mesh.faces[first].length} 条边</span></div>}
    {fold.method==='local'||fold.method==='weave'?<small>进入折法编辑，在母网上选择要调整的对象。</small>:fold.method!=='tile'?<>
      <small>采用全局设置 · {methods[fold.method]}</small>
      <button type="button" aria-label="切换到逐块扭转" onClick={()=>commit(changeMethod(doc,'tile'))}>切换到逐块扭转</button>
    </>:<>
      {grouped&&<div className="wb-segment" role="group" aria-label="覆盖范围">
        <button type="button" aria-label={sourceSelected?'首个实例':'所选实例'} aria-pressed={!bySource} onClick={()=>setGroup(false)}>{sourceSelected?'首个实例':'所选实例'}</button>
        <button type="button" aria-label="同源面组" aria-pressed={bySource} onClick={()=>setGroup(true)}>同源面组</button>
      </div>}
      <small>{entries.length===1?(local?scope+'已覆盖':inherited?'继承面组':'继承全局'):
        scope+'覆盖 '+local+' · 继承面组 '+inherited+' · 继承全局 '+(entries.length-local-inherited)}
        {bySource&&'。影响 '+affected+' 个实例，已有实例覆盖优先。'}</small>
      {(['width','tilt','offset'] as const).map(key=>{
        const label={width:'局部褶宽比',tilt:'倾角 (°)',offset:'偏置'}[key];
        const formula=mixed(key)&&entries.some(e=>typeof e.value[key]==='string');
        return <div key={key}>
          <Field label={label} value={selected[key]} mixed={mixed(key)} disabled={formula}
            hint={{width:'0.05 至 0.8',tilt:'1° 至 179°',offset:'−0.4 至 0.4'}[key]} onValue={v=>change({[key]:v})}/>
          {formula&&<small>含不同公式，请分开选择后解除关联。</small>}
        </div>;
      })}
      <Choice label="中心山谷" value={selected.assignment} mixed={mixed('assignment')} options={{auto:'自动交替',M:'山折',V:'谷折'}} onValue={assignment=>change({assignment})}/>
      <small>修改任一项会保存整组参数。{bySource?'同源面组按首个实例的默认倾角初始化。':'相邻面需匹配，生成时检查接缝。'}</small>
      {local>0&&<button type="button" aria-label={'撤回'+scope+'覆盖'} onClick={()=>change()}>撤回{scope}覆盖</button>}
    </>}
  </Section>;
}

export default function PatternInspector(props:Props){
  const {selection,select,doc,mesh,notice,values,design}=props;
  const special=independent(doc.fold.method),sketch=doc.source==='sketch';
  const key=JSON.stringify(design?.targets??selection),scroll=useRef<HTMLDivElement>(null);
  const field=doc.fold.method==='local'||doc.fold.method==='weave';
  useLayoutEffect(()=>{if(scroll.current)scroll.current.scrollTop=0;},[key,doc.source,doc.fold.method,!!design]);
  const indices=mesh?selection.map(id=>{
    const i=mesh.faceIds.indexOf(id);
    return i>=0?i:mesh.sourceIds.indexOf(id);
  }).filter(i=>i>=0):[];
  const points=!design&&sketch&&selection.length>0&&selection.every(id=>doc.points.some(p=>p.id===id));
  const relations=!design&&sketch&&<Relations {...props}/>;
  return <aside className="pattern-inspector canvas-settings-panel wb-fields wb-switches" aria-label="镶嵌属性">
    <div className="pi-heading">
      <strong>{design?'折法属性':'属性'}</strong>
      {(design?design.targets.length:selection.length)?<button type="button" className="pi-link" aria-label="清空选择"
        onClick={()=>design?design.pick([]):select([])}>清空选择</button>:
        <span>{special?'独立生成':mesh?mesh.vertices.length+' 点 · '+mesh.faces.length+' 面':'整图'}</span>}
    </div>
    <div ref={scroll} className="pi-scroll">
      <FieldsContext.Provider value={{notice,values}}>
        {design?<FieldSelection key={key} {...design}/>:selection.length>0&&(mesh&&indices.length===selection.length?
          <FaceSelection {...props} key={key} mesh={mesh} indices={indices}/>:
          sketch&&<SketchSelection {...props} key={key}/>)}
        {points&&relations}
        {!field&&!special&&<Arrangement {...props}/>}
        <Generation {...props}/>
        {field&&<Arrangement {...props}/>}
        <Paper {...props}/>
        <Variables {...props}/>
        {!points&&relations}
      </FieldsContext.Provider>
    </div>
  </aside>;
}
