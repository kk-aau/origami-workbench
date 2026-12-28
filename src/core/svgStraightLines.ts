import type {Point} from './types';

export type SVGMatrix = [number, number, number, number, number, number];
export class SVGCurveError extends Error {}

function finite(value: number): number {
  if (!Number.isFinite(value)) throw new Error('SVG 数值超出有限范围');
  return value;
}

export function svgPoint([a,b,c,d,e,f]: SVGMatrix, [x,y]: Point): Point {
  return [finite(a*x+c*y+e), finite(b*x+d*y+f)];
}

export function svgMultiply(parent: SVGMatrix, child: SVGMatrix): SVGMatrix {
  const [a,b,c,d] = parent;
  const [x,y,u,v,e,f] = child;
  return [finite(a*x+c*y), finite(b*x+d*y), finite(a*u+c*v), finite(b*u+d*v), ...svgPoint(parent,[e,f])];
}

// Sticky matches cannot skip malformed input or rescan the remaining suffix.
class Scanner {
  index = 0;
  private readonly numeric = /[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y;
  constructor(readonly text: string) { this.spaces(); }

  get char() { return this.text[this.index] ?? ''; }

  spaces() {
    while (/[ \r\n\t]/.test(this.char)) this.index++;
  }

  fail(reason: string): never {
    throw new Error('SVG 第 ' + (this.index+1) + ' 个字符处' + reason);
  }

  number(afterNumber: boolean, compact: boolean): number {
    if (afterNumber) {
      const start = this.index;
      this.spaces();
      if (this.char === ',') {
        this.index++;
        this.spaces();
      } else if (!compact && start === this.index) {
        this.fail('缺少数值分隔符');
      }
    }
    this.numeric.lastIndex = this.index;
    const match = this.numeric.exec(this.text);
    if (!match) this.fail('需要有效数值');
    this.index = this.numeric.lastIndex;
    return finite(Number(match[0]));
  }
}

export function svgNumbers(text: string): number[] {
  const s = new Scanner(text);
  const numbers: number[] = [];
  while (s.char) {
    numbers.push(s.number(numbers.length > 0, false));
    const end = s.index;
    s.spaces();
    if (s.char) s.index = end;
  }
  return numbers;
}

function transformPart(name: string, args: number[]): SVGMatrix {
  const [x,y,z,a,b,c] = args;
  const n = args.length;
  if (name === 'matrix' && n === 6) return [x,y,z,a,b,c];
  if (name === 'translate' && (n === 1 || n === 2)) return [1,0,0,1,x,y ?? 0];
  if (name === 'scale' && (n === 1 || n === 2)) return [x,0,0,y ?? x,0,0];
  const angle = (x % 360) * Math.PI / 180;
  if (name === 'skewX' && n === 1) return [1,0,Math.tan(angle),1,0,0];
  if (name === 'skewY' && n === 1) return [1,Math.tan(angle),0,1,0,0];
  if (name === 'rotate' && (n === 1 || n === 3)) {
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const rotation: SVGMatrix = [cos,sin,-sin,cos,0,0];
    if (n === 1) return rotation;
    return svgMultiply([1,0,0,1,y,z], svgMultiply(rotation,[1,0,0,1,-y,-z]));
  }
  throw new Error('SVG 变换名称或参数个数无效：' + name);
}

export function svgTransform(text: string): SVGMatrix {
  let result: SVGMatrix = [1,0,0,1,0,0];
  const s = new Scanner(text);
  const part = /([a-zA-Z]+)[ \r\n\t]*\(([^()]*)\)/y;
  while (s.char) {
    part.lastIndex = s.index;
    const match = part.exec(text);
    if (!match) return s.fail('变换格式错误');
    result = svgMultiply(result, transformPart(match[1],svgNumbers(match[2])));
    s.index = part.lastIndex;
    s.spaces();
    if (s.char === ',') {
      s.index++;
      s.spaces();
      if (!s.char) s.fail('缺少后续变换');
    }
  }
  return result;
}

export function svgPathLines(d: string): [Point,Point][] {
  const lines: [Point,Point][] = [];
  const s = new Scanner(d);
  let point: Point = [0,0];
  let start: Point | undefined;
  let command = '';
  while (s.char) {
    const explicit = /[a-zA-Z]/.test(s.char);
    if (explicit) {
      command = s.char;
      s.index++;
      s.spaces();
    }
    const op = command.toUpperCase();
    if (/[CQAST]/.test(op)) throw new SVGCurveError('SVG 路径包含曲线命令 ' + command);
    if (!start && op !== 'M') s.fail('路径必须从 M 或 m 开始');
    if (op === 'Z' && start) {
      if (point[0] !== start[0] || point[1] !== start[1]) lines.push([point,start]);
      point = start;
      command = '';
      continue;
    }
    if (!/^[MLHV]$/.test(op)) s.fail('路径命令无效');
    const relative = command !== op;
    const first = s.number(!explicit,true);
    const x = op === 'V' ? point[0] : finite(first + (relative ? point[0] : 0));
    const y = op === 'H' ? point[1] : finite((op === 'V' ? first : s.number(true,true)) + (relative ? point[1] : 0));
    const next: Point = [x,y];
    if (op === 'M') {
      start = next;
      command = relative ? 'l' : 'L';
    } else {
      lines.push([point,next]);
    }
    point = next;
    s.spaces();
  }
  return lines;
}

