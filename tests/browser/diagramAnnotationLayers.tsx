import {flushSync} from 'react-dom';
import {createRoot} from 'react-dom/client';
import DiagramDrawingCanvas from '../../src/components/DiagramDrawingCanvas';
import type {ComponentProps} from 'react';
import {blankDoc} from '../../src/app/state';
import {computeFlatFold} from '../../src/core/flatFold';
import {defaultModelView} from '../../src/app/modelViewState';
import {defaultDiagramCanvas} from '../../src/app/diagramProject';
import {defaultDiagramLineDefaults} from '../../src/app/diagramLineStyles';
import type {DiagramAnnotation,DiagramLineAnnotation,DiagramSymbolAnnotation} from '../../src/app/diagramAnnotations';

/** Render the real canvas, including the SVG user-space masks and material ink. */
export function verifyDiagramAnnotationLayers(){
  const cp=blankDoc('符号图层',100,100);
  cp.segments.push({id:'fold',a:[50,0],b:[50,100],assignment:'V',angle:180});
  const pose={sourceStateId:'source',sourceRevision:0,sourceDoc:cp,result:computeFlatFold(cp),view:defaultModelView()};
  const line:DiagramLineAnnotation={id:'ink',kind:'line',a:[15,65],b:[20,70],style:'valley',color:'#883355',width:.7,foldFaces:[]};
  const arrow:DiagramSymbolAnnotation={id:'arrow',kind:'symbol',symbol:'fold',position:[32,45],size:10,rotation:0,color:'#222222',width:1};
  const windowMark:DiagramSymbolAnnotation={...arrow,id:'opening',symbol:'tearWindow',position:[25,40],cutawayFaces:[0]};
  const props:ComponentProps<typeof DiagramDrawingCanvas>={
    pose,annotations:[],canvas:defaultDiagramCanvas(),tool:'select',lineStyle:'valley',symbol:'fold',color:'#426f59',width:.7,
    lineDefaults:defaultDiagramLineDefaults(),foldLinkEnabled:true,foldLinkPreview:[{id:'test',a:[0,50],b:[50,50],face:0,style:'valley',visibility:'visible'}],
    selection:{group:[],selected:[]},selectedIds:[],active:true,disabled:false,onSelect(){},onMove(){},onViewChange(){},onAnnotationsChange(){},
    onSelectedIds(){},onClearSelection(){},onSymbolPlaced(){},onCancelSymbolPlacement(){},
  };
  const host=document.createElement('div');document.body.append(host);const root=createRoot(host);
  function draw(annotations:DiagramAnnotation[]){
    flushSync(()=>root.render(<DiagramDrawingCanvas {...props} annotations={structuredClone(annotations)}/>));
  }
  function find(selector:string){const node=host.querySelector(selector);if(!node)throw Error('缺少画布图层 '+selector);return node;}
  const defs='[data-diagram-tear-window-masks]';
  try{
    draw([line,windowMark]);
    const mask=find(defs+' mask'),paper=find('[data-diagram-paper-face]'),linked=find('[data-diagram-fold-link-segment] [data-diagram-linked-line-hit]');
    for(const annotation of [arrow,{...arrow,position:[36,52] as [number,number]},{...arrow,symbol:'repeatSmall' as const}]){
      draw([line,windowMark,annotation]);
      if(!mask.isConnected||!paper.isConnected||!linked.isConnected)throw Error('放入普通符号后替换了纸面或折痕');
      find('[data-diagram-annotation="arrow"]');
    }
    draw([line,windowMark]);
    if(!mask.isConnected||!paper.isConnected||!linked.isConnected)throw Error('删除普通符号后替换了纸面或折痕');
    const originalWidth=Number(mask.getAttribute('width'));
    draw([line,windowMark,{...arrow,position:[400,45]}]);
    if(Number(find(defs+' mask').getAttribute('width'))<=originalWidth)throw Error('遮罩外框漏掉纸外符号');
    const path=find(defs+' path').getAttribute('d');
    draw([line,{...windowMark,position:[35,40]}]);
    if(find(defs+' path').getAttribute('d')===path)throw Error('移动切窗没有更新遮罩路径');
    draw([line]);
    if(host.querySelector(defs))throw Error('删除切窗后遮罩仍然存在');
    draw([{...line,color:'#227744',appearanceOverrides:['color']}]);
    find('[data-diagram-annotation="ink"] [stroke="#227744"]');
  }finally{flushSync(()=>root.unmount());host.remove();}
}
