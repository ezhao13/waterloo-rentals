import type { LaundryType, ListingType, PropertyKind } from '@wr/shared';

/**
 * Generated floor plans. Listings have no photos, so each one gets a line drawing built from its
 * facts: the rooms it says it has, laid out the way Waterloo apartments and student houses usually
 * are (living space by the entrance, bedrooms off a hall). The same listing always gets the same
 * drawing. It is an illustration, not the real layout, and the page says so.
 *
 * Units are metres. x grows to the right, y grows down (SVG convention).
 */

export interface PlanFacts {
  id: string;
  type: ListingType;
  propertyKind: PropertyKind;
  /** 0 means studio. */
  bedrooms: number;
  bathrooms: number;
  laundry: LaundryType;
}

export type RoomKind =
  'STUDIO' | 'LIVING' | 'KITCHEN' | 'BEDROOM' | 'BATH' | 'WC' | 'LAUNDRY' | 'STAIRS' | 'HALL';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Room extends Rect {
  kind: RoomKind;
  /** The room a private-room listing rents out. */
  yours: boolean;
}

/** A hinged door: it turns on `hinge`, closes against `jamb`, and opens to `leaf`. */
export interface Door {
  hinge: Point;
  jamb: Point;
  leaf: Point;
}

/** A stretch of wall: a doorless opening or a window. */
export interface Segment {
  a: Point;
  b: Point;
}

export interface Floor {
  /** "Main floor" / "Upper floor" on two-storey plans, otherwise null. */
  name: string | null;
  width: number;
  height: number;
  rooms: Room[];
  doors: Door[];
  openings: Segment[];
  windows: Segment[];
}

export interface Plan {
  floors: Floor[];
}

// Dimensions, in metres.
const HALL_WIDTH = 1.2;
const DOOR = 0.8;
const SMALL_DOOR = 0.7;
const JAMB_INSET = 0.15;
const GRID = 0.05;

/** FNV-1a: a stable 32-bit seed from the listing id. */
function seedFrom(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** mulberry32: small, fast and good enough to vary a drawing. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Random = () => number;

const between = (rng: Random, low: number, high: number) => low + (high - low) * rng();
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

function shuffled<T>(items: T[], rng: Random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** A room waiting to be placed along the hall: its width along the hall, and whether it can grow. */
interface StripRoom {
  kind: RoomKind;
  width: number;
  yours: boolean;
}

/** Bedrooms first, then everything else that opens off the hall on this floor. */
function stripRooms(
  rng: Random,
  depth: number,
  counts: { bedrooms: number; yours: number; baths: number; wc: boolean; laundry: boolean },
  stairs: boolean,
): StripRoom[] {
  const rooms: StripRoom[] = [];
  for (let i = 0; i < counts.bedrooms; i++) {
    const width = Math.max(2.8, between(rng, 10, 13.5) / depth);
    rooms.push({ kind: 'BEDROOM', width, yours: i === counts.yours });
  }
  for (let i = 0; i < counts.baths; i++) {
    rooms.push({ kind: 'BATH', width: between(rng, 1.7, 2.1), yours: false });
  }
  if (counts.wc) rooms.push({ kind: 'WC', width: between(rng, 1.2, 1.4), yours: false });
  if (counts.laundry) rooms.push({ kind: 'LAUNDRY', width: between(rng, 1.3, 1.5), yours: false });
  if (stairs) rooms.push({ kind: 'STAIRS', width: between(rng, 1.2, 1.4), yours: false });
  return rooms;
}

const length = (strip: StripRoom[]) => sum(strip.map((room) => room.width));

/**
 * Splits the rooms between the two sides of the hall so the sides come out about the same
 * length, then lets bedrooms (and a kitchen) on the shorter side grow to square the ends off.
 */
function balance(rooms: StripRoom[], kitchen: StripRoom | null, rng: Random) {
  const sides: [StripRoom[], StripRoom[]] = [[], []];
  for (const room of [...rooms].sort((a, b) => b.width - a.width)) {
    const side = length(sides[0]) <= length(sides[1]) ? sides[0] : sides[1];
    side.push(room);
  }

  // A kitchen joins the hall when that evens the sides out; otherwise it stays by the living room.
  let kitchenInHall = false;
  if (kitchen) {
    const short = length(sides[0]) <= length(sides[1]) ? sides[0] : sides[1];
    const gap = Math.abs(length(sides[0]) - length(sides[1]));
    if (Math.abs(gap - kitchen.width) < gap) {
      short.push(kitchen);
      kitchenInHall = true;
    }
  }

  const [long, short] =
    length(sides[0]) >= length(sides[1]) ? [sides[0], sides[1]] : [sides[1], sides[0]];
  const gap = length(long) - length(short);
  if (short.length > 0 && gap > 0) {
    const growable = short.filter((room) => room.kind === 'BEDROOM' || room.kind === 'KITCHEN');
    const targets = growable.length > 0 ? growable : short;
    const total = length(targets);
    for (const room of targets) room.width += (gap * room.width) / total;
  }

  return {
    sides: sides.map((side) => shuffled(side, rng)).filter((side) => side.length > 0),
    kitchenInHall,
  };
}

/** A door in a horizontal wall at `wallY`, near one end of `room`, opening into it. */
function doorInto(room: Rect, wallY: number, direction: 1 | -1, size: number, atStart: boolean) {
  const width = Math.min(size, room.w - 2 * JAMB_INSET);
  const hingeX = atStart ? room.x + JAMB_INSET : room.x + room.w - JAMB_INSET;
  const jambX = atStart ? hingeX + width : hingeX - width;
  return {
    hinge: { x: hingeX, y: wallY },
    jamb: { x: jambX, y: wallY },
    leaf: { x: hingeX, y: wallY + direction * width },
  };
}

function windowIn(from: number, to: number, at: number, axis: 'x' | 'y', size: number): Segment {
  const middle = (from + to) / 2;
  const half = Math.min(size, (to - from) * 0.5) / 2;
  return axis === 'x'
    ? { a: { x: middle - half, y: at }, b: { x: middle + half, y: at } }
    : { a: { x: at, y: middle - half }, b: { x: at, y: middle + half } };
}

const HAS_WINDOW: ReadonlySet<RoomKind> = new Set(['BEDROOM', 'KITCHEN', 'LIVING', 'STUDIO']);

/**
 * One floor: an optional block of living space at the left, then a hall with rooms along one or
 * both sides of it.
 */
function hallFloor(
  rng: Random,
  name: string | null,
  options: {
    depth: number;
    strip: StripRoom[];
    living: boolean;
    kitchen: boolean;
    bedrooms: number;
  },
): Floor {
  const { depth } = options;
  const kitchen: StripRoom | null = options.kitchen
    ? { kind: 'KITCHEN', width: between(rng, 2.6, 3.2), yours: false }
    : null;
  const { sides, kitchenInHall } = balance(options.strip, kitchen, rng);
  const top = sides[0] ?? [];
  const bottom = sides[1] ?? [];

  const height = bottom.length > 0 ? 2 * depth + HALL_WIDTH : depth + HALL_WIDTH;
  const hallLength = Math.max(length(top), length(bottom));
  const rooms: Room[] = [];
  const doors: Door[] = [];
  const openings: Segment[] = [];
  const windows: Segment[] = [];

  // Living space by the entrance.
  let blockWidth = 0;
  if (options.living) {
    const livingArea = between(rng, 17, 22) + 1.2 * options.bedrooms;
    const kitchenArea =
      kitchen && !kitchenInHall ? between(rng, 8, 10) + 0.5 * options.bedrooms : 0;
    blockWidth = clamp((livingArea + kitchenArea) / height, 3.6, 6.5);
    const livingHeight =
      kitchenArea > 0
        ? clamp((height * livingArea) / (livingArea + kitchenArea), height * 0.45, height - 2.6)
        : height;
    rooms.push({ kind: 'LIVING', x: 0, y: 0, w: blockWidth, h: livingHeight, yours: false });
    windows.push(windowIn(0, blockWidth, 0, 'x', 1.8));
    if (kitchenArea > 0) {
      rooms.push({
        kind: 'KITCHEN',
        x: 0,
        y: livingHeight,
        w: blockWidth,
        h: height - livingHeight,
        yours: false,
      });
      // Open plan: most of the wall between kitchen and living room is missing.
      openings.push({
        a: { x: blockWidth * 0.35, y: livingHeight },
        b: { x: blockWidth - JAMB_INSET, y: livingHeight },
      });
      windows.push(windowIn(0, blockWidth, height, 'x', 1.4));
    }
    // The front door, in the outside wall of the living room.
    const hingeY = Math.min(livingHeight, depth + HALL_WIDTH) - JAMB_INSET;
    doors.push({
      hinge: { x: 0, y: hingeY },
      jamb: { x: 0, y: hingeY - 0.9 },
      leaf: { x: 0.9, y: hingeY },
    });
    // The hall opens straight into the living space.
    openings.push({ a: { x: blockWidth, y: depth }, b: { x: blockWidth, y: depth + HALL_WIDTH } });
  }

  rooms.push({
    kind: 'HALL',
    x: blockWidth,
    y: depth,
    w: hallLength,
    h: HALL_WIDTH,
    yours: false,
  });

  const placeSide = (
    side: StripRoom[],
    y: number,
    wallY: number,
    direction: 1 | -1,
    outerY: number,
  ) => {
    let x = blockWidth;
    for (const spec of side) {
      const room: Room = { kind: spec.kind, x, y, w: spec.width, h: depth, yours: spec.yours };
      rooms.push(room);
      if (spec.kind === 'KITCHEN' || spec.kind === 'STAIRS') {
        openings.push({
          a: { x: x + 0.2, y: wallY },
          b: { x: x + room.w - 0.2, y: wallY },
        });
      } else {
        const size = spec.kind === 'BEDROOM' ? DOOR : SMALL_DOOR;
        doors.push(doorInto(room, wallY, direction, size, rng() < 0.5));
      }
      if (HAS_WINDOW.has(spec.kind)) windows.push(windowIn(x, x + room.w, outerY, 'x', 1.5));
      x += spec.width;
    }
  };
  placeSide(top, 0, depth, -1, 0);
  placeSide(bottom, depth + HALL_WIDTH, depth + HALL_WIDTH, 1, height);

  return {
    name,
    width: blockWidth + hallLength,
    height,
    rooms,
    doors,
    openings,
    windows,
  };
}

/**
 * A studio: one main room, with the kitchen and bathroom along one side (and a laundry closet
 * off the kitchen when there is in-suite laundry).
 */
function studioFloor(rng: Random, laundry: boolean, bath: 'BATH' | 'WC'): Floor {
  const height = between(rng, 4.2, 5);
  const mainWidth = between(rng, 24, 30) / height;
  const sideWidth = laundry ? between(rng, 2.7, 3) : between(rng, 2.3, 2.7);
  const bathHeight = between(rng, 2, 2.3);
  const kitchenHeight = height - bathHeight;
  const bathWidth = laundry ? sideWidth - 1.1 : sideWidth;
  const x = mainWidth;

  const rooms: Room[] = [
    { kind: 'STUDIO', x: 0, y: 0, w: mainWidth, h: height, yours: false },
    { kind: 'KITCHEN', x, y: 0, w: sideWidth, h: kitchenHeight, yours: false },
    { kind: bath, x, y: kitchenHeight, w: bathWidth, h: bathHeight, yours: false },
  ];
  const openings: Segment[] = [{ a: { x, y: 0.2 }, b: { x, y: kitchenHeight - 0.2 } }];
  if (laundry) {
    const closet: Room = {
      kind: 'LAUNDRY',
      x: x + bathWidth,
      y: kitchenHeight,
      w: sideWidth - bathWidth,
      h: bathHeight,
      yours: false,
    };
    rooms.push(closet);
    openings.push({
      a: { x: closet.x + JAMB_INSET, y: kitchenHeight },
      b: { x: closet.x + closet.w - JAMB_INSET, y: kitchenHeight },
    });
  }

  const bathDoor = Math.min(SMALL_DOOR, bathHeight - 2 * JAMB_INSET);
  const doors: Door[] = [
    {
      hinge: { x, y: kitchenHeight + JAMB_INSET },
      jamb: { x, y: kitchenHeight + JAMB_INSET + bathDoor },
      leaf: { x: x + bathDoor, y: kitchenHeight + JAMB_INSET },
    },
    // Front door in the bottom wall, next to the bathroom.
    {
      hinge: { x: mainWidth - JAMB_INSET, y: height },
      jamb: { x: mainWidth - JAMB_INSET - 0.9, y: height },
      leaf: { x: mainWidth - JAMB_INSET, y: height - 0.9 },
    },
  ];

  return {
    name: null,
    width: mainWidth + sideWidth,
    height,
    rooms,
    doors,
    openings,
    windows: [
      windowIn(0, mainWidth, 0, 'x', 1.8),
      windowIn(0, height, 0, 'y', 1.5),
      windowIn(x, x + sideWidth, 0, 'x', 1.2),
    ],
  };
}

function mapFloor(floor: Floor, point: (p: Point) => Point, rect: (r: Room) => Room): Floor {
  const segment = (s: Segment) => ({ a: point(s.a), b: point(s.b) });
  return {
    ...floor,
    rooms: floor.rooms.map(rect),
    doors: floor.doors.map((d) => ({
      hinge: point(d.hinge),
      jamb: point(d.jamb),
      leaf: point(d.leaf),
    })),
    openings: floor.openings.map(segment),
    windows: floor.windows.map(segment),
  };
}

/** Mirror image, left to right and/or top to bottom, so plans don't all face the same way. */
function mirror(floor: Floor, horizontal: boolean, vertical: boolean): Floor {
  const { width, height } = floor;
  const fx = (x: number) => (horizontal ? width - x : x);
  const fy = (y: number) => (vertical ? height - y : y);
  return mapFloor(
    floor,
    (p) => ({ x: fx(p.x), y: fy(p.y) }),
    (r) => ({
      ...r,
      x: horizontal ? width - r.x - r.w : r.x,
      y: vertical ? height - r.y - r.h : r.y,
    }),
  );
}

/** Snaps to a 5 cm grid, rounding edges (not sizes) so rooms that touch still touch. */
function snap(floor: Floor): Floor {
  const s = (n: number) => Math.round(n / GRID) * GRID;
  const tidy = (n: number) => Number(s(n).toFixed(2));
  return {
    ...mapFloor(
      floor,
      (p) => ({ x: tidy(p.x), y: tidy(p.y) }),
      (r) => {
        const x = tidy(r.x);
        const y = tidy(r.y);
        return {
          ...r,
          x,
          y,
          w: Number((tidy(r.x + r.w) - x).toFixed(2)),
          h: Number((tidy(r.y + r.h) - y).toFixed(2)),
        };
      },
    ),
    width: tidy(floor.width),
    height: tidy(floor.height),
  };
}

/** Turns a landscape plan on its side (for narrow screens): x and y swap. */
export function transpose(floor: Floor): Floor {
  return {
    ...mapFloor(
      floor,
      (p) => ({ x: p.y, y: p.x }),
      (r) => ({ ...r, x: r.y, y: r.x, w: r.h, h: r.w }),
    ),
    width: floor.height,
    height: floor.width,
  };
}

/** Houses with three or more bedrooms, and any unit with five or more, get two storeys. */
function twoStoreys(facts: PlanFacts): boolean {
  const house = facts.propertyKind === 'HOUSE' || facts.propertyKind === 'TOWNHOUSE';
  return (house && facts.bedrooms >= 3) || facts.bedrooms >= 5;
}

export function generatePlan(facts: PlanFacts): Plan {
  const rng = random(seedFrom(facts.id));
  const bedrooms = clamp(Math.round(facts.bedrooms), 0, 8);
  const fullBaths = Math.max(0, Math.floor(facts.bathrooms));
  const halfBath = facts.bathrooms - fullBaths >= 0.5;
  const laundry = facts.laundry === 'IN_UNIT';
  // Which bedroom a private-room listing rents out (-1: none, the whole place is for rent).
  const yours = facts.type === 'PRIVATE_ROOM' && bedrooms > 0 ? Math.floor(rng() * bedrooms) : -1;
  const horizontal = rng() < 0.5;
  const vertical = rng() < 0.5;
  const finish = (floor: Floor) => snap(mirror(floor, horizontal, vertical));

  if (bedrooms === 0) {
    return { floors: [finish(studioFloor(rng, laundry, fullBaths > 0 ? 'BATH' : 'WC'))] };
  }

  const depth = between(rng, 3.2, 3.8);
  if (!twoStoreys(facts)) {
    const strip = stripRooms(
      rng,
      depth,
      { bedrooms, yours, baths: fullBaths, wc: halfBath, laundry },
      false,
    );
    return {
      floors: [
        finish(hallFloor(rng, null, { depth, strip, living: true, kitchen: true, bedrooms })),
      ],
    };
  }

  // Two storeys: living space, some bedrooms, the half bath and laundry downstairs; the rest up.
  const upstairs = Math.ceil(bedrooms / 2);
  const downstairs = bedrooms - upstairs;
  const upperBaths = Math.ceil(fullBaths / 2);
  const mainBaths = fullBaths - upperBaths;
  const main = stripRooms(
    rng,
    depth,
    {
      bedrooms: downstairs,
      yours: yours < downstairs ? yours : -1,
      baths: mainBaths,
      wc: halfBath,
      laundry,
    },
    true,
  );
  const upper = stripRooms(
    rng,
    depth,
    {
      bedrooms: upstairs,
      yours: yours >= downstairs ? yours - downstairs : -1,
      baths: upperBaths,
      wc: false,
      laundry: false,
    },
    true,
  );
  return {
    floors: [
      finish(
        hallFloor(rng, 'Main floor', { depth, strip: main, living: true, kitchen: true, bedrooms }),
      ),
      finish(
        hallFloor(rng, 'Upper floor', {
          depth,
          strip: upper,
          living: false,
          kitchen: false,
          bedrooms,
        }),
      ),
    ],
  };
}

const ROOM_NAMES: Record<RoomKind, { one: string; many: string }> = {
  STUDIO: { one: 'main room', many: 'main rooms' },
  LIVING: { one: 'living room', many: 'living rooms' },
  KITCHEN: { one: 'kitchen', many: 'kitchens' },
  BEDROOM: { one: 'bedroom', many: 'bedrooms' },
  BATH: { one: 'bathroom', many: 'bathrooms' },
  WC: { one: 'half bath', many: 'half baths' },
  LAUNDRY: { one: 'laundry room', many: 'laundry rooms' },
  STAIRS: { one: 'stairs', many: 'stairs' },
  HALL: { one: 'hall', many: 'halls' },
};

const NUMBER_WORDS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight'];

/** "Living room, kitchen, three bedrooms (the one for rent is shaded), bathroom and stairs." */
export function describeFloor(floor: Floor): string {
  const order: RoomKind[] = [
    'STUDIO',
    'LIVING',
    'KITCHEN',
    'BEDROOM',
    'BATH',
    'WC',
    'LAUNDRY',
    'STAIRS',
  ];
  const parts = order.flatMap((kind) => {
    const rooms = floor.rooms.filter((room) => room.kind === kind);
    if (rooms.length === 0) return [];
    const name = ROOM_NAMES[kind];
    let text =
      rooms.length === 1 ? name.one : `${NUMBER_WORDS[rooms.length] ?? rooms.length} ${name.many}`;
    if (rooms.some((room) => room.yours)) {
      text += rooms.length === 1 ? ' (the one for rent, shaded)' : ' (the one for rent is shaded)';
    }
    return [text];
  });
  const list =
    parts.length > 1
      ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1) ?? ''}`
      : (parts[0] ?? '');
  return `${list.charAt(0).toUpperCase()}${list.slice(1)}.`;
}
