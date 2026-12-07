import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FloorPlanFigure, FloorPlanThumbnail } from './floor-plan';
import { type PlanFacts } from './plan';
import { wallRuns } from './walls';
import { generatePlan } from './plan';

const ROOM_IN_A_HOUSE: PlanFacts = {
  id: '2b7e9c41-6d3a-4f58-9e12-7c4a1b8d3f60',
  type: 'PRIVATE_ROOM',
  propertyKind: 'HOUSE',
  bedrooms: 5,
  bathrooms: 2,
  laundry: 'IN_UNIT',
};

const ONE_BEDROOM: PlanFacts = {
  id: '9d1f3a57-2c8e-4b64-a0f7-5e3b9c2d1a48',
  type: 'ENTIRE_PLACE',
  propertyKind: 'APARTMENT',
  bedrooms: 1,
  bathrooms: 1,
  laundry: 'NONE',
};

describe('FloorPlanFigure', () => {
  it('describes each floor in words and says the drawing is illustrative', () => {
    render(<FloorPlanFigure facts={ROOM_IN_A_HOUSE} />);
    // Each floor is drawn twice (landscape for wide screens, portrait for narrow); CSS shows one.
    const drawings = screen.getAllByRole('img');
    expect(drawings.map((d) => d.getAttribute('aria-label')?.split(':')[0])).toEqual([
      'Main floor',
      'Main floor',
      'Upper floor',
      'Upper floor',
    ]);
    expect(drawings.map((d) => d.getAttribute('aria-label')).join(' ')).toMatch(/the one for rent/);
    expect(screen.getByRole('figure')).toHaveTextContent(
      'Illustrative plans drawn from the listing’s rooms, not the real layout and not to scale. The shaded room is the one for rent.',
    );
    expect(document.querySelectorAll('text')).not.toHaveLength(0);
  });

  it('calls a single floor a floor plan', () => {
    render(<FloorPlanFigure facts={ONE_BEDROOM} />);
    const [landscape] = screen.getAllByRole('img');
    expect(landscape).toHaveAccessibleName(
      /^Floor plan: Living room, kitchen, bedroom and bathroom\.$/,
    );
    expect(screen.getByRole('figure')).not.toHaveTextContent('shaded');
  });
});

describe('FloorPlanThumbnail', () => {
  it('draws the floor with the room for rent on it', () => {
    // A five-bedroom house has two floors; find a listing whose room for rent is upstairs.
    const upstairs = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
      .map((suffix) => ({ ...ROOM_IN_A_HOUSE, id: `${ROOM_IN_A_HOUSE.id.slice(0, -1)}${suffix}` }))
      .find((facts) => generatePlan(facts).floors[1]?.rooms.some((room) => room.yours));
    if (!upstairs) throw new Error('no listing with the room upstairs');
    const { container } = render(<FloorPlanThumbnail facts={upstairs} />);
    expect(container.querySelectorAll('rect[class*="yours"]')).toHaveLength(1);
  });

  it('is decorative', () => {
    const { container } = render(<FloorPlanThumbnail facts={ONE_BEDROOM} />);
    const svg = container.querySelector('svg');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(container.querySelectorAll('text')).toHaveLength(0);
  });
});

describe('wallRuns', () => {
  it('leaves a gap in the wall for every door, opening and window', () => {
    const [floor] = generatePlan(ONE_BEDROOM).floors;
    if (!floor) throw new Error('no floor');
    const runs = wallRuns(floor, { exterior: 0.2, interior: 0.08 });
    const crosses = (a: { x: number; y: number }, b: { x: number; y: number }) => {
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      return runs.some((run) =>
        run.axis === 'h'
          ? Math.abs(run.at - mid.y) < 1e-6 && run.from < mid.x && run.to > mid.x
          : Math.abs(run.at - mid.x) < 1e-6 && run.from < mid.y && run.to > mid.y,
      );
    };
    for (const door of floor.doors) expect(crosses(door.hinge, door.jamb)).toBe(false);
    for (const opening of floor.openings) expect(crosses(opening.a, opening.b)).toBe(false);
    for (const window of floor.windows) expect(crosses(window.a, window.b)).toBe(false);
    // The outside walls are still there between them.
    expect(runs.filter((run) => run.exterior).length).toBeGreaterThanOrEqual(4);
  });
});
