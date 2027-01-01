import type {Doc} from '../core/types';
import {cubeExtrusion,cubeTopFaces} from './cubeExtrusion';
import {orthogonalTerrain,terrainSize,terrainTopFaces} from './orthogonalTerrain';
import {reliefTitle,type ReliefDesign} from './reliefDesign';
import {reliefStats} from './reliefGrid';
import {verifyRelief} from './reliefVerification';
import {voxelFold} from './voxelFold';
import {voxelPlan,type Construction,type VoxelLayout,type VoxelStep} from './voxelPlan';
import {floatingRoots} from './voxelSupport';
import {verifyVoxels} from './voxelVerification';
import {reliefLayerStats} from './reliefLayerStats';

export type ReliefInput=Pick<ReliefDesign,'grid'|'paperWidth'|'forceTerrain'|'strategy'>;
interface Route {method?:Construction;layout?:VoxelLayout;terrain:boolean;referenceArea?:number}
export function reliefRoute({grid,forceTerrain,strategy}:ReliefInput):Route{
  if(forceTerrain&&(strategy||grid.gaps))throw Error('正交地形只接受实心列。请改用逐块凸出、共用褶带或共用侧面。');
  if(forceTerrain)return {terrain:true};
  if(grid.gaps&&floatingRoots(grid).length)return {terrain:false,method:'supported'};
  if(strategy||grid.gaps)return {terrain:false,method:strategy??'side'};
  const {max}=reliefStats(grid);
  if(!max)return {terrain:false};
  // Use the same comparison for broad terraces, stairs and isolated stacks.
  // Terrain coordinates count half units along both axes.
  const layout=voxelPlan(grid,'block');
  const {cols,rows}=terrainSize(grid);
  const referenceArea=cols*rows/4;
  if(max>1&&layout.cols*layout.rows>referenceArea)return {terrain:true};
  return {method:'block',terrain:false,layout,referenceArea:max>1?referenceArea:undefined};
}
export interface BlockGroup {width:number;depth:number;height:number;count:number}
export function batchGroups(step:VoxelStep){
  const groups=new Map<string,BlockGroup>();
  const faces=new Map(step.cubes.map(c=>[c.j*step.width+c.i,c]));
  for(const rect of step.rects){
    const {left,right,top,bottom}=rect;
    const face=faces.get(top*step.width+left);
    if(!face)throw Error('凸台没有对应的承载面。');
    const dimensions=[1,1,1];
    dimensions[Math.abs(face.u)-1]=right-left;
    dimensions[Math.abs(face.v)-1]=bottom-top;
    const key=dimensions.join('x');
    const [width,depth,height]=dimensions;
    const group=groups.get(key)??{width,depth,height,count:0};
    group.count++;
    groups.set(key,group);
  }
  return [...groups.values()].sort((a,b)=>b.width*b.depth*b.height-a.width*a.depth*a.height);
}
export function reliefPlan(input:ReliefInput){
  const {grid}=input;
  const {method,terrain,layout,referenceArea}=reliefRoute(input);
  if(method){
    const {cols,rows,steps}=layout??voxelPlan(grid,method);
    return {method,terrain,referenceArea,nodes:(cols*4+1)*(rows*4+1),cols,rows,batches:steps.length};
  }
  const {cols,rows}=terrain?terrainSize(grid):{cols:6*grid.width+4,rows:6*grid.height+4};
  return {method,terrain,referenceArea,nodes:(cols+1)*(rows+1),cols,rows,batches:0};
}

export function generateRelief(input:ReliefInput){
  const {grid,paperWidth}=input;
  const {method,terrain,layout,referenceArea}=reliefRoute(input);
  const extrusion=method?voxelFold(grid,method,paperWidth,undefined,layout):undefined;
  const doc=extrusion?.doc??(terrain?orthogonalTerrain:cubeExtrusion)(grid,paperWidth);
  const tops=extrusion?.tops??(terrain?terrainTopFaces:cubeTopFaces)(grid,paperWidth);
  doc.name=reliefTitle(grid,method);
  const verified=extrusion?verifyVoxels(doc,grid,extrusion.unit,extrusion.plan.margin,extrusion.plan.steps[0]):verifyRelief(doc,grid,tops);
  // Cube pleats can span several crossing lines. Hand the same junctions
  // and hinge angles to CP, FOLD, SVG and both receiving workspaces.
  if(!terrain){
    const {vertices_coords,edges_vertices,edges_foldAngle,edges_assignment}=verified.graph;
    doc.segments=edges_vertices.map(([a,b],i)=>({
      id:'cube-'+i,a:vertices_coords[a],b:vertices_coords[b],
      angle:edges_foldAngle[i],assignment:edges_assignment[i],
    }));
  }
  const paths=reliefPaths(doc);
  const creaseCount=verified.graph.edges_assignment.filter(a=>a!=='B').length;
  const material=doc.paper.width*doc.paper.height/(verified.unit*verified.unit);
  return {terrain,method,doc,tops,verified,paths,creaseCount,material,referenceArea,
    layers:reliefLayerStats(verified,grid),
    blocks:extrusion?.plan.steps.map(batchGroups)??[],
    supports:extrusion?.plan.steps[0]?.supports??[],
    supportAxis:extrusion?.plan.steps[0]?.supportAxis??'x',
    batches:extrusion?.plan.steps.map(s=>s.cubes.length)??[]};
}
export type ReliefFold=ReturnType<typeof generateRelief>;
export type ReliefResponse={fold:ReliefFold}|{error:string};

export function reliefPaths(doc:Doc){
  // Group collinear style runs into a few SVG paths so the preview has
  // a bounded DOM even when the CP contains many thousands of hinges.
  const groups=new Map<number,string[]>();
  for(const {a,b,angle} of doc.segments){
    const value=angle??0;
    if(!groups.has(value))groups.set(value,[]);
    groups.get(value)!.push('M'+a+'L'+b);
  }
  const paths=[...groups].map(([angle,parts])=>({angle,d:parts.join('')})).sort((a,b)=>a.angle-b.angle);
  const border=paths.findIndex(p=>!p.angle);
  if(border>=0)paths.push(...paths.splice(border,1));
  return paths;
}
