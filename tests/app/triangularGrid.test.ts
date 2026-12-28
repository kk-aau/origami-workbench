import test from 'node:test';
import assert from 'node:assert/strict';
import type {Doc,Point,Segment} from '../../src/core/types';
import {upgradeProject} from '../../src/core/project';
import {getGridReferenceBounds,getPaperBounds,paperOutline} from '../../src/app/paper';
import {createPaperShape,preparePaperShapeChange} from '../../src/app/paperShapes';
import {paperGridGeometry,gridLatticeNodes,gridLineFamilies,triangularGridTile,triangularGridPaths} from '../../src/app/gridGeometry';
import {diagramGridAxes,diagramGridIsNode,diagramGridPaths} from '../../src/app/diagramGrid';
import {diagramGridLineIntersections} from '../../src/app/diagramDrawingTools';
import {creaseGridSnapPoint,creaseGridRayIntersections,snapCreaseDrawingPoint,type CreaseDrawingSnapGrid} from '../../src/app/creaseDrawingSnap';
import {restrictedDrawingPoint,appendRestrictedDrawing} from '../../src/app/restrictedDrawing';
import {blankDoc,line} from '../../src/app/state';

const close=(a:Point,b:Point)=>assert.ok(Math.hypot(a[0]-b[0],a[1]-b[1])<1e-8,`${a} != ${b}`);
const bounds={x:-12,y:7,width:200,height:80};
const triangle=()=>paperGridGeometry(bounds,10,{pattern:'triangular'});
const shown=(grid=triangle()):CreaseDrawingSnapGrid=>({visible:true,scope:'canvas',snap:grid.snap,lattice:grid});
const anchors=(grid=triangle())=>({vertices:[],centers:[],grid:{origin:grid.origin,step:grid.stepX,stepY:grid.stepY,pattern:'triangular' as const,rotation:grid.rotation}});
const sheetGrid=(doc:Doc,divisions:number)=>paperGridGeometry(getGridReferenceBounds(doc,'triangular'),divisions,{pattern:'triangular',rotation:47},paperOutline(doc).ring);

test('explicit rectangle changes retain the new origin through boundary edits and project reload, independently of square rotation',()=>{
  const initial=blankDoc(),doc=preparePaperShapeChange(initial,createPaperShape('rectangle',[2,1])).doc;
  const reference={x:0,y:75,width:300,height:150};
  assert.deepEqual(getPaperBounds(doc),reference);
  assert.equal(preparePaperShapeChange(doc,createPaperShape('rectangle',[2,1])).doc,doc);
  for(const stage of [doc,{...doc,segments:[]},{...doc,segments:initial.segments},upgradeProject(JSON.parse(JSON.stringify(doc)))]){
    assert.deepEqual(getGridReferenceBounds(stage,'triangular'),reference);
    assert.deepEqual(getGridReferenceBounds(stage,'square'),reference,'both formats retain the saved paper origin');
    const grid=sheetGrid(stage,5);
    assert.equal(grid.rotation,0);assert.deepEqual(grid.origin,[0,75]);
    assert.deepEqual([0,1,2,3,4,5].map(row=>grid.origin[1]+row*grid.stepY),[75,105,135,165,195,225]);
  }
  assert.equal(getGridReferenceBounds({...doc,paper:{width:300,height:120}},'triangular').y,0);
  assert.equal(getGridReferenceBounds({...doc,metadata:{triangularGridReference:{...reference,x:Infinity}}},'triangular').y,0);
  assert.equal(preparePaperShapeChange(doc,createPaperShape('square')).doc.metadata,undefined);
  assert.equal(preparePaperShapeChange(doc,createPaperShape('triangle')).doc.metadata,undefined);
});

test('every division on all three or six sides is a drawn node, including odd counts and transformed split boundaries',()=>{
  for(const sides of [3,6]){
    const paper=preparePaperShapeChange(blankDoc(),createPaperShape(sides===3?'triangle':'regular')).doc;
    assert.equal(sheetGrid(paper,4).rotation,sides===3?0:30);
    for(const degrees of [0,17,30,90]){
      const angle=degrees*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle);
      const transform=([x,y]:Point):Point=>degrees===0?[x,y]:[x*c+y*s-420,x*s-y*c+93];
      const edges=paper.segments.map(e=>({a:transform(e.a),b:transform(e.b)}));
      const segments=degrees===0?paper.segments:edges.flatMap(({a,b})=>{
        const split:Point=[.7*a[0]+.3*b[0],.7*a[1]+.3*b[1]];
        return [line(split,a,'B'),line(split,b,'B')];
      }).reverse();
      const doc={...paper,segments},before=structuredClone(doc);
      for(const divisions of [3,4]){
        const grid=sheetGrid(doc,divisions),axes=gridLineFamilies(grid);
        const reversed=sheetGrid({...doc,segments:segments.map(e=>({...e,a:e.b,b:e.a})).reverse()},divisions);
        assert.deepEqual(reversed.origin,grid.origin);assert.equal(reversed.rotation,grid.rotation);assert.equal(reversed.stepX,grid.stepX);
        const refs=anchors(grid),bounded={...refs,grid:{...refs.grid,bounds:getPaperBounds(doc)}};
        for(const {a,b} of edges){
          assert.ok(Math.abs(Math.hypot(b[0]-a[0],b[1]-a[1])-divisions*grid.stepX)<1e-8);
          assert.ok(axes.some(({normal:[x,y]})=>Math.abs((b[0]-a[0])*x+(b[1]-a[1])*y)<1e-8));
          for(let k=0;k<=divisions;k++){
            const p:Point=[a[0]+k*(b[0]-a[0])/divisions,a[1]+k*(b[1]-a[1])/divisions],pointer:Point=[p[0]+.01,p[1]-.01];
            close(grid.snap(pointer),p);close(creaseGridSnapPoint(pointer,shown(grid))!,p);
            close(restrictedDrawingPoint(pointer,.05,bounded)!,p);
            assert.equal(diagramGridIsNode(p,grid,1e-8),true);
            for(const {normal:[x,y],step} of axes){
              const projection=((p[0]-grid.origin[0])*x+(p[1]-grid.origin[1])*y)/step;
              assert.ok(Math.abs(projection-Math.round(projection))<1e-8);
            }
          }
        }
      }
      assert.deepEqual(doc,before);
    }
  }
});

test('irregular, open, branched and perforated sheets keep the fixed grid even at a regular aspect ratio',()=>{
  const doc=preparePaperShapeChange(blankDoc(),createPaperShape('regular')).doc;
  const edges=doc.segments,first=edges[0],bend:Point=[(first.a[0]+first.b[0])/2,(first.a[1]+first.b[1])/2+.01];
  const hole:Point[]=[[100,100],[130,100],[100,130]];
  const variants=[edges.slice(1),[...edges,line(first.a,[150,150],'B')],[...edges,...hole.map((a,i)=>line(a,hole[(i+1)%3],'B'))],
    [line(first.a,bend,'B'),line(bend,first.b,'B'),...edges.slice(1)],
    edges.map(edge=>({...edge,a:[edge.a[0]*1.02,edge.a[1]] as Point,b:[edge.b[0]*1.02,edge.b[1]] as Point}))];
  for(const segments of variants){
    const grid=sheetGrid({...doc,segments},4);
    assert.equal(grid.rotation,0);assert.deepEqual(grid.origin,[0,0]);assert.equal(grid.stepY,75);
  }
});

test('a finite reference and a construction ray hit the rotated vertical family between hexagon nodes',()=>{
  const doc=preparePaperShapeChange(blankDoc(),createPaperShape('regular')).doc,grid=sheetGrid(doc,4);
  const [x,y]=grid.origin,target:Point=[x+grid.stepY,y+5],pointer:Point=[target[0]+.01,target[1]];
  const segment=line([x,y+5],[x+2*grid.stepY,y+5],'A');
  assert.equal(diagramGridIsNode(target,grid,.1),false);
  close(creaseGridRayIntersections(pointer,segment.a,shown(grid),.05)[0],target);
  close(restrictedDrawingPoint(pointer,.05,{...anchors(grid),segments:[segment]})!,target);
  assert.equal(restrictedDrawingPoint(pointer,.05,{...anchors(grid),segments:[{...segment,b:[x+2,y+5]}]}),null);
  const clipped={...anchors(grid).grid,bounds:getPaperBounds(doc),contains:()=>false};
  assert.equal(restrictedDrawingPoint(pointer,.05,{...anchors(grid),grid:clipped,segments:[segment]}),null);
});

test('triangular paper grid keeps equilateral sides on rectangular paper and has only three real line families',()=>{
  const grid=triangle(),h=8,s=2*h/Math.sqrt(3);
  assert.equal(grid.stepX,s);assert.equal(grid.stepY,h);
  const axes=gridLineFamilies(grid);
  assert.deepEqual(axes.map(a=>a.angle),[0,60,-60]);
  for(const family of axes){assert.ok(Math.abs(Math.hypot(...family.normal)-1)<1e-12);assert.equal(family.step,h);}
  assert.deepEqual(diagramGridAxes(grid,2),axes,'legacy diagonal spacing must not add square axes');
  assert.deepEqual(gridLineFamilies({...grid,diagonal:true,diagonalAngle:22.5}),axes,'square diagonal flag cannot distort triangular tiling');
  const stretched=paperGridGeometry({...bounds,height:360},10,{pattern:'triangular'});
  assert.equal(stretched.stepY,36);assert.equal(stretched.stepX,72/Math.sqrt(3));
  assert.equal(paperGridGeometry({...bounds,width:360},10,{pattern:'triangular'}).stepX,s,'paper width does not stretch the equilateral cells');
  const square=paperGridGeometry({x:0,y:0,width:300,height:300},4,{pattern:'triangular'});
  assert.deepEqual([0,1,2,3,4].map(row=>row*square.stepY),[0,75,150,225,300]);
});

test('six nearest neighbours form a regular hexagon and all triangle nodes lie on the painted families',()=>{
  const grid=triangle(),[ox,oy]=grid.origin,nodes=gridLatticeNodes(grid.origin,grid),families=gridLineFamilies(grid);
  const ring=nodes.filter(p=>Math.abs(Math.hypot(p[0]-ox,p[1]-oy)-grid.stepX)<1e-8);
  assert.equal(ring.length,6);
  const angles=ring.map(p=>Math.atan2(p[1]-oy,p[0]-ox)).sort((a,b)=>a-b);
  for(let i=0;i<6;i++)assert.ok(Math.abs((angles[(i+1)%6]-angles[i]+2*Math.PI)%(2*Math.PI)-Math.PI/3)<1e-8);
  for(const node of nodes)for(const {normal,step} of families){const index=((node[0]-ox)*normal[0]+(node[1]-oy)*normal[1])/step;assert.ok(Math.abs(index-Math.round(index))<1e-8);}
});

test('triangular snapping uses staggered nodes, including negative rows, without rectangular phantom nodes',()=>{
  const grid=triangle(),[ox,oy]=grid.origin,h=grid.stepY;
  for(const row of [-3,-1,0,1,4]){
    const target:Point=[ox+grid.stepX*(2+row/2),oy+row*h],pointer:Point=[target[0]+.03,target[1]-.02];
    close(grid.snap(pointer),target);close(creaseGridSnapPoint(pointer,shown(grid))!,target);close(restrictedDrawingPoint(pointer,.1,anchors(grid))!,target);
    assert.equal(diagramGridIsNode(target,grid,1e-8),true);
  }
  const phantom:Point=[ox,oy+h];
  assert.equal(diagramGridIsNode(phantom,grid,.1),false);
  assert.equal(restrictedDrawingPoint(phantom,.1,anchors(grid)),null);
  assert.ok(Math.hypot(...grid.snap(phantom).map((v,i)=>v-phantom[i]))>1);
});

test('triangle node and finite crease crossings use the same actual grid axes',()=>{
  const grid=paperGridGeometry({x:0,y:0,width:200,height:80},10,{pattern:'triangular'}),target:Point=[6,6*Math.sqrt(3)];
  const segment:Segment={id:'vertical-reference',a:[6,1],b:[6,30],assignment:'M',angle:0};
  const pointer:Point=[target[0]+.02,target[1]-.01],options={enabled:true,radius:.1,points:[],segments:[segment],projectToSegments:false,grid:shown(grid)};
  const snapped=snapCreaseDrawingPoint(pointer,options);assert.equal(snapped.kind,'grid-intersection');close(snapped.point,target);
  close(restrictedDrawingPoint(pointer,.1,{...anchors(grid),segments:[segment]})!,target);
  assert.deepEqual(diagramGridLineIntersections([20,5],[{a:[0,5],b:[40,5]}],grid,.1),[],'triangular grid has no vertical x=20 grid line');
  assert.equal(snapCreaseDrawingPoint(pointer,{...options,segments:[{...segment,b:[6,5]}]}).kind,'none','extensions cannot create grid intersections');
  assert.equal(snapCreaseDrawingPoint(pointer,{...options,grid:{...options.grid,visible:false}}).kind,'none');
  assert.equal(snapCreaseDrawingPoint(pointer,{...options,grid:{...options.grid,scope:'paper',contains:()=>false}}).kind,'none');
});

test('fixed purple construction rays snap only to painted triangle grid lines',()=>{
  const grid=paperGridGeometry({x:0,y:0,width:200,height:80},10,{pattern:'triangular'}),target:Point=[2*grid.stepX-4/Math.sqrt(3),4],pointer:Point=[target[0]+.02,4];
  close(creaseGridRayIntersections(pointer,[3,4],shown(grid),.1)[0],target);
  assert.deepEqual(creaseGridRayIntersections([20.01,4],[3,4],shown(grid),.1),[]);
  assert.deepEqual(creaseGridRayIntersections(pointer,[3,4],{...shown(grid),scope:'off'},.1),[]);
});

test('triangle restricted drawing honours paper masks and commits circles without altering reference creases',()=>{
  const grid=paperGridGeometry({x:0,y:0,width:200,height:80},10,{pattern:'triangular'}),doc=blankDoc('三角网格',200,80);
  doc.segments.push(line([6,1],[6,30],'M'));const before=structuredClone(doc),a:Point=[grid.stepX/2,grid.stepY],b:Point=[6,6*Math.sqrt(3)];
  const refs={...anchors(grid),segments:doc.segments,grid:{...anchors(grid).grid,bounds:{x:0,y:0,width:200,height:80},contains:(p:Point)=>p[0]>=0&&p[1]>=0}};
  assert.equal(restrictedDrawingPoint(a,.1,{...refs,grid:{...refs.grid,contains:()=>false}}),null);
  const result=appendRestrictedDrawing(doc,'circle',a,b,.1,refs,'M');
  assert.deepEqual(doc,before);assert.deepEqual(result.segments,before.segments);
  const circle=result.objects!.find(o=>o.kind==='circle');assert.ok(circle&&circle.kind==='circle');close(circle.center,a);assert.ok(Math.abs(circle.radius-Math.hypot(a[0]-b[0],a[1]-b[1]))<1e-8);
  assert.throws(()=>restrictedDrawingPoint([0,0],100,anchors(paperGridGeometry({x:0,y:0,width:1,height:1},1000,{pattern:'triangular'}))),/过密/);
});

test('periodic triangle tile and clipped paths match the exact same 0/60/120 degree lattice',()=>{
  const grid=triangle(),tile=triangularGridTile(grid);assert.equal(tile.width,16/Math.sqrt(3));assert.equal(tile.height,grid.stepY*2);
  assert.equal(tile.path,`M0 0H${tile.width}M0 ${grid.stepY}H${tile.width}M0 ${grid.stepY*2}H${tile.width}M0 0L${tile.width} ${grid.stepY*2}M${tile.width} 0L0 ${grid.stepY*2}`);
  const paths=triangularGridPaths(bounds,grid),matches=[...paths.matchAll(/M([^ ]+) ([^L]+)L([^ ]+) ([^M]+)/g)].map(m=>m.slice(1).map(Number));
  assert.ok(matches.length>10&&matches.length<100);
  for(const [x1,y1,x2,y2] of matches){
    for(const [x,y] of [[x1,y1],[x2,y2]])assert.ok(x>=bounds.x-1e-8&&x<=bounds.x+bounds.width+1e-8&&y>=bounds.y-1e-8&&y<=bounds.y+bounds.height+1e-8);
    const angle=Math.atan2(Math.abs(y2-y1),Math.abs(x2-x1))*180/Math.PI;assert.ok(Math.abs(angle)<1e-8||Math.abs(angle-60)<1e-8);
    assert.ok(gridLineFamilies(grid).some(({normal,step})=>{const a=((x1-bounds.x)*normal[0]+(y1-bounds.y)*normal[1])/step,b=((x2-bounds.x)*normal[0]+(y2-bounds.y)*normal[1])/step;return Math.abs(a-Math.round(a))<1e-8&&Math.abs(a-b)<1e-8;}));
  }
  assert.deepEqual(diagramGridPaths(bounds,grid),{major:paths,minor:'',diagonal:''});
});
