import type {FlatFoldResult} from './types';

export function modelFaceRings(result:FlatFoldResult,f:number){return [result.geometry.faces[f],...(result.geometry.graph?.faces_holes?.[f]??[])];}
