import assert from 'node:assert/strict';
import test from 'node:test';
import {adjustFormBend,formBendTarget,formBounds,fitFormPreview,formPreviewRegions,formRotation,formTriangles,initialFormCamera,pickForm,projectForm,shadeForm,zoomForm} from '../../src/app/corigami/formRender';
import type {CoMesh} from '../../src/app/corigami/protocol';
import {faceSelection,markedRegions} from '../../src/app/corigami/paper';

const front={...initialFormCamera,yaw:0,pitch:0};
const crossed:CoMesh={
  xy:[[0,0],[.5,0],[.5,1],[0,1],[.5,0],[1,0],[1,1],[.5,1]],
  xyz:[[-1,1,1],[1,1,-1],[1,-1,-1],[-1,-1,1],[-1,1,-1],[1,1,1],[1,-1,1],[-1,-1,-1]],
  edges:[[1,2]],angles:[0],assignments:['B'],faces:[[0,1,2,3],[4,5,6,7]],
  faceRegions:[0,1],regions:[{kind:'flap',sticks:['s1_2'],rects:[]},{kind:'river',sticks:['s2_3','s2_4'],rects:[]}],grid:2,
};
const tree={nodes:[],edges:[{n1:2,n2:1,length:1,width:1}],root:null,nextId:3};

test('三维试算延长骨枝向上越界或额外网格向下越界时，自动适配保留整张纸的边距',()=>{
  const triangles=formTriangles(crossed),original=formBounds(crossed.xyz.map(formRotation(front)),triangles);
  for(const [width,height,dy] of [[691,546,.32],[617,546,-.26],[310,460,-1.1]]){
    const preview=structuredClone(crossed);
    for(const p of preview.xyz)p[1]+=dy;
    const content=formBounds(preview.xyz.map(formRotation(front)),triangles);
    const old=formBounds(projectForm(preview,triangles,front,width,height,1,original).points,triangles);
    assert(dy>0?old.top<0:old.bottom>height);
    const bounds=fitFormPreview(original,content,front,width,height);
    const frame=projectForm(preview,triangles,front,width,height,1,bounds);
    for(const [x,y] of frame.points){
      assert(x>width*.04&&x<width*.96);
      assert(y>height*.04&&y<height*.96);
    }
    assert.equal(fitFormPreview(bounds,content,front,width,height),bounds);
  }
});

test('隔离小纸面后试算按整枝适配，仅使用显示的三角形，回拖不来回缩放',()=>{
  const preview=structuredClone(crossed);
  preview.xyz[0]=[-5,2,1];
  preview.xyz[1]=[3,3,1];
  preview.xyz[4]=[500,700,1]; // 隐藏区域不能挤小显示中的纸瓣。
  const subset=formTriangles(preview).filter(t=>t.face===0);
  const reference=formBounds(crossed.xyz.map(formRotation(front)),subset);
  const current=formBounds(preview.xyz.map(formRotation(front)),subset);
  const bounds=fitFormPreview(reference,current,front,310,265);
  const shown=formBounds(projectForm(preview,subset,front,310,265,1,bounds).points,subset);
  assert(shown.left>10&&shown.right<300&&shown.top>10&&shown.bottom<255);
  assert(shown.right-shown.left>260);
  assert.equal(fitFormPreview(bounds,reference,front,310,265),bounds);
});

test('手动缩放与平移后不自动复位，默认视角内的小幅变化不移动取景',()=>{
  const reference={left:-1,right:1,top:-1,bottom:1};
  const expanded={left:-5,right:4,top:-4,bottom:2};
  for(const patch of [{zoom:1.35},{zoom:.75},{x:15},{y:-22}]){
    assert.equal(fitFormPreview(reference,expanded,{...front,...patch},500,450),reference);
  }
  assert.equal(fitFormPreview(reference,{...reference,top:-1.02},front,500,450),reference);
});

test('实时预览按稳定枝键跨拓扑重定位，跳过同编号的其他区域和预留区',()=>{
  const preview:CoMesh={...crossed,regions:[crossed.regions[1],crossed.regions[0],
    {kind:'reserved',sticks:['s1_2'],rects:[]},crossed.regions[0]]};
  const selected=faceSelection(crossed,tree,0);
  assert.deepEqual([...formPreviewRegions(crossed,preview,tree,selected)],[1,3]);
  assert.deepEqual([...formPreviewRegions(crossed,preview,tree,{node:1})],[1,3]);
  assert.deepEqual([...formPreviewRegions(crossed,preview,tree,{stick:'s2_3'})],[]);
  assert.deepEqual([...formPreviewRegions(crossed,preview,tree,{face:12})],[]);
  assert.deepEqual([...formPreviewRegions(crossed,preview,{...tree,edges:[]},selected)],[]);
});

test('实时预览改变单个纸瓣轮廓时，其他顶点沿用原视角、中心和缩放',()=>{
  const camera={...initialFormCamera,x:18,y:-15,zoom:1.2};
  const source=formTriangles(crossed);
  const committed=projectForm(crossed,source,camera,310,300);
  const bounds=formBounds(crossed.xyz.map(formRotation(camera)),source);
  for(const offset of [-1,3]){
    const preview=structuredClone(crossed);
    preview.xyz[0][0]+=offset;
    preview.faces.reverse();
    const frame=projectForm(preview,formTriangles(preview),camera,310,300,1,bounds);
    assert.deepEqual(frame.points.slice(1),committed.points.slice(1));
    assert.notDeepEqual(frame.points[0],committed.points[0]);
  }
});

test('三维弯折严格沿用现有枝键和真实区域，不把失效面或多枝河道转给相邻枝',()=>{
  assert.equal(formBendTarget(crossed,tree,{face:0}),'s1_2');
  assert.equal(formBendTarget(crossed,tree,{stick:'s1_2'}),'s1_2');
  assert.equal(formBendTarget(crossed,tree,{region:0}),'s1_2');
  assert.equal(formBendTarget(crossed,tree,{face:1}),undefined);
  assert.equal(formBendTarget(crossed,tree,{face:1,stick:'s1_2'}),undefined);
  assert.equal(formBendTarget(crossed,tree,{face:0,region:1}),undefined);
  assert.equal(formBendTarget(crossed,tree,{face:800,stick:'s1_2'}),undefined);
  assert.equal(formBendTarget(crossed,{...tree,edges:[]},{face:0,stick:'s1_2'}),undefined);
  assert.equal(formBendTarget({...crossed,faceRegions:[1,1]},tree,{stick:'s1_2'}),undefined);
  assert.equal(formBendTarget({...crossed,regions:[{kind:'reserved',sticks:['s1_2'],rects:[]}]},tree,{stick:'s1_2'}),undefined);
});

test('拖动弯折只调整参数，符号对称、折点和角度满足上游边界，回到起点不产生角度',()=>{
  const start={angle:0,at:.25};
  assert.deepEqual(adjustFormBend(start,45,-30),{angle:45,at:.4});
  assert.deepEqual(adjustFormBend(start,-45,30),{angle:-45,at:.1});
  assert.deepEqual(adjustFormBend(start,-1e4,-1e4),{angle:-179,at:.99});
  assert.deepEqual(adjustFormBend(start,1e4,1e4),{angle:179,at:0});
  assert.deepEqual(adjustFormBend(start,0,0),start);
  assert.deepEqual(adjustFormBend(start,-.5,-1),{angle:-1,at:.26});
  assert.deepEqual(start,{angle:0,at:.25});
});

test('三维拾取逐像素比较深度，画面中的两面可以交叉遮挡',()=>{
  const frame=projectForm(crossed,formTriangles(crossed),front,120,100);
  const left=pickForm(frame,25,40),right=pickForm(frame,94,40);
  assert.equal(left,0);
  assert.equal(right,1);
  assert.equal(pickForm(frame,5,5),undefined);
  assert.equal(pickForm(frame,-1,50),undefined);
  assert.deepEqual(faceSelection(crossed,tree,left),{face:0,region:0,stick:'s1_2'});
  assert.deepEqual(faceSelection(crossed,tree,right),{face:1,region:1});
  const data=new Uint8ClampedArray(frame.width*frame.height*4);
  const selection={node:1};
  shadeForm(frame,data,crossed,selection,markedRegions(crossed,tree,selection));
  const l=4*(40*120+25),r=4*(40*120+94);
  assert(data[l+1]>2*data[l]&&data[r+1]<2*data[r]);
  assert.equal(data[3],0);
});

test('凹面按原纸剖分，翻面后改变纸色且不填平凹口',()=>{
  const concave:CoMesh={...crossed,xy:[[0,0],[1,0],[1,.5],[.5,.5],[.5,1],[0,1]],faces:[[0,1,2,3,4,5]]};
  concave.xyz=concave.xy.map(([x,y])=>[x,-y,0]);
  const before=structuredClone(concave);
  const triangles=formTriangles(concave);
  const frame=projectForm(concave,triangles,front,100,100);
  assert(frame.facets.every(f=>f.front));
  assert.equal(pickForm(frame,72,72),undefined);
  assert.equal(pickForm(frame,25,72),0);
  const back=projectForm(concave,triangles,{...front,yaw:180},100,100);
  assert(back.facets.every(f=>!f.front));
  assert.equal(pickForm(back,72,72),0);
  assert.equal(pickForm(back,25,72),undefined);
  assert.deepEqual(concave,before);
});

test('以指针为中心缩放后，平移与高分辨率拾取保持相同面编号',()=>{
  const zoomed=zoomForm(front,2,-20,0);
  assert.equal(zoomed.x,20);
  const frame=projectForm(crossed,formTriangles(crossed),zoomed,240,200,2);
  assert.equal(pickForm(frame,80,100),0);
  assert.equal(pickForm(frame,190,100),1);
  assert.equal(pickForm(frame,159,100),0);
  assert.equal(pickForm(frame,160,100),1);
});

test('选面隔离只改变显示，适配时忽略隐藏顶点并保留原面编号',()=>{
  const mesh:CoMesh={...crossed,xyz:crossed.xyz.map(([x,y,z],i)=>[i<4?x+20:x,y,z])};
  const before=structuredClone(mesh);
  const focused=formTriangles(mesh).filter(t=>t.face===1);
  const frame=projectForm(mesh,focused,front,96,96);
  assert.equal(pickForm(frame,48,48),1);
  assert.equal(pickForm(frame,10,10),1);
  assert.equal(pickForm(frame,1,1),undefined);
  assert.deepEqual(mesh,before);
});

test('转动、倾斜与裁切后，扫描线拾取与重心坐标逐像素一致',()=>{
  const facets=formTriangles(crossed);
  for(const camera of [initialFormCamera,{...front,yaw:162,pitch:-53,x:-12,y:9,zoom:2.75}]){
    const frame=projectForm(crossed,facets,camera,81,64);
    for(let y=.5;y<frame.height;y++)for(let x=.5;x<frame.width;x++){
      let face:number|undefined,z=-Infinity;
      for(const triangle of facets){
        const [a,b,c]=[triangle.a,triangle.b,triangle.c].map(i=>frame.points[i]);
        const d=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);
        const u=((b[1]-c[1])*(x-c[0])+(c[0]-b[0])*(y-c[1]))/d;
        const v=((c[1]-a[1])*(x-c[0])+(a[0]-c[0])*(y-c[1]))/d;
        if(u<0||v<0||u+v>1)continue;
        const depth=a[2]*u+b[2]*v+c[2]*(1-u-v);
        if(depth>z+1e-10){z=depth;face=triangle.face;}
      }
      assert.equal(pickForm(frame,x,y),face);
    }
  }
});
