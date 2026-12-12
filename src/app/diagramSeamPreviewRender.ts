import {BoundsIndex,type Bounds2} from '../core/boundsIndex';
import ear from 'rabbit-ear';
import {polygonArea} from '../core/geometry';
import {clipConvex} from './flatTileDecorations';
import type {FoldGraph,Point} from '../core/types';
import type {RigidFoldPoint3 as Vec} from '../core/rigidFoldGeometry';
import {materialFaceRings} from '../core/materialRings';
import type {SeamBank,SeamPose} from './diagramSeamAssembly';
import type {DiagramPose} from './diagramProject';
import {projectDiagramSpatialPoint,type DiagramSpatialPose} from './diagramSpatialPose';
import {diagramPaperPlaneShade,diagramShadedPaperColor} from './diagramSpatialAppearance';
import {diagramPaperPrint} from './diagramPaperPatternSVG';
import {diagramFoldPreviewAttributes} from './diagramDrawing';
import {diagramBoundaryStrokeWidth,diagramLineDasharray} from './diagramLineStyles';
import {svgLineStroke} from './adaptiveLineStyle';
import {defaultModelColors} from './modelColors';
import type {DiagramLineDefaults} from './diagramLineStyles';
import type {ModelViewState} from './modelViewState';
import type {PaperPatterns} from './paperPatterns';
import type {Bounds} from './paper';

export interface SeamPreviewAppearance {
  view:ModelViewState;lineDefaults:DiagramLineDefaults;patterns?:PaperPatterns;paper:Bounds;
  materialPose?:DiagramPose;camera?:DiagramSpatialPose['camera'];drawingRotation?:number;adaptiveLines?:boolean;
}
type ContactOrder=(a:number,b:number,frontA:boolean,frontB:boolean)=>number;
export function seamHingePaintOrder(pose:SeamPose,cuts:ReadonlySet<number>,angles:readonly number[],inherited:ContactOrder):ContactOrder{
  const owners=new Map<number,number>();
  const signs=new Map<string,number>();
  for(const {face,edge} of pose.banks){
    const angle=angles[edge];if(cuts.has(edge)||Math.abs(Math.abs(angle)-180)>1e-7||!Number.isFinite(angle))continue;
    const prior=owners.get(edge);
    if(prior===undefined){owners.set(edge,face);continue;}
    signs.set(Math.min(face,prior)+','+Math.max(face,prior),angle<0?1:-1);
  }
  return (a,b,frontA,frontB)=>{
    const sign=signs.get(Math.min(a,b)+','+Math.max(a,b));
    return sign&&frontA!==frontB?sign*(frontA?1:-1):inherited(a,b,frontA,frontB);
  };
}
const xy=(p:Vec):Point=>[p[0],p[1]];
const ringPath=(rings:Vec[][])=>rings.map(ring=>'M'+ring.map(p=>p[0]+','+p[1]).join('L')+'Z').join(' ');
interface Plane {origin:Vec;dx:number;dy:number}
const depth=(plane:Plane,[x,y]:Point)=>plane.origin[2]+plane.dx*(x-plane.origin[0])+plane.dy*(y-plane.origin[1]);
interface Occluder {face:number;polygon?:Point[]}
export interface SeamProjectedFace {
  id:number;rings:Vec[][];path:string;front:boolean;normal:Vec;plane:Plane|null;bounds:Bounds2;
  minDepth:number;maxDepth:number;fill:string;print:string;mask:Occluder[];
}
export interface SeamProjectedBank {bank:SeamBank;a:Vec;b:Vec;mask:Occluder[]}

export function seamBankInk({bank,a,b}:SeamProjectedBank,graph:FoldGraph,angle:number,priorAngle:number,cut:boolean,appearance:SeamPreviewAppearance,units:number,kind=graph.edges_assignment[bank.edge]){
  const {view,lineDefaults}=appearance,color=(view.colors??defaultModelColors()).line;
  const source=graph.edges_assignment[bank.edge],flat=Math.abs(angle)<1e-7;
  const changedType=(kind==='M'||kind==='V')&&kind!==source;
  const boundary=cut||source==='B'||!changedType&&!flat&&Math.abs(angle-priorAngle)<1e-7;
  if(boundary){
    const width=diagramBoundaryStrokeWidth(lineDefaults,view.xray?1.2:1.35),pen=lineDefaults.boundary;
    return {style:'boundary',stroke:pen.globalFields?.includes('color')?pen.color:color,strokeWidth:width,
      opacity:1,vectorEffect:'non-scaling-stroke' as const};
  }
  const assignment=changedType?kind:flat?'F':angle<0?'M':angle>0?'V':source==='U'?'U':'F';
  const style=assignment==='F'?'crease':assignment==='M'?'mountain':assignment==='V'?'valley':'auxiliary';
  const existing=flat&&!changedType;
  const paint=diagramFoldPreviewAttributes({a:xy(a),b:xy(b),face:bank.face,assignment,style,existing,visibility:'visible'},[],lineDefaults[style].color,lineDefaults);
  const dash=diagramLineDasharray(style,paint.width,paint.strokePattern);
  return {style,stroke:paint.color,opacity:existing&&view.showExistingCreases===false?0:paint.opacity,
    ...svgLineStroke(a,b,paint.width,dash,{enabled:appearance.adaptiveLines??true,units,pen:'paper',linecap:'round'})};
}

function normalOf(ring:Vec[]):Vec{
  const [origin]=ring,normal:Vec=[0,0,0];
  for(let i=1;i+1<ring.length;i++){
    const a=ring[i],b=ring[i+1];
    for(let k=0;k<3;k++){
      const x=(k+1)%3,y=(k+2)%3;
      normal[k]+=(a[x]-origin[x])*(b[y]-origin[y])-(a[y]-origin[y])*(b[x]-origin[x]);
    }
  }
  const length=Math.hypot(...normal);
  return length?normal.map(n=>n/length) as Vec:normal;
}
function extentOf(points:Vec[]):Bounds2{
  let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
  for(const [x,y] of points){left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
  return [left,top,right,bottom];
}

/** The CP indices on opposite banks are intentionally shared. Each face gets
 * its own projected coordinates; only its three original UV anchors are shared. */
export function seamPrintAnchors(graph:FoldGraph){
  return (graph.faces_vertices??[]).map((_,face)=>{
    const ring=materialFaceRings(graph,face)[0].map(v=>graph.vertices_coords[v]),a=ring[0];
    let b=0,c=0,longest=0,largest=0;
    for(let i=1;i<ring.length;i++){
      const d=Math.hypot(ring[i][0]-a[0],ring[i][1]-a[1]);if(d>longest){longest=d;b=i;}
    }
    const dx=ring[b][0]-a[0],dy=ring[b][1]-a[1];
    for(let i=1;i<ring.length;i++){
      const det=Math.abs(dx*(ring[i][1]-a[1])-dy*(ring[i][0]-a[0]));if(det>largest){largest=det;c=i;}
    }
    return {source:[a,ring[b],ring[c]],indices:[0,b,c],hull:ear.math.convexHull(ring,false,0) as number[]};
  });
}

/** Over their common screen box the depth difference is affine. Its zero
 * line separates the two possible paint orders, including intersecting sheets. */
function frontCoverage(target:Plane,corners:Point[],cover:SeamProjectedFace,epsilon:number,contact:()=>number):Occluder|null{
  const deltas=corners.map(p=>depth(cover.plane!,p)-depth(target,p)),lo=Math.min(...deltas),hi=Math.max(...deltas);
  if(hi<=epsilon)return lo>=-epsilon&&contact()>0?{face:cover.id}:null;
  if(lo>=-epsilon)return {face:cover.id};
  const polygon:Point[]=[];
  corners.forEach((a,i)=>{
    const j=(i+1)%corners.length,b=corners[j],da=deltas[i],db=deltas[j];
    if(da>=0)polygon.push(a);
    if((da>0&&db<0)||(da<0&&db>0)){
      const t=da/(da-db);polygon.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);
    }
  });
  return {face:cover.id,polygon};
}

function boxPoints(box:Bounds2):Point[]{return [[box[0],box[1]],[box[2],box[1]],[box[2],box[3]],[box[0],box[3]]];}
function planeTolerance(a:Plane,b:Plane,eps:number){return eps*(1+Math.abs(a.dx)+Math.abs(a.dy)+Math.abs(b.dx)+Math.abs(b.dy));}

function orderAndClipFaces(faces:SeamProjectedFace[],hulls:Point[][],index:BoundsIndex,epsilon:number,order:ContactOrder){
  const incoming=faces.map(()=>0),above=faces.map(()=>[] as number[]);
  const pairs:{a:number;b:number;coverA:Occluder|null;coverB:Occluder|null}[]=[];
  for(const [a,first] of faces.entries()){
    if(!first.plane)continue;
    for(const b of index.query(first.bounds,0,a)){
      const second=faces[b];if(!second.plane)continue;
      // Rigid projection preserves each source hull's vertices. Concavities
      // and holes can only shrink this candidate; the final mask uses its
      // actual rings, so even thin openings stay transparent.
      const overlap=clipConvex(hulls[a],hulls[b],0);
      if(overlap.length<3||Math.abs(polygonArea(overlap))<=epsilon*epsilon)continue;
      const tolerance=planeTolerance(first.plane,second.plane,epsilon);
      const compare=()=>order(first.id,second.id,first.front,second.front);
      const coverA=frontCoverage(first.plane,overlap,second,tolerance,()=>-compare());
      const coverB=frontCoverage(second.plane,overlap,first,tolerance,compare);
      if(!coverA&&!coverB)continue;
      pairs.push({a,b,coverA,coverB});
      if(!coverA||!coverB){
        const lower=coverA?a:b,upper=coverA?b:a;above[lower].push(upper);incoming[upper]++;
      }
    }
  }
  // Acyclic pieces paint with no mask. At a real cycle choose the face with
  // the fewest outstanding predecessors; its contrary relations remain masks.
  const queue:number[]=[],ranks=faces.map(()=>-1);
  for(let i=0;i<faces.length;i++)if(!incoming[i])queue.push(i);
  for(let count=0;count<faces.length;count++){
    if(count===queue.length){
      let next=-1;
      for(let i=0;i<faces.length;i++)if(ranks[i]<0&&(next<0||incoming[i]<incoming[next]))next=i;
      queue.push(next);
    }
    const lower=queue[count];ranks[lower]=count;
    for(const upper of above[lower])if(--incoming[upper]===0&&ranks[upper]<0)queue.push(upper);
  }
  for(const {a,b,coverA,coverB} of pairs){
    if(ranks[b]<ranks[a]&&coverA)faces[a].mask.push(coverA);
    if(ranks[a]<ranks[b]&&coverB)faces[b].mask.push(coverB);
  }
  return queue.map(i=>faces[i]);
}

export function projectSeamPaper(pose:SeamPose,graph:FoldGraph,appearance:SeamPreviewAppearance,camera:DiagramSpatialPose['camera'],center:Vec,anchors=seamPrintAnchors(graph),order:ContactOrder=()=>0){
  const {view,patterns}=appearance,colors=view.colors??defaultModelColors(),side=view.side==='back'?-1:1;
  const rotation=view.rotation+(appearance.drawingRotation??0),radians=rotation*Math.PI/180,cos=Math.cos(radians),sin=Math.sin(radians);
  const origin=projectDiagramSpatialPoint(center,camera);
  const project=(v:Vec):Vec=>{
    const p=projectDiagramSpatialPoint(v,camera),x=(p[0]-origin[0])*side,y=p[1]-origin[1];
    return [cos*x-sin*y,sin*x+cos*y,(p[2]-origin[2])*side];
  };
  const projected=pose.faces.map(f=>({id:f.face,rings:f.rings.map(ring=>ring.map(project))}));
  const points=projected.flatMap(f=>f.rings.flat()),bounds=extentOf(points);
  let nearest=-Infinity;
  // The drawing's lighting reference is the bounding box before either
  // illustration rotation; then rotate that same reference with the paper.
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const [x,y,z] of points){
    const u=cos*x+sin*y,v=-sin*x+cos*y;
    left=Math.min(left,u);right=Math.max(right,u);top=Math.min(top,v);bottom=Math.max(bottom,v);nearest=Math.max(nearest,z);
  }
  const cx=(left+right)/2,cy=(top+bottom)/2,reference=[cos*cx-sin*cy,sin*cx+cos*cy,nearest];
  const scale=Math.max(1,appearance.paper.width,appearance.paper.height);
  const print=patterns?diagramPaperPrint(patterns,graph.vertices_coords,[]):null;
  let faces:SeamProjectedFace[]=projected.map(({id,rings})=>{
    const ring=rings[0],p=ring[0],normal=normalOf(ring),front=normal[2]>0,path=ringPath(rings);
    const plane=Math.abs(normal[2])>128*Number.EPSILON?{origin:p,dx:-normal[0]/normal[2],dy:-normal[1]/normal[2]}:null;
    const base=front?colors.front:colors.back;
    const shade=view.xray?0:diagramPaperPlaneShade(normal,p,reference,scale,-(appearance.drawingRotation??0));
    const anchor=anchors[id];
    let minDepth=Infinity,maxDepth=-Infinity;
    for(const q of ring){minDepth=Math.min(minDepth,q[2]);maxDepth=Math.max(maxDepth,q[2]);}
    return {id,rings,path,front,normal,plane,bounds:extentOf(ring),minDepth,maxDepth,fill:diagramShadedPaperColor(base,shade),
      print:plane&&print?print.face(anchor.source,anchor.indices.map(i=>xy(ring[i])),path,front,view.xray?.09:1):'',mask:[]};
  });
  // Draw roughly back to front to minimize masks, then geometrically remove
  // every earlier, locally nearer face. This sort never decides strict depth.
  faces.sort((a,b)=>a.minDepth+a.maxDepth-b.minDepth-b.maxDepth||a.id-b.id);
  const banks:SeamProjectedBank[]=pose.banks.map(bank=>({bank,a:project(bank.a),b:project(bank.b),mask:[]}));
  if(!view.xray){
    const index=new BoundsIndex(faces.map(f=>f.bounds)),epsilon=Number.EPSILON*512*Math.max(scale,bounds[2]-bounds[0],bounds[3]-bounds[1]);
    const clip=(face:SeamProjectedFace,plane:Plane,box:Bounds2,firstDepth:number)=>{
      const masks:Occluder[]=[];
      for(const i of index.query(box)){
        const cover=faces[i];
        if(cover.id===face.id||!cover.plane||cover.maxDepth<firstDepth-epsilon)continue;
        const common:Bounds2=[Math.max(box[0],cover.bounds[0]),Math.max(box[1],cover.bounds[1]),Math.min(box[2],cover.bounds[2]),Math.min(box[3],cover.bounds[3])];
        const covered=frontCoverage(plane,boxPoints(common),cover,planeTolerance(plane,cover.plane,epsilon),()=>order(cover.id,face.id,cover.front,face.front));
        if(covered)masks.push(covered);
      }
      return masks;
    };
    const byId=new Map(faces.map(f=>[f.id,f]));
    // A strictly side-on face has no screen plane. Its two boundaries may
    // project to the same line at different depths, so clip each pen separately.
    for(const bank of banks){
      const face=byId.get(bank.bank.face)!;if(face.plane)continue;
      const {a,b}=bank,dx=b[0]-a[0],dy=b[1]-a[1],length2=dx*dx+dy*dy;
      if(!length2)continue;
      const slope=(b[2]-a[2])/length2,pad=scale*.005;
      const box=extentOf([a,b]);
      bank.mask=clip(face,{origin:a,dx:slope*dx,dy:slope*dy},[box[0]-pad,box[1]-pad,box[2]+pad,box[3]+pad],Math.min(a[2],b[2]));
    }
    faces=orderAndClipFaces(faces,faces.map(f=>anchors[f.id].hull.map(i=>xy(f.rings[0][i]))),index,epsilon,order);
  }
  return {faces,banks,printDefs:print?.defs.join('')??''};
}
