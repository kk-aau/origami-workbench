import {readTessPaper} from '../tessellationParameters';
import {dependencies, validateName, validateVariables} from './expressions';
import type {DesignRules} from './fieldTypes';
import {arity, type Method, type PatternDocument, type Scalar, type TileSettings, type XY} from './model';
import {designEdgeKey,inactiveField,methodLabels} from './methods';
import {spiralSize,spiralSource} from './spiral';

const maxBytes = 8 * 1024 * 1024;
const encoder = new TextEncoder();
function checkSize(text: string) {
  if (text.length > maxBytes || encoder.encode(text).length > maxBytes) throw Error('镶嵌源稿超过 8 MiB。');
}

// 也接收来自内存的作品副本。在取值前排除访问器、隐藏字段和非数据原型。
function checkProperty(obj: object, key: PropertyKey, label: string) {
  const desc = Object.getOwnPropertyDescriptor(obj, key);
  if (typeof key !== 'string' || !desc?.enumerable || !('value' in desc)) throw Error(label + '含非数据属性。');
}

function record(value: unknown, label: string, limit: number): Record<string, unknown> {
  if (!value || typeof value !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) {
    throw Error(label + '必须是普通对象。');
  }
  const keys = Reflect.ownKeys(value);
  if (keys.length > limit) throw Error(label + '字段超过 ' + limit + ' 项。');
  for (const key of keys) checkProperty(value, key, label);
  return value as Record<string, unknown>;
}

function fields(value: unknown, label: string, required: string[], optional: string[] = []) {
  const obj = record(value, label, required.length + optional.length);
  for (const key of required) if (!Object.hasOwn(obj, key)) throw Error(label + '缺少字段 ' + key + '。');
  for (const key of Object.keys(obj)) {
    if (!required.includes(key) && !optional.includes(key)) throw Error(label + '含未知字段 ' + key + '。');
    if (obj[key] === undefined) throw Error(label + '的 ' + key + ' 未赋值。');
  }
  return obj;
}

function list(value: unknown, label: string, limit = 4096): unknown[] {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype) throw Error(label + '必须是数组。');
  if (value.length > limit) throw Error(label + '超过 ' + limit + ' 项。');
  if (Reflect.ownKeys(value).length !== value.length + 1) throw Error(label + '含空项或额外属性。');
  for (let i = 0; i < value.length; ++i) checkProperty(value, String(i), label);
  return value;
}

function finite(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) throw Error('需要有限数值。');
  return value;
}

function flag(value: unknown) {
  if (typeof value !== 'boolean') throw Error('开关必须为布尔值。');
  return value;
}

function choice<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  const result = allowed.find(item => item === value);
  if (!result) throw Error(label + '无效。');
  return result;
}

function text(value: unknown, label: string, limit: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > 2 * limit || [...value].length > limit ||
      /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u.test(value)) throw Error(label + '须为 1 至 ' + limit + ' 字的单行文本。');
  return value;
}

function identifier(value: unknown): string {
  const id = text(value, '标识', 128);
  if (id.includes('@') || id === 'prototype' || Object.hasOwn(Object.prototype, id)) throw Error('标识含保留名称或符号。');
  return id;
}

function checkTileKey(key: string) {
  const at = key.indexOf('@');
  identifier(at < 0 ? key : key.slice(0, at));
  if (at < 0) return;
  const suffix = key.slice(at + 1);
  if (!/^(grid:\d{1,16}:\d{1,16}|(?:radial|spiral):\d{1,16})$/.test(suffix) ||
      !suffix.split(':').slice(1).every(index => Number.isSafeInteger(Number(index)) && String(Number(index)) === index)) {
    throw Error('逐块覆盖的实例标识无效。');
  }
}

// Retain valid dormant identities even if the current mesh no longer has
// their targets. The compiler resolves them against the solved mesh.
function designId(raw: unknown, face = false): string {
  if (typeof raw !== 'string') throw Error('局部规则必须使用稳定标识。');
  if (raw.startsWith('@s:')) {
    const match = /^@s:(\d{1,2}):(\d{1,2}):(.+)$/u.exec(raw);
    const arms = Number(match?.[1]), shift = Number(match?.[2]);
    const target = match?.[3] ?? '';
    const invalid = () => Error('局部规则的螺旋标识无效。');
    if (!match || String(arms) !== match[1] || String(shift) !== match[2]) throw invalid();
    const point = !face && /^(\d{1,4}):(\d{1,2})$/.exec(target);
    const cell = face && /^spiral-(\d{1,4})-(\d{1,2})(?:-outer|-inner)?$/.exec(target);
    const cap = face && /^spiral-cap-(\d{1,2})-(\d{1,4})$/.exec(target);
    const center = face && /^spiral-center-(\d{1,4})$/.exec(target);
    const pair = point || cell;
    const layer = pair ? pair[1] : cap ? cap[2] : center ? center[1] : '';
    const arm = pair ? pair[2] : cap ? cap[1] : '0';
    if (String(Number(layer)) !== layer || String(Number(arm)) !== arm || Number(arm) >= arms) throw invalid();
    // Check that some valid source can contain this lock, even when the
    // current layer count has changed. Cells and vertices are zero-based.
    const layers = point ? Math.max(1,Number(layer)-shift-1) : Number(layer) + (cell ? 1 : 0);
    spiralSize(arms,shift,layers,/-(outer|inner)$/.test(target));
  } else if (!face && raw.startsWith('@w:')) {
    // A weld contains one contributing source point per distinct instance.
    if (raw.length > 131072) throw Error('焊接点标识过长。');
    let parts: unknown;
    try { parts = JSON.parse(raw.slice(3)); } catch { throw Error('焊接点标识格式无效。'); }
    const ids = list(parts, '焊接点来源', 192);
    const instances = new Set<string>();
    let previous = '', kind = '';
    for (const id of ids) {
      if (typeof id !== 'string' || id <= previous || !id.includes('@')) throw Error('焊接点来源无效或次序错误。');
      checkTileKey(id);
      const instance = id.slice(id.indexOf('@')), type = instance.split(':')[0];
      if (instances.has(instance) || (kind && kind !== type)) throw Error('焊接点实例重复或不匹配。');
      instances.add(instance);
      previous = id;
      kind = type;
    }
    if (ids.length < 2 || '@w:' + JSON.stringify(ids) !== raw) throw Error('焊接点标识不是规范格式。');
  } else checkTileKey(raw);
  return raw;
}

function checkEdgeKey(key: string) {
  let ends: unknown;
  try { ends = JSON.parse(key); } catch { throw Error('局部宽度节点的标识无效。'); }
  const [a,b] = list(ends,'局部宽度节点的端点',2);
  if (a === b || designEdgeKey(designId(a),designId(b)) !== key) throw Error('局部宽度节点的标识无效。');
}

function readDesign(raw: unknown, parameter: (value: unknown) => Scalar): DesignRules {
  const data = fields(raw, '局部折法', ['faces','edges','bands','over','handed'], ['anchor']);
  if (data.handed !== 1 && data.handed !== -1) throw Error('螺旋旋向必须是 1 或 -1。');
  const faces: DesignRules['faces'] = {};
  for (const [key, value] of Object.entries(record(data.faces, '局部面', 4096))) {
    designId(key, true);
    const rule = fields(value, '局部面', [], ['angle','scale']);
    if (rule.angle === undefined && rule.scale === undefined) throw Error('局部面需要角度或缩放。');
    faces[key] = {
      ...(rule.angle === undefined ? {} : {angle:parameter(rule.angle)}),
      ...(rule.scale === undefined ? {} : {scale:parameter(rule.scale)}),
    };
  }
  function widths(raw: unknown, label: string) {
    const seen = new Set<string>();
    return list(raw, label, 6000).map(value => {
      const edge = fields(value, label, ['a','b','width']);
      const a = designId(edge.a), b = designId(edge.b), key = designEdgeKey(a,b);
      if (a === b || seen.has(key)) throw Error(label + '的两个端点必须不同，同一条边不能重复设置。');
      seen.add(key);
      return {a,b,width:parameter(edge.width)};
    });
  }
  return {faces,edges:widths(data.edges,'局部共边'),bands:widths(data.bands,'编织带'),
    over:choice(data.over,['vertical','horizontal'],'穿压方向'),handed:data.handed,
    ...(data.anchor === undefined ? {} : {anchor:designId(data.anchor)})};
}

function scalar(value: unknown): Scalar {
  return typeof value === 'string' ? value : finite(value);
}

function parseDocument(value: unknown): PatternDocument {
  const root = fields(value, '镶嵌源稿', ['format','version','name','source','variables','points','edges','circles',
    'faces','constraints','array','spiral','fold','layout'],['detachedSpiral']);
  if (root.format !== 'zhezhi-pattern' || root.version !== 1) throw Error('不支持的镶嵌源稿格式或版本。');
  const name = text(root.name, '工程名', 256);
  const source = choice(root.source, ['sketch','spiral'], '设计源');
  let detachedSpiral:PatternDocument['detachedSpiral'];
  if(root.detachedSpiral!==undefined){
    const base=fields(root.detachedSpiral,'解除关联的螺旋来源',['arms','shift','layers','turn','subdivide']);
    detachedSpiral=spiralSource({arms:finite(base.arms),shift:finite(base.shift),layers:finite(base.layers),
      turn:finite(base.turn),subdivide:flag(base.subdivide),align:false},Number);
  }
  const variables = list(root.variables, '变量', 256).map(raw => {
    const v = fields(raw, '变量', ['name','value'], ['min','max']);
    return {name:text(v.name, '变量名', 64), value:scalar(v.value),
      ...(v.min === undefined ? {} : {min:finite(v.min)}), ...(v.max === undefined ? {} : {max:finite(v.max)})};
  });
  validateVariables(variables);
  const names = new Set(variables.map(v => v.name));
  // 草稿只检查公式语法和依赖。求值、约束和几何可行性由生成流程判定。
  function parameter(raw: unknown) {
    const result = scalar(raw);
    if (typeof result === 'string') for (const dep of dependencies(result)) {
      if (!names.has(dep)) throw Error('未定义变量“' + dep + '”。');
    }
    return result;
  }
  function parameters<K extends string>(obj: Record<string, unknown>, keys: readonly K[]) {
    return Object.fromEntries(keys.map(k => [k, parameter(obj[k])])) as Record<K, Scalar>;
  }

  const ids = new Set<string>();
  function entityId(raw: unknown) {
    const id = identifier(raw);
    if (ids.has(id)) throw Error('重复标识“' + id + '”。');
    ids.add(id);
    return id;
  }
  const points = list(root.points, '点').map(raw => {
    const p = fields(raw, '点', ['id','x','y'], ['locked']);
    return {id:entityId(p.id), x:parameter(p.x), y:parameter(p.y),
      ...(p.locked === undefined ? {} : {locked:flag(p.locked)})};
  });
  const pointIds = new Set(points.map(p => p.id));
  function point(raw: unknown) {
    if (typeof raw !== 'string' || !pointIds.has(raw)) throw Error('引用了不存在的点。');
    return raw;
  }
  const edges = list(root.edges, '线').map(raw => {
    const e = fields(raw, '线', ['id','kind','a','b']);
    if (e.a === e.b) throw Error('线需要两个不同的点。');
    return {id:entityId(e.id), kind:choice(e.kind, ['line','segment'], '线类型'), a:point(e.a), b:point(e.b)};
  });
  const circles = list(root.circles, '圆').map(raw => {
    const c = fields(raw, '圆', ['id','center','through']);
    if (c.center === c.through) throw Error('圆心与圆周点不能引用同一个点。');
    return {id:entityId(c.id), center:point(c.center), through:point(c.through)};
  });
  let facePoints = 0;
  const faces = list(root.faces, '面').map(raw => {
    const f = fields(raw, '面', ['id','points']);
    const ring = list(f.points, '面顶点', 256).map(point);
    facePoints += ring.length;
    if (facePoints > 32768) throw Error('面顶点总数超过 32768。');
    if (ring.length < 3 || new Set(ring).size !== ring.length) throw Error('面需要至少三个顶点且不得重复。');
    return {id:entityId(f.id), points:ring};
  });
  const kinds = Object.keys(arity) as (keyof typeof arity)[];
  const constraints = list(root.constraints, '约束').map(raw => {
    const c = fields(raw, '约束', ['id','kind','points'], ['value']);
    const kind = choice(c.kind, kinds, '约束类型');
    const refs = list(c.points, '约束点', arity[kind]).map(point);
    if (refs.length !== arity[kind]) throw Error('约束点数量不符。');
    if ((kind === 'distance' || kind === 'angle') !== (c.value !== undefined)) throw Error('仅距离和角度约束需要目标值。');
    return {id:entityId(c.id), kind, points:refs, ...(c.value === undefined ? {} : {value:parameter(c.value)})};
  });

  const arrayKeys = ['columns','rows','ux','uy','vx','vy','cx','cy','count','turn','scale'] as const;
  const a = fields(root.array, '排列', ['kind','mirror', ...arrayKeys]);
  const array = {kind:choice(a.kind, ['single','grid','radial','spiral'], '排列类型'),
    mirror:flag(a.mirror), ...parameters(a, arrayKeys)};
  const s = fields(root.spiral, '螺旋', ['arms','shift','layers','turn','align','subdivide']);
  const spiral = {...parameters(s, ['arms','shift','layers','turn']), align:flag(s.align), subdivide:flag(s.subdivide)};
  const f = fields(root.fold, '折法', ['method','angle','scale','width','overrides'], ['paper','remembered','seamOrder','design']);
  const method = choice(f.method, Object.keys(methodLabels) as Method[], '折法');
  const overrides: Record<string, TileSettings> = {};
  for (const [key, raw] of Object.entries(record(f.overrides, '逐块覆盖', 4096))) {
    checkTileKey(key);
    const t = fields(raw, '逐块覆盖', ['width','tilt','offset','assignment']);
    overrides[key] = {...parameters(t, ['width','tilt','offset']), assignment:choice(t.assignment, ['M','V','auto'], '山谷')};
  }
  const fold: PatternDocument['fold'] = {method, ...parameters(f, ['angle','scale','width']), overrides};
  if (f.design !== undefined) fold.design = readDesign(f.design, parameter);
  if(f.seamOrder!==undefined)fold.seamOrder=choice(f.seamOrder,['rows','columns'] as const,'接缝赋型顺序');
  if (f.remembered !== undefined) {
    fold.remembered={};
    for(const [key,raw] of Object.entries(record(f.remembered,'保留的折法参数',16))){
      if(!inactiveField(method,key))throw Error('保留的折法字段无效或与当前输入重复。');
      fold.remembered[key]=parameter(raw);
    }
  }
  if (f.paper !== undefined) {
    const paper = readTessPaper(fields(f.paper, '纸张', ['shape','margin'], ['fit','aspect','sides']));
    if (!paper) throw Error('纸张形状、尺寸或留边无效。');
    fold.paper = paper;
  }

  const layout: Record<string, XY> = {};
  const constraintIds = new Set(constraints.map(c => c.id));
  const designNodes = new Set<string>();
  if (fold.design) {
    for (const id of Object.keys(fold.design.faces)) designNodes.add('face:' + id);
    for (const {a,b} of fold.design.edges) designNodes.add('edge:' + designEdgeKey(a,b));
    for (const {a,b} of fold.design.bands) designNodes.add('band:' + designEdgeKey(a,b));
  }
  for (const [key, raw] of Object.entries(record(root.layout, '节点布局', 16384 + designNodes.size))) {
    const xy = list(raw, '节点坐标', 2);
    if (xy.length !== 2) throw Error('节点坐标必须有两项。');
    const position: XY = [finite(xy[0]), finite(xy[1])];
    if (!['array','spiral','fold'].includes(key)) {
      const split = key.indexOf(':'), id = key.slice(split + 1);
      if (split < 1) throw Error('节点布局缺少标识。');
      switch (key.slice(0, split)) {
        case 'v': validateName(id); if (!names.has(id)) continue; break;
        case 'point': if (!pointIds.has(identifier(id))) continue; break;
        case 'constraint': if (!constraintIds.has(identifier(id))) continue; break;
        case 'tile': checkTileKey(id); if (!Object.hasOwn(overrides, id)) continue; break;
        case 'face': case 'edge': case 'band':
          if (!designNodes.has(key)) {
            if (key.startsWith('face:')) designId(id,true);
            else checkEdgeKey(id);
            continue;
          }
          break;
        default: throw Error('未知的布局节点。');
      }
    }
    layout[key] = position;
  }
  return {format:root.format, version:root.version, name, source, variables, points, edges, circles, faces,
    constraints, array, spiral, fold, layout,...(detachedSpiral?{detachedSpiral}:{})};
}

export function encodePattern(doc: PatternDocument): string {
  const json = JSON.stringify(parseDocument(doc));
  checkSize(json);
  return json;
}

export function readPattern(value: unknown): PatternDocument {
  const doc = parseDocument(value);
  checkSize(JSON.stringify(doc));
  return doc;
}

// JSON.parse accepts duplicate keys and loses the first value. Scan only
// validated JSON, including escaped aliases of a face ID or property name.
function rejectRepeatedKeys(json: string) {
  const stack: Set<string>[] = [];
  for (let i = 0; i < json.length; i++) {
    if (json[i] === '{') {
      if (stack.length >= 16) throw Error('镶嵌源稿的嵌套过深。');
      stack.push(new Set());
    } else if (json[i] === '}') stack.pop();
    else if (json[i] === '"') {
      const start = i;
      while (json[++i] !== '"') if (json[i] === '\\') i++;
      let next = i + 1;
      while (/\s/.test(json[next])) next++;
      if (json[next] !== ':') continue;
      const key: string = JSON.parse(json.slice(start, i + 1));
      const keys = stack.at(-1)!;
      if (keys.has(key)) throw Error('镶嵌源稿含重复字段或标识。');
      keys.add(key);
    }
  }
}

export function decodePattern(text: string): PatternDocument {
  if (typeof text !== 'string') throw Error('镶嵌源稿必须是 JSON 文本。');
  checkSize(text);
  let raw: unknown;
  try { raw = JSON.parse(text.replace(/^\uFEFF/, '')); }
  catch { throw Error('镶嵌源稿的 JSON 语法无效。'); }
  rejectRepeatedKeys(text);
  return readPattern(raw);
}

export function semanticKey(doc: PatternDocument): string {
  const {layout, name, ...design} = doc;
  return JSON.stringify(design, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(k => [k, value[k]]))
      : value);
}
