import { LAUNDRY_TYPES, LIMITS, LISTING_TYPES, PROPERTY_KINDS } from '@wr/shared';
import { describe, expect, it } from 'vitest';

import {
  describeFloor,
  type Floor,
  generatePlan,
  type PlanFacts,
  type Point,
  type Rect,
  transpose,
} from './plan';

const EPS = 1e-6;
const IDS = [
  '5f0c8a2e-3b1d-4e6f-9a7c-2d4b6e8f0a13',
  'c41e7a90-8d2b-4f35-b6e1-0a9c3d5f7e24',
  '8e5d2c71-4a6b-4c93-8f10-6b2e4d8a1c35',
];

/** Every combination the listing editor accepts (private rooms need a bedroom). */
function* everyListing(): Generator<PlanFacts> {
  for (const id of IDS)
    for (let bedrooms = 0; bedrooms <= LIMITS.bedroomsMax; bedrooms++)
      for (let bathrooms = LIMITS.bathroomsMin; bathrooms <= LIMITS.bathroomsMax; bathrooms += 0.5)
        for (const propertyKind of PROPERTY_KINDS)
          for (const type of LISTING_TYPES)
            for (const laundry of LAUNDRY_TYPES) {
              if (type === 'PRIVATE_ROOM' && bedrooms === 0) continue;
              yield { id, type, propertyKind, bedrooms, bathrooms, laundry };
            }
}

const area = (r: Rect) => r.w * r.h;

function overlap(a: Rect, b: Rect): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

function onEdge(p: Point, r: Rect): boolean {
  const withinX = p.x >= r.x - EPS && p.x <= r.x + r.w + EPS;
  const withinY = p.y >= r.y - EPS && p.y <= r.y + r.h + EPS;
  const onVertical = Math.abs(p.x - r.x) < EPS || Math.abs(p.x - (r.x + r.w)) < EPS;
  const onHorizontal = Math.abs(p.y - r.y) < EPS || Math.abs(p.y - (r.y + r.h)) < EPS;
  return (onVertical && withinY) || (onHorizontal && withinX);
}

function onOutsideWall(p: Point, floor: Floor): boolean {
  return onEdge(p, { x: 0, y: 0, w: floor.width, h: floor.height });
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

/** Everything about one floor that must hold whatever the listing says. */
function floorProblems(floor: Floor): string[] {
  const problems: string[] = [];
  if (floor.width <= 0 || floor.height <= 0) problems.push('empty floor');
  const ratio = Math.max(floor.width, floor.height) / Math.min(floor.width, floor.height);
  if (ratio > 3.2) problems.push(`aspect ratio ${ratio.toFixed(2)}`);
  if (floor.width > 28 || floor.height > 12)
    problems.push(`too big: ${floor.width}×${floor.height}`);

  for (const room of floor.rooms) {
    if (room.w < 0.9 || room.h < 0.9) problems.push(`${room.kind} is ${room.w}×${room.h}`);
    if (room.x < -EPS || room.y < -EPS) problems.push(`${room.kind} starts outside`);
    if (room.x + room.w > floor.width + EPS || room.y + room.h > floor.height + EPS)
      problems.push(`${room.kind} ends outside`);
  }
  floor.rooms.forEach((a, i) =>
    floor.rooms.slice(i + 1).forEach((b) => {
      if (overlap(a, b) > EPS) problems.push(`${a.kind} overlaps ${b.kind}`);
    }),
  );
  const covered = floor.rooms.reduce((total, room) => total + area(room), 0);
  if (Math.abs(covered - floor.width * floor.height) > 0.01)
    problems.push(
      `rooms cover ${covered.toFixed(2)} of ${(floor.width * floor.height).toFixed(2)}`,
    );

  // Every room has a way in: a door or an opening in one of its walls.
  for (const room of floor.rooms) {
    const door = floor.doors.some((d) => onEdge(d.hinge, room) && onEdge(d.jamb, room));
    const opening = floor.openings.some((o) => onEdge(o.a, room) && onEdge(o.b, room));
    if (!door && !opening) problems.push(`no way into ${room.kind}`);
  }

  for (const door of floor.doors) {
    const width = distance(door.hinge, door.jamb);
    if (width < 0.55 || width > 0.95) problems.push(`door ${width.toFixed(2)} m wide`);
    if (Math.abs(distance(door.hinge, door.leaf) - width) > EPS) problems.push('leaf ≠ opening');
    const along = { x: door.jamb.x - door.hinge.x, y: door.jamb.y - door.hinge.y };
    const leaf = { x: door.leaf.x - door.hinge.x, y: door.leaf.y - door.hinge.y };
    if (Math.abs(along.x * leaf.x + along.y * leaf.y) > EPS) problems.push('leaf not square');
  }
  for (const window of floor.windows) {
    if (!onOutsideWall(window.a, floor) || !onOutsideWall(window.b, floor))
      problems.push('window inside the building');
    if (distance(window.a, window.b) < 0.5) problems.push('window too small');
  }
  return problems;
}

describe('generatePlan', () => {
  it('draws a sound floor plan for every listing the editor accepts', () => {
    let checked = 0;
    const failures: string[] = [];
    for (const facts of everyListing()) {
      const plan = generatePlan(facts);
      const rooms = plan.floors.flatMap((floor) => floor.rooms);
      const count = (kind: string) => rooms.filter((room) => room.kind === kind).length;
      const problems = plan.floors.flatMap(floorProblems);

      // The drawing shows the rooms the listing says it has, no more and no fewer.
      if (facts.bedrooms === 0) {
        if (count('STUDIO') !== 1) problems.push('studio without a main room');
        if (count('BATH') + count('WC') !== 1) problems.push('studio bath count');
      } else {
        if (count('BEDROOM') !== facts.bedrooms) problems.push(`${count('BEDROOM')} bedrooms`);
        if (count('BATH') + count('WC') / 2 !== facts.bathrooms)
          problems.push(`${count('BATH')} baths + ${count('WC')} half baths`);
        if (count('LIVING') !== 1 || count('KITCHEN') !== 1) problems.push('living/kitchen');
      }
      if (count('LAUNDRY') !== (facts.laundry === 'IN_UNIT' ? 1 : 0)) problems.push('laundry');

      const yours = rooms.filter((room) => room.yours);
      if (facts.type === 'PRIVATE_ROOM') {
        if (yours.length !== 1 || yours[0]?.kind !== 'BEDROOM') problems.push('room for rent');
      } else if (yours.length > 0) {
        problems.push('entire place marks a room');
      }

      const house = facts.propertyKind === 'HOUSE' || facts.propertyKind === 'TOWNHOUSE';
      const storeys = (house && facts.bedrooms >= 3) || facts.bedrooms >= 5 ? 2 : 1;
      if (plan.floors.length !== storeys) problems.push(`${plan.floors.length} floors`);
      if (storeys === 2) {
        if (plan.floors.map((floor) => floor.name).join() !== 'Main floor,Upper floor')
          problems.push('floor names');
        if (plan.floors.some((floor) => !floor.rooms.some((room) => room.kind === 'STAIRS')))
          problems.push('floor without stairs');
      }

      if (problems.length > 0) failures.push(`${JSON.stringify(facts)}: ${problems.join('; ')}`);
      checked++;
    }
    expect(checked).toBeGreaterThan(9000);
    expect(failures.slice(0, 10)).toEqual([]);
  });

  it('always draws the same plan for the same listing, and different plans for different ones', () => {
    const facts: PlanFacts = {
      id: IDS[0] ?? '',
      type: 'ENTIRE_PLACE',
      propertyKind: 'APARTMENT',
      bedrooms: 2,
      bathrooms: 1,
      laundry: 'IN_UNIT',
    };
    expect(generatePlan({ ...facts })).toEqual(generatePlan(facts));
    const drawings = new Set(IDS.map((id) => JSON.stringify(generatePlan({ ...facts, id }))));
    expect(drawings.size).toBe(IDS.length);
  });

  it('keeps coordinates on a 5 cm grid', () => {
    const plan = generatePlan({
      id: IDS[1] ?? '',
      type: 'PRIVATE_ROOM',
      propertyKind: 'HOUSE',
      bedrooms: 5,
      bathrooms: 2.5,
      laundry: 'IN_UNIT',
    });
    const values = plan.floors.flatMap((floor) =>
      floor.rooms.flatMap((room) => [room.x, room.y, room.w, room.h]),
    );
    for (const value of values)
      expect(Math.abs(value * 20 - Math.round(value * 20))).toBeLessThan(EPS);
  });
});

describe('transpose', () => {
  it('turns a floor on its side', () => {
    const [floor] = generatePlan({
      id: IDS[2] ?? '',
      type: 'ENTIRE_PLACE',
      propertyKind: 'CONDO',
      bedrooms: 1,
      bathrooms: 1,
      laundry: 'NONE',
    }).floors;
    if (!floor) throw new Error('no floor');
    const turned = transpose(floor);
    expect([turned.width, turned.height]).toEqual([floor.height, floor.width]);
    expect(floorProblems(turned)).toEqual([]);
    expect(transpose(turned)).toEqual(floor);
  });
});

describe('describeFloor', () => {
  it('lists the rooms in words, pointing out the one for rent', () => {
    const plan = generatePlan({
      id: IDS[0] ?? '',
      type: 'PRIVATE_ROOM',
      propertyKind: 'APARTMENT',
      bedrooms: 3,
      bathrooms: 1.5,
      laundry: 'IN_UNIT',
    });
    expect(plan.floors.map(describeFloor)).toEqual([
      'Living room, kitchen, three bedrooms (the one for rent is shaded), bathroom, half bath and laundry room.',
    ]);
  });

  it('describes a studio', () => {
    const plan = generatePlan({
      id: IDS[0] ?? '',
      type: 'ENTIRE_PLACE',
      propertyKind: 'BASEMENT',
      bedrooms: 0,
      bathrooms: 1,
      laundry: 'NONE',
    });
    expect(plan.floors.map(describeFloor)).toEqual(['Main room, kitchen and bathroom.']);
  });
});
