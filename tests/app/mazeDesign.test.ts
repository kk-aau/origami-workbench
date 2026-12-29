import {test} from 'node:test';
import assert from 'node:assert/strict';
import {firstCamera,lectureMaze,mazeDesignFile,mazeGrid,mazeLink,newMaze,parseMazeLink,readMazeDesign} from '../../src/app/mazeDesign';
import {emptyMazeGrid,randomMazeGrid,readMazeGrid,resizeMazeGrid,setMazeWall} from '../../src/app/mazeGrid';
import {generationFileTool,generationState} from '../../src/app/generationTools';
import {mazeFold} from '../../src/app/mazeFold';

const digits='https://erikdemaine.org/fonts/maze/?text=123';
const blank='https://erikdemaine.org/fonts/maze/?maze=xxxxxx!xxxxxxx!xxxxxx!xxxxxxx!xxxxxx!xxxxxxx!xxxxxx!xxxxxxx!xxxxxx!xxxxxxx!xxxxxx';

test('两个公开入口分别还原文字与空白迷宫，空网同样有真实底板折痕',()=>{
  const text=parseMazeLink(digits),draw=parseMazeLink(blank);
  assert.deepEqual(text.design,newMaze());
  assert.deepEqual(draw.design,newMaze('draw'));
  assert.equal(mazeLink(text.design),digits);
  assert.equal(mazeLink(draw.design),blank);
  for(const [d,n,w,h] of [[text.design,760,4,2],[draw.design,1810,6,5]] as const){
    const grid=mazeGrid(d);
    assert.deepEqual([grid.width,grid.height],[w,h]);
    const cp=mazeFold(grid,d.channel,d.lock0,d.paperWidth);
    assert.equal(cp.segments.length,n);
    assert.ok(Math.abs(cp.paper.height/cp.paper.width-(h+1)/(w+1))<1e-12);
  }
});

test('手绘和文字可分别编辑，同一文件还原两份稿，外发链接只含所选图案',()=>{
  const design={...newMaze('draw'),text:'PRIVATE',lock0:true,channel:2.25,paperWidth:238};
  design.grid=setMazeWall(design.grid,{row:5,column:6},true);
  const camera={front:true,yaw:45,pitch:36};
  const raw=mazeDesignFile(design,camera);
  assert.equal(generationFileTool(raw),'maze');
  assert.deepEqual(readMazeDesign(raw),{design,camera});
  const link=mazeLink(design,true);
  assert.ok(!link.includes('PRIVATE'));
  const imported=parseMazeLink(link.replace('|','%7C'));
  assert.ok(imported.camera.front);
  assert.deepEqual(imported.design.grid,design.grid);
  assert.equal(imported.design.channel,2.25);
  assert.equal(imported.design.lock0,true);
  assert.equal(imported.design.paperWidth,300);
  const typed=mazeLink({...design,mode:'text',text:'A+B\nA B'},false);
  assert.equal(parseMazeLink(typed).design.text,'A+B\nA B');
  assert.equal(parseMazeLink('?text=A+B').design.text,'A+B');
  assert.ok(!typed.includes('maze='));
  assert.deepEqual(parseMazeLink('x-x-!|x|x|!x-x-!||xx|!x-x-').design.grid,mazeGrid(newMaze()));
});

test('格式、字符、异常参数和网格越界在构造前被拒绝',()=>{
  for(const v of ['','javascript:alert(1)','https://erikdemaine.org.evil/fonts/maze/?text=123',
    'https://erikdemaine.org@invalid.com/fonts/maze/?text=1','?maze=xx!x!xxx','?text=123&channel=0.5',
    '?text=abc&channel=Infinity','?text=字','?maze=x&maze=x','?maze=x&text=1','?maze=-!xx!-!','?maze=%3Cxml%3E']){
    assert.throws(()=>parseMazeLink(v),v);
  }
  const raw=JSON.parse(mazeDesignFile(newMaze(),firstCamera()));
  for(const update of [{mode:'other'},{version:2},{channel:-1},{paperWidth:1e7},{lock0:1},{maze:'xx!||!xx'},
    {camera:{yaw:0,pitch:300,front:true}},{text:'\u2603'},{text:'a'.repeat(5000)}]){
    assert.throws(()=>readMazeDesign(JSON.stringify({...raw,...update})));
  }
  assert.throws(()=>emptyMazeGrid(64,64));
  assert.throws(()=>readMazeGrid(['x','x-','x']));
});

test('调整尺寸只裁掉越界墙线，平移、擦除和历史输入互不污染',()=>{
  const initial=readMazeGrid(['-x','||x','xx','xx|','x-']);
  const shifted=resizeMazeGrid(initial,3,3,1,1);
  assert.deepEqual(resizeMazeGrid(shifted,2,2,-1,-1),initial);
  const small=resizeMazeGrid(initial,1,1);
  assert.deepEqual(small.rows,['-','||','x']);
  assert.equal(setMazeWall(small,{row:0,column:0},true),small);
  assert.equal(setMazeWall(small,{row:0,column:0},false).rows[0],'x');
  assert.equal(initial.rows[0],'-x');
});

test('随机迷宫的通道构成覆盖全部格子的树',()=>{
  let seed=445;
  for(const [w,h] of [[1,1],[1,11],[9,1],[6,5],[17,14],[63,63]]){
    const {rows}=randomMazeGrid(w,h,()=>((seed=seed*16807%2147483647)/2147483647));
    assert.equal(rows.join('').split('x').length-1,w*h-1);
    const seen=new Set([0]);
    for(const id of seen){
      const x=id%w,y=Math.floor(id/w);
      if(rows[2*y][x]==='x')seen.add(id-w);
      if(rows[2*y+2][x]==='x')seen.add(id+w);
      if(rows[2*y+1][x]==='x')seen.add(id-1);
      if(rows[2*y+1][x+1]==='x')seen.add(id+1);
    }
    assert.equal(seen.size,w*h);
  }
});

test('工具列表保留未保存的迷宫，只有一份可写时允许关闭前保存',()=>{
  const pending={count:1,canSaveOnClose:true};
  const status={name:'折纸迷宫',dirty:true,busy:false,present:true};
  assert.equal(generationState([{id:'maze',pending,status}]).saveTool,'maze');
  assert.equal(generationState([{id:'maze',pending,status},{id:'digits',pending,status}]).pending.canSaveOnClose,false);
});

test('讲义预设保留文字与纸宽，墙线可编辑，切换三岔折法后可保存重开',()=>{
  const base={...newMaze(),text:'ABC',channel:3,lock0:true,paperWidth:200};
  for(const page of [7,9] as const){
    const d=lectureMaze(base,page);
    assert.deepEqual([d.mode,d.text,d.paperWidth,d.channel,d.lock0,d.lecture],['draw','ABC',200,1,false,true]);
    assert.equal(d.grid.rows.join('!'),page===7?'-----!|xx|||!-x-xx!||||x|!xxxx-!||xxx|!x-x--!|xxxx|!-----':'xx!|||!--!x|x!--');
    const cp=mazeFold(d.grid,1,false,200,true);
    assert.notDeepEqual(cp.segments,mazeFold(d.grid,1,false,200).segments);
    const edited={...d,grid:setMazeWall(d.grid,{row:0,column:0},page===9)};
    assert.notDeepEqual(edited.grid,d.grid);
    for(const lecture of [true,false]){
      const design={...edited,lecture};
      assert.deepEqual(readMazeDesign(mazeDesignFile(design,firstCamera())).design,design);
    }
  }
});

test('旧版文件及原站链接使用普通折法，讲义链接仅发送当前墙线',()=>{
  const raw=JSON.parse(mazeDesignFile(lectureMaze(newMaze(),7),firstCamera()));
  delete raw.lecture;
  assert.equal(readMazeDesign(JSON.stringify(raw)).design.lecture,false);
  for(const lecture of [1,null,'true'])assert.throws(()=>readMazeDesign(JSON.stringify({...raw,lecture})));
  for(const mode of ['draw','text'] as const){
    const d={...lectureMaze(newMaze(),9),mode,channel:2,lock0:true};
    const link=mazeLink(d,true);
    assert.deepEqual([...new URL(link).searchParams.keys()],['maze']);
    const loaded=parseMazeLink(link).design;
    assert.deepEqual(loaded.grid,mazeGrid(d));
    assert.equal(loaded.lecture,false);
  }
});
