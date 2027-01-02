import assert from 'node:assert/strict'
import {fixtures} from './detection-fixtures.mjs'

const outline=[[0,0,1,0,'B'],[1,0,1,1,'B'],[1,1,0,1,'B'],[0,1,0,0,'B']]
const isBorder=line=>line[4]==='B'
const distance=(x,y,[u,v,a,b])=>{
  const dx=a-u,dy=b-v
  const t=Math.max(0,Math.min(1,((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy)))
  return Math.hypot(x-u-t*dx,y-v-t*dy)
}

// Sample at uniform arclength. Splitting a detected line at additional junctions
// must not improve or reduce its score, and reversed segments are equivalent.
function coverage(source,target,tolerance,checkColor=false){
  let total=0,matched=0
  for(const [a,b,c,d,color] of source){
    const count=Math.ceil(100*Math.hypot(c-a,d-b))
    for(let i=0;i<count;i++){
      const t=(i+.5)/count
      total++
      if(target.some(line=>(!checkColor||line[4]===color)&&distance(a+(c-a)*t,b+(d-b)*t,line)<=tolerance))matched++
    }
  }
  return total?matched/total:0
}

function linesOf(doc){
  const lines=doc.segments
    ?doc.segments.map(({a,b,assignment})=>[...a,...b,assignment])
    :doc.edges_vertices.map(([a,b],i)=>[...doc.vertices_coords[a],...doc.vertices_coords[b],doc.edges_assignment[i]])
  for(const [a,b,c,d,color] of lines){
    assert([a,b,c,d].every(Number.isFinite)&&Math.hypot(c-a,d-b)>0,'端点无效')
    assert(['M','V','B','U','F','A'].includes(color),'线型无效')
  }
  return lines
}

export function measure(doc,name){
  const lines=linesOf(doc),folds=lines.filter(line=>!isBorder(line)),expected=fixtures[name].lines
  const center=folds.flatMap(([x,y,u,v])=>[[x,y],[u,v]]).filter(([x,y])=>Math.hypot(x-.5,y-.5)<.025)
  const degree=Math.max(0,...center.map(([u,v])=>center.filter(([x,y])=>Math.hypot(x-u,y-v)<1e-6).length))
  return {
    edges:lines.length,centerDegree:degree,
    outline:coverage(outline,lines.filter(isBorder),.01),
    recall:coverage(expected,folds,.025),precision:coverage(folds,expected,.025),
    signedRecall:coverage(expected,folds,.025,true),
  }
}

export function assertMatch(score){
  const details=JSON.stringify(score)
  assert(score.outline>.98&&score.centerDegree>=4,'纸边或中心交点错误 '+details)
  assert(score.recall>.85&&score.precision>.85,'折痕位置错误 '+details)
  assert(score.signedRecall>.8,'山谷分配错误 '+details)
}

// An editor may split edges, but it must retain the selected candidate's
// geometry, assignments and boundary, including short or unassigned edges.
export function assertTransferred(selected,project){
  const before=linesOf(selected),after=linesOf(project)
  assert.equal(coverage(before,after,1e-6,true),1,'导入后丢失折痕')
  assert.equal(coverage(after,before,1e-6,true),1,'导入后多出折痕')
}
