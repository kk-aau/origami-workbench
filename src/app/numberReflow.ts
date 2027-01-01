import {fanBase,type NumberFan} from './numberOrigamiFan';
import {checkNet,joinNumberNet,type NumberNet} from './numberObliqueNet';
import type {NumberOrigamiModel} from './numberOrigamiPaper';

const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_~';
const edge=(a:number,b:number)=>8192*Math.min(a,b)+Math.max(a,b);
type Point=NumberNet['points'][number];

// A fan-shaped replacement stores the four vertices of its convex rim,
// a four-bit crease toggle mask, and one material/image vertex. A turn
// stores its old centre and one or two new vertices. Indices refer to
// the network after the previous local change, including collinear joins.
export function reflowNet(base:NumberNet,code:string):NumberNet{
  let net=base,offset=0;
  function digit(limit=63){
    const n=alphabet.indexOf(code[offset++]);
    checkNet(n>=0&&n<=limit);
    return n;
  }
  function id(){
    const i=64*digit()+digit();
    checkNet(net.points[i]);
    return i;
  }
  function point():Point{
    return [digit(64)/2,digit(64)/2,digit(30)/2,digit(10)/2];
  }
  while(offset<code.length){
    const tag=digit(17),rim=[id(),id(),id(),id()];
    checkNet(new Set(rim).size===4);
    const points=net.points.slice(),drop=new Set<number>();
    if(tag<16){
      for(const [i,[x,y]]of points.entries()){
        if(rim.every((v,k)=>{
          const [a,b]=points[v],[u,w]=points[rim[(k+1)%4]];
          return (u-a)*(y-b)>(w-b)*(x-a);
        }))drop.add(i);
      }
    }else drop.add(id());
    checkNet(drop.size>0);
    const active=new Set<number>();
    for(const [a,b]of net.edges)if(!drop.has(a)&&!drop.has(b))active.add(edge(a,b));
    function toggle(a:number,b:number){
      const k=edge(a,b);
      if(!active.delete(k))active.add(k);
    }
    if(tag<16){
      for(let i=0;i<4;i++)if(tag&(1<<i))toggle(rim[i],rim[(i+1)%4]);
      const centre=points.push(point())-1;
      for(const v of rim)active.add(edge(v,centre));
    }else{
      const [a,b,c,d]=rim;
      const l=tag===17?points.push(point())-1:d,r=points.push(point())-1;
      toggle(a,b);toggle(c,b);toggle(a,l);toggle(a,r);toggle(l,r);
      toggle(l,c);toggle(r,c);toggle(r,b);
      if(l!==d)toggle(d,l);
    }
    net=joinNumberNet({side:base.side,points,edges:Array.from(active,k=>[k>>13,k&8191])});
  }
  return net;
}

export function applyNumberReflow(model:NumberOrigamiModel,code:string){
  return reflowNet(fanBase(model),code);
}

// Refer the previous angle recipe to the actual old and new materials.
// A missing vertex or old cut invalidates this transfer. New fan indices
// start immediately after the last vertex in the new ordinary net.
export function remapNumberFan(old:NumberNet,net:NumberNet,[cut,pins,add]:NumberFan):NumberFan{
  const positions=new Map(net.points.map((p,i)=>[p.join(),i]));
  const edges=new Map(net.edges.map(([a,b],i)=>[edge(a,b),i]));
  function index(i:number){
    if(i>=old.points.length)return i-old.points.length+net.points.length;
    const j=positions.get(old.points[i].join());
    checkNet(j!==undefined);
    return j;
  }
  const cuts=cut.map(k=>{
    const [a,b]=old.edges[k],i=edges.get(edge(index(a),index(b)));
    checkNet(i!==undefined);
    return i;
  });
  return [cuts,pins,add.map(([a,b])=>[index(a),index(b)])];
}
