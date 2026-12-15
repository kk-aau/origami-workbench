import type {Doc} from '../core/types';
import {conicCircleCPSourceMatches,readConicCircleCPRecipe} from './conicCircleCP';
import {nonuniformSpiralCP3968SourceMatches,readNonuniformSpiralCP3968Recipe} from './nonuniformSpiralCP3968';
import {uniformHelixCP3951SourceMatches,readUniformHelixCP3951Recipe} from './uniformHelixCP3951';
import {spiralRefoldCP3980SourceMatches,readSpiralRefoldCP3980Recipe} from './spiralRefoldCP3980';
import {uniformHelixModeSourceMatches,readUniformHelixModeRecipe} from './uniformHelixGeneralCP3951Mode';
import {huffmanFiniteCPSourceMatches,readHuffmanFiniteCPRecipe} from './huffmanFiniteCP';
import {altMoselyFiniteCPSourceMatches,readAltMoselyFiniteRecipe} from './altMoselyFiniteCP3556';
import {ellipseOpticalCP4034SourceMatches,readEllipseOpticalCP4034Recipe,acrossDescendingCP3988SourceMatches,readAcrossDescendingCP3988Recipe} from './ellipseAcrossFiniteCP';
import {readLinkedBandsPlanarCP4086Recipe,linkedBandsPlanarCP4086SourceMatches} from './linkedBandsPlanarCP4086';
import {readOriginalArraySource,originalArraySourceMatches,sameOriginalArrayFamily,type OriginalArrayKind} from './originalArraySource';
import {readLinearSpacePolyhedralCPRecipe,linearSpacePolyhedralCPSourceMatches} from './linearSpacePolyhedralCP';
import {readGeneralSpacerMiuraRecipe,generalSpacerMiuraSourceMatches} from './generalSpacerMiuraCP';
import {readFlutedMultiSliceConeRecipe,flutedMultiSliceConeSourceMatches} from './flutedMultiSliceConeCP';
import {readGenericSpacePaperRecipe,genericSpacePaperSourceMatches} from './genericSpacePaperBridge';
import {readBistableTwistTubeRecipe,bistableTwistTubeSourceMatches} from './bistableTwistTubeCP';
import {readFlatTroublewitStripRecipe,flatTroublewitStripSourceMatches} from './flatTroublewitStripCP';
import {readStrainTQRecipe,strainTQSourceMatches} from './strainTQDesignCP';
import {readRotationalPleatsCPRecipe,rotationalPleatsCPSourceMatches} from './rotationalPleatsCP';
import {readBasicPaperModelRecipe,basicPaperModelSourceMatches} from './basicPaperModelsCP';
import {readSavedDevelopablePaperRecipe,savedDevelopablePaperSourceMatches} from './savedDevelopablePaper';
import {readSemiGeneralMiuraRecipe,semiGeneralMiuraSourceMatches} from './semigeneralMiuraCP';
import {nonuniformHelixGeneralCP3966SourceMatches,readNonuniformHelixGeneralCP3966Recipe} from './nonuniformHelixGeneralCP3966';
import {coneFourPlaneCP4039SourceMatches,readConeFourPlaneCP4039Recipe} from './coneFourPlaneCP4039';
import {planarRuledCP4040SourceMatches,readPlanarRuledCP4040Recipe} from './planarRuledCP4040';
import {conicNoncircleCPSourceMatches,readConicNoncircleRecipe} from './conicNoncircleCP';
import {boundedAcrossSourceMatches,readBoundedAcrossRecipe} from './boundedAcross2DCP';

export type ParameterTool =
    | 'acrossCP' | 'conicCircleCP' | 'conicNoncircle' | 'planarRuled4040'
    | 'coneFourPlane4039' | 'nonuniformSpiral3968' | 'uniformHelix3951' | 'spiralRefold3980'
    | 'uniformHelixGeneral3951' | 'nonuniformHelixGeneral3966' | 'altMoselyFinite' | 'ellipseOptical'
    | 'acrossDescending' | 'huffmanFinite' | 'linkedBands4086' | 'linearSpace'
    | 'generalSpacer' | 'flutedMultiSliceCone' | 'genericSpacePaper' | 'strainTQ'
    | 'rotationalPleats' | 'basicPaperModel' | 'savedDevelopablePaper' | 'bistableTwistTube'
    | 'flatTroublewitStrip' | 'semiGeneralMiura';

export type ParameterRequest =
  | {tool:ParameterTool;edit:boolean}
  | {tool:'originalArray';edit:boolean;kind:OriginalArrayKind};

export function readParameterSources(doc:Doc) {
  return {
    acrossCPRecipe:readBoundedAcrossRecipe(doc),
    conicCircleCPRecipe:readConicCircleCPRecipe(doc),
    conicNoncircleRecipe:readConicNoncircleRecipe(doc),
    planarRuled4040Recipe:readPlanarRuledCP4040Recipe(doc),
    coneFourPlane4039Recipe:readConeFourPlaneCP4039Recipe(doc),
    nonuniformSpiral3968Recipe:readNonuniformSpiralCP3968Recipe(doc),
    uniformHelix3951Recipe:readUniformHelixCP3951Recipe(doc),
    spiralRefold3980Recipe:readSpiralRefoldCP3980Recipe(doc),
    uniformHelixGeneral3951Recipe:readUniformHelixModeRecipe(doc),
    nonuniformHelixGeneral3966Recipe:readNonuniformHelixGeneralCP3966Recipe(doc),
    linkedBands4086Recipe:readLinkedBandsPlanarCP4086Recipe(doc),
    huffmanFiniteRecipe:readHuffmanFiniteCPRecipe(doc),
    altMoselyFiniteRecipe:readAltMoselyFiniteRecipe(doc),
    ellipseOpticalRecipe:readEllipseOpticalCP4034Recipe(doc),
    acrossDescendingRecipe:readAcrossDescendingCP3988Recipe(doc),
    originalArraySource:readOriginalArraySource(doc),
    semiGeneralMiuraRecipe:readSemiGeneralMiuraRecipe(doc),
    bistableTwistTubeRecipe:readBistableTwistTubeRecipe(doc),
    flutedMultiSliceConeRecipe:readFlutedMultiSliceConeRecipe(doc),
    genericSpacePaperRecipe:readGenericSpacePaperRecipe(doc),
    flatTroublewitStripRecipe:readFlatTroublewitStripRecipe(doc),
    basicPaperModelRecipe:readBasicPaperModelRecipe(doc),
    rotationalPleatsRecipe:readRotationalPleatsCPRecipe(doc),
    strainTQRecipe:readStrainTQRecipe(doc),
    savedDevelopablePaperRecipe:readSavedDevelopablePaperRecipe(doc),
    linearSpaceRecipe:readLinearSpacePolyhedralCPRecipe(doc),
    generalSpacerRecipe:readGeneralSpacerMiuraRecipe(doc),
  };
}

/** Each family owns its validation and regeneration identity. Only rebuilding
 * the same family may preserve the name and library ID of the current file. */
function validate(request:ParameterRequest,current:Doc,next:Doc):{regenerate:boolean;message:string} {
  switch(request.tool) {
    case 'acrossCP': {
      if(!boundedAcrossSourceMatches(next))throw new Error('二维纸带源参数与实际 CP 不一致，未采用。');
      const regenerate=request.edit&&!!readBoundedAcrossRecipe(current);
      return {regenerate,message:'已仅采用原二维纸带 CP：曲折线 U、纸边 B、母线 A；未载入 FF 或层序。可编辑、保存与普通导出。'};
    }
    case 'conicCircleCP': {
      if(!conicCircleCPSourceMatches(next))throw new Error('原圆例当前源与二维材料不一致，未采用。');
      const regenerate=request.edit&&!!readConicCircleCPRecipe(current);
      return {regenerate,message:'已仅采用原圆例二维 CP：曲折 U、真实纸边 B；原方向及毫米坐标保持，没有 FF 或层序。可编辑、保存和导出。'};
    }
    case 'conicNoncircle': {
      if(!conicNoncircleCPSourceMatches(next))throw new Error('原非圆当前参数、驻定九规则与真实二维材料不一致，未采用。');
      const regenerate=request.edit&&!!readConicNoncircleRecipe(current);
      return {regenerate,message:'已仅采用原非圆有限二维 CP：原坐标和未归一母线保持，内部 U、真实纸边 B。可编辑、保存和导出；平折、层序与三维尚未认证。'};
    }
    case 'planarRuled4040': {
      if(!planarRuledCP4040SourceMatches(next))throw new Error('原直纹输入、二维材料或来源身份不一致，未采用。');
      const regenerate=request.edit&&!!readPlanarRuledCP4040Recipe(current);
      return {regenerate,message:'已仅采用原直纹二维三面 CP：未知折痕 U、真实纸边 B。可以编辑、保存和导出。'};
    }
    case 'coneFourPlane4039': {
      if(!coneFourPlaneCP4039SourceMatches(next))throw new Error('原圆锥输入、四阶段来源或二维材料身份不一致，未采用。');
      const regenerate=request.edit&&!!readConeFourPlaneCP4039Recipe(current);
      return {regenerate,message:'已仅采用原圆锥四带 CP：保留所选折痕标记与真实纸边，可以编辑、保存和导出。'};
    }
    case 'nonuniformSpiral3968': {
      if(!nonuniformSpiralCP3968SourceMatches(next))throw new Error('原非均匀螺旋输入、二维纸域或材料身份不一致，未采用。');
      const regenerate=request.edit&&!!readNonuniformSpiralCP3968Recipe(current);
      return {regenerate,message:'已采用原非均匀螺旋内切 CP：未知折痕 U、真实纸边 B，可编辑、保存和导出。'};
    }
    case 'uniformHelix3951': {
      if(!uniformHelixCP3951SourceMatches(next))throw new Error('原均匀螺旋输入、解析源、二维纸域或材料身份不一致，未采用。');
      const regenerate=request.edit&&!!readUniformHelixCP3951Recipe(current);
      return {regenerate,message:'已采用原均匀螺旋 CP：未知折痕 U、真实纸边 B，可编辑、保存和导出。'};
    }
    case 'spiralRefold3980': {
      if(!spiralRefoldCP3980SourceMatches(next))throw new Error('原展开再折回输入、递减折角源、二维纸域或材料身份不一致，未采用。');
      const regenerate=request.edit&&!!readSpiralRefoldCP3980Recipe(current);
      return {regenerate,message:'已采用原展开再折回 CP：未知折痕 U、真实纸边 B，可编辑、保存和导出。'};
    }
    case 'uniformHelixGeneral3951': {
      const nextSource=readUniformHelixModeRecipe(next);
      if(!nextSource||!uniformHelixModeSourceMatches(nextSource.mode,next))throw new Error('原通用均匀螺旋参数、解析源、纸域或材料身份不一致，未采用。');
      const currentSource=readUniformHelixModeRecipe(current);
      const regenerate=request.edit&&currentSource?.mode===nextSource.mode;
      return {regenerate,message:'已采用原通用均匀螺旋 CP：未知折痕 U、真实纸边 B，可编辑、保存和导出。'};
    }
    case 'nonuniformHelixGeneral3966': {
      if(!nonuniformHelixGeneralCP3966SourceMatches(next))throw new Error('原任意折角螺旋参数、解析源、纸域或材料身份不一致，未采用。');
      const regenerate=request.edit&&!!readNonuniformHelixGeneralCP3966Recipe(current);
      return {regenerate,message:'已采用原任意折角螺旋 CP：未知折痕 U、真实纸边 B，可编辑、保存和导出。'};
    }
    case 'altMoselyFinite': {
      if(!altMoselyFiniteCPSourceMatches(next))throw new Error('交替 Mosely 原剖面、赋型与实际纸面不一致，未采用。');
      const regenerate=request.edit&&!!readAltMoselyFiniteRecipe(current);
      return {regenerate,message:'已采用原交替 Mosely 有限 CP，保留源剖面、峰谷及毫米坐标，可继续编辑、保存和导出。'};
    }
    case 'ellipseOptical':
    case 'acrossDescending': {
      const kind = request.tool==='ellipseOptical'?'ellipse':'across';
      const read=kind==='ellipse'?readEllipseOpticalCP4034Recipe:readAcrossDescendingCP3988Recipe,match=kind==='ellipse'?ellipseOpticalCP4034SourceMatches:acrossDescendingCP3988SourceMatches;
      if(!read(next)||!match(next))throw new Error('当前原曲折参数、峰谷、纸边与有限材料不一致，未采用。');
      const regenerate=request.edit&&!!read(current);
      return {regenerate,message:'已采用原曲折有限 CP，保留原坐标和纸边。可编辑、保存及明确恢复来源；没有三维或平折层序证书。'};
    }
    case 'huffmanFinite': {
      const incoming=readHuffmanFiniteCPRecipe(next);
      if(!incoming||!huffmanFiniteCPSourceMatches(next))throw new Error('Huffman 原二维源、峰谷折痕和实际纸面不一致，未采用。');
      const previous=readHuffmanFiniteCPRecipe(current);
      const regenerate=request.edit&&previous?.model===incoming.model;
      return {regenerate,message:'已采用 Huffman 有限二维 CP，保留原峰谷、纸边和毫米坐标。可编辑、保存及普通导出；三维与平折层序未认证。'};
    }
    case 'linkedBands4086': {
      if(!linkedBandsPlanarCP4086SourceMatches(next))throw new Error('关联多带参数、有限纸域或材料来源不一致，未采用。');
      const regenerate=request.edit&&!!readLinkedBandsPlanarCP4086Recipe(current);
      return {regenerate,message:'已采用关联多带二维 CP，保留原毫米位置、纸边及未知折痕。可编辑、保存和明确重建参数。'};
    }
    case 'linearSpace': {
      const incoming=readLinearSpacePolyhedralCPRecipe(next);
      if(!incoming||!linearSpacePolyhedralCPSourceMatches(next))throw new Error('折链与空间折线纸带的原参数、材料和折痕不一致，未采用。');
      const previous=readLinearSpacePolyhedralCPRecipe(current);
      const regenerate=request.edit&&previous?.model===incoming.model;
      return {regenerate,message:'已采用折链与空间折线纸带 CP。可保存、重开与修改来源参数。'};
    }
    case 'generalSpacer': {
      const incoming=readGeneralSpacerMiuraRecipe(next);
      if(!incoming||!generalSpacerMiuraSourceMatches(next))throw new Error('一般与嫁接 Miura的原参数、材料和折痕不一致，未采用。');
      const previous=readGeneralSpacerMiuraRecipe(current);
      const regenerate=request.edit&&previous?.model===incoming.model;
      return {regenerate,message:'已采用一般与嫁接 Miura CP。可保存、重开与修改来源参数。'};
    }
    case 'flutedMultiSliceCone': {
      const incoming=readFlutedMultiSliceConeRecipe(next);
      if(!incoming||!flutedMultiSliceConeSourceMatches(next))throw new Error('褶锥与多次切片的原参数、材料和折痕不一致，未采用。');
      const previous=readFlutedMultiSliceConeRecipe(current);
      const regenerate=request.edit&&(previous?.model===incoming.model);
      return {regenerate,message:'已采用褶锥与多次切片 CP。可保存、重开与修改来源参数。'};
    }
    case 'genericSpacePaper': {
      const incoming=readGenericSpacePaperRecipe(next);
      if(!incoming||!genericSpacePaperSourceMatches(next))throw new Error('空间曲折有限纸面的原参数、材料和折痕不一致，未采用。');
      const previous=readGenericSpacePaperRecipe(current);
      const regenerate=request.edit&&(previous!==null);
      return {regenerate,message:'已采用空间曲折有限纸面 CP。可保存、重开与修改来源参数。'};
    }
    case 'strainTQ': {
      const incoming=readStrainTQRecipe(next);
      if(!incoming||!strainTQSourceMatches(next))throw new Error('TQ 约束设计的原参数、工程极小值、材料与赋型不一致，未采用。');
      const previous=readStrainTQRecipe(current);
      const regenerate=request.edit&&previous?.model===incoming.model;
      return {regenerate,message:'已采用原 TQ 约束设计 CP。可保存、重开与修改完整来源参数；工程求解与三维认证范围在构造窗口显示。'};
    }
    case 'rotationalPleats': {
      const incoming=readRotationalPleatsCPRecipe(next);
      if(!incoming||!rotationalPleatsCPSourceMatches(next))throw new Error('旋转褶构造的原参数、工程根、材料与赋型不一致，未采用。');
      const previous=readRotationalPleatsCPRecipe(current);
      const regenerate=request.edit&&previous!==null;
      return {regenerate,message:'已采用原旋转褶纸带 CP。可保存、重开和修改来源参数；三维认证范围在构造窗口显示。'};
    }
    case 'basicPaperModel': {
      const incoming=readBasicPaperModelRecipe(next);
      if(!incoming||!basicPaperModelSourceMatches(next))throw new Error('单纸基础模型的当前原参数、材料、峰谷和来源不一致，未采用。');
      const previous=readBasicPaperModelRecipe(current);
      const regenerate=request.edit&&previous?.model===incoming.model;
      return {regenerate,message:'已采用原单纸基础模型 CP。可保存、重开与修改完整来源参数；三维认证范围在构造窗口中显示。'};
    }
    case 'savedDevelopablePaper': {
      const incoming=readSavedDevelopablePaperRecipe(next);
      if(!incoming||!savedDevelopablePaperSourceMatches(next))throw new Error('原展开纸形的当前原参数、B/0 纸边和来源不一致，未采用。');
      const previous=readSavedDevelopablePaperRecipe(current);
      const regenerate=request.edit&&previous?.model===incoming.model;
      return {regenerate,message:'已采用一张原展开纸形，只有 B/0 纸边，没有新压痕或参考母线。可保存、重开与按源参数重建。'};
    }
    case 'bistableTwistTube': {
      const incoming=readBistableTwistTubeRecipe(next);
      if(!incoming||!bistableTwistTubeSourceMatches(next))throw new Error('双稳态折管的原参数、材料和折痕不一致，未采用。');
      const previous=readBistableTwistTubeRecipe(current);
      const regenerate=request.edit&&(previous!==null);
      return {regenerate,message:'已采用双稳态折管 CP。可保存、重开与修改来源参数。'};
    }
    case 'flatTroublewitStrip': {
      const incoming=readFlatTroublewitStripRecipe(next);
      if(!incoming||!flatTroublewitStripSourceMatches(next))throw new Error('平折路径纸带与 Troublewit的原参数、材料和折痕不一致，未采用。');
      const previous=readFlatTroublewitStripRecipe(current);
      const regenerate=request.edit&&(previous?.model===incoming.model);
      return {regenerate,message:'已采用平折路径纸带与 Troublewit CP。可保存、重开与修改来源参数。'};
    }
    case 'semiGeneralMiura': {
      const incoming=readSemiGeneralMiuraRecipe(next);
      if(!incoming||!semiGeneralMiuraSourceMatches(next))throw new Error('原路径波纹参数、峰谷、折角和材料不一致，未采用。');
      const previous=readSemiGeneralMiuraRecipe(current);
      const regenerate=request.edit&&previous?.mode===incoming.mode;
      return {regenerate,message:'已采用原路径波纹 CP，保留原毫米位置、峰谷与目标角。可保存、重开和明确重建来源。'};
    }
    case 'originalArray': {
      const source=readOriginalArraySource(next);
      if(!source||source.kind!==request.kind||!originalArraySourceMatches(next))throw new Error('原阵列参数、折痕或材料来源不一致，未采用。');
      const regenerate=request.edit&&sameOriginalArrayFamily(readOriginalArraySource(current),source);
      return {regenerate,message:'已仅采用原阵列 CP，保留原折角和毫米坐标；可以编辑、保存、导出及明确重建来源。未载入平折或层序证书。'};
    }
  }
}

export function prepareParameterAdoption(request:ParameterRequest,current:Doc,next:Doc,projectId:string|null) {
  const {regenerate,message}=validate(request,current,next);
  return {doc:regenerate?{...next,name:current.name}:next,projectId:regenerate?projectId:null,message};
}
