import {readStickFigure,writeStickFigure} from './inspiration';
import type {CoTree} from './protocol';

export interface CoIdea {
  name:string;tree:CoTree;source:'工坊示例'|'上游示例'|'本机规则'|'本机 AI';
  reference?:string;detail?:string;
}
type Branch=[from:number,end:string,length:number,azimuth:number,elevation:number];
interface Pattern {name:string;match:RegExp;base:string;branches:Branch[];reference?:string;inclined?:boolean}

// Adapted from Google DeepMind COrigami, Copyright 2026 Google LLC.
// https://github.com/google-deepmind/origami-design/blob/6d59e2a1bed6c292202bfd3e5a32b404f6d77d9d/src/bp_pipeline/stick_figures/examples/example_trees.py
// Apache-2.0 (https://www.apache.org/licenses/LICENSE-2.0), data CC BY 4.0
// (https://creativecommons.org/licenses/by/4.0/). Only the five named examples
// below use upstream dimensions and directions. Joint labels are translated.
const patterns:Pattern[]=[
  {name:'双分叉',match:/内枝|双分叉|两端分叉|双叉/,base:'左分叉',inclined:true,branches:[
    [0,'右分叉',3,90,0],[0,'左上',3,-90,45],[0,'左下',3,-90,-45],
    [1,'右上',3,90,45],[1,'右下',3,90,-45],
  ]},
  {name:'猫头鹰',reference:'HORNED_OWL',match:/猫头鹰|角鸮|owl/i,base:'腹部',branches:[
    [0,'胸部',4,0,0],[1,'头部',2,0,0],[1,'右翼',4,-45,0],[1,'左翼',4,45,0],
    [0,'右脚',2,-30,0],[0,'左脚',2,30,0],[2,'右耳羽',1,-30,0],[2,'左耳羽',1,30,0],
  ]},
  {name:'小猫',reference:'CAT_SIMPLE',match:/猫(?!熊)|cat\b/i,base:'臀部',branches:[
    [0,'肩部',4,0,0],[1,'鼻尖',1,0,45],[1,'左前腿',3,90,-70],[1,'右前腿',3,-90,-70],
    [0,'左后腿',3,90,-70],[0,'右后腿',3,-90,-70],[0,'尾尖',3,180,30],
  ]},
  {name:'神仙鱼',reference:'QUEEN_ANGELFISH',match:/神仙鱼|鱼|fish/i,base:'尾根',branches:[
    [0,'头部',4,0,0],[1,'嘴',1,0,0],[0,'尾鳍',3,180,0],[1,'背鳍',4,150,8],
    [0,'臀鳍',4,-150,-8],[1,'腹鳍',3,-90,-8],[1,'胸鳍',2,45,45],
  ]},
  {name:'跳蛙',reference:'FROG_LEAPING',match:/蛙|frog/i,base:'肩部',branches:[
    [0,'臀部',4,0,-90],[0,'头部',2,0,90],[2,'左眼',1,135,30],[2,'右眼',1,-135,30],
    [0,'左前腿',4,135,-20],[0,'右前腿',4,-135,-20],[1,'左后腿',8,135,-60],[1,'右后腿',8,-135,-60],
  ]},
  {name:'蜘蛛',reference:'SPIDER_SIMPLE',match:/蜘蛛|spider/i,base:'腹前',branches:[
    [0,'腹后',2,180,0],...[-120,-90,-60,-30,120,90,60,30].map((a,i):Branch=>
      [0,(i<4?'左腿':'右腿')+(i%4+1),3,a,-30]),
  ]},
  {name:'飞鸟',match:/飞鸟|鸟|鹤|燕子|鹰|bird|crane/i,base:'胸部',branches:[
    [0,'头部',3,0,70],[0,'左翼',4,-90,15],[0,'右翼',4,90,15],[0,'尾尖',2,180,-70],
  ]},
  {name:'小狗',match:/狗|犬|dog/i,base:'臀部',branches:[
    [0,'肩部',4,70,0],[1,'头部',2,70,35],[1,'左前腿',3,40,-60],[1,'右前腿',3,-40,-65],
    [0,'左后腿',3,140,-70],[0,'右后腿',3,-120,-60],[0,'尾尖',2,-105,40],
  ]},
  {name:'兔子',match:/兔|rabbit|bunny/i,base:'背部',branches:[
    [0,'头部',3,0,70],[1,'左耳',3,-90,68],[1,'右耳',3,90,68],[0,'左后腿',2,-90,-35],
    [0,'右后腿',2,90,-35],[0,'尾尖',1,180,-60],
  ]},
  {name:'蝴蝶',match:/蝴蝶|蝶|butterfly/i,base:'腹部',branches:[
    [0,'胸部',2,0,90],[1,'左前翼',4,-80,26],[1,'右前翼',4,80,26],
    [0,'左后翼',3,-105,-23],[0,'右后翼',3,105,-23],[1,'左触角',2,-90,65],[1,'右触角',2,90,65],
  ]},
];

function build(pattern:Omit<Pattern,'match'>):CoIdea{
  const joints=[pattern.base,...pattern.branches.map(b=>b[1])];
  const children=pattern.branches.map(([from,end,length,azimuth_angle,elevation_angle],i)=>
    ({name:'b'+i,start:joints[from],end,length,azimuth_angle,elevation_angle}));
  const tree=readStickFigure({root:'b0',children});
  // Keep both forks perpendicular and give the depth view a visible profile.
  if(pattern.inclined){
    const pitch=25*Math.PI/180;
    for(const p of tree.nodes){
      const {y,z}=p;
      p.y=y*Math.cos(pitch)+z*Math.sin(pitch);
      p.z=z*Math.cos(pitch)-y*Math.sin(pitch);
    }
  }
  return {name:pattern.name,tree,
    reference:pattern.reference,source:pattern.reference?'上游示例':'工坊示例'};
}

function radial(count:number,length:number):CoIdea{
  if(!Number.isInteger(count)||count<3||count>32)throw new Error('放射形草图支持 3 到 32 条分支。');
  const branches=Array.from({length:count},(_,i):Branch=>{
    const a=2*Math.PI*i/count;
    return [0,'枝尖 '+(i+1),length,Math.sin(a)<0?-90:90,90-360*Math.min(i,count-i)/count];
  });
  return build({name:count===3?'三叉':count===4?'四叉':count+' 叉',base:'中心',branches});
}

export function inspirationExamples():CoIdea[]{
  return [radial(3,2),radial(4,2),...patterns.map(build)];
}

function numeral(s:string){
  if(/^[+-]?[\d.]+$/.test(s))return Number(s);
  const digit=(c:string)=>'零一二三四五六七八九'.indexOf(c.replace('两','二'));
  if(s.length===1&&s!=='十')return digit(s);
  const match=s.match(/^([一二三四五六七八九]?)十([一二三四五六七八九]?)$/);
  if(!match)throw new Error('请用阿拉伯数字填写格数。');
  return (match[1]?digit(match[1]):1)*10+(match[2]?digit(match[2]):0);
}

const numeric='([+-]?[0-9.]+|[零一二两三四五六七八九十]+)';
const countPattern=new RegExp(numeric+'(?:个|条|根|支)?(?:分支|枝条|分叉|叉|枝|支|瓣)');
const partPatterns:Record<string,RegExp>={
  '尾巴|尾部|尾':/^尾/,'翅膀|双翼|翼|翅':/翼/,'前腿':/前腿/,'后腿':/后腿/,'腿|脚':/腿|脚/,
  '耳朵|双耳|耳':/耳/,'内枝':/分叉/,'头部|头':/鼻尖|头部/,'身体|躯干':/肩部|胸部|臀部|腹后/,
};
const sizePattern=new RegExp('('+Object.keys(partPatterns).join('|')+')?(?:各|每条|每枝|都)?(?:长度|长|为|=|:)*(?:为|是)?'+numeric+'格','g');

export function interpretIdea(input:string):CoIdea{
  const text=input.normalize('NFKC').replace(/\s+/g,'');
  const pattern=patterns.find(p=>p.match.test(text));
  const count=text.match(countPattern);
  if(!pattern&&!count)throw new Error('没有匹配的骨架。试试「四叉，每枝长 3 格」或「小猫，尾巴长 5 格」。');
  if(pattern&&count)throw new Error('请单独指定动物或分支数。动物的分支可在工作台增删。');
  const idea=pattern?build(pattern):radial(numeral(count![1]),2);
  const notes:string[]=[];
  for(const [,part,amount] of text.matchAll(sizePattern)){
    const n=numeral(amount);
    if(!Number.isSafeInteger(n)||n<1)throw new Error('骨长应为正整数格。');
    const filter=part&&Object.entries(partPatterns).find(([keys])=>keys.split('|').includes(part))?.[1];
    const edges=idea.tree.edges.filter(e=>!filter||filter.test(idea.tree.nodes[e.n2].name));
    if(!edges.length)throw new Error(idea.name+' 没有可匹配的「'+part+'」。');
    for(const edge of edges)edge.length=n;
    notes.push((part||'全部骨枝')+' '+n+' 格');
  }
  if(!notes.length&&/(长[度为是:]*[+\d.零一二两三四五六七八九十-])/.test(text))
    throw new Error('请在长度后写上「格」，如「每枝长 3 格」。');
  if(!notes.length&&pattern)return idea;
  // Rebuild at the requested grid lengths, keeping every downstream direction.
  const tree=readStickFigure(writeStickFigure(idea.tree,idea.name));
  return {...idea,tree,source:'本机规则',detail:notes.join(' · ')||'各枝 2 格'};
}
