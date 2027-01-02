// Manual clean-smoke runs use the same independent Worker and real editor as oracle.
import assert from 'node:assert/strict'

function checkMeasurement(candidate,vertices,lines){
  const m=candidate.measurement
  assert.equal(candidate.measuredLines,lines)
  assert.deepEqual([m.lines,m.vertices,m.observed,m.fitted],[lines,vertices,vertices,vertices])
  // The measured paper scale is fitted from this image, distinct from the 960 px crop span.
  assert(Math.abs(m.pixelsPerUnit-958.708)<.001)
}

function checkGraph(source,solution,added=0){
  const a=JSON.parse(source),b=JSON.parse(solution)
  assert.equal(a.vertices_coords.length,b.vertices_coords.length)
  const movement=Math.max(...a.vertices_coords.map(([x,y],i)=>{
    const [u,v]=b.vertices_coords[i]
    return Math.hypot(x-u,y-v)
  }))
  const edges=fold=>new Map(fold.edges_vertices.map(([i,j],k)=>[
    [Math.min(i,j),Math.max(i,j)].join('-'),[fold.edges_assignment[k],fold.edges_foldAngle[k]],
  ]))
  const before=edges(a),after=edges(b)
  assert.equal(before.size,a.edges_vertices.length)
  assert.equal(after.size,b.edges_vertices.length)
  assert.equal(after.size,before.size+added)
  for(const [key,value] of before)assert.deepEqual(after.get(key),value,'原线端点、山谷或折角改变 '+key)
  for(const [key,[type]] of after)if(!before.has(key))assert(['M','V'].includes(type))
  return movement
}

export async function solveOracle({dialog,button,click,ready,trace,shot,detected,events,model,supplement}){
  const builtin=model==='builtin',originalEdges=builtin?100:95
  const raw='原始识别',approx='近似求解结果',extra='补线近似求解结果'
  const radio=name=>dialog.getByRole('radio',{name,exact:true})
  const canvas=dialog.getByRole('img',{name:'检测到的折痕图预览'})
  const proposal=detected.supplement
  assert.equal(detected.edges,originalEdges)
  assert.equal(detected.topology.blocked,false)
  assert.equal(detected.topology.repairSites,builtin?9:6)
  assert(events.some(e=>e.progress?.stage==='measure'))
  assert.equal(events.some(e=>e.op==='solve'),false)
  assert.equal(!!proposal,builtin)
  assert.equal(await button('试算补线').isVisible(),builtin)
  assert.equal(await radio(extra).count(),0)
  checkMeasurement(detected,builtin?57:54,builtin?76:69)
  if(builtin){
    assert(events.some(e=>e.progress?.stage==='supplement'&&e.progress.loaded===4))
    assert.deepEqual([proposal.added,proposal.repairSites],[2,7])
    checkMeasurement(proposal,57,78)
    assert(checkGraph(detected.fold,proposal.fold,2)<1/960)
  }else assert(!events.some(e=>e.progress?.stage==='supplement'))

  async function preview(label,result,hasChoice=true){
    const isExtra=label===extra,source=isExtra?proposal:detected
    const caption=isExtra?'补线 · '+approx:label
    assert.equal(await dialog.locator('.cp-detect-pair figcaption').last().innerText(),caption+' · '+result.edges+' 条边')
    const pixels=await canvas.evaluate(c=>window.previewSignature(c.getContext('2d').getImageData(0,0,c.width,c.height)))
    assert.deepEqual(pixels,result.preview,'显示的画布与所选线程预览不符')
    const status=await dialog.locator('.cp-detect-solve [role=status]').innerText()
    assert(status.includes((isExtra?proposal.repairSites:detected.topology.repairSites)+' 处拓扑问题'))
    assert(status.includes('已测量 '+source.measuredLines+' 段图像线条'))
    assert.equal(status.includes('近似解'),label!==raw)
    assert.equal(status.includes('另含 2 段补线'),isExtra)
    if(hasChoice){
      assert(await radio(label).isChecked())
      assert(await button(isExtra?'导入补线候选':'导入'+label).isVisible())
      assert.equal(await button('导入精确求解结果').count(),0)
    }
  }
  async function solve(add,fromSupplement=false){
    const start=(await trace()).length
    await click(add?'试算补线':fromSupplement?'求解原始识别':'精确求解')
    await ready()
    const replies=(await trace()).slice(start)
    const requests=replies.filter(e=>e.event==='submit')
    assert.equal(requests.length,1)
    const [req]=requests
    assert.deepEqual([req.op,req.mode,req.originalInput,req.supplementInput],['solve','manual',!add,add])
    assert.equal(req.preserveGraph,add?proposal.fold:undefined)
    assert.equal(req.sourceFold,detected.fold)
    const result=replies.find(e=>e.event==='result'&&e.op==='solve'&&e.id===req.id&&e.worker===req.worker)
    assert(result?.ok&&result.exact===false,result?.text)
    assert.equal(result.edges,add?102:originalEdges)
    assert.equal(result.movementLimit,.01)
    assert(result.maxMovement>0&&result.maxMovement<=result.movementLimit)
    const distance=checkGraph(add?proposal.fold:detected.fold,result.fold)
    assert(distance>0&&distance<=result.movementLimit,'实际顶点位移超限')
    assert(Math.abs(distance-result.maxMovement)<.000001,'报告与实际顶点位移不符')
    if(builtin&&!add){
      assert(replies.some(e=>e.progress?.stage==='refit'))
      assert.equal(result.refitted,true)
      assert(Math.abs(result.maxMovement-.008994)<.000001)
      assert.match(result.text,/保留原有折线/)
    }
    assert.notDeepEqual(result.preview,detected.preview)
    await preview(add?extra:approx,result)
    await shot(add?'supplement':'solution')
    return result
  }
  await preview(raw,detected,false)
  const solution=await solve(false)
  assert.equal(await radio(extra).count(),0)
  assert.equal(await button('试算补线').isVisible(),builtin)
  await radio(raw).check()
  await preview(raw,detected)
  await radio(approx).check()
  await preview(approx,solution)
  const summary={maxMovement:solution.maxMovement,movementLimit:solution.movementLimit,refitted:solution.refitted}
  if(supplement){
    const added=await solve(true)
    assert.notDeepEqual(added.preview,solution.preview)
    assert(checkGraph(detected.fold,added.fold,2)<=added.movementLimit)
    assert.equal(await button('精确求解').count(),0)
    const repeated=await solve(false,true)
    assert.deepEqual(repeated.preview,solution.preview)
    assert(await radio(extra).isEnabled())
    await radio(raw).check()
    await preview(raw,detected)
    await radio(approx).check()
    await preview(approx,solution)
    await radio(extra).check()
    await preview(extra,added)
    summary.supplement={added:proposal.added,maxMovement:added.maxMovement,repairSites:proposal.repairSites}
    return {chosen:added,summary}
  }
  return {chosen:solution,summary}
}
