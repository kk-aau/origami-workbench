import type {Doc,Point} from '../core/types';
import type {HydrangeaSolution} from './hydrangeaLibrary';

export type JoinRule='direct'|'hinge'|'strip'|'custom';
export interface JoinPose {turn:0|1|2|3; flip:boolean}
export type JoinBox=[number,number,number];
/** Paper coordinates. Each unit box is [left, top, side]. */
export interface JoinFrame {width:number;height:number;first:JoinBox;second:JoinBox}
export interface JoinLayout {direction:'right'|'below'; first:JoinPose;second:JoinPose;frame?:JoinFrame}
export type JoinInk='M'|'V'|'B'|null;
export interface JoinEdit {a:Point;b:Point;before:JoinInk;after:JoinInk}
export interface JoinSource {unitId:string;revision:number;name:string;cp:Doc}
export interface JoinInput {
  name:string;
  notes:string;
  first:JoinSource;
  second:JoinSource;
  layout:JoinLayout;
  rule:JoinRule;
  cp:Doc;
  changes:JoinEdit[];
  status:'verified'|'failed'|'unverified';
  message:string;
  solution?:HydrangeaSolution;
  centerDistance?:number;
}
export interface HydrangeaJoin extends JoinInput {id:string;revision:number;updated:string}
export interface JoinAssembly {before:Doc;cp:Doc;changes:JoinEdit[]}
export const defaultJoinLayout=():JoinLayout=>({direction:'right',first:{turn:0,flip:false},second:{turn:0,flip:false}});
export const joinRuleLabels:Record<JoinRule,string>={direct:'直接去边',hinge:'沿共边折叠',strip:'八线收边',custom:'自定义结果'};
