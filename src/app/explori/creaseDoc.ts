import {defaultAngle, validateDoc, type Doc} from '../../core/types';
import type {Candidate22} from './protocol';

const assignments = ['U','B','M','V','F'] as const;

/** Preserve the source segment index even when the solver splits a line. */
export function creaseDoc22(candidate:Candidate22, paperWidth:number):Doc {
  const doc:Doc = {
    schemaVersion:2,
    name:`ExplOri 22.5° · ${candidate.id}`,
    paper:{width:paperWidth,height:paperWidth},
    segments:candidate.cp.map(([kind,x,y,u,v],index)=>{
      if (!Number.isInteger(kind) || !assignments[kind] ||
          ![x,y,u,v].every(n=>n>=0 && n<=1 && Number.isFinite(n))) {
        throw Error(`第 ${index+1} 条折痕的类型或方纸坐标无效。`);
      }
      const assignment = assignments[kind];
      return {id:`explori-${index}`,a:[x*paperWidth,y*paperWidth],b:[u*paperWidth,v*paperWidth],
        assignment,angle:defaultAngle(assignment)};
    }),
  };
  validateDoc(doc);
  return doc;
}
