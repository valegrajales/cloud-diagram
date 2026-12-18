import type { Point, Rect } from '../types.js';
import { collinearOverlap, inflate, segmentHits, simplify, type Segment } from './geometry.js';

const STEP = 16;
const STUB = 64;
export const PORT_SPACING = 32;
const key = (point: Point): string => `${point.x},${point.y}`;
const segmentKey = (a: Point, b: Point): string => [key(a), key(b)].sort().join('|');
type State = { x: number; y: number; direction: number; cost: number; estimate: number; parent?: string };
class Heap {
  private items: State[] = [];
  get length(): number { return this.items.length; }
  push(item: State): void {
    this.items.push(item);
    let i = this.items.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.items[p].estimate <= item.estimate) break;
      this.items[i] = this.items[p]; i = p;
    }
    this.items[i] = item;
  }
  pop(): State {
    const first = this.items[0], last = this.items.pop()!;
    if (this.items.length) {
      let i = 0;
      while (i * 2 + 1 < this.items.length) {
        let next = i * 2 + 1;
        if (next + 1 < this.items.length && this.items[next + 1].estimate < this.items[next].estimate) next++;
        if (last.estimate <= this.items[next].estimate) break;
        this.items[i] = this.items[next]; i = next;
      }
      this.items[i] = last;
    }
    return first;
  }
}
export class Router {
  private segments = new Set<string>();
  private parallelMoves = new Set<string>();
  private occupied = new Set<string>();
  private protectedPorts = new Set<string>();
  private blockedMoves = new Map<string, boolean>();
  constructor(private readonly obstacles: Rect[], private readonly width: number, private readonly height: number,
    private readonly borders: Segment[] = []) {}
  avoid(rect: Rect): void { this.obstacles.push(rect); this.blockedMoves.clear(); }
  followsBorder(a: Point, b: Point): boolean { return this.borders.some(border => collinearOverlap(a, b, border.a, border.b)); }
  portAvailable(point: Point, stub: Point): boolean {
    const dx = Math.sign(stub.x - point.x) * STEP, dy = Math.sign(stub.y - point.y) * STEP;
    for (let n = 0; n <= STUB / STEP; n++) {
      const current = { x: point.x + dx * n, y: point.y + dy * n };
      if (this.protectedPorts.has(key(current))) return false;
      if (this.occupied.has(key(current))) {
        if (n <= 2 || n === STUB / STEP) return false;
        const a = { x: current.x - dy, y: current.y + dx }, b = { x: current.x + dy, y: current.y - dx };
        if (!this.segments.has(segmentKey(a, current)) || !this.segments.has(segmentKey(current, b))) return false;
      }
      if (n && this.parallelMoves.has(segmentKey({ x: current.x - dx, y: current.y - dy }, current))) return false;
    }
    return true;
  }
  protectPort(point: Point, stub: Point): void {
    const dx = Math.sign(stub.x - point.x) * STEP, dy = Math.sign(stub.y - point.y) * STEP;
    for (let n = 0; n <= 2; n++) this.protectedPorts.add(key({ x: point.x + dx * n, y: point.y + dy * n }));
  }
  route(start: Point, end: Point): Point[] | undefined {
    if ([start, end].some(point => this.obstacles.some(rect => point.x > rect.x && point.x < rect.x + rect.width &&
      point.y > rect.y && point.y < rect.y + rect.height))) return undefined;
    const heap = new Heap(), records = new Map<string, State>(), best = new Map<string, number>();
    const stateKey = (s: State): string => `${s.x},${s.y},${s.direction}`;
    const first: State = { ...start, direction: -1, cost: 0, estimate: 0 };
    heap.push(first); records.set(stateKey(first), first);
    const deltas = [[STEP, 0], [0, STEP], [-STEP, 0], [0, -STEP]];
    let count = 0;
    while (heap.length && count++ < 250000) {
      const current = heap.pop();
      if (current.cost > (best.get(stateKey(current)) ?? Infinity)) continue;
      if (current.x === end.x && current.y === end.y) {
        const path: Point[] = [];
        let cursor: State | undefined = current;
        while (cursor) { path.push({ x: cursor.x, y: cursor.y }); cursor = cursor.parent ? records.get(cursor.parent) : undefined; }
        return simplify(path.reverse());
      }
      deltas.forEach(([dx, dy], direction) => {
        const next: State = { x: current.x + dx, y: current.y + dy, direction, cost: 0, estimate: 0, parent: stateKey(current) };
        if (next.x < 16 || next.y < 16 || next.x > this.width - 16 || next.y > this.height - 16) return;
        const move = segmentKey(current, next);
        let blocked = this.blockedMoves.get(move);
        if (blocked === undefined) {
          blocked = this.obstacles.some(rect => segmentHits(current, next, rect)) || this.followsBorder(current, next);
          this.blockedMoves.set(move, blocked);
        }
        if (blocked) return;
        if (this.protectedPorts.has(key(next))) return;
        if (this.parallelMoves.has(move)) return;
        next.cost = current.cost + STEP + (current.direction !== -1 && direction !== current.direction ? 32 : 0) + (this.occupied.has(key(next)) ? 96 : 0);
        const id = stateKey(next);
        if (next.cost >= (best.get(id) ?? Infinity)) return;
        next.estimate = next.cost + Math.abs(next.x - end.x) + Math.abs(next.y - end.y);
        best.set(id, next.cost); records.set(id, next); heap.push(next);
      });
    }
    return undefined;
  }
  reserve(points: Point[]): void {
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i], distance = Math.abs(b.x - a.x) + Math.abs(b.y - a.y);
      const dx = Math.sign(b.x - a.x) * STEP, dy = Math.sign(b.y - a.y) * STEP;
      for (let n = 0; n < distance / STEP; n++) {
        const p = { x: a.x + dx * n, y: a.y + dy * n }, q = { x: p.x + dx, y: p.y + dy };
        this.segments.add(segmentKey(p, q)); this.occupied.add(key(p)); this.occupied.add(key(q));
        for (let offset = -PORT_SPACING + STEP; offset < PORT_SPACING; offset += STEP) {
          const x = dy ? offset : 0, y = dx ? offset : 0;
          this.parallelMoves.add(segmentKey({ x: p.x + x, y: p.y + y }, { x: q.x + x, y: q.y + y }));
        }
      }
    }
  }
}
export type Side = 'right' | 'left' | 'top' | 'bottom';
export function port(rect: Rect, side: Side, offset: number): { point: Point; stub: Point } {
  let x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  if (side === 'right' || side === 'left') {
    x = side === 'right' ? rect.x + rect.width : rect.x;
    y = Math.max(rect.y + 32, Math.min(rect.y + rect.height - 32, y + offset));
  } else {
    y = side === 'bottom' ? rect.y + rect.height : rect.y;
    x = Math.max(rect.x + 32, Math.min(rect.x + rect.width - 32, x + offset));
  }
  const point = { x, y };
  return { point, stub: { x: x + (side === 'right' ? STUB : side === 'left' ? -STUB : 0), y: y + (side === 'bottom' ? STUB : side === 'top' ? -STUB : 0) } };
}
export function routeBetween(router: Router, from: Rect & { id: string }, to: Rect & { id: string }, ports: Map<string, number>, obstacles: Rect[]): Point[] {
  const dx = to.x - from.x, dy = to.y - from.y;
  const preferred: [Side, Side] = Math.abs(dx) >= Math.abs(dy) ?
    dx >= 0 ? ['right', 'left'] : ['left', 'right'] : dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom'];
  const sides: Side[] = ['right', 'bottom', 'left', 'top'];
  const pairs: [Side, Side][] = [preferred, ['right', 'left'], ['bottom', 'top'], ['left', 'right'], ['top', 'bottom'],
    ...sides.flatMap(a => sides.map((b): [Side, Side] => [a, b]))];
  const attempted = new Set<string>();
  const offset = (id: string, side: Side): number => {
    const index = ports.get(`${id}/${side}`) ?? 0;
    return index === 0 ? 0 : (index % 2 ? 1 : -1) * Math.ceil(index / 2) * PORT_SPACING;
  };
  const offsets = (rect: Rect & { id: string }, side: Side): number[] => {
    const radius = (['left', 'right'].includes(side) ? rect.height : rect.width) / 2 - 32;
    const alternatives = Array.from({ length: radius * 2 / PORT_SPACING + 1 }, (_, index) => index * PORT_SPACING - radius)
      .sort((a, b) => Math.abs(a) - Math.abs(b) || b - a);
    return [...new Set([offset(rect.id, side), ...alternatives])].filter(value => Math.abs(value) <= radius);
  };
  for (const [sourceSide, targetSide] of pairs) {
    const pair = `${sourceSide}/${targetSide}`;
    if (attempted.has(pair)) continue;
    attempted.add(pair);
    const sources = offsets(from, sourceSide).map(value => port(from, sourceSide, value));
    const targets = offsets(to, targetSide).map(value => port(to, targetSide, value));
    for (const a of sources) for (const b of targets) {
      if (router.followsBorder(a.point, a.stub) || router.followsBorder(b.stub, b.point)) continue;
      if (!router.portAvailable(a.point, a.stub) || !router.portAvailable(b.point, b.stub)) continue;
      if (obstacles.some(rect => rect !== from && segmentHits(a.point, a.stub, inflate(rect, 4))) ||
          obstacles.some(rect => rect !== to && segmentHits(b.stub, b.point, inflate(rect, 4)))) continue;
      const middle = router.route(a.stub, b.stub);
      if (middle) {
        const points = simplify([a.point, ...middle, b.point]);
        ports.set(`${from.id}/${sourceSide}`, (ports.get(`${from.id}/${sourceSide}`) ?? 0) + 1);
        ports.set(`${to.id}/${targetSide}`, (ports.get(`${to.id}/${targetSide}`) ?? 0) + 1);
        router.reserve(points); router.protectPort(a.point, a.stub); router.protectPort(b.point, b.stub);
        return points;
      }
    }
  }
  throw new Error(`ROUTE_BLOCKED ${from.id} -> ${to.id}: no safe orthogonal corridor. Split this view or simplify confirmed relationships.`);
}
