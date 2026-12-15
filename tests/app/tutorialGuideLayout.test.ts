import {test} from 'node:test';
import assert from 'node:assert/strict';
import {guideLayout,placeText} from '../../src/tutorial/overlayGeometry';

const view={x:37.5,y:25,width:300,height:180};
test('拖动标识与文字避开点状目标，边角指针向内翻转，尖端不平移',()=>{
  const stops:[[number,number],[number,number],[number,number]]=[[38,26],[100,50],[336.25,204]];
  const {flip,labels,occupied}=guideLayout(stops,true,view,[]);
  assert.deepEqual(flip,[-1,-1]);
  assert.deepEqual(labels.map(l=>l.text),['按下','松开']);
  for(const b of labels)assert.ok(b.x>=view.x&&b.x+b.width<=337.5&&b.y>=25&&b.y+b.height<=205);
  const card=placeText(view,{x:38,y:26,width:0,height:0},{width:90,height:30},'card','right',5,occupied);
  assert.ok(card.y>50||card.x>100);
  assert.deepEqual(stops[2],[336.25,204]);
});
test('紧凑视口保留真实坐标，无法容纳的拖动提示隐藏，单击不出现拖动提示',()=>{
  const stops:[[number,number],[number,number]]=[[50,30],[300,190]];
  assert.equal(guideLayout(stops,true,view,[view]).labels.length,0);
  assert.equal(guideLayout(stops,false,view,[]).labels.length,0);
  assert.equal(guideLayout([[50,30]],true,view,[]).labels.length,0);
});

test('说明卡为穿过画布中间的路径留出空间',()=>{
  const {occupied}=guideLayout([[38,26],[336,204]],false,view,[]);
  const card=placeText(view,{x:187.5,y:115,width:0,height:0},{width:104,height:34},'card','right',5,occupied);
  const lineY=(x:number)=>26+(x-38)*178/298;
  assert.ok(card.y>lineY(card.x+card.width)||card.y+card.height<lineY(card.x));
});

test('主图字幕给右下角缩放控件让位，仍尽量贴近下边缘',()=>{
  const card=placeText(view,{x:180,y:100,width:0,height:0},{width:122,height:45},'subtitle','right',10,
    [{x:179,y:152,width:150,height:45}]);
  assert.ok(card.x+card.width<179);
  assert.equal(card.y+card.height,view.y+view.height-4);
});
