import {polygonArea} from '../core/polygonArea';
import {blankRows,type GridSize} from './hanziGrid';
import type {GridShape} from './hanziGridShape';

type Ring=[number,number][];

/** Logical grid intersections. Keep the backbone one cell wide on either parity. */
export function obliquePattern(char:string,n:GridSize):GridShape|undefined{
  const c=n/2,l=c-.5,r=c+.5,b=n-1,m=Math.floor(c),k=Math.round(n*.68);
  const strokes:Ring[]=[];
  function add(...points:Ring){
    strokes.push(polygonArea(points)<0?points.reverse():points);
  }
  function mirror(points:Ring):Ring{return points.map(([x,y])=>[n-x,y]);}
  function bar(y:number,inset=1){add([inset,y],[n-inset,y],[n-inset,y+1],[inset,y+1]);}
  function stem(y=1){add([l,y],[r,y],[r,b],[l,b]);}
  // A steep shoulder opens out into a flatter foot. The two edges turn at
  // different heights so that the stroke doesn't narrow at the bend.
  function leg(y:number,foot=b):Ring{
    if(foot<b){
      const bend=c-(k-y<4?1.5:1);
      return [[l,y],[r,y],[bend,k],[2,foot],[1,foot-1],[bend-1,k-.5]];
    }
    return [[l,y],[r,y],[c-1,k-1],[c-2,k+.5],[2,foot],[1,foot-1],[c-3,k],[c-2,k-1.5]];
  }
  function pair(y:number,foot=b){
    const left=leg(y,foot);
    add(...left);
    add(...mirror(left));
  }
  function dot(x:number,y:number){add([x,y],[x+1,y],[x+2,y+1],[x+1,y+1.5]);}
  switch(char){
    case '谈':{
      if(n!==12)return;
      // 12 格方正稿。讠点心比中竖轴向右 1/4 格，提尖在 x=4 竖收。
      add([1.5,1.5],[2,1],[4,3],[3.5,3.5]);
      add([.5,4],[3,4],[3,9.5],[4,8.5],[4,10],[2.5,11.5],[1.5,11],[2,10.5],[2,5],[.5,5]);
      // 火的两点关于 x=8 对称。宽度相同，较舒展的下火沿 45° 加长半格。
      const dots=(left:Ring)=>{
        add(...left);
        add(...left.map(([x,y]):[number,number]=>[16-x,y]).reverse());
      };
      add([7.5,.5],[8.5,.5],[8.5,2.5],[9.5,3.5],[11.5,4.5],[11,5.5],[9,4.5],[8,3.5],[7,4.5],[5,5.5],[4.5,4.5],[6.5,3.5],[7.5,2.5]);
      dots([[5.5,1.5],[6,1],[7,2],[6.5,2.5]]);
      add([7.5,5.5],[8.5,5.5],[8.5,8],[10,9.5],[12,10.5],[11.5,11.5],[9.5,10.5],[8,9],[6.5,10.5],[4.5,11.5],[4,10.5],[6,9.5],[7.5,8]);
      dots([[5,6.5],[5.5,6],[7,7.5],[6.5,8]]);
      break;
    }
    case '马':
      if(n!==12)return;
      // 与姓氏原稿 S13 共用轮廓，保留两段微斜长边和尾钩。
      add([1.5,1],[10.5,1],[10,5.5],[11.5,5.5],[11,10.5],[10,11.5],[7.5,11],[7.5,10],[9.5,10.5],[10,10],[10.5,6.5],[2,6.5],[2.5,3],[3.5,3],[3,5.5],[9,5.5],[9.5,2],[1.5,2]);
      add([.5,8],[9,8],[9,9],[.5,9]);
      break;
    case '人':case '大':case '太':case '犬':case '天':case '夫':case '火':{
      const y=m-2;
      if(char==='天'||char==='夫')bar(char==='天'?1:2,2);
      if(char!=='人'&&char!=='火')bar(char==='夫'?m-1:y);
      add([l,1],[r,1],...leg(y).slice(1),[l,y]);
      add(...mirror(leg(y)));
      if(char==='太')dot(c-1,b-2);
      if(char==='犬')dot(r+1,1);
      if(char==='火'){
        add([1,3],[2,3],[3,m],[2,m+1]);
        add([b-1,3],[b,3],[b-2,m+1],[b-3,m]);
      }
      break;
    }
    case '入':
      add([m-3,1],[m-2,1],[r,m-2],[c+2,k-1.5],[c+3,k],[b,b-1],[b-1,b],[c+2,k+.5],[c+1,k-1],[l,m-1]);
      add(...leg(m-2));
      break;
    case '八':{
      add([l-1,3],[l,3],[c-1,k-1],[2,b],[1,b-1],[c-2,k-1.5]);
      add([r,2],[r+1,2],[c+2,k-1.5],[b,b-1],[b-1,b],[c+1,k-1]);
      break;
    }
    case '个':{
      const side:Ring=[[l,1],[r,1],[c-2,m-1],[2,m+1],[1,m],[c-3,m-1.5]];
      add(...side);
      add(...mirror(side));
      stem(m-1);
      break;
    }
    case '木':case '本':case '未':case '末':case '禾':case '米':{
      if(char==='未'||char==='末')bar(2,char==='末'?1:2.5);
      if(char==='禾')add([2,2],[b-1,1],[b-1,2],[2,3]);
      if(char==='米'){
        const slash:Ring=[[2,1],[3,1],[l-1,m-2],[l-2,m-2]];
        add(...slash);
        add(...mirror(slash));
      }
      const y=char==='木'||char==='本'?m-2:m-1;
      bar(y,char==='末'?2.5:1);
      stem(char==='禾'?2:1);
      pair(y,b-1);
      if(char==='本')bar(b-2,c-2);
      break;
    }
    case '文':
      dot(c-1,1);
      bar(m-2);
      add([3,m-2],[4,m-2],[c+1,k-1],[b,b-1],[b-1,b],[c,k]);
      add(...mirror(strokes[2]));
      break;
    case '千':
      add([2,2],[b-1,1],[b-1,2],[2,3]);
      stem(2);
      bar(m);
      break;
    case '立':
      dot(c-1,1);
      bar(m-2,2);
      bar(b-1);
      add([3,m],[4,m],[c-1,b-1],[c-2,b-1]);
      add([b-3,m],[b-2,m],[c+2,b-1],[c+1,b-1]);
      break;
    case '力':
      add([1,4],[b,4],[b-1,b],[b-4,b],[b-4,b-1],[b-2,b-1],[b-1,5],[1,5]);
      add([l,1],[r,1],[l,k-1],[2,b],[1,b-1],[l-1,k-2]);
      break;
    case '久':
      add([m-1,1],[m,1],[3,m+1],[2,m]);
      add([m-2,3],[b-2,3],[c+1,k-1],[2,b],[1,b-1],[c,k-2],[b-4,4],[m-2,4]);
      add([c+1,m],[c+2,m],[b,b-1],[b-1,b],[c+1,k]);
      break;
    case '女':
      bar(m-2);
      add([m-1,1],[m,1],[4,k-1],[b,b-1],[b-1,b],[2,k]);
      add([b-3,m-2],[b-2,m-2],[c+1,k+1],[2,b],[1,b-1],[c,k]);
      break;
    case '心':
      dot(m-1,1);
      add([2,m-1],[3,m-1],[2,b-2],[1,b-2]);
      add([4,m-2],[5,m-2],[5,b-1],[b-4,b-1],[b-3,b-3],[b-2,b-3],[b-3,b],[4,b]);
      add([b-2,m-2],[b-1,m-2],[b,k-1],[b-1,k-1]);
      break;
    case '水':
      stem();
      add([l-2,b-1],[l,b-1],[l,b],[l-1,b]);
      add([1,m-2],[l-1,m-2],[m-2,k-1],[2,b-1],[1,b-2],[m-3,k-1.5],[l-2,m-1],[1,m-1]);
      add(...mirror(leg(m-2,b-1)));
      add([b-1,3],[b,4],[c+1,m+1],[c,m]);
      break;
    default:return;
  }
  return {rows:blankRows(2*n),regions:strokes.map(ring=>[ring])};
}

