import { useMemo } from 'react';

import { cx } from '../../lib/cx';
import styles from './floor-plan.module.css';
import {
  describeFloor,
  type Door,
  type Floor,
  generatePlan,
  type PlanFacts,
  type Room,
  type RoomKind,
  type Segment,
  transpose,
} from './plan';
import { type WallRun, wallRuns } from './walls';

/** Margin around the drawing, in metres, so the outside walls aren't clipped. */
const MARGIN = 0.4;
/** Largest drawing scale: a small studio shouldn't fill a desktop column. */
const MAX_REM_PER_METRE = 3.75;

const LABELS: Record<RoomKind, string | null> = {
  STUDIO: 'Main room',
  LIVING: 'Living',
  KITCHEN: 'Kitchen',
  BEDROOM: 'Bedroom',
  BATH: 'Bath',
  WC: 'WC',
  LAUNDRY: 'Laundry',
  STAIRS: 'Stairs',
  HALL: null,
};

const n = (value: number) => Number(value.toFixed(3));

function wallPath(runs: WallRun[]): string {
  return runs
    .map((run) =>
      run.axis === 'h'
        ? `M${n(run.from)} ${n(run.at)}H${n(run.to)}`
        : `M${n(run.at)} ${n(run.from)}V${n(run.to)}`,
    )
    .join('');
}

/** The quarter circle a door sweeps, from its open leaf back to the jamb. */
function swingPath({ hinge, jamb, leaf }: Door): string {
  const radius = Math.hypot(jamb.x - hinge.x, jamb.y - hinge.y);
  const cross = (leaf.x - hinge.x) * (jamb.y - hinge.y) - (leaf.y - hinge.y) * (jamb.x - hinge.x);
  return `M${n(leaf.x)} ${n(leaf.y)}A${n(radius)} ${n(radius)} 0 0 ${cross > 0 ? 1 : 0} ${n(jamb.x)} ${n(jamb.y)}`;
}

/** A window: the wall's two faces plus the glass between them. */
function windowPath({ a, b }: Segment, thickness: number): string {
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  const nx = -(b.y - a.y) / length;
  const ny = (b.x - a.x) / length;
  return [-thickness / 2, 0, thickness / 2]
    .map(
      (offset) =>
        `M${n(a.x + nx * offset)} ${n(a.y + ny * offset)}L${n(b.x + nx * offset)} ${n(b.y + ny * offset)}`,
    )
    .join('');
}

/** Treads across the stairs, every 28 cm along their longer side. */
function treadPath(room: Room): string {
  const vertical = room.h >= room.w;
  const run = vertical ? room.h : room.w;
  const steps = Math.floor(run / 0.28);
  const start = (run - steps * 0.28) / 2;
  const parts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const at = start + i * 0.28;
    parts.push(
      vertical
        ? `M${n(room.x)} ${n(room.y + at)}H${n(room.x + room.w)}`
        : `M${n(room.x + at)} ${n(room.y)}V${n(room.y + room.h)}`,
    );
  }
  return parts.join('');
}

/** The label that fits the room at `size` (or a smaller size), or none. */
function fittedLabel(room: Room, size: number): { text: string; size: number } | null {
  const text = room.yours ? 'Your room' : LABELS[room.kind];
  if (!text) return null;
  for (const scale of [1, 0.8]) {
    const fontSize = size * scale;
    // Uppercase Public Sans with 0.08em tracking averages about 0.72em per character.
    const width = text.length * 0.72 * fontSize;
    if (width <= room.w - 0.25 && fontSize * 1.6 <= room.h) return { text, size: fontSize };
  }
  return null;
}

function FloorDrawing({
  floor,
  detail,
  fontSize,
  label,
  maxWidth,
  className,
}: {
  floor: Floor;
  /** Doors, windows, stairs and room names (the full drawing); off for thumbnails. */
  detail: boolean;
  fontSize: number;
  label: string | null;
  /** CSS width the drawing may grow to. */
  maxWidth?: string;
  className?: string;
}) {
  const thickness = detail ? { exterior: 0.2, interior: 0.08 } : { exterior: 0.32, interior: 0.14 };
  const runs = wallRuns(floor, thickness, { cut: detail });
  const width = floor.width + 2 * MARGIN;
  const height = floor.height + 2 * MARGIN;
  const a11y = label
    ? ({ role: 'img', 'aria-label': label } as const)
    : ({ 'aria-hidden': true, focusable: false } as const);

  return (
    <svg
      {...a11y}
      className={cx(styles.drawing, className)}
      viewBox={`${-MARGIN} ${-MARGIN} ${n(width)} ${n(height)}`}
      preserveAspectRatio="xMidYMid meet"
      style={maxWidth ? { maxWidth } : undefined}
    >
      {floor.rooms.map((room, i) => (
        <rect
          key={i}
          className={cx(
            styles.room,
            (room.kind === 'HALL' || room.kind === 'STAIRS') && styles.circulation,
            room.yours && styles.yours,
          )}
          x={room.x}
          y={room.y}
          width={room.w}
          height={room.h}
        />
      ))}
      {detail
        ? floor.rooms
            .filter((room) => room.kind === 'STAIRS')
            .map((room, i) => <path key={i} className={styles.tread} d={treadPath(room)} />)
        : null}
      <path
        className={styles.wall}
        strokeWidth={thickness.interior}
        d={wallPath(runs.filter((run) => !run.exterior))}
      />
      <path
        className={styles.wall}
        strokeWidth={thickness.exterior}
        d={wallPath(runs.filter((run) => run.exterior))}
      />
      {detail ? (
        <>
          <path
            className={styles.window}
            d={floor.windows.map((w) => windowPath(w, thickness.exterior)).join('')}
          />
          <path
            className={styles.leaf}
            d={floor.doors
              .map((d) => `M${n(d.hinge.x)} ${n(d.hinge.y)}L${n(d.leaf.x)} ${n(d.leaf.y)}`)
              .join('')}
          />
          <path className={styles.swing} d={floor.doors.map(swingPath).join('')} />
          {floor.rooms.map((room, i) => {
            const fitted = fittedLabel(room, fontSize);
            return fitted ? (
              <text
                key={i}
                className={cx(styles.label, room.yours && styles.yoursLabel)}
                x={n(room.x + room.w / 2)}
                y={n(room.y + room.h / 2)}
                fontSize={n(fitted.size)}
                textAnchor="middle"
                dominantBaseline="central"
              >
                {fitted.text.toUpperCase()}
              </text>
            ) : null;
          })}
        </>
      ) : null}
    </svg>
  );
}

/**
 * A small, unlabelled drawing for listing rows: the main floor, or the floor with the room for
 * rent on it. Decorative.
 */
export function FloorPlanThumbnail({ facts, className }: { facts: PlanFacts; className?: string }) {
  // The floor with the room for rent on it, so a private room's thumbnail always shows it.
  const floor = useMemo(() => {
    const { floors } = generatePlan(facts);
    return floors.find((f) => f.rooms.some((room) => room.yours)) ?? floors[0];
  }, [facts]);
  if (!floor) return null;
  return (
    <FloorDrawing
      floor={floor}
      detail={false}
      fontSize={0}
      label={null}
      className={cx(styles.thumbnail, className)}
    />
  );
}

/**
 * The listing page's plan: every floor, drawn landscape on wide screens and turned on its side
 * on narrow ones so the room names stay readable.
 */
export function FloorPlanFigure({ facts }: { facts: PlanFacts }) {
  const plan = useMemo(() => generatePlan(facts), [facts]);
  const many = plan.floors.length > 1;

  return (
    <figure className={styles.figure}>
      <div className={styles.floors}>
        {plan.floors.map((floor, i) => {
          const label = `${floor.name ?? 'Floor plan'}: ${describeFloor(floor)}`;
          const portrait = transpose(floor);
          const wide = floor.width + 2 * MARGIN;
          const tall = portrait.width + 2 * MARGIN;
          return (
            <div key={i} className={styles.floor}>
              {floor.name ? (
                <p className={styles.floorName} aria-hidden={true}>
                  {floor.name}
                </p>
              ) : null}
              <FloorDrawing
                floor={floor}
                detail
                fontSize={Math.max(0.2, wide / 58)}
                label={label}
                maxWidth={`${n(wide * MAX_REM_PER_METRE)}rem`}
                className={styles.landscape}
              />
              <FloorDrawing
                floor={portrait}
                detail
                fontSize={Math.max(0.2, tall / 24)}
                label={label}
                maxWidth={`min(22rem, ${n(tall * MAX_REM_PER_METRE)}rem)`}
                className={styles.portrait}
              />
            </div>
          );
        })}
      </div>
      <figcaption className={styles.caption}>
        {many ? 'Illustrative plans' : 'An illustrative plan'} drawn from the listing&rsquo;s rooms,
        not the real layout and not to scale.
        {facts.type === 'PRIVATE_ROOM' ? ' The shaded room is the one for rent.' : null}
      </figcaption>
    </figure>
  );
}
