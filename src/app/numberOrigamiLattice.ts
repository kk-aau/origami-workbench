import type {Point} from '../core/types';

export interface NumberLattice {
  side: number;
  vertices: Point[];
  /** 每个原纸格的中心落在该目标格中心，坐标记录目标格左上角。 */
  centers: Point[];
  peak: number;
}

/** 仅构造分片等距映射。正反色和无穿插的层序需由调用方另行验证。 */
export function fillNumberLattice(
  side: number, path: readonly Point[], random: () => number,
  {margin = 1, passes = 12}: {margin?: number; passes?: number} = {},
  repair?: {source: NumberLattice; movable: Uint8Array},
): NumberLattice | null {
  if (path.length === 4 * side + 1 && path[0][0] === path[4*side][0] && path[0][1] === path[4*side][1]) path = path.slice(0,-1);
  if (!Number.isInteger(side) || side < 1 || path.length !== 4 * side ||
      !Number.isInteger(margin) || margin < 0 || margin > 3 ||
      !Number.isInteger(passes) || passes < 0) return null;
  const m = side + 1;
  // 目标点以位集表示，每行末尾空一位，左右移位不会跨行。
  const w = 17 + 2 * margin, h = 6 + 2 * margin;
  const row = BigInt(w);
  const bits = Array.from({length: w * h}, (_, i) => 1n << BigInt(i));
  const index = new Map(bits.map((bit, i) => [bit, i]));
  const parity = [0n, 0n];
  for (let p = 0; p < bits.length; ++p) {
    if (p % w !== w - 1) parity[p & 1] |= bits[p];
  }
  const domains = Array<bigint>(m * m);
  const neighbors: number[][] = [];
  const queue: number[] = [];
  const order: number[] = [];
  const rank: number[] = [];
  const origin = path[0][0] + path[0][1];
  for (let i = 0; i < domains.length; ++i) {
    const x = i % m, y = Math.floor(i / m);
    domains[i] = parity[(x + y + origin) & 1];
    const adjacent: number[] = [];
    for (let dy = -1; dy <= 1; ++dy) for (let dx = -1; dx <= 1; ++dx) {
      if (!(dx || dy) || x + dx < 0 || x + dx > side || y + dy < 0 || y + dy > side) continue;
      const j = i + dy * m + dx;
      adjacent.push(dx && dy ? ~j : j);
    }
    neighbors.push(adjacent);
    rank.push(Math.min(x, y, side - x, side - y) + random());
    order.push(i);
  }
  for (let t = 0; t < path.length; ++t) {
    const [x, y] = path[t];
    if (!Number.isInteger(x) || !Number.isInteger(y) ||
        x < -margin || x > 15 + margin || y < -margin || y > 5 + margin) return null;
    const k = t % side;
    const i = [k, side + k * m, m * m - 1 - k, (side - k) * m][Math.floor(t / side)];
    domains[i] = bits[(y + margin) * w + x + margin];
    queue.push(i);
  }

  // AC-3：相邻点相距一格，对角点必须重合或构成目标格的对角线。
  function propagate() {
    for (let k = 0; k < queue.length; ++k) {
      const i = queue[k], a = domains[i];
      const horizontal = (a << 1n) | (a >> 1n);
      const axial = horizontal | (a << row) | (a >> row);
      const diagonal = a | (horizontal << row) | (horizontal >> row);
      for (const edge of neighbors[i]) {
        const j = edge < 0 ? ~edge : edge;
        const next = domains[j] & (edge < 0 ? diagonal : axial);
        if (!next) return false;
        if (domains[j] !== next) {
          domains[j] = next;
          queue.push(j);
        }
      }
    }
    queue.length = 0;
    return true;
  }
  // 局部重绘时，固定点和纸边同时参与传播。掩码使用原纸顶点编号。
  if (repair) {
    if (repair.source.side !== side || repair.movable.length !== domains.length) return null;
    for (let i = 0; i < domains.length; i++) if (!repair.movable[i]) {
      const [x,y] = repair.source.vertices[i];
      const bit = bits[(y+margin)*w+x+margin];
      if (x < -margin || x > 15+margin || y < -margin || y > 5+margin || !(domains[i] & bit)) return null;
      domains[i] = bit;
      queue.push(i);
    }
  }
  if (!propagate()) return null;
  
  // 四位数字的末位至少触及 x=14（数字 1）。小范围通用格网不强制铺满数字背景。
  const reserveFrame=side>15&&path.some(([x])=>x>=14);
  const borders=[];
  for(let y=0;reserveFrame&&y<=5;y++)for(let x=0;x<=15;x++)for(const dir of [1,w]){
    if(dir===1?(x===15||y!==0&&y!==5):(y===5||x!==0&&x!==15))continue;
    const a=bits[(y+margin)*w+x+margin],b=a<<BigInt(dir);
    const ids:number[]=[];
    let done=false;
    for(const i of order)if(domains[i]&a){
      for(const j of neighbors[i])if(j>=0&&(domains[j]&b)){
        if(domains[i]===a&&domains[j]===b)done=true;
        else ids.push(i,j);
      }
      if(done)break;
    }
    if(!done)borders.push({ids,a,b});
  }
  for(const {ids,a,b} of borders.sort((a,b)=>a.ids.length-b.ids.length)){
    let low=Infinity,first=-1,second=-1,done=false;
    for(let k=0;k<ids.length;k+=2){
      const i=ids[k],j=ids[k+1];
      if(!(domains[i]&a)||!(domains[j]&b))continue;
      if(domains[i]===a&&domains[j]===b){done=true;break;}
      const score=rank[i]+rank[j]+random()*4;
      if(score<low){low=score;first=i;second=j;}
    }
    if(done)continue;
    if(first<0)return null;
    domains[first]=a;domains[second]=b;queue.push(first,second);
    if(!propagate())return null;
  }
  const usage = new Int32Array(bits.length);
  const grid = new Int32Array(domains.length);
  for (const i of order.sort((a, b) => rank[a] - rank[b])) {
    let remaining = domains[i];
    if (remaining & (remaining - 1n)) {
      const saved = domains.slice();
      while (remaining) {
        let best = Infinity, pick = 0n;
        for (let a = remaining; a; a &= a - 1n) {
          const bit = a & -a;
          const score = usage[index.get(bit)!] + 1.5 * random();
          if (score < best) { best = score; pick = bit; }
        }
        domains[i] = pick;
        queue.push(i);
        if (propagate()) break;
        remaining ^= pick;
        queue.length = 0;
        for (let j = 0; j < domains.length; ++j) domains[j] = saved[j];
      }
      if (!remaining) return null;
    }
    grid[i] = index.get(domains[i])!;
    ++usage[grid[i]];
  }

  // 用原纸格左上顶点编号索引中心。每条边和中心组成一个三角形。
  const centers = new Int32Array(grid.length);
  const depth = new Int32Array(4 * bits.length);
  const faces = order.filter(i => i % m < side && i < side * m).sort((a, b) => a - b);
  const interior = faces.filter(i => i > m && i % m > 0 && (!repair || repair.movable[i]));
  const movableFace = (i:number) => !repair || repair.movable[i] || repair.movable[i+1] ||
    repair.movable[i+m] || repair.movable[i+m+1];
  function triangle(a: number, b: number, c: number) {
    const midpoint = a + b - 2 * c;
    return 4 * c + (midpoint === 1 ? 0 : midpoint === w + 2 ? 1 : midpoint === 2 * w + 1 ? 2 : 3);
  }
  // 边的两个端点有时沿同一路径往返，必须逐片计入重复覆盖。
  const costs = Float64Array.from({length: 4 * side * side + 1}, (_, d) => (d + 1) ** 6);
  // 数字矩形内部优先补齐空白，外部留出可自由伸展的余量。
  const inside = bits.map((_, p) => p%w >= margin && p%w < margin+15 &&
    p >= margin*w && p < (margin+5)*w);
  function adjust(i: number, c: number, delta: number) {
    const a = grid[i], b = grid[i+1], d = grid[i+m], e = grid[i+m+1];
    const t = triangle(a,b,c), r = triangle(b,e,c), u = triangle(e,d,c), l = triangle(d,a,c);
    if (delta < 0) {
      --depth[t]; --depth[r]; --depth[u]; --depth[l];
      return 0;
    }
    let cost = 0;
    for (const id of [t,r,u,l]) {
      if (!depth[id] && inside[c]) cost -= 32 ** 6;
      cost += costs[depth[id]++];
    }
    return cost;
  }
  function insert(i: number) {
    const a = grid[i], b = grid[i+1], d = grid[i+m], e = grid[i+m+1];
    const x = Math.min(a%w,b%w,d%w,e%w);
    const y = Math.floor(Math.min(a,b,d,e)/w);
    let c = y*w+x;
    if (y === h-1 || x === w-2) {
      c -= y === h-1 ? w : 1;
      centers[i] = c;
      return adjust(i,c,1);
    }
    const first = adjust(i,c,1);
    // 只有四角退化到一条边时才有两个可选中心。
    if (a === e && b === d) {
      const horizontal = Math.abs(a-b) === 1;
      const other = c - (horizontal ? w : 1);
      if ((horizontal ? y : x) > 0) {
        adjust(i,c,-1);
        const second = adjust(i,other,1);
        if (second < first) {
          centers[i] = other;
          return second;
        }
        adjust(i,other,-1);
        adjust(i,c,1);
      }
    }
    centers[i] = c;
    return first;
  }
  for (const i of faces) {
    if (repair && !movableFace(i)) {
      const [x,y] = repair.source.centers[i-Math.floor(i/m)];
      centers[i] = (y+margin)*w+x+margin;
      adjust(i,centers[i],1);
    } else insert(i);
  }
  let best = Infinity, peak = Infinity;
  let vertices = grid.slice(), chosen = centers.slice();
  function snapshot() {
    let high = 0, energy = 0;
    for (let k = 0; k < depth.length; ++k) {
      const d = depth[k];
      high = Math.max(high,d);
      energy += !d && inside[k >> 2] ? 45 ** 4 : d ** 4;
    }
    energy += Math.max(20, high)**4*20; if (energy < best) {
      peak = high;
      best = energy;
      vertices = grid.slice();
      chosen = centers.slice();
    }
  }
  snapshot();
  const offsets = [-1,1,-w,w];
  const around = [0,-1,-m,-m-1];
  for (let pass = 0; pass < passes; ++pass) {
    for (let k = interior.length - 1; k >= 0; --k) {
      const j = Math.floor(random() * (k+1));
      const i = interior[j];
      interior[j] = interior[k];
      interior[k] = i;
      let pick = grid[i], low = Infinity;
      for (const offset of around) adjust(i+offset, centers[i+offset], -1);
      candidate: for (const delta of offsets) {
        const p = grid[i-1] + delta;
        if (p < 0 || p >= bits.length || p%w === w-1) continue;
        for (const edge of neighbors[i]) {
          const dist = Math.abs(grid[edge < 0 ? ~edge : edge] - p);
          if (edge < 0 ? dist !== 0 && dist !== w-1 && dist !== w+1 : dist !== 1 && dist !== w) continue candidate;
        }
        grid[i] = p;
        let cost = 0;
        for (const offset of around) cost += insert(i+offset);
        for (const offset of around) adjust(i+offset, centers[i+offset], -1);
        cost *= 1 + random() * 0.9 * (1 - (pass+1)/passes);
        if (cost < low) { low = cost; pick = p; }
      }
      grid[i] = pick;
      for (const offset of around) insert(i+offset);
    }
    for (const i of faces) if (movableFace(i) && grid[i] === grid[i+m+1] && grid[i+1] === grid[i+m]) {
      adjust(i,centers[i],-1);
      insert(i);
    }
    snapshot();
  }
  const point = (p: number): Point => [p % w - margin, Math.floor(p / w) - margin];
  return {side, vertices: Array.from(vertices, point), centers: faces.map(i => point(chosen[i])), peak};
}


