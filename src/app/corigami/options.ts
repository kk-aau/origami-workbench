import type {CoOptions,CoStrategy,CoTree} from './protocol';

type Group='task'|'packing'|'solver'|'shaping';
type Value=CoOptions[string];
export interface OptionField {
  key:string;group:Group;label:string;description:string;
  type:'boolean'|'integer'|'number'|'enum'|'stick';
  default:Value|undefined;defaultLabel?:string;
  choices?:readonly {value:string;label:string;reason?:string}[];
  min?:number;max?:number;step?:number;sliderMax?:number;reason?:string;topLevel?:boolean;
}

// The worker takes only explicit overrides. In particular, the first attempt's
// values are not defaults to write back over later recovery attempts.
function fields(group:Group,topLevel=false){
  const field=(name:string,label:string,description:string,settings:Pick<OptionField,'default'|'type'>&Partial<OptionField>):OptionField=>
    ({group,key:group+'.'+name,label,description,topLevel,...settings});
  return {
    flag:(name:string,label:string,value:boolean,description:string,details?:Pick<OptionField,'defaultLabel'|'reason'>)=>
      field(name,label,description,{type:'boolean',default:value,...details}),
    integer:(name:string,label:string,value:number|undefined,sliderMax:number,description:string,
      details?:Pick<OptionField,'min'|'max'|'reason'|'defaultLabel'>)=>
      field(name,label,description,{type:'integer',default:value,min:1,max:Number.MAX_SAFE_INTEGER,step:1,sliderMax,...details}),
    positive:(name:string,label:string,value:number|undefined,step:number,sliderMax:number,description:string)=>
      field(name,label,description,{type:'number',default:value,min:Number.MIN_VALUE,step,sliderMax}),
    select:(name:string,label:string,value:string,choices:Record<string,string>,description:string)=>
      field(name,label,description,{type:'enum',default:value,choices:Object.entries(choices).map(([value,label])=>({value,label}))}),
    stick:(name:string,label:string,description:string)=>field(name,label,description,{type:'stick',default:undefined}),
  };
}
const task=fields('task'),packing=fields('packing'),solver=fields('solver'),shaping=fields('shaping');
const search=fields('solver',true);
const engines={default:'默认（内置）',builtin:'指定内置'};
const local='local_tiling_config.';
const finalCheck='只影响候选筛选。关闭后，工坊仍会在采用结果前补做检查。';

/** Display order follows the four constructor groups and the six search controls. */
export const optionFields:readonly OptionField[]=[
  task.integer('extra_grid_size','额外网格数',0,20,'在估算的最小边长上增加格数。留空时个别非对称布局会尝试多加一格。',{min:0,defaultLabel:'自动，通常为 0 格'}),
  task.flag('allow_paired_axis_placement','允许沿轴成对放置',false,'允许对称纸瓣成对靠近轴线排布，适用于对称布局。'),
  task.select('grid_mode','起始网格估算','v4',{
    v4:'V4 · 间距与骨架直径',v2:'V2 · 纸瓣和河道面积',v1:'V1 · 枝长平方和',v0_include_width:'V0 · 计入枝宽',
  },'选择估算起始纸格数的方法。最终格数还取决于额外网格和逐格尝试。'),
  task.select('packer','布局引擎','default',engines,'本地版本使用内置布局引擎，不加载外部插件。'),
  task.flag('use_sweep','逐格尝试',true,'找不到布局时，从起始格数继续尝试更大的网格。关闭后每次只尝试指定格数。'),
  task.positive('timeout_seconds','布局时限（秒）',undefined,1,300,'限制紧凑布局的搜索时间。留空不限时，可以随时手动停止。'),

  packing.flag('enforce_proximity_constraints','强制相邻纸瓣接触',false,'要求遍历顺序中指定相邻的纸瓣之间没有空隙。'),
  packing.select(local+'search_type','局部铺排搜索','backtrack',{
    backtrack:'回溯',brute_force:'穷举',skip:'跳过',
  },'局部有多种铺法时，回溯会排除走不通的分支。穷举较慢，跳过可能漏掉可行解。'),
  packing.flag(local+'disable_wide_central_flaps','限制中央纸瓣加宽',true,'中央纸瓣只允许从对称轴横向扩展。'),
  packing.flag(local+'use_river_tiling','河道铺排',false,'在局部铺排时同时填充河道。',{reason:'当前 COrigami 版本尚未实现河道铺排。'}),
  packing.integer('max_delta_combinations','增量组合上限',1000000,1000000,'单独指定时启用非局部铺排，限制纸瓣尺寸增量组合数。若同时指定了局部铺排参数，则优先局部铺排。',{max:1000000}),
  packing.select('traversal_mode','遍历顺序','river_priority',{
    river_priority:'河道优先',proximity:'邻近优先',size:'按尺寸',
  },'决定从起始骨枝出发后先排列哪些纸瓣和河道。简易模式需要邻近优先。'),
  packing.stick('start_stick_name','起始骨枝','从指定骨枝开始遍历。合并枝按原骨枝匹配，留空由布局引擎选择。'),
  packing.flag('start_with_hugging_river','先排贴边河道',false,'优先放置首条河道包围的纸瓣。简易模式或同时关闭直河道与 L 形河道时需开启。'),
  packing.flag('use_level_shifter','启用层移结构',false,'为宽骨枝预留层移结构所需的纸瓣空间。'),
  packing.flag('use_l_shaped_level_shifter','使用 L 形层移结构',true,'宽度大于一格的单枝采用 L 形层移结构，关闭时使用嵌套分解。'),
  packing.flag('exhaust_solutions','遍历全部布局候选',false,'优先穷举布局，关闭时优先寻找不同类型的布局。仍受本次请求的候选数限制。'),
  packing.flag('easy_mode','简易模式',false,'仅允许纸瓣中心落在纸边并跳过铺排。请先选邻近优先并开启先排贴边河道。'),
  packing.flag('remove_central_crease','为移除中线预留空间',false,'在布局时保留轴线附近的格子，防止轴外纸瓣触及对称轴。移除中线还需设置求解选项。'),
  packing.flag('include_straight_rivers','允许直河道',true,'搜索沿直线延伸的河道。'),
  packing.flag('include_lshape_rivers','允许 L 形河道',true,'搜索带直角转弯的河道。'),
  packing.flag('y_ridge_at_border','纸边使用 Y 形脊线',true,'矩形区域接触纸边时使用 Y 形分叉脊线。'),
  packing.flag('river_backtracking','河道回溯',false,'后续纸瓣无法排入时，返回上一步尝试其他河道。'),
  packing.flag('legacy_iteration_order','沿用旧版遍历顺序',true,'使用上游旧版的候选去重和遍历方式。关闭后按插入顺序遍历。',{defaultLabel:'常规开启，非对称重试关闭'}),
  packing.flag('reject_degenerate_hugging_rivers','排除退化贴边河道',false,'跳过急转 180° 或相邻层绕向纸瓣两侧的河道。'),
  packing.flag('star_hub_rivers','允许星形河道交汇',false,'三条或更多河道汇合时，允许中间隔着纸瓣的河道彼此不相邻。'),
  packing.flag('symmetry_line_obstacles','避开轴上纸瓣',false,'轴外河道搜索时，将对称轴上的纸瓣视为障碍。'),
  packing.flag('prune_partial_border_overhang','排除局部越界纸瓣',false,'提前排除中心位于纸内但部分伸出纸边的放置方案。'),
  packing.flag('stretch_intermediate_pocket_flaps','延展中间区域的纸瓣',false,'为河道之间的纸瓣尝试横向对齐和延伸至纸边的放法。'),
  packing.flag('memoize_pocket_tiling','缓存局部铺排结果',false,'河道回溯时复用中间区域已找到的铺法及失败记录。'),
  packing.flag('reject_provably_unsolvable_packings','提前排除不可平折布局',false,'提前过滤违反平折必要条件的候选。通过此筛选仍需后续求解和验证。'),
  packing.flag('recovery','布局失败时重试',false,'启用布局引擎的恢复流程，为未成功的布局尝试备选路径。'),

  solver.flag('check_local_flat_foldability','检查局部平折',true,finalCheck),
  solver.flag('check_global_flat_foldability','检查全局平折',true,finalCheck),
  solver.flag('use_python_flat_folder','使用 Python 平折器',true,'使用离线 Python 引擎检查全局平折。',{reason:'当前版本仅提供 Python 平折器，无法切换实现。'}),
  solver.flag('tie_break_by_hinge_symmetry','同分时优先对称铰链',true,'多个搜索分支得分相同时，优先选择铰链更对称的分支。'),
  solver.flag('use_partition_order','按分区顺序求解',true,'根据折痕图的分区顺序引导铰链搜索。'),
  solver.flag('disallow_trapping_edge_flaps','避免夹住边缘纸瓣',true,'限制可能夹住边缘纸瓣的对称铰链。未指定时跟随骨架引导状态。',{defaultLabel:'跟随骨架引导'}),
  solver.flag('sort_solutions','对候选解排序',true,'有多个候选时，综合对称性和折痕数量排序，优先采用排在前面的解。'),
  solver.flag('allow_misaligned_symmetric_hinges','允许对称铰链错位',false,'允许对称铰链的分段位置彼此错开。'),
  solver.integer('max_attempts_per_cp','每张折痕图尝试上限',100,500,'与候选图数量相乘，得到允许尝试的候选总数。'),
  solver.flag('allow_constraint_relaxation','允许放宽搜索条件',false,'顶点无解时放宽启发式的展平或对称限制，最终平折检查仍保留。'),
  solver.flag('recovery','启用跨分区恢复',false,'遇到困难时尝试跨分区铰链并提前排除不合适的奇数度顶点。'),
  solver.integer('max_branching_factor','每步分支数上限',undefined,64,'限制每个搜索状态生成的后继数量。留空不限，较小的数值可能漏解。'),
  solver.select('solver','铰链求解器','default',engines,'本地版本使用内置铰链求解器，不加载外部插件。'),
  solver.integer('num_workers','并行工作线程数',1,1,'指定求解插件的并行线程数。',{max:1,reason:'当前离线内置求解器使用单线程，该设置仅适用于并行插件。'}),
  solver.flag('log_progress','记录搜索进度',false,'让上游求解器记录搜索过程，详细日志可能增加开销。'),
  search.integer('max_steps','搜索步数上限',undefined,10000,'限制单次铰链搜索的迭代步数。留空不限步数。'),
  search.positive('max_time_limit','求解时限（秒）',undefined,1,300,'限制单次铰链搜索的时间。留空不限时，可随时手动停止。'),
  search.integer('max_number_of_cps','候选折痕图数量',1,10,'每次最多寻找的折痕图数。工作区从候选中采用一张。'),
  search.flag('remove_central_crease','移除中心折痕',false,'求解时尝试去除中心折痕。可配合布局中的中线预留选项。'),
  search.flag('hinges_from_stick_figure','用骨架引导铰链',true,'按骨枝方向引导铰链。默认先用骨架引导，失败后再自由搜索。',{defaultLabel:'先引导，失败后自由搜索'}),
  search.select('up_down_method','上下方向判定','flaps_down',{flaps_down:'纸瓣向下',azimuth:'按方位角'},'依据纸瓣朝向或骨枝的空间方位角，判断关节处的上下方向。'),

  shaping.flag('apply_simple_fold_shaping','启用自动折叠整形',true,'关闭后无法执行自动姿态步骤。请同时停用该步骤，手动整形仍可使用。'),
  shaping.select('fold_strategy_3d','立体整形策略','DEFAULT',{
    DEFAULT:'默认',ROTATE_BEND:'旋转与弯折',SHALLOW_FOLDS:'浅折',
  },'设置自动姿态优先采用的折法。'),
  shaping.flag('shape_with_unmerged_tree','按原始骨枝整形',true,'紧凑布局将多根骨枝合并为一段时，仍按原骨架逐段整形。'),
  shaping.flag('filter_by_local_flat_foldability','局部平折预筛',true,'自动整形时预筛局部平折。关闭后仍会检查最终局部平折和三维形变。'),
  shaping.positive('clip_slope_thresh','斜率截断阈值',3,0.1,20,'将通过最大斜率检查的陡折限制在此值。设为最大斜率或更高时不做截断。'),
  shaping.positive('max_slope_thresh','最大斜率',10,0.1,30,'截断前先跳过超过此斜率的折法。若全部跳过，可开启「失败后改试其他策略」。'),
  shaping.integer('max_number_of_cps','整形候选数量',1,3,'自动姿态最多比较三种策略。优先选择舍弃骨枝较少、截断较少的结果，平局时采用首选。'),
  shaping.positive('cp_tolerance','折痕图容差',0.001,0.0001,0.01,'自动与手动整形使用的几何容差，过大会影响相邻折线的识别。'),
  shaping.flag('enable_strategy_fallback','失败后改试其他策略',false,'首选自动整形策略失败后，尝试其余策略。'),
  shaping.positive('timeout_seconds','整形时限（秒）',undefined,1,300,'限制整组步骤的回放时间，在步骤和候选之间检查。留空不限时。'),
];

export function optionDefault(field:OptionField,options:CoOptions={},_tree?:CoTree):Value|undefined{
  if(field.key==='solver.disallow_trapping_edge_flaps')return options['solver.hinges_from_stick_figure']??true;
  return field.default;
}

export function optionReason(field:OptionField,options:CoOptions={},strategy:CoStrategy='auto'):string|undefined{
  if(field.reason)return field.reason;
  if(strategy==='stack'&&(field.group==='task'||field.group==='packing'))return '条带堆叠不使用此项。设置将保留，改用紧凑布局时生效。';
  if(options['packing.easy_mode']&&(field.key==='packing.max_delta_combinations'||field.key.startsWith('packing.'+local)))
    return '简易模式跳过铺排，关闭简易模式后生效。';
  if(field.key==='packing.max_delta_combinations'&&Object.keys(options).some(key=>key.startsWith('packing.'+local)))
    return '当前优先使用局部铺排。将局部铺排选项恢复默认后，可单独指定增量组合上限。';
  if(field.key==='packing.use_l_shaped_level_shifter'&&!options['packing.use_level_shifter'])return '请先启用层移结构。';
  if(field.group==='shaping'&&options['shaping.apply_simple_fold_shaping']===false&&
    !['shaping.apply_simple_fold_shaping','shaping.cp_tolerance','shaping.timeout_seconds'].includes(field.key))return '仅在启用自动折叠整形时生效。';
}

const byKey=new Map(optionFields.map(field=>[field.key,field]));
function validValue(field:OptionField,value:unknown){
  if(field.reason)return value===field.default;
  switch(field.type){
    case 'boolean':return typeof value==='boolean';
    case 'enum':return field.choices?.some(choice=>!choice.reason&&choice.value===value);
    case 'stick':{
      const match=typeof value==='string'&&/^s(0|[1-9][0-9]{0,15})_(0|[1-9][0-9]{0,15})$/.exec(value);
      return match&&Number.isSafeInteger(+match[2])&&+match[1]<+match[2];
    }
    case 'integer':
    case 'number':return typeof value==='number'&&Number.isFinite(value)&&
      (field.type==='number'||Number.isSafeInteger(value))&&
      (field.min===undefined||value>=field.min)&&(field.max===undefined||value<=field.max);
  }
}

function requirement(field:OptionField){
  if(field.reason)return field.reason;
  switch(field.type){
    case 'boolean':return '请使用布尔值。';
    case 'enum':return '请从列表中选择已有选项。';
    case 'stick':return '请选择有效的骨枝。';
    case 'number':return '请输入大于 0 的有限数值。';
    case 'integer':return field.max===Number.MAX_SAFE_INTEGER
      ?'请输入不小于 '+field.min+' 的安全整数。'
      :'请输入 '+field.min+' 至 '+field.max+' 之间的整数。';
  }
}

/** Validate untrusted document data without invoking getters or coercing values. */
export function validateOptions(value:unknown):asserts value is CoOptions{
  if(!value||typeof value!=='object'||Array.isArray(value)||
    ![Object.prototype,null].includes(Object.getPrototypeOf(value)))throw new Error('高级选项必须是键值对象。');
  for(const key of Reflect.ownKeys(value)){
    const field=typeof key==='string'?byKey.get(key):undefined;
    if(!field)throw new Error('无法识别的高级选项 '+String(key)+'。');
    const entry=Object.getOwnPropertyDescriptor(value,key);
    if(!entry?.enumerable||!('value' in entry)||!validValue(field,entry.value))
      throw new Error('「'+field.label+'」的值无效。'+requirement(field));
  }
  const o=value as CoOptions;
  if(o['packing.easy_mode']&&(!o['packing.start_with_hugging_river']||o['packing.traversal_mode']!=='proximity'))
    throw new Error('简易模式需要选择「邻近优先」并开启「先排贴边河道」。');
  if(o['packing.include_straight_rivers']===false&&o['packing.include_lshape_rivers']===false&&!o['packing.start_with_hugging_river'])
    throw new Error('关闭直河道和 L 形河道前，请先开启「先排贴边河道」。');
}
