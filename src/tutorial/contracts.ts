import type {ResourceScope} from './resources';

export type Json = null | boolean | number | string | Json[] | {[key: string]: Json};
export type Fields = {[key: string]: Json};
export type Mode = 'learn' | 'preview' | 'debug';
export type Practice = 'read-only' | 'isolated' | 'current-document';
export type TargetKind = 'point' | 'edge' | 'material-face' | 'cp-region' | 'paper' | 'layer' |
  'region' | 'ui' | 'workspace' | 'collection' | 'image-region' | 'mesh-face';

export interface TargetRef {
  id: string;
  kind: TargetKind;
  workspaceId: string;
  documentRef: string;
  viewportId: string;
  // The locator belongs to the workspace. CP locators can additionally bind the
  // source state/branch, material, edge provenance and canonical boundary rings.
  locator: Fields;
  businessStepId?: string;
  /** Relative binding for a step created by the learner in an isolated diagram. */
  diagramStep?:number;
  branchId?: string;
  phase?: 'before' | 'after' | 'main';
  stateId?: string;
  geometryHint?: Fields;
  members?: string[];
}
// Boundary signatures describe model geometry. A revision or array position
// may accelerate a verified lookup but can never stand in for this locator.
export interface CpAreaLocator extends Fields {
  materialId: string;
  outerSignature: string;
  holeSignatures: string[];
  sourceIds: string[];
}
export interface Comparison {operator:'eq'|'ne'|'lt'|'lte'|'gt'|'gte'|'between'|'near'; value:string|boolean|number; upper?:number; unit?:string}
export interface ValueDescriptor {type:'boolean'|'enum'|'number'; options?:readonly string[]; unit?:string}
export type Condition = {op: 'leaf'; moduleId: string; comparison?:Comparison} |
  {op: 'all' | 'any' | 'sequence' | 'not'; children: Condition[]};
export type Completion = {mode: 'manual'} | {mode: 'timer'; durationMs: number} |
  {mode: 'condition' | 'hybrid'; condition: Condition};
export interface ModuleSpec {
  id: string;
  type: string;
  version: number;
  config: Fields;
  targetIds: string[];
  delayMs: number;
  after?: string;
  lifetime: 'step' | 'tutorial';
}
export interface Step {
  resetPractice?: true;
  work?: import('./workFrames').StepWork;
  id: string;
  name: string;
  workspaceId: string;
  documentRef: string;
  viewportId: string;
  practice: Practice;
  navigation?: 'automatic'|'learner';
  desktopSurface?: 'independent-cp';
  allowSkip: boolean;
  modules: ModuleSpec[];
  completion: Completion;
}
export interface DocumentBody {
  id: string;
  title: string;
  steps: Step[];
  targets: TargetRef[];
  workspaceDependencies: {workspaceId: string; capabilities: string[]; documentRef?: string}[];
  description?: string;
  assets?: Json[];
  metadata?: Fields;
}
export type TutorialDocument = DocumentBody & ({schemaVersion:2; flow?:never;dynamicSlots?:never} | {schemaVersion:3; flow:import('./graphFlow').GraphFlow;dynamicSlots?:import('./dynamicSlots').DynamicSlot[]});
export interface Address {
  sessionId: string;
  owner: string;
  stepEntryId: string;
  workspaceId: string;
  documentRef: string;
  viewportId: string;
  generation: number;
}
export interface Ticket extends Address {windowId: string; revision: string}
export interface EventEnvelope extends Ticket {
  eventId: string;
  type: string;
  source: 'learner' | 'editor' | 'tutorial' | 'system';
  timestamp: number;
  payload: Fields;
  actionId?: string;
}
export type Resolution = {status: 'resolved'; kind: TargetKind; identity: string; revision: string; geometry: Fields} |
  {status: 'missing' | 'ambiguous' | 'unsupported' | 'not-ready'; reason: string};
export interface WorkspaceContext {
  workspaceId: string; documentRef: string; windowId: string; revision: string;
  active: boolean; canvasReady: boolean; viewportIds: readonly string[];
}
export interface WorkspaceAdapter {
  capabilities: ReadonlySet<string>;
  context(): WorkspaceContext;
  mountResults?(refs:readonly TargetRef[]):()=>void;
  /** Wait for a learner to reveal a registered control. This supplies no
   * target resolution, click, command result or completion credit. */
  waitForAccess?(refs:readonly TargetRef[],ticket:Readonly<Ticket>,signal:AbortSignal):Promise<void>|undefined;
  resolveTarget(ref: TargetRef, members: readonly Resolution[]): Resolution;
  hitTest?(viewportId: string, point: readonly [number, number], kinds: readonly TargetKind[]): readonly TargetRef[];
  transform?(viewportId: string): readonly [number, number, number, number, number, number];
  // Capture this immutable ticket at input/action start, never on delivery.
  subscribe(ticket: Readonly<Ticket>, receive: (event: EventEnvelope) => void): () => void;
  overlay(spec: Fields, targets: readonly Resolution[], ticket: Readonly<Ticket>, binding?: OverlayBinding): () => void;
  presentation?(kind:'view'|'policy',spec:Fields,targets:readonly Resolution[],ticket:Readonly<Ticket>):()=>void;
  feedback?(ticket:Readonly<Ticket>,moduleId:string,state:'mismatch'|'satisfied',message:string):void;
  read?(key: string, config?:Fields): Json;
  execute?(command: string, args: Fields, ticket: Readonly<Ticket>, signal: AbortSignal): Promise<Json>;
}
export interface WorkspaceHost {
  // Return the registry key of the active adapter for this window/document.
  activate(address: Readonly<Address>, practice: Practice, signal: AbortSignal): Promise<string>;
}
export interface OverlayBinding {moduleId:string;targetIds:readonly string[];order:number}
export interface ModuleContext {
  readonly stepId: string;
  readonly work?:Readonly<import('./workFrames').StepWork>;
  readonly moduleId: string;
  readonly mode: Mode;
  scope: ResourceScope;
  sessionSignal: AbortSignal;
  ticket: Readonly<Ticket>;
  targets(): readonly Resolution[];
  feedback?(state:'mismatch'|'satisfied',message:string):void;
  present?(kind:'view'|'policy',spec:Fields):()=>void;
  show(spec: Fields): () => void;
  read(key: string, config?:Fields): Json | undefined;
  execute(command: string, args: Fields): Promise<Json>;
}
export interface ModuleInstance {
  prepare?(): void | Promise<void>;
  activate(): void | Promise<void>;
  event?(event: Readonly<EventEnvelope>): boolean | void;
  current?(): boolean | undefined;
  strokeReceipt?():import('./dynamicSlots').StrokeReceipt|undefined;
  businessError?():'wrong-assignment'|'wrong-position'|undefined;
  value?(): string|boolean|number|undefined;
  updatePreview?(config:Fields):void;
  pause?(): void;
  resume?(): void;
  dispose(): void;
}
export interface ModuleProperty {
  label:string;type:'color'|'number'|'enum'|'boolean'|'text'|'points';
  default:Json;min?:number;max?:number;integer?:boolean;options?:readonly string[];
  visibleWhen?:{field:string;equals:Json};unit?:string;reference?:'detector';
}
export interface ModuleDefinition {
  properties?:Readonly<Record<string,ModuleProperty>>;
  minTargets?:number;
  memberKinds?:readonly TargetKind[];
  type: string;
  version: number;
  role: 'visual' | 'guide' | 'feedback' | 'action' | 'detector';
  detection?: 'latched' | 'state';
  stateValue?: ValueDescriptor;
  pureState?(config:Fields):boolean;
  capabilities: readonly string[];
  targetKinds?: readonly TargetKind[];
  commands?: readonly string[];
  defaults?(): Fields;
  validate(config: Fields): void;
  validateBindings?(config:Fields,targets:readonly TargetRef[],phase?:'draft'|'complete'):void;
  create(ctx: ModuleContext, config: Fields): ModuleInstance;
}
export interface Diagnostic {code: string; message: string; path?: string; stepId?: string; moduleId?: string; targetId?: string}
export class TutorialError extends Error {
  constructor(readonly issue: Diagnostic) { super(issue.message); }
}
export class Registry<T> {
  private readonly entries = new Map<string, T>();
  get size(){return this.entries.size;}
  register(key: string, value: T): () => void {
    if (!key || this.entries.has(key)) throw new Error('注册键为空或重复：' + key);
    this.entries.set(key, value);
    let registered = true;
    return () => {
      if (registered) this.entries.delete(key);
      registered = false;
    };
  }
  get(key: string): T {
    const value = this.entries.get(key);
    if (!value) throw new Error('尚未注册：' + key);
    return value;
  }
}
export class ModuleRegistry extends Registry<ModuleDefinition> {
  add(definition: ModuleDefinition) {
    return this.register(definition.type, definition);
  }
}
export class WorkspaceAdapterRegistry extends Registry<WorkspaceAdapter> {
  supports(key: string, capabilities: readonly string[]) {
    const adapter = this.get(key);
    return capabilities.every(capability => adapter.capabilities.has(capability));
  }
}
