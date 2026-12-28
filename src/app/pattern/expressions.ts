import type {Scalar, Values, Variable} from './model';

const constants = new Map([['pi', Math.PI], ['PI', Math.PI], ['π', Math.PI], ['e', Math.E]]);
const reserved = new Set([
  ...Object.getOwnPropertyNames(Object.prototype), 'prototype', 'eval', 'Function', 'this',
  'globalThis', 'global', 'window', 'document', 'self', 'process', 'require', 'import',
  'Infinity', 'NaN', 'undefined', 'null', 'true', 'false',
]);

function finite(value: number, label: string): number {
  if (!Number.isFinite(value)) throw new Error(label + '必须是有限数值');
  return value;
}

function power(base: number, exponent: number): number {
  if (base === 0 && exponent <= 0) throw new Error('零的指数必须大于零');
  if (base < 0 && !Number.isInteger(exponent)) throw new Error('负底数只支持整数指数');
  return base ** exponent;
}

// 先在度数域归约到最近的象限轴。避免 cos(90°) 残留非零值，也不把近极点当成极点。
const rad = Math.PI / 180;
function trig(degrees: number, kind: 'sin' | 'cos' | 'tan'): number {
  const angle = degrees % 360;
  const quarter = Math.round(angle / 90);
  const delta = angle - 90 * quarter;
  // 只对精确特殊角使用恒等式，让计数参数 4*sin(30)、2*tan(45) 严格为整数。
  const c = Math.abs(delta) === 45 ? Math.SQRT1_2 : Math.cos(delta * rad);
  const s = Math.abs(delta) === 45 ? Math.sign(delta) * c
    : Math.abs(delta) === 30 ? Math.sign(delta) * .5 : Math.sin(delta * rad);
  const i = (quarter + 4) % 4;
  const sin = [s, c, -s, -c][i], cos = [c, -s, -c, s][i];
  if (kind === 'sin') return sin || 0;
  if (kind === 'cos') return cos || 0;
  if (cos === 0) throw new Error('tan 在 90° 的奇数倍处无定义');
  return sin === 0 ? 0 : sin / cos;
}

type Operation = (...args: number[]) => number;
// 正弦和余弦的反函数取主值，atan2 按 (y, x) 给出方向角。
const functions = new Map<string, [arity: number | 'many', operation: Operation]>([
  ['sin', [1, x => trig(x, 'sin')]], ['cos', [1, x => trig(x, 'cos')]], ['tan', [1, x => trig(x, 'tan')]],
  ['asin', [1, x => Math.abs(x) === .5 ? Math.sign(x) * 30 : Math.asin(x) / rad]],
  ['acos', [1, x => Math.abs(x) === .5 ? 90 - Math.sign(x) * 30 : Math.acos(x) / rad]],
  ['atan', [1, x => Math.atan(x) / rad]],
  ['atan2', [2, (y, x) => {
    if (x === 0 && y === 0) throw new Error('atan2 的两个参数不能同时为零');
    return Math.atan2(y, x) / rad;
  }]],
  ['sqrt', [1, Math.sqrt]], ['abs', [1, Math.abs]], ['pow', [2, power]],
  ['log', [1, Math.log]], ['ln', [1, Math.log]], ['exp', [1, Math.exp]],
  ['floor', [1, Math.floor]], ['ceil', [1, Math.ceil]], ['round', [1, Math.round]],
  ['min', ['many', Math.min]], ['max', ['many', Math.max]], ['hypot', ['many', Math.hypot]],
]);

export function validateName(name: string): void {
  if (typeof name !== 'string' || name.length > 64 || !/^[\p{L}_][\p{L}_0-9]*$/u.test(name)) {
    throw new Error('变量名限 1–64 个字符，只能用字母、汉字、下划线和非首位数字');
  }
  if (reserved.has(name) || constants.has(name) || functions.has(name)) {
    throw new Error('“' + name + '”是保留名称，请更换变量名');
  }
}

type Token = {text: string; start: number};
function tokenize(source: string): Token[] {
  if (typeof source !== 'string') throw new Error('只接受数值或公式');
  if (source.length > 1024) throw new Error('公式最多 1024 个字符');
  const regex = /\s+|(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[\p{L}_][\p{L}_0-9]*|[+*/^(),-]/uy;
  const tokens: Token[] = [];
  while (regex.lastIndex < source.length) {
    const start = regex.lastIndex;
    const match = regex.exec(source);
    if (!match) throw new Error('公式第 ' + (start + 1) + ' 个字符不合法');
    if (/^\s/.test(match[0])) continue;
    if (tokens.length >= 512) throw new Error('公式最多 512 个词元');
    tokens.push({text: match[0], start});
  }
  if (!tokens.length) throw new Error('公式不能为空');
  return tokens;
}

type Formula = (values: Values) => number;
const operators = new Map<string, [precedence: number, operation: Operation]>([
  ['+', [1, (a, b) => a + b]], ['-', [1, (a, b) => a - b]],
  ['*', [2, (a, b) => a * b]], ['/', [2, (a, b) => {
    if (b === 0) throw new Error('除数不能为零');
    return a / b;
  }]],
  ['^', [4, power]],
]);

// 一次解析同时取得依赖和求值器。依赖分析不代入虚构数值，以免误报函数定义域错误。
function parse(value: Scalar) {
  const names = new Set<string>();
  if (typeof value === 'number') {
    finite(value, '参数');
    return {names, tokens: [] as Token[], run: () => value};
  }
  const tokens = tokenize(value);
  let cursor = 0;
  const peek = () => tokens[cursor]?.text;
  function requireClose() {
    if (peek() !== ')') throw new Error('公式缺少右括号或运算符');
    cursor++;
  }
  function atom(depth: number): Formula {
    const text = peek();
    if (!text) throw new Error('公式末尾缺少数值或变量');
    cursor++;
    if (text === '+' || text === '-') {
      const operand = expression(3, depth + 1);
      return text === '-' ? values => -operand(values) : operand;
    }
    if (text === '(') {
      const inner = expression(0, depth + 1);
      requireClose();
      return inner;
    }
    if (/^[\d.]/.test(text)) {
      const n = finite(Number(text), '公式中的数字');
      return () => n;
    }
    if (peek() === '(') {
      const fn = functions.get(text);
      if (!fn) throw new Error('不支持的函数“' + text + '”');
      cursor++;
      const args: Formula[] = [];
      if (peek() !== ')') {
        args.push(expression(0, depth + 1));
        while (peek() === ',') {
          cursor++;
          args.push(expression(0, depth + 1));
        }
      }
      requireClose();
      const [arity, operation] = fn;
      if (arity === 'many' ? !args.length : args.length !== arity) {
        throw new Error(text + ' 需要' + (arity === 'many' ? '至少 1' : ' ' + arity) + ' 个参数');
      }
      return values => {
        const numbers = args.map(arg => arg(values));
        const x = numbers[0];
        if (text === 'sqrt' && x < 0) throw new Error('sqrt 的参数应为非负数');
        if ((text === 'log' || text === 'ln') && x <= 0) throw new Error(text + ' 的参数应为正数');
        if ((text === 'asin' || text === 'acos') && Math.abs(x) > 1) {
          throw new Error(text + ' 的参数应在 [-1, 1] 内');
        }
        return finite(operation(...numbers), text + ' 的结果');
      };
    }
    const constant = constants.get(text);
    if (constant !== undefined) return () => constant;
    validateName(text);
    names.add(text);
    return values => {
      const own = Object.getOwnPropertyDescriptor(values, text);
      if (!own) throw new Error('未定义变量“' + text + '”');
      return finite(own.value, '变量“' + text + '”');
    };
  }
  function expression(minPrecedence: number, depth: number): Formula {
    if (depth > 64) throw new Error('公式嵌套最多 64 层');
    let result = atom(depth);
    while (true) {
      const symbol = peek();
      const operator = operators.get(symbol);
      if (!operator || operator[0] < minPrecedence) return result;
      cursor++;
      const [precedence, apply] = operator;
      const left = result;
      const right = expression(symbol === '^' ? precedence : precedence + 1, depth + 1);
      result = values => finite(apply(left(values), right(values)), '“' + symbol + '”的运算结果');
    }
  }
  const run = expression(0, 0);
  if (cursor < tokens.length) throw new Error('公式第 ' + (tokens[cursor].start + 1) + ' 个字符处有多余内容或缺少运算符');
  return {names, tokens, run};
}

export function dependencies(value: Scalar): string[] {
  return [...parse(value).names];
}

export function evaluateScalar(value: Scalar, values: Values): number {
  return typeof value === 'number' ? finite(value, '参数') : parse(value).run(values);
}

/** 节点重接仅替换完整变量引用，保持未涉及的空白、科学计数法与原有优先级。 */
export function substituteVariable(value: Scalar, name: string, replacement: Scalar): Scalar {
  validateName(name);
  const {names, tokens} = parse(value);
  if (typeof value === 'number' || !names.has(name)) return value;
  const next = parse(replacement);
  if (tokens.length === 1) return replacement;
  const wrap = typeof replacement === 'number' ? replacement < 0 : next.tokens.length > 1;
  const insert = wrap ? '(' + replacement + ')' : String(replacement);
  let text = '', start = 0;
  for (const token of tokens) {
    if (token.text !== name) continue;
    text += value.slice(start, token.start) + insert;
    start = token.start + name.length;
  }
  text += value.slice(start);
  parse(text);
  return text;
}

function orderedVariables(variables: Variable[]) {
  if (!Array.isArray(variables)) throw new Error('变量列表必须是数组');
  if (variables.length > 256) throw new Error('变量最多 256 个');
  const definitions = new Map<string, Variable>();
  for (const variable of variables) {
    validateName(variable?.name);
    const {name, min, max} = variable;
    if (definitions.has(name)) throw new Error('变量“' + name + '”重复定义');
    if (min !== undefined) finite(min, name + ' 的下界');
    if (max !== undefined) finite(max, name + ' 的上界');
    if (min !== undefined && max !== undefined && min > max) throw new Error(name + ' 的区间下界不能大于上界');
    definitions.set(name, variable);
  }
  const ordered: {variable: Variable; run: Formula}[] = [];
  const visited = new Set<string>();
  const path: string[] = [];
  function visit(name: string) {
    if (visited.has(name)) return;
    const start = path.indexOf(name);
    if (start !== -1) throw new Error('变量循环依赖：' + [...path.slice(start), name].join(' → '));
    const variable = definitions.get(name);
    if (!variable) throw new Error(path.at(-1) + ' 引用了未定义变量“' + name + '”');
    path.push(name);
    let formula;
    try {
      formula = parse(variable.value);
    } catch (error) {
      throw new Error(name + ' 的公式错误：' + (error as Error).message);
    }
    for (const dependency of formula.names) visit(dependency);
    path.pop();
    visited.add(name);
    ordered.push({variable, run: formula.run});
  }
  for (const name of definitions.keys()) visit(name);
  return ordered;
}

/** 读取草稿时可以只验证声明、语法和依赖，未求解的参数仍须在生成前实际求值。 */
export function validateVariables(variables: Variable[]): void {
  orderedVariables(variables);
}

export function evaluateVariables(variables: Variable[]): Values {
  const values: Values = {};
  for (const {variable: {name, min, max}, run} of orderedVariables(variables)) {
    let result;
    try {
      result = run(values);
    } catch (error) {
      throw new Error(name + ' 的计算错误：' + (error as Error).message);
    }
    if (min !== undefined && result < min) throw new Error(name + ' 的值 ' + result + ' 小于下界 ' + min);
    if (max !== undefined && result > max) throw new Error(name + ' 的值 ' + result + ' 大于上界 ' + max);
    values[name] = result;
  }
  return values;
}
