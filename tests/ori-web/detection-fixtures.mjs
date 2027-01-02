// Original, held-out UI fixtures. Never use these drawings for training.
// Run from workbench-tauri with node tests/ori-web/detection-fixtures.mjs
import fs from 'node:fs'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {crc32,deflateSync} from 'node:zlib'

const square=[[60,60],[868,60],[868,868],[60,868]]
const cross=[[0,.5,1,.5,'M'],[.5,0,.5,.5,'V'],[.5,.5,.5,1,'M']]
const x=[[0,0,1,1,'V'],[0,1,.5,.5,'M'],[.5,.5,1,0,'V']]
const grid=[.25,.5,.75].flatMap((u,i)=>[[u,0,u,1,i===1?'V':'M'],[0,u,1,u,i===1?'M':'V']])
export const fixtures={
  cross:{lines:cross},
  blank:{lines:[]},
  diagonal:{lines:x},
  star:{lines:[...cross,...x]},
  grid:{lines:[...grid,...x]},
  diamond:{lines:[...cross,[.5,0,1,.5,'M'],[1,.5,.5,1,'V'],[.5,1,0,.5,'M'],[0,.5,.5,0,'V']]},
  perspective:{lines:cross,quad:[[182,108],[1000,48],[1094,858],[80,775]],width:1176,height:936},
}

// Project the unit square onto the photographed quadrilateral (homography).
function projection([[a,b],[c,d],[e,f],[g,h]]) {
  const u=a-c+e-g,v=b-d+f-h,w=(c-e)*(h-f)-(g-e)*(d-f)
  const p=(u*(h-f)-v*(g-e))/w,q=(v*(c-e)-u*(d-f))/w
  return (x,y)=>[(a+(c-a+p*c)*x+(g-a+q*g)*y)/(1+p*x+q*y),(b+(d-b+p*d)*x+(h-b+q*h)*y)/(1+p*x+q*y)]
}
function chunk(tag,data) {
  const out=Buffer.alloc(data.length+12)
  out.writeUInt32BE(data.length)
  out.write(tag,4)
  data.copy(out,8)
  out.writeUInt32BE(crc32(out.subarray(4,-4)),out.length-4)
  return out
}
function raster({lines,quad=square,width=928,height=928}) {
  const project=projection(quad)
  const stride=1+width*3, pixels=Buffer.alloc(height*stride,255)
  for(let y=0;y<height;y++) pixels[y*stride]=0
  function stroke([a,b],[c,d],color,radius){
    const dx=c-a,dy=d-b
    for(let y=Math.floor(Math.min(b,d)-radius-1);y<Math.max(b,d)+radius+1;y++)
      for(let x=Math.floor(Math.min(a,c)-radius-1);x<Math.max(a,c)+radius+1;x++){
        const t=Math.min(1,Math.max(0,((x-a)*dx+(y-b)*dy)/(dx*dx+dy*dy)))
        const alpha=Math.min(1,radius+.5-Math.sqrt((x-a-t*dx)**2+(y-b-t*dy)**2))
        if(alpha<=0)continue
        for(let k=0;k<3;k++){
          const i=y*stride+1+3*x+k
          pixels[i]=Math.round((1-alpha)*pixels[i]+alpha*color[k])
        }
      }
  }
  for(const [a,b,c,d,mv] of lines)stroke(project(a,b),project(c,d),mv==='M'?[215,32,40]:[28,75,204],2)
  quad.forEach((point,i)=>stroke(point,quad[(i+1)%4],[15,15,15],2.5))
  const header=Buffer.alloc(13)
  header.writeUInt32BE(width)
  header.writeUInt32BE(height,4)
  header.set([8,2],8)
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}
export function drawFixtures(folder){
  fs.mkdirSync(folder,{recursive:true})
  for(const [name,fixture] of Object.entries(fixtures))fs.writeFileSync(path.join(folder,name+'.png'),raster(fixture))
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  drawFixtures(process.argv[2]||'.runtime/wio-integrate-0101/detect-qa/fixtures')
}
