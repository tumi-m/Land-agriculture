/**
 * Where names go on the land, as pure geometry. A name sits on its own
 * place, and steps below, above or beside it when a pin or a stronger name
 * is already there. Pins always win: a farm advert never hides under a word.
 */

export interface NameBox {
  id: string;
  /** The middle of the place, in map pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Half the place's own size: a name may not step off onto a neighbour. */
  reach: { x: number; y: number };
  /** Higher keeps its spot when two would touch. */
  rank: number;
  /** Which step it stands at now, tried first so names do not hop about. */
  step?: number;
}

export interface Placed {
  step: number;
  offset: [number, number];
}

/** The part of the map nothing else covers. */
export interface OpenGround {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const PIN = 11;
const GAP = 2;
/** Where else to look, as shares of the name's width and of one step. */
const FURTHER = [1, 1.3, 1.6].flatMap((y) =>
  [0, 0.35, -0.35].flatMap((x): [number, number][] => [
    [x, y],
    [x, -y],
  ]),
);

/** Where each name that fits goes, from its place; one left out has no room. */
export function placeNames(
  names: NameBox[],
  pins: { x: number; y: number }[],
  ground: OpenGround,
): Map<string, Placed> {
  const taken: OpenGround[] = pins.map(({ x, y }) => ({
    left: x - PIN,
    right: x + PIN,
    top: y - PIN,
    bottom: y + PIN,
  }));
  const placed = new Map<string, Placed>();
  // Ties break on id, so the same view always resolves the same way.
  const strongest = [...names].sort((a, b) => b.rank - a.rank || (a.id < b.id ? -1 : 1));
  for (const name of strongest) {
    const over = name.height / 2 + PIN + GAP;
    const beside = name.width / 2 + PIN + GAP;
    const steps: [number, number][] = [
      [0, 0],
      // Half a step first: often enough to clear a pin at its corner.
      [0, over / 2],
      [0, -over / 2],
      [name.width * 0.2, 0],
      [-name.width * 0.2, 0],
      [-name.width * 0.2, over / 2],
      [name.width * 0.2, over / 2],
      [-name.width * 0.2, -over / 2],
      [name.width * 0.2, -over / 2],
      [0, over],
      [0, -over],
      [beside, 0],
      [-beside, 0],
      ...FURTHER.map(([x, y]): [number, number] => [x * name.width, y * over]),
    ];
    const order = steps.map((_, i) => i);
    if (name.step !== undefined) order.unshift(name.step);
    for (const step of order) {
      const [dx, dy] = steps[step];
      if (Math.abs(dx) > name.reach.x || Math.abs(dy) > name.reach.y) continue;
      const box = {
        left: name.x + dx - name.width / 2,
        right: name.x + dx + name.width / 2,
        top: name.y + dy - name.height / 2,
        bottom: name.y + dy + name.height / 2,
      };
      if (
        box.left < ground.left ||
        box.right > ground.right ||
        box.top < ground.top ||
        box.bottom > ground.bottom ||
        taken.some(
          (t) =>
            box.left < t.right + GAP &&
            box.right > t.left - GAP &&
            box.top < t.bottom + GAP &&
            box.bottom > t.top - GAP,
        )
      )
        continue;
      taken.push(box);
      placed.set(name.id, { step, offset: [dx, dy] });
      break;
    }
  }
  return placed;
}
