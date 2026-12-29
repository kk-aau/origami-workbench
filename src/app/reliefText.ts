import {emptyReliefGrid,RELIEF_HEIGHT,RELIEF_SIZE,setReliefHeight,type ReliefGrid} from './reliefGrid';

// Five rows per character, with bits 4, 2, 1 marking left, middle and right.
const dots:Record<string,string>={
  0:'75557',1:'26227',2:'71747',3:'71717',4:'55711',
  5:'74717',6:'74757',7:'71122',8:'75757',9:'75717',
  A:'25755',B:'65656',C:'34443',D:'65556',E:'74647',F:'74644',
  G:'34553',H:'55755',I:'72227',J:'11152',K:'55655',L:'44447',
  M:'57755',N:'57555',O:'25552',P:'65644',Q:'25573',R:'65655',
  S:'34216',T:'72222',U:'55557',V:'55552',W:'55775',X:'55255',
  Y:'55222',Z:'71247',
  ' ':'00000','.':'00002',',':'00024',':':'02020',';':'02024',
  '!':'22202','?':'61202',"'":'22000','"':'55000','-':'00700',
  '+':'02720','=':'07070','_':'00007','/':'11244','\\':'44211',
  '(':'24442',')':'21112','[':'64446',']':'31113','*':'05250',
  '<':'12421','>':'42124','#':'57575','%':'51245','|':'22222',
};

export function reliefText(text:string,level=1):ReliefGrid{
  if(typeof text!=='string'||text.length>RELIEF_SIZE**2)throw Error('方块文字无效或过长，请缩短输入。');
  if(!text.trim())throw Error('请输入方块文字。');
  if(!(level>0))throw Error(`文字高度应为 1 至 ${RELIEF_HEIGHT} 的整数层数。`);
  const normalized=text.replace(/\r\n?/g,'\n').replace(/　/g,' ').replace(/。/g,'.')
    .replace(/[！-～]/g,c=>String.fromCharCode(c.charCodeAt(0)-0xfee0))
    .replace(/[a-z]/g,c=>c.toUpperCase());
  const lines=normalized.split('\n');
  const grid=emptyReliefGrid(4*Math.max(...lines.map(line=>line.length))-1,6*lines.length-1);
  // Validate the requested height once using the same rules as manual editing.
  setReliefHeight(grid,0,0,level);
  lines.forEach((line,y)=>{
    Array.from(line).forEach((c,x)=>{
      const pattern=dots[c];
      if(!pattern)throw Error('方块文字不支持字符「'+c+'」。');
      for(let row=0;row<5;row++){
        for(let col=0;col<3;col++){
          if(Number(pattern[row])&(4>>col))grid.cells[y*6+row][x*4+col]=level;
        }
      }
    });
  });
  return grid;
}
