/** 0 is a folded spacer, 1 is the straight-edged C family. */
export interface GardenCell {rings:number;unitId:string}
export interface GardenPlan {
  version:1;
  gapX:number;
  gapY:number;
  cells:GardenCell[][];
}
export type GardenTarget=Pick<GardenPlan,'gapX'|'gapY'>&{rings:number[][]};
export const gardenCellLabel=(rings:number)=>rings===0?'留白':rings===1?'方瓣 C':rings+' 圈';
export const gardenSpacingLabels=['密排','间隔一格','间隔两格'] as const;
export interface CornerPlan {version:1;cells:{unitId:string}[][]}
export type CornerTarget={cornerIds:string[][]};
