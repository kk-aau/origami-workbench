import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {parseNumberOrigami} from '../../src/app/numberOrigami'
import {readNumberDesign} from '../../src/app/numberOrigamiPaper'
import {analyzeNumberOrigami} from '../../src/app/numberOrigamiAnalysis'
import {flatFoldPublication} from '../../src/app/flatFoldPublication'
import {exportDocument,importDocument} from '../../src/core/formats'
import type {FoldGraph} from '../../src/core/types'
import {flatExactProof} from '../../src/core/flatExactProof'
import {walkExactCoverage} from '../../src/core/modelExactTopology'
import {solveConcaveLayerCandidate} from '../../src/core/concaveLayerCandidate'
import {exactCheck} from './area'

const hash=(input:string|Buffer)=>createHash('sha256').update(input).digest('hex')
/** Verify an exported design together with its original-coordinate CP. */
export function replayNumberDesign(bytes:Buffer,requireAngle=false){
 const project=bytes.toString('utf8').replace(/^\uFEFF/,'')
 const orig=JSON.parse(project)
 const doc=importDocument(project,'json').doc
 const replay=readNumberDesign(doc)
 assert(replay,'工程的折痕、显色、精确坐标或层序记录无效')
 const {model}=replay
 const {text:target,divisions:n,rows}=model
 assert.deepEqual(rows,parseNumberOrigami(target).rows)
 assert.equal(model.surface.width,15);assert.equal(model.surface.height,5)
 assert.equal(doc.paper.width,n*10);assert.equal(doc.paper.height,n*10)
 assert.deepEqual(doc.flatFold,model.doc.flatFold,'起始面变动')
 assert.deepEqual(doc.metadata?.paperPatterns,model.doc.metadata?.paperPatterns,'纸面颜色变动')
 assert.deepEqual(orig.metadata.numberOrigami,doc.metadata?.numberOrigami)
 const segments=({segments}:typeof doc)=>segments.map(({a,b,angle,assignment})=>[...a,...b,angle,assignment])
 assert.deepEqual(segments(orig),segments(doc))
 const saved=importDocument(exportDocument(doc,'json').text,'json').doc
 assert.deepEqual(saved.metadata,doc.metadata);assert.deepEqual(saved.flatFold,doc.flatFold)
 const cp=exportDocument(doc,'cp',{cpCoordinates:'original'}).text
 const raw=importDocument(cp,'cp').doc
 assert.deepEqual(segments(raw),segments(doc))
 assert.deepEqual(segments(saved),segments(doc))
 const reopened=readNumberDesign(saved)
 assert(reopened)
 assert.deepEqual(reopened.model.rows,rows)
 assert.deepEqual(reopened.model.maxDepth,model.maxDepth)
 let source:FoldGraph|undefined
 const result=analyzeNumberOrigami({doc:{...saved,segments:raw.segments}},g=>{source=g})
 assert(result?.layers.status==='solved'&&result.layers.faceOrders&&result.geometry.graph&&source,'原坐标 CP 与指定层序联验失败')
 const proof=flatExactProof(result)
 assert(proof)
 const {topology:t,certificate:c}=proof
 assert.equal(c.verifiedCells,t.cellCount)
 const independent=solveConcaveLayerCandidate(result.geometry.graph,1e-6,{
    coverage:{faceCount:t.faceCount,cellCount:t.cellCount,walk:v=>walkExactCoverage(t,v)},
    fixedOrders:result.layers.faceOrders
 })
 assert.deepEqual(independent?.coverageCertificate?.top,c.top)
 assert.deepEqual(independent?.coverageCertificate?.depth,c.depth)
 assert.equal(flatFoldPublication(result).surface?.status,'complete')
 const {visible,piles,...evidence}=exactCheck(source,result.geometry.vertices,result.geometry.startingFace!,
   orig.metadata.numberOrigami,rows,result.layers.faceOrders)
 const {peak,bisectors,non45}=evidence
 if(requireAngle)assert(bisectors>0,'没有真正的 22.5°／67.5° 折段')
 assert.equal(peak,model.maxDepth);assert.equal(peak,Math.max(...c.depth))
 assert.equal(non45,model.oblique?.count??0)
 assert.equal(visible.size,model.visibleFaces)
 const visited=new Set<string>()
 walkExactCoverage(t,{onCell:(cell,faces)=>{
    const key=[...faces].sort((a,b)=>a-b).join(),pile=piles.get(key)
    assert(pile,'工坊与独立扫描的覆盖集合不同')
    assert.equal(c.depth[cell],pile.length);assert.equal(c.top[cell],pile[0])
    visited.add(key)
 }})
 assert.equal(visited.size,piles.size)
 return {target,n,...evidence,orders:result.layers.faceOrders,geometryHash:hash(JSON.stringify([source.vertices_coords,source.edges_vertices,source.faces_vertices,result.geometry.vertices])),
    faces:t.faceCount,pairs:result.layers.faceOrders.length,cells:t.cellCount,distinctPiles:piles.size,
    visibleFaces:visible.size,segments:raw.segments.length,radicalVertices:orig.metadata.numberOrigami.turns?.length??0,
    targetArea:75,materialArea:n*n,sha256:hash(bytes),cpSha256:hash(cp)}
}
