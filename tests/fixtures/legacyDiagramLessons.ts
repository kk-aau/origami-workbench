// Archived V1 definitions for compatibility tests only.
import {learningBottomFace,learningDrawPoints,learningFixedCPFace,type LearningLesson} from '../../src/app/diagramLearning';
import type {DiagramProject} from '../../src/app/diagramProject';
import {buildDiagramFold} from '../../src/core/geometry';
import {materialFaceInside} from '../../src/core/materialRings';
import type {Point} from '../../src/core/types';
const current=(p:DiagramProject)=>p.steps.find(s=>s.id===p.activeStepId)!;
const lines=(p:DiagramProject)=>current(p).annotations?.filter((a):a is import('../../src/app/diagramAnnotations').DiagramLineAnnotation=>a.kind==='line'&&a.style==='valley')??[];
const matchesDrawPoints=(a:Point,b:Point,points:Point[])=>{
 const near=(p:Point,q:Point)=>Math.hypot(p[0]-q[0],p[1]-q[1])<=6;
 return near(a,points[0])&&near(b,points[1])||near(b,points[0])&&near(a,points[1]);
};
const diagonal=(p:DiagramProject)=>p.states[1].doc.segments.some(s=>s.assignment==='V'&&Math.abs(s.angle??0)===180&&(([s.a,s.b].every(q=>Math.abs(q[0]-q[1])<.01)&&Math.hypot(s.b[0]-s.a[0],s.b[1]-s.a[1])>280)));
export const DIAGRAM_LESSONS:LearningLesson[]=[
 {id:'cp',title:'认识主图与 CP',description:'找到操作前后 CP，理解相邻步骤怎样连接。',tasks:[
  {id:'compare',title:'找到操作后 CP',goal:'对照主图和右侧两张折痕图，点击操作后 CP 的纸面。',hints:['如果看不到卡片，先展开右侧的前后 CP 面板。','点击操作后 CP 的纸面内部，避开边线和顶点。'],target:'cp-after',check:(p,o)=>o.cpSelection?.kind==='face'&&o.cpSelection.stateId===p.steps.find(s=>s.id===p.activeStepId)?.afterId},
  {id:'chain',title:'理解操作后 CP',goal:'本步修改的操作后 CP，会成为哪里使用的 CP？',hints:['看步骤标题中的 CP0 → CP1。','相邻步骤共享一个中间 CP，后一步从它开始。'],target:'cp-after',question:{answers:['下一步的操作前 CP','始终只影响本步图片','折痕编辑区的原工程'],correct:0}},
  {id:'before',title:'辨认操作前 CP',goal:'操作前 CP 已与上一步共享，需要改它时应到哪里？',hints:['共享状态会影响相邻步骤。','使用“到上一步修改”，再更新本步结果。'],target:'cp-before',question:{answers:['直接覆盖当前主图','到上一步修改共享的操作后 CP','删除所有步骤'],correct:1}},
 ]},
 {id:'fold',title:'完成第一次对折',description:'画谷折线，在操作后 CP 固定纸面，再生成下一步。',revision:2,tasks:[
  {id:'line',title:'沿对角线画谷折',goal:'在正方形上从左上角画到右下角，折角保持 180°。',hints:['选择“线段”，使用谷线，在网格角点之间画线。','点击正方形左上角，再点击右下角。完成后按 Esc 结束画线。'],target:'line',check:diagonal},
  {id:'fixed',title:'在操作后 CP 固定纸面',goal:'在右侧找到“操作后 CP”。点右上三角形，再点“固定纸面”。',hints:['右侧折痕图中，对角线把纸分成两个三角形。点击右上三角形内部，避开边线和顶点。','在顶部点击“固定纸面”。窗口较窄时先打开“样式”。“固定朝向”只锁定视角。'],target:'cp-after',check:p=>{const s=p.steps[0],f=s.foldLink?.fixed;if(f?.target?.stateId!==s.afterId||f.target.kind!=='face')return false;const graph=buildDiagramFold(p.states.find(st=>st.id===s.afterId)!.doc).graph,face=learningFixedCPFace(p);return face>=0&&materialFaceInside(graph,face,f.point);}},
  {id:'next',title:'进入下一步',goal:'点击下一步，等待折图计算完成。',hints:['点击主图下方的“下一步”，查看第一次对折后的三角形。','计算期间可以等待或手动停止；有报错时修正后再计算。'],target:'next',check:p=>p.steps.length>1&&p.activeStepId!==p.steps[0].id&&!!current(p).pose&&current(p).pose!.result.layers.status==='solved'},
 ]},
 {id:'symbols',title:'写成可读的步骤',description:'添加折纸符号、标题与动作说明。',tasks:[
  {id:'symbol',title:'放一个折纸符号',goal:'选择一个谷折箭头，放在纸面附近。',hints:['展开左侧的“折纸符号”，在标题行选“折叠动作”。','点击“谷折箭头”，再点击画布放置；可选中后拖动位置。'],target:'symbols',check:p=>current(p).annotations?.some(a=>a.kind==='symbol'&&a.symbol==='fold')??false},
  {id:'title',title:'为步骤命名',goal:'输入一个你自己的步骤标题。',hints:['画布底部有“标题”。','写下动作，如“沿对角线对折”，然后离开输入框。'],target:'title',check:p=>current(p).title.trim().length>0},
  {id:'description',title:'说明怎么折',goal:'添加一句动作说明，帮助读者理解方向或对齐位置。',hints:['在标题旁的“说明”中输入文字。','例如“将左下角折向右上角，对齐边缘”，然后离开输入框。'],target:'description',check:p=>current(p).description.trim().length>=4},
 ]},
 {id:'fixed',title:'固定纸层与翻面',description:'从展开的纸张开始，在 CP 选择固定侧，再折叠和翻面观察。',revision:2,withdrawn:true,tasks:[
  {id:'anchor',title:'从 CP 固定指定纸面',goal:'主图还未折叠。在右侧操作后 CP 点击对角线右上侧纸面，再点击“固定纸面”。',hints:['操作前是展开的正方形，操作后 CP 的对角线是待执行的谷折。','找到操作后 CP，点击指针标出的右上侧纸面，再确认“固定纸面”；不能用主图或纸层列表代替。'],target:'cp-after',check:p=>{const s=p.steps[0],f=s.foldLink?.fixed;if(f?.target?.stateId!==s.afterId||f.target.kind!=='face')return false;const graph=buildDiagramFold(p.states.find(st=>st.id===s.afterId)!.doc).graph,face=learningFixedCPFace(p);return face>=0&&materialFaceInside(graph,face,f.point);}},
  {id:'next',title:'折叠并观察固定侧',goal:'点击下一步，观察右上侧保持不动，左下侧沿对角线折过去。',hints:['固定侧已经选好，现在才执行折叠。','点击右下角“下一步”，等待折图生成；对比折叠前后固定侧的位置。'],target:'next',check:p=>p.steps.length>1&&p.activeStepId!==p.steps[0].id&&current(p).pose?.result.layers.status==='solved'},
  {id:'flip',title:'翻到背面观察',goal:'点击翻面，观察颜色和固定纸面的显示位置。',hints:['使用画布上方的“翻面”。','保持当前固定设置，再切换正反面；不需要重新画 CP。'],target:'flip',check:(_p,o)=>o.side==='back'},
  {id:'material',title:'确认固定的含义',goal:'翻面后，保持固定的对象应该是什么？',hints:['屏幕上的左右位置会随视角改变。','固定设置跟随原材料纸面，而不是屏幕某个角。'],target:'layers',question:{answers:['屏幕左下角的任何纸层','原来选定的那张材料纸面','现在最上面的一层'],correct:1}},
 ]},
 {id:'layers',title:'只在下层画线',description:'区分后续画线范围与已有折线的作用范围。',folded:true,withdrawn:true,tasks:[
  {id:'scope',title:'设置后续画线范围',goal:'先取消折线选择，再把后续画线设为指定的下层纸面。',hints:['当前没有选中折线时，作用纸层设置只影响之后画的线。','在纸层区使用“画布点层”或“逐层选择”，仅勾选任务卡标出的纸面。'],target:'layers',check:(p,o)=>{const f=current(p).foldLink;return o.selectedLineCount===0&&f?.layers==='selected'&&f.selectedFaces.length===1&&f.selectedFaces[0]===learningBottomFace(p);}},
  {id:'scoped-line',title:'给下层画谷折线',goal:'依次点击三角形中指定的两个点，画一条只作用于指定下层的谷折线。',hints:['选择“画折线”，依次跟随 ① 起点、② 终点。','完成后按 Esc。任务会检查两个端点和实际作用纸层，不只检查工具设置。'],target:'line',check:p=>lines(p).some(a=>a.foldFaces?.length===1&&a.foldFaces[0]===learningBottomFace(p)&&matchesDrawPoints(a.a,a.b,learningDrawPoints(p,'layers')))},
  {id:'range',title:'辨认当前编辑状态',goal:'想改变后面画线的作用纸层，第一步应该做什么？',hints:['选中折线时，设置会修改这条折线。','先按 Esc 取消已有线段选择，再设置后续画线范围。'],target:'layers',question:{answers:['一直选中最后画的折线','先取消折线选择，再设置作用纸层','隐藏主图'],correct:1}},
 ]},
];

export function diagramGuideChoices(workspace:string,search:string){
 const query=search.trim().toLowerCase(),visible=!workspace||workspace==='diagram';
 const active=DIAGRAM_LESSONS.filter(l=>!l.withdrawn);
 const first=active.find(l=>l.id==='fold');
 const titles=active.filter(l=>l!==first).map(l=>l.title);
 return {
  first:visible&&first&&[first.title,first.description,'新手入门 折序绘图 第一次对折'].some(t=>t.toLowerCase().includes(query))?first:undefined,
  titles:visible&&['折序绘图 其他课程 旧版教程 自定义教学',...titles].some(t=>t.toLowerCase().includes(query))?titles:[],
 };
}
