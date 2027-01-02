/** Computed from the certified top-to-bottom stack of each real region.
 * For a triangle mesh the owner identifies the flat piece of material.
 * For a polygon overlay each item already is a material-face index. */
export interface NumberBack {
  dark:boolean[];
  visibleFaces:number;
  inkArea:number;
  area:number;
  /** Bounds in original grid units, only for a complete rectangular face. */
  panel?:[left:number,top:number,right:number,bottom:number];
}

export function numberBackSurface(orders:readonly number[][],front:Uint8Array,
  owner?:Int32Array,regions?:readonly {area:number}[]):NumberBack{
  if(!orders.length||regions&&regions.length!==orders.length)throw Error('背面缺少纸层分区。');
  const exposed=new Set<number>(),dark:boolean[]=[];
  let area=0,inkArea=0;
  for(const [i,pile] of orders.entries()){
    const last=pile[pile.length-1];
    const face=owner?owner[last]:last;
    const size=regions?regions[i].area:0.25;
    if(!Number.isInteger(face)||face<0||front[last]===undefined||!(size>0))throw Error('背面纸层不完整。');
    // Looking at the underside reverses the colour of the bottom face.
    const ink=front[last]===0;
    dark.push(ink);
    exposed.add(face);
    area+=size;
    if(ink)inkArea+=size;
  }
  const result:NumberBack={dark,visibleFaces:exposed.size,inkArea,area};
  // A lattice cell has four triangles. Only highlight a whole rectangle
  // if every one of its triangles belongs to the one exposed material face.
  if(owner&&exposed.size===1){
    const n=Math.sqrt(owner.length/4),[bottom]=exposed;
    let x0=n,y0=n,x1=0,y1=0,count=0;
    for(let t=0;t<owner.length;t++)if(owner[t]===bottom){
      const x=(t>>2)%n,y=Math.floor((t>>2)/n);
      count++;
      x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x+1,x1);y1=Math.max(y+1,y1);
    }
    if(Number.isInteger(n)&&count===orders.length&&count===4*(x1-x0)*(y1-y0))
      result.panel=[x0,y0,x1,y1];
  }
  return result;
}

export function hasSolidBackground(back?:NumberBack){
  return !!back&&back.visibleFaces===1&&back.dark.length>0&&!back.dark.some(Boolean);
}

export function numberBackLabel(back:NumberBack){
  if(hasSolidBackground(back))return '整片底色';
  const color=back.dark.every(Boolean)?'字色':back.dark.some(Boolean)?'双色':'底色';
  return back.visibleFaces===1?'整片'+color:color+' · '+back.visibleFaces+' 个纸面拼合';
}

export function numberPanelLocation([x,y,u,v]:NonNullable<NumberBack['panel']>){
  return '背板 ('+x+','+y+') 至 ('+u+','+v+')';
}
