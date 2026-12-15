import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import type {Doc} from '../../src/core/types';
import {prepareParameterAdoption,readParameterSources,type ParameterRequest,type ParameterTool} from '../../src/app/parameterSources';
import {BOUNDED_ACROSS_EXAMPLE,boundedAcross2DDocument} from '../../src/app/boundedAcross2DCP';
import {conicCircleCPDocument} from '../../src/app/conicCircleCP';
import {conicNoncircleCPDocument,type ConicNoncircleProofs} from '../../src/app/conicNoncircleCP';
import {planarRuledCP4040Document} from '../../src/app/planarRuledCP4040';
import {coneFourPlaneCP4039Document} from '../../src/app/coneFourPlaneCP4039';
import {nonuniformSpiralCP3968Document} from '../../src/app/nonuniformSpiralCP3968';
import {UNIFORM_HELIX_CP_3951_EXAMPLE,uniformHelixCP3951Document} from '../../src/app/uniformHelixCP3951';
import {SPIRAL_REFOLD_CP_3980_EXAMPLE,spiralRefoldCP3980Document} from '../../src/app/spiralRefoldCP3980';
import {UNIFORM_HELIX_MODE_EXAMPLE,prepareUniformHelixModePreview} from '../../src/app/uniformHelixGeneralCP3951Mode';
import {NONUNIFORM_HELIX_GENERAL_CP_3966_EXAMPLE,nonuniformHelixGeneralCP3966Document} from '../../src/app/nonuniformHelixGeneralCP3966';
import {ALT_MOSELY_FINITE_PRESET,altMoselyFiniteCPDocument} from '../../src/app/altMoselyFiniteCP3556';
import {ELLIPSE_OPTICAL_CP_4034_EXAMPLE,ACROSS_DESCENDING_CP_3988_EXAMPLE,
  ellipseOpticalCP4034Document,acrossDescendingCP3988Document} from '../../src/app/ellipseAcrossFiniteCP';
import {huffmanFiniteCPDocument} from '../../src/app/huffmanFiniteCP';
import {LINKED_BANDS_PLANAR_CP_4086_EXAMPLE,linkedBandsPlanarCP4086Document} from '../../src/app/linkedBandsPlanarCP4086';
import {linearSpacePolyhedralCPPreset,linearSpacePolyhedralCPDocument} from '../../src/app/linearSpacePolyhedralCP';
import {generalSpacerMiuraPreset,generateGeneralSpacerMiuraDocument} from '../../src/app/generalSpacerMiuraCP';
import {flutedMultiSliceConePreset,generateFlutedMultiSliceConeDocument} from '../../src/app/flutedMultiSliceConeCP';
import {genericSpacePaperDocument} from '../../src/app/genericSpacePaperBridge';
import {prepareStrainTQPreview,type StrainTQMinimum} from '../../src/app/strainTQDesignCP';
import {rotationalPleatsCPPreset,prepareRotationalPleatsCPPreview,type RotationalPleatsRoot} from '../../src/app/rotationalPleatsCP';
import {basicPaperModelPreset,generateBasicPaperModelDocument} from '../../src/app/basicPaperModelsCP';
import {savedDevelopablePaperPreset,savedDevelopablePaperDocument} from '../../src/app/savedDevelopablePaper';
import {bistableTwistTubePreset,generateBistableTwistTubeDocument} from '../../src/app/bistableTwistTubeCP';
import {flatTroublewitStripPreset,generateFlatTroublewitStripDocument} from '../../src/app/flatTroublewitStripCP';
import {semiGeneralMiuraPreset,generateSemiGeneralMiuraDocument} from '../../src/app/semigeneralMiuraCP';
import type {OriginalArrayKind} from '../../src/app/originalArraySource';
import {miuraHuffmanPreset,generateMiuraHuffmanDocument} from '../../src/app/miuraHuffmanCP';
import {YOSHIMURA_MIURA_MIXED_EXAMPLE,YOSHIMURA_MIURA_RUNS_EXAMPLE,buildYoshimuraMiuraCP} from '../../src/app/yoshimuraMiuraCP2534';
import {yoshimuraSixPreset,generateYoshimuraSixDocument} from '../../src/app/yoshimuraSixCP2507';
import {WATERBOMB_TESSELLATION_2604_EXAMPLE,waterbombTessellation2604Document} from '../../src/app/waterbombTessellation2604';

type Sample={recipe:unknown;doc:Doc};
function build<T>(recipe:T,construct:(r:T)=>Doc):Sample{
  return {recipe,doc:construct(structuredClone(recipe))};
}
function fixture<T>(name:string):T{
  return JSON.parse(readFileSync(new URL('../fixtures/'+name+'.json',import.meta.url),'utf8'));
}
function named<T extends {name:string}>(rows:T[],name:string):T{
  const row=rows.find(entry=>entry.name===name);
  assert.ok(row,name);return row;
}
type NativeCase={name:string;recipe:unknown;response:unknown};

function helix(mode:'principal-v1'|'literal-extended-v2'){
  const recipe={...UNIFORM_HELIX_MODE_EXAMPLE,segments:16};
  return {recipe:{mode,recipe},doc:prepareUniformHelixModePreview(mode,recipe).build(recipe)};
}
function strain(name:string){
  const data=fixture<{cases:{name:string;recipe:unknown;minimum:StrainTQMinimum;baseWaterbombDoc?:Doc}[]}>('strain-tq-source-1012');
  const row=named(data.cases,name);
  return build(row.recipe,r=>prepareStrainTQPreview(r,row.minimum,row.baseWaterbombDoc).doc);
}
function huffman(name:string){
  const data=fixture<{cases:{name:string;model:string;args:number[];nativeResult:{query:{divisions:number}}}[]}>('huffman-finite-cp-1011');
  const row=named(data.cases,name);
  const recipe={model:row.model,sourceMode:'direct',parametersDeg:row.args,divisions:row.nativeResult.query.divisions,unitSizeMm:1};
  return build(recipe,r=>huffmanFiniteCPDocument(r,row.nativeResult));
}

// The native-result fixtures include the original worker queries and proofs.
// Construct every Doc through its own production factory before testing the shared entry point.
const samples={
  acrossCP:()=>build(BOUNDED_ACROSS_EXAMPLE,boundedAcross2DDocument),
  conicCircleCP:()=>{
    const row=fixture<{recipe:unknown;native:unknown}>('conic-circle-cp-20261010/original-circle');
    return build(row.recipe,r=>conicCircleCPDocument(r,row.native));
  },
  conicNoncircle:()=>{
    const data=fixture<{cases:{name:string;recipe:unknown;proofs:ConicNoncircleProofs}[]}>('conic-noncircle-cp-20261011');
    const row=named(data.cases,'original-ellipse-In4093');
    return build(row.recipe,r=>conicNoncircleCPDocument(r,row.proofs));
  },
  planarRuled4040:()=>{
    const row=named(fixture<NativeCase[]>('planar-ruled-cp-4040-20261011'),'original16');
    return build(row.recipe,r=>planarRuledCP4040Document(r,row.response));
  },
  coneFourPlane4039:()=>{
    const row=named(fixture<NativeCase[]>('cone-four-plane-cp-4039-20261011'),'original16');
    return build(row.recipe,r=>coneFourPlaneCP4039Document(r,row.response));
  },
  nonuniformSpiral3968:()=>{
    const data=fixture<{cases:{name:string;recipe:unknown;nativeIndex:number}[];nativeInputs:{native:unknown}[]}>('nonuniform-spiral-cp-3968-20261011');
    const row=named(data.cases,'coarse16');
    return build(row.recipe,r=>nonuniformSpiralCP3968Document(r,data.nativeInputs[row.nativeIndex].native));
  },
  uniformHelix3951:()=>build(UNIFORM_HELIX_CP_3951_EXAMPLE,uniformHelixCP3951Document),
  spiralRefold3980:()=>build(SPIRAL_REFOLD_CP_3980_EXAMPLE,spiralRefoldCP3980Document),
  uniformHelixGeneral3951:()=>helix('principal-v1'),
  nonuniformHelixGeneral3966:()=>build(NONUNIFORM_HELIX_GENERAL_CP_3966_EXAMPLE,nonuniformHelixGeneralCP3966Document),
  altMoselyFinite:()=>build(ALT_MOSELY_FINITE_PRESET,altMoselyFiniteCPDocument),
  ellipseOptical:()=>build(ELLIPSE_OPTICAL_CP_4034_EXAMPLE,ellipseOpticalCP4034Document),
  acrossDescending:()=>build(ACROSS_DESCENDING_CP_3988_EXAMPLE,acrossDescendingCP3988Document),
  huffmanFinite:()=>huffman('circle4-root-initial-guess'),
  linkedBands4086:()=>build(LINKED_BANDS_PLANAR_CP_4086_EXAMPLE,linkedBandsPlanarCP4086Document),
  linearSpace:()=>build(linearSpacePolyhedralCPPreset(),linearSpacePolyhedralCPDocument),
  generalSpacer:()=>build(generalSpacerMiuraPreset(),generateGeneralSpacerMiuraDocument),
  flutedMultiSliceCone:()=>build(flutedMultiSliceConePreset(),generateFlutedMultiSliceConeDocument),
  genericSpacePaper:()=>{
    const source=fixture<{query:unknown}>('origamica-space-curve-fold-generic-noncircular');
    return build({query:source.query,unitSizeMm:1},r=>genericSpacePaperDocument(r,source));
  },
  strainTQ:()=>strain('pleat-free'),
  rotationalPleats:()=>{
    const {cases}=fixture<{cases:{canonical:RotationalPleatsRoot}}>('rotational-pleats-engineering-roots-1012');
    const recipe=rotationalPleatsCPPreset('canonical');
    return build(recipe,r=>prepareRotationalPleatsCPPreview(r,cases.canonical).doc);
  },
  basicPaperModel:()=>build(basicPaperModelPreset(),generateBasicPaperModelDocument),
  savedDevelopablePaper:()=>build(savedDevelopablePaperPreset(),savedDevelopablePaperDocument),
  bistableTwistTube:()=>build(bistableTwistTubePreset(),generateBistableTwistTubeDocument),
  flatTroublewitStrip:()=>build(flatTroublewitStripPreset(),generateFlatTroublewitStripDocument),
  semiGeneralMiura:()=>build(semiGeneralMiuraPreset(),generateSemiGeneralMiuraDocument),
} satisfies Record<ParameterTool,()=>Sample>;

const arrays={
  'wave-grid':()=>build(miuraHuffmanPreset(),generateMiuraHuffmanDocument),
  'yoshimura-miura':()=>build(YOSHIMURA_MIURA_MIXED_EXAMPLE,buildYoshimuraMiuraCP),
  waterbomb:()=>build(WATERBOMB_TESSELLATION_2604_EXAMPLE,waterbombTessellation2604Document),
  'yoshimura-six':()=>build(yoshimuraSixPreset(),generateYoshimuraSixDocument),
} satisfies Record<OriginalArrayKind,()=>Sample>;

const projectId='saved-project-id',savedName='用户保存的原名';
function verify(request:ParameterRequest,{recipe,doc}:Sample){
  const before=structuredClone(doc);
  const sources=readParameterSources(doc);
  const key=request.tool==='originalArray'?'originalArraySource':request.tool+'Recipe';
  assert.deepEqual(Object.keys(sources).filter(k=>sources[k as keyof typeof sources]!==null),[key]);
  assert.deepEqual(sources[key as keyof typeof sources],request.tool==='originalArray'?{kind:request.kind,recipe}:recipe);
  const previous={...structuredClone(doc),name:savedName};
  const rebuilt=prepareParameterAdoption(request,previous,doc,projectId);
  assert.equal(rebuilt.projectId,projectId);
  assert.deepEqual(rebuilt.doc,{...before,name:savedName});
  const fresh=prepareParameterAdoption({...request,edit:false},previous,doc,projectId);
  assert.equal(fresh.projectId,null);assert.deepEqual(fresh.doc,before);
  const other=request.tool==='basicPaperModel'?arrays.waterbomb().doc:samples.basicPaperModel().doc;
  const different=prepareParameterAdoption(request,{...other,name:savedName},doc,projectId);
  assert.equal(different.projectId,null);assert.deepEqual(different.doc,before);
  assert.deepEqual(doc,before);
  assert.deepEqual(previous,{...before,name:savedName});

  // Keep the genuine recipe and proofs, but remove a material edge. Reading
  // parameters for explicit reconstruction must not certify that damaged output.
  const damaged=structuredClone(doc);
  assert.ok(damaged.segments.pop());
  assert.throws(()=>prepareParameterAdoption(request,previous,damaged,projectId),/未采用/);
  const missing={...doc,metadata:{}};
  assert.throws(()=>prepareParameterAdoption({...request,edit:false},previous,missing,projectId),/未采用/);
}
for(const tool of Object.keys(samples) as ParameterTool[]){
  test('真实来源、重建、新建与损坏拒绝 · '+tool,()=>verify({tool,edit:true},samples[tool]()));
}
for(const kind of Object.keys(arrays) as OriginalArrayKind[]){
  test('原阵列来源、重建、新建与损坏拒绝 · '+kind,()=>verify({tool:'originalArray',kind,edit:true},arrays[kind]()));
}

// Different models can share a tool and metadata namespace. Such a request
// must not replace a saved project even when a dialog still carries edit=true.
const differentModels={
  uniformHelixGeneral3951:()=>helix('literal-extended-v2').doc,
  huffmanFinite:()=>huffman('parabola-direct-variant').doc,
  linearSpace:()=>linearSpacePolyhedralCPDocument(linearSpacePolyhedralCPPreset('space-curve')),
  generalSpacer:()=>generateGeneralSpacerMiuraDocument(generalSpacerMiuraPreset('spacer')),
  flutedMultiSliceCone:()=>generateFlutedMultiSliceConeDocument(flutedMultiSliceConePreset('multi')),
  strainTQ:()=>strain('pleat-stiff').doc,
  basicPaperModel:()=>generateBasicPaperModelDocument(basicPaperModelPreset('hexagon-vertex')),
  savedDevelopablePaper:()=>savedDevelopablePaperDocument(savedDevelopablePaperPreset('flatten-cylinder')),
  flatTroublewitStrip:()=>generateFlatTroublewitStripDocument(flatTroublewitStripPreset('troublewit')),
  semiGeneralMiura:()=>generateSemiGeneralMiuraDocument(semiGeneralMiuraPreset('angles')),
} satisfies Partial<Record<ParameterTool,()=>Doc>>;

function expectNew(request:ParameterRequest,previous:Doc,next:Doc){
  const result=prepareParameterAdoption(request,{...previous,name:savedName},next,projectId);
  assert.equal(result.projectId,null);
  assert.notEqual(result.doc.name,savedName);
  assert.deepEqual(result.doc,next);
}
for(const tool of Object.keys(differentModels) as (keyof typeof differentModels)[]){
  test('同一工具改用其他来源族须新建 · '+tool,()=>{
    expectNew({tool,edit:true},samples[tool]().doc,differentModels[tool]());
  });
}

test('原阵列须核对种类与子族，不能借用另一阵列的来源',()=>{
  const wave=arrays['wave-grid']().doc,mixed=arrays['yoshimura-miura']().doc,six=arrays['yoshimura-six']().doc;
  const request={tool:'originalArray',edit:true} as const;
  expectNew({...request,kind:'wave-grid'},wave,generateMiuraHuffmanDocument(miuraHuffmanPreset('mars')));
  expectNew({...request,kind:'yoshimura-miura'},mixed,buildYoshimuraMiuraCP(YOSHIMURA_MIURA_RUNS_EXAMPLE));
  expectNew({...request,kind:'yoshimura-six'},six,generateYoshimuraSixDocument(yoshimuraSixPreset('symmetric')));
  expectNew({...request,kind:'waterbomb'},wave,arrays.waterbomb().doc);
  assert.throws(()=>prepareParameterAdoption({...request,kind:'waterbomb'},wave,mixed,projectId),/未采用/);
});

test('改变真实约束后重建保留原工程身份，禁止借用旧的极小值与材料结果',()=>{
  const original=strain('pleat-free').doc,edited=strain('pleat-free-edited').doc;
  const previous={...original,name:savedName},request={tool:'strainTQ',edit:true} as const;
  const oldSource=readParameterSources(previous).strainTQRecipe,newSource=readParameterSources(edited).strainTQRecipe;
  assert.ok(oldSource&&newSource);
  assert.notDeepEqual(oldSource,newSource);
  const result=prepareParameterAdoption(request,previous,edited,projectId);
  assert.equal(result.projectId,projectId);
  assert.deepEqual(result.doc,{...edited,name:savedName});
  assert.deepEqual(readParameterSources(result.doc).strainTQRecipe,newSource);
  const stale={...edited,metadata:{...edited.metadata,originalStrainTQDesign:previous.metadata!.originalStrainTQDesign}};
  assert.throws(()=>prepareParameterAdoption(request,previous,stale,projectId),/未采用/);
});

test('阵列手工编辑仍可按原参数显式重建，采用结果来自新构造',()=>{
  const {doc}=arrays.waterbomb(),request={tool:'originalArray',kind:'waterbomb',edit:true} as const;
  const previous={...doc,name:savedName,segments:doc.segments.slice(1)};
  const recipe={...WATERBOMB_TESSELLATION_2604_EXAMPLE,unitSizeMm:35};
  const next=waterbombTessellation2604Document(recipe);
  const rebuilt=prepareParameterAdoption(request,previous,next,projectId);
  assert.equal(rebuilt.projectId,projectId);
  assert.deepEqual(rebuilt.doc,{...next,name:savedName});
  assert.deepEqual(readParameterSources(rebuilt.doc).originalArraySource,{kind:'waterbomb',recipe});
  assert.equal(prepareParameterAdoption(request,previous,next,null).projectId,null);
});

