// Extra "oracle" scenario for detection.mjs. The checked-in reference is an
// earlier Python prediction with warnings, not a hand-labelled ground truth.
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'

const sha=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex')
export function loadOracle(root){
  const dir=path.join(root,'vendor/cp-detect/ori-studio/crates/oristudio-cp-detect/tests/fixtures/cp-detect-oracle')
  const json=file=>JSON.parse(fs.readFileSync(path.join(dir,file),'utf8'))
  const manifest=json('manifest.json')
  const item=manifest.fixtures.find(f=>f.id==='clean-smoke')
  const image=path.join(dir,item.source_image_path)
  const ref=json(item.fold_path),report=json(item.report_path)
  assert.equal(ref.vertices_coords.length,item.expected_vertices)
  assert.equal(ref.edges_vertices.length,item.expected_edges)
  assert.equal(report.status,item.expected_status)
  assert.equal(report.checkpoint.id,manifest.detector_checkpoint_id)
  assert.equal(sha(image),'d59da664832a42012cace772d768cf15fa54d317d9f884bc71721afee6098112')
  const {processed_size:[w,h],transform:{target_quad:quad}}=ref.cp_detector.rectification
  // The reference stores normalized image coordinates, with margin. Map the
  // recorded 32..991 target pixel centres to the browser FOLD's unit square.
  const [[x0,y0],,[x1,y1]]=quad
  assert.deepEqual(quad,[[x0,y0],[x1,y0],[x1,y1],[x0,y1]])
  const coords=ref.vertices_coords.map(([x,y])=>[(x*(w-1)-x0)/(x1-x0),(y*(h-1)-y0)/(y1-y0)])
  return {image,ref:{...ref,vertices_coords:coords},span:x1-x0,source:{
    inputSha256:sha(image),referenceSha256:sha(path.join(dir,item.fold_path)),
    checkpoint:report.checkpoint.id,referenceStatus:report.status,referenceWarnings:ref.cp_detector.warnings.map(w=>w.code),
    target:quad,referenceAssignments:ref.cp_detector.summary.assignment_counts,
  }}
}

function lines(fold){
  return fold.edges_vertices.map(([i,j],n)=>{
    const [x,y]=fold.vertices_coords[i],[a,b]=fold.vertices_coords[j]
    const dx=a-x,dy=b-y,length=Math.hypot(dx,dy)
    assert(Number.isFinite(length)&&length>0)
    return {x,y,u:dx/length,v:dy/length,length,type:fold.edges_assignment[n]}
  })
}

// Length-weighted samples (spacing <= 1 reference pixel). Nearest-segment
// matches must be within 8 degrees to avoid counting crossing strokes.
function match(source,target,tolerance,withAssignment=false){
  let total=0,matched=0
  for(const s of source){
    if(withAssignment&&!['M','V'].includes(s.type))continue
    const candidates=target.filter(t=>(!withAssignment||t.type===s.type)&&Math.abs(s.u*t.u+s.v*t.v)>=Math.cos(8*Math.PI/180))
    const count=Math.ceil(s.length*1024),step=s.length/count
    total+=s.length
    for(let i=0;i<count;i++){
      const x=s.x+s.u*step*(i+.5),y=s.y+s.v*step*(i+.5)
      if(candidates.some(t=>{
        const dx=x-t.x,dy=y-t.y
        const d=Math.max(0,Math.min(t.length,dx*t.u+dy*t.v))
        return Math.hypot(dx-d*t.u,dy-d*t.v)<=tolerance
      }))matched+=step
    }
  }
  assert(total>0)
  return Number((matched/total).toFixed(6))
}

export function compareOracle({ref,span},actual){
  const source=lines(ref),target=lines(actual)
  const internal=lines=>lines.filter(l=>l.type!=='B')
  const a=internal(source),b=internal(target)
  const agreement=[2,4,8].map(px=>({
    px,referenceCovered:match(a,b,px/span),candidateCovered:match(b,a,px/span),
    assignedReferenceCovered:match(a,b,px/span,true),
  }))
  const counts={}
  for(const {type} of target)counts[type]=(counts[type]||0)+1
  return {vertices:actual.vertices_coords.length,edges:target.length,counts,agreement}
}

export async function verifyOracleEditor(page,project,review=true){
  const canvas=page.locator('svg.crease-canvas:visible')
  const bg=canvas.locator('image[data-background-image=true]')
  await canvas.waitFor()
  if(review){
    await bg.waitFor()
    assert.equal(project.background.name,'检测底图')
    assert.equal(await bg.getAttribute('opacity'),'0.5')
    assert.equal(await bg.getAttribute('href'),project.background.dataUrl)
  }else assert.equal(await bg.count(),0)
  const drawn=await canvas.locator('[data-segment] line[data-crease-stroke]').evaluateAll(lines=>lines
    .filter(el=>el.checkVisibility({visibilityProperty:true,opacityProperty:true})&&getComputedStyle(el).stroke!=='none')
    .map(el=>[el.parentElement.dataset.segment,el.parentElement.dataset.assignment]))
  assert.deepEqual(drawn.sort(),project.segments.map(s=>[s.id,s.assignment]).sort())
  return {visible:drawn.length,segments:project.segments.length,background:project.background?.name,opacity:project.background?.opacity}
}
