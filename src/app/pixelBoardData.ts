import {appAsset} from './webRuntime';

const frames = ['o32','t32','s32','s24','s28','o30','s30','o36','s36','s40','large'];
export const pixelBoardShapes: Readonly<Record<number,readonly string[]>> = {
  132: ['s32','s24','s20','s16'],
  140: frames,
  144: frames,
};

type XY = [number,number];
type Vertex = [x:number,y:number,foldedX:number,foldedY:number];
type Crease = [type:number,from:number,to:number];
type Region = [cell:number,polygon:XY[],stack:number[],drop:number,prepend:number[]];
type Tip = [x:number,y:number,slope:number,foldedX:number,foldedY:number,...faces:[number,number,number,number]];

export interface PixelBoardAtlas {
  n:number;
  span:number;
  shape:string;
  centers:XY[];
  angle:XY[];
  verts:(Vertex | [...Vertex,cell:number])[];
  faces:number[][];
  regions:Region[];
  cp:(Crease | [...Crease,cell:number,alternate:number])[];
  tips:Tip[];
  proof:{
    shape:string;
    paper:number;
    faces:number;
    vertices:number;
    regions:number;
    projectedEdges:number;
    materialEdges:number;
    outerArea:number;
    outline:XY[];
    states:{
      state:number;
      area:number;
      peak:number;
      pixel:number;
      displayAverage:number;
      adjacentPixels:number;
      segments:number;
      interior:number;
    }[];
    independent:number;
    neighbors:number;
    moving:number;
    hist:XY[][];
    common:number;
    flipParts:number;
  };
}

// Restore only integer indices. Fractional coordinates are read verbatim
// from the dictionary, so no floating-point deltas accumulate.
function restoreRows(rows:number[][], stride:number) {
  for (let i=stride; i<rows.length; i++) {
    const row=rows[i], previous=rows[i-stride];
    for (let j=0; j<row.length; j++) row[j]+=previous[j]??0;
  }
}

export async function decodePixelBoard(response:Response, grid:number, frame:string):Promise<PixelBoardAtlas> {
  if (!response.ok || !response.body) throw Error(`无法读取翻色板数据（${response.status}）。`);
  const stream=response.body.pipeThrough(new DecompressionStream('deflate'));
  const {version,coords,atlas}:{version:number;coords:number[];atlas:PixelBoardAtlas} =
    await new Response(stream).json();
  const {proof,verts,faces,cp,regions}=atlas;
  if (version!==1 || atlas.n!==grid || atlas.shape!==frame || proof.paper!==grid || proof.shape!==frame ||
      verts.length!==proof.vertices || faces.length!==proof.faces || regions.length!==proof.regions ||
      cp.length!==proof.common+proof.flipParts || atlas.tips.length!==256 || proof.states.length!==4 ||
      proof.neighbors!==480) throw Error('翻色板数据不完整或与所选轮廓不符。');
  restoreRows(verts,4);
  for (const vertex of verts) {
    for (let j=0; j<4; j++) vertex[j]=coords[vertex[j]];
  }
  restoreRows(faces,1);
  restoreRows(cp,1);
  for (const [,,stack] of regions) {
    for (let j=1; j<stack.length; j++) stack[j]+=stack[j-1];
  }
  return atlas;
}

export async function loadPixelBoard(grid:number, frame:string, signal?:AbortSignal):Promise<PixelBoardAtlas> {
  signal?.throwIfAborted();
  if (!pixelBoardShapes[grid]?.includes(frame)) throw Error('该等分没有所选的翻色板轮廓。');
  const url=appAsset(`pixel-board/${grid}-${frame}.bin`);
  const atlas=await decodePixelBoard(await fetch(url,{signal}),grid,frame);
  signal?.throwIfAborted();
  return atlas;
}
