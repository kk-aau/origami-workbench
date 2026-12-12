import type {Fields,TargetRef} from './contracts';

const module=(id:string,type:string,targets:TargetRef[],config:Fields={})=>({id,type:'core.'+type,version:1,targetIds:targets.map(r=>r.id),config});
const leaf=(moduleId:string)=>({op:'leaf',moduleId});
export function exampleTutorial(targets:TargetRef[]){
  if(!targets.length)throw Error('请先绑定本视口的教学目标，或载入已有教程 JSON');
  const first=targets.find(r=>r.kind==='cp-region')??targets[0],second=targets.find(t=>t.id!==first.id&&t.kind===first.kind)??first;
  const scope={workspaceId:first.workspaceId,viewportId:first.viewportId,documentRef:first.documentRef};
  const clickStep=(id:string,ref:TargetRef,name:string)=>({...scope,id,name,modules:[
    module('emphasis','highlight',[ref],{fill:true,mask:'dim',animation:'breathe'}),
    module('hint','text',[ref],{body:ref.kind==='ui'?'激活高亮的画布聚焦控件。':'点击高亮目标。'}),
    module('cursor','mouseGuide',[ref]),module('click','clickCheck',[ref]),module('result','feedback',[]),
    ...id==='E1'?[module('toolbarMask','mask',[ref])]:[],
    ...id==='E2'?[module('pointMark','marker',[ref],{symbol:'circle'})]:[]],completion:{mode:'condition',condition:leaf('click')}});
  const choose=targets.filter(r=>['material-face','point','edge'].includes(r.kind)&&r.locator.grain!=='source').slice(0,2);
  return {schemaVersion:2,id:'local-observation',title:'观察与操作',targets,steps:first.workspaceId==='edit'?
    [clickStep(first.kind==='ui'?'E1':'E2',first,first.kind==='ui'?'操作画布聚焦控件':'点击折痕或顶点')]:[
    {...scope,id:'D1',name:'观察目标',modules:[module('look','highlight',[first]),module('observe','text',[first],{body:'观察目标的轮廓，然后继续。'})]},
    clickStep('D2',second,'点击目标'),
    ...choose.length?[{...scope,id:'D3',name:'依次选择工作区对象',modules:[module('business','highlight',choose),module('start','marker',[choose[0]],{symbol:'label',label:'1'}),module('selectionHint','text',[choose[0]],{body:'按标记顺序选择对象。'}),...choose.slice(1).map(r=>module('end','marker',[r],{symbol:'label',label:'2'})),...choose.map((r,i)=>module('select'+i,'selectionCheck',[r]))],
      completion:{mode:'condition',condition:choose.length===1?leaf('select0'):{op:'sequence',children:choose.map((_,i)=>leaf('select'+i))}}}]:[],
    {...scope,id:'D4',name:'实体确认',modules:[module('fold','foldGuide',[second]),module('paper','text',[],{body:'按箭头在手中的纸上操作，完成后自行确认。'}),module('self','confirm',[])]}
  ]};
}
