// 纸面交付与求解器共用同一份临时证明，按结果对象身份查询和释放。
export {
  type ExactCellLayerCertificate, type FlatExactProof, type FlatSurfaceBinding,
  exactGeometryBinding, captureFlatSurfaceBinding, flatSurfaceBindingMatches,
  flatSurfaceBindingValuesMatch, rememberFlatExactProof, flatExactProof, releaseFlatExactProof,
} from '../core/flatExactProof';
