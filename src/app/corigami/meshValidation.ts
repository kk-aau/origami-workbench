import {polygonArea} from '../../core/polygonArea';
import {overlappingSegmentPairs} from '../../core/segmentPairs';
import type {Point} from '../../core/types';
import type {CoMesh} from './protocol';

export function check(condition:unknown, message:string): asserts condition {
  if (!condition) throw new Error('COrigami 网格无效，'+message+'。');
}
const index=(i:number,n:number)=>Number.isSafeInteger(i)&&i>=0&&i<n;
const list=(v:unknown,n?:number)=>Array.isArray(v)&&(n===undefined||v.length===n);
function tuple(v:unknown,n:number) {
  if (!Array.isArray(v)||v.length!==n) return false;
  for (const x of v) if (!Number.isFinite(x)) return false;
  return true;
}
const angle=(a:number)=>Number.isFinite(a)&&Math.abs(a)<=180;
// Upstream hinge intersections can be a few ULPs inside the border. Classify
// only the side, retaining the unsnapped coordinates for CP and diagnostics.
const rim=(x:number)=>x<=4*Number.EPSILON?0:1-x<=4*Number.EPSILON?1:null;
const key=(a:number,b:number)=>a<b?a+','+b:b+','+a;

function checkRegions({regions,grid,faceRegions,faces}:CoMesh) {
  check(Number.isSafeInteger(grid)&&grid>0,'格数必须为正整数');
  check(list(regions)&&list(faceRegions,faces.length),'区域数组缺失或与面数不符');
  for (const [i,r] of regions.entries()) {
    check(r&&['flap','river','reserved'].includes(r.kind)&&list(r.sticks)&&list(r.rects),'区域 '+i+' 类型或字段无效');
    for (const s of r.sticks) check(typeof s==='string'&&s.trim(),'区域 '+i+' 枝名无效');
    for (const rect of r.rects) {
      check(tuple(rect,4)&&rect.every(Number.isSafeInteger),'区域 '+i+' 需要整数格矩形');
      const [x,y,w,h]=rect;
      check(x>=0&&y>=0&&w>0&&h>0&&x+w<=grid&&y+h<=grid,'区域 '+i+' 矩形为空或超出原纸');
    }
  }
  for (const [i,r] of faceRegions.entries()) check(r===null||index(r,regions.length),'面 '+i+' 引用了不存在的区域');
}

function checkEdges({xy,edges,assignments,angles,shaping,baseAngles}:CoMesh) {
  check(list(assignments,edges.length)&&list(angles,edges.length),'折角、山谷类型与边数不符');
  if (shaping!==undefined) check(list(shaping,edges.length),'整形标记与边数不符');
  if (baseAngles!==undefined) check(list(baseAngles,edges.length),'基形折角与边数不符');
  const lookup=new Map<string,number>();
  const used=new Set<number>();
  for (const [i,e] of edges.entries()) {
    check(tuple(e,2)&&index(e[0],xy.length)&&index(e[1],xy.length)&&e[0]!==e[1],'边 '+i+' 顶点索引无效');
    const [a,b]=e, id=key(a,b);
    check(!lookup.has(id),'边 '+i+' 重复');
    lookup.set(id,i);
    used.add(a);
    used.add(b);
    const border=xy[a].some((x,k)=>rim(x)!==null&&rim(x)===rim(xy[b][k]));
    const t=assignments[i], d=angles[i];
    check((t==='B')===border,'边 '+i+' 纸边标记与位置不符');
    check(angle(d)&&(t==='M'?d<=0:t==='V'?d>=0:t==='F'||t==='B'?d===0:t==='U'),'边 '+i+' 线型与折角不符');
    if (baseAngles) check(angle(baseAngles[i])&&(!border||baseAngles[i]===0),'边 '+i+' 基形角度无效');
    if (shaping) check(typeof shaping[i]==='boolean'&&(!border||!shaping[i]),'边 '+i+' 整形标记无效');
  }
  check(used.size===xy.length,'存在未连接的顶点');
  return lookup;
}

function checkFaces({xy,edges,faces,assignments}:CoMesh,lookup:Map<string,number>) {
  // Each inner edge is traversed once in each direction. Never reconstruct a
  // missing side from nearby vertices, as that would change material identity.
  const sides=new Uint8Array(edges.length);
  let winding=0, total=0;
  for (const [i,f] of faces.entries()) {
    check(list(f)&&f.length>=3&&new Set(f).size===f.length,'面 '+i+' 顶点不足或重复');
    for (let j=0;j<f.length;j++) {
      const a=f[j], b=f[(j+1)%f.length];
      check(index(a,xy.length)&&index(b,xy.length),'面 '+i+' 顶点索引无效');
      const id=lookup.get(key(a,b)), side=a<b?1:2;
      check(id!==undefined,'面 '+i+' 缺少边 '+a+'–'+b);
      check(!(sides[id]&side),'面 '+i+' 在边 '+id+' 的同侧重复');
      sides[id]|=side;
    }
    const area=polygonArea(f.map(v=>xy[v]));
    winding ||= Math.sign(area);
    check(area*winding>0,'面 '+i+' 退化或绕向不一致');
    total+=area;
  }
  for (const [i,s] of sides.entries()) check(assignments[i]==='B'?s===1||s===2:s===3,'边 '+i+' 的相邻面数量不符');
  check(xy.length-edges.length+faces.length===1&&Math.abs(total-winding)<=faces.length*Number.EPSILON*4,'面未完整覆盖一张方纸');
}

const side=([x,y]:Point,b:Point,c:Point)=>Math.sign((b[0]-x)*(c[1]-y)-(b[1]-y)*(c[0]-x));
function checkIntersections({xy,edges}:CoMesh) {
  const segments=edges.map(([a,b])=>({a:xy[a],b:xy[b]}));
  for (const [i,j] of overlappingSegmentPairs(segments,0)) {
    const {a,b}=segments[i], {a:c,b:d}=segments[j];
    const shared=a===c||a===d?a:b===c||b===d?b:null;
    if (shared) {
      const u=shared===a?b:a, v=shared===c?d:c;
      if (side(shared,u,v)!==0) continue;
      if ((u[0]-shared[0])*(v[0]-shared[0])+(u[1]-shared[1])*(v[1]-shared[1])<0) continue;
    } else if (side(a,b,c)*side(a,b,d)>0||side(c,d,a)*side(c,d,b)>0) continue;
    throw new Error('COrigami 原纸边 '+i+' 与 '+j+' 重叠或相交处缺少公共顶点。');
  }
}

/** Structural and planar checks only. A folded pose may be approximate.
 * Edge-length errors are measured separately, never used as a layer proof. */
export function validateMesh(value:unknown): asserts value is CoMesh {
  check(value&&typeof value==='object'&&!Array.isArray(value),'缺少网格对象');
  const m=value as CoMesh;
  check(list(m.xy)&&m.xy.length>=4&&list(m.xyz,m.xy.length),'二维、三维顶点数不符');
  check(list(m.edges)&&m.edges.length>=4&&list(m.faces)&&m.faces.length>0,'缺少材料边或面');
  const points=new Set<string>();
  for (const [i,p] of m.xy.entries()) {
    check(tuple(p,2)&&p.every(x=>x>=0&&x<=1),'原纸顶点 '+i+' 超出单位方纸或维度无效');
    check(tuple(m.xyz[i],3),'空间顶点 '+i+' 坐标无效');
    const id=p.join(',');
    check(!points.has(id),'原纸顶点 '+i+' 重复');
    points.add(id);
  }
  checkRegions(m);
  checkFaces(m,checkEdges(m));
  checkIntersections(m);
}
