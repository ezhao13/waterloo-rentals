import type { Floor, Point } from './plan';

/** A straight run of wall, horizontal (`h`, at y = `at`) or vertical (`v`, at x = `at`). */
export interface WallRun {
  axis: 'h' | 'v';
  at: number;
  from: number;
  to: number;
  exterior: boolean;
}

const EPS = 1e-6;
const key = (axis: 'h' | 'v', at: number) => `${axis}${at.toFixed(3)}`;

type Interval = [number, number];

function union(intervals: Interval[]): Interval[] {
  const sorted = [...intervals].sort((a, b) => a[0] - b[0]);
  const out: Interval[] = [];
  for (const [from, to] of sorted) {
    const last = out.at(-1);
    if (last && from <= last[1] + EPS) last[1] = Math.max(last[1], to);
    else out.push([from, to]);
  }
  return out;
}

function subtract([from, to]: Interval, cuts: Interval[]): Interval[] {
  let pieces: Interval[] = [[from, to]];
  for (const [cutFrom, cutTo] of cuts) {
    pieces = pieces.flatMap(([a, b]): Interval[] => {
      if (cutTo <= a + EPS || cutFrom >= b - EPS) return [[a, b]];
      const left: Interval[] = cutFrom > a + EPS ? [[a, cutFrom]] : [];
      const right: Interval[] = cutTo < b - EPS ? [[cutTo, b]] : [];
      return [...left, ...right];
    });
  }
  return pieces;
}

/** The wall a segment lies in, if it is axis-aligned. */
function along(a: Point, b: Point): { id: string; span: Interval } | null {
  if (Math.abs(a.y - b.y) < EPS) {
    return { id: key('h', a.y), span: [Math.min(a.x, b.x), Math.max(a.x, b.x)] };
  }
  if (Math.abs(a.x - b.x) < EPS) {
    return { id: key('v', a.x), span: [Math.min(a.y, b.y), Math.max(a.y, b.y)] };
  }
  return null;
}

/**
 * The walls of a floor: every room edge, merged where rooms share a wall, with doorways,
 * openings and windows cut out. Each run is extended by half the wall's thickness at ends that
 * meet another wall (so corners close) but not at ends that frame a doorway or window.
 * With `cut: false` (thumbnails, too small to draw doors and windows) the walls stay whole
 * rather than showing unexplained gaps.
 */
export function wallRuns(
  floor: Floor,
  thickness: { exterior: number; interior: number },
  { cut = true }: { cut?: boolean } = {},
): WallRun[] {
  const lines = new Map<string, { axis: 'h' | 'v'; at: number; spans: Interval[] }>();
  const add = (axis: 'h' | 'v', at: number, span: Interval) => {
    const id = key(axis, at);
    const line = lines.get(id) ?? { axis, at, spans: [] };
    line.spans.push(span);
    lines.set(id, line);
  };
  for (const room of floor.rooms) {
    add('h', room.y, [room.x, room.x + room.w]);
    add('h', room.y + room.h, [room.x, room.x + room.w]);
    add('v', room.x, [room.y, room.y + room.h]);
    add('v', room.x + room.w, [room.y, room.y + room.h]);
  }

  const cuts = new Map<string, Interval[]>();
  const segments = !cut
    ? []
    : [
        ...floor.doors.map((door) => [door.hinge, door.jamb] as const),
        ...floor.openings.map((opening) => [opening.a, opening.b] as const),
        ...floor.windows.map((window) => [window.a, window.b] as const),
      ];
  for (const [a, b] of segments) {
    const wall = along(a, b);
    if (wall) cuts.set(wall.id, [...(cuts.get(wall.id) ?? []), wall.span]);
  }

  const runs: WallRun[] = [];
  for (const [id, line] of lines) {
    const edge = line.axis === 'h' ? floor.height : floor.width;
    const exterior = Math.abs(line.at) < EPS || Math.abs(line.at - edge) < EPS;
    const half = (exterior ? thickness.exterior : thickness.interior) / 2;
    for (const span of union(line.spans)) {
      for (const [from, to] of subtract(span, cuts.get(id) ?? [])) {
        runs.push({
          axis: line.axis,
          at: line.at,
          from: Math.abs(from - span[0]) < EPS ? from - half : from,
          to: Math.abs(to - span[1]) < EPS ? to + half : to,
          exterior,
        });
      }
    }
  }
  return runs;
}
