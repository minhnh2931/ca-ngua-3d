// Where every rules cell sits on the board art (assets/board.jpg).
// Coordinates are pixels of an 1800 px preview of the art; one world unit = one track cell.
import { RING_SIZE } from './rules.js';

const PITCH = 87.5;
const CENTRE = [900, 903];
export const BOARD_SIZE = 1800 / PITCH;
export const TINT = ['#a3292b', '#1f62a0', '#d29418', '#2f7f47'];

// one quarter of the track, clockwise from the left arm tip, as offsets from the centre
const QUARTER = [
  [-760, 2], [-760, -91], [-760, -183],
  [-665, -183], [-573, -183], [-481, -183], [-389, -183], [-297, -183],
  [-178, -310], [-178, -403], [-178, -493], [-178, -580], [-178, -668],
  [-178, -758], [-88, -760],
];
const turn = ([x, y], quarters) => {
  for (let i = 0; i < quarters; i++) [x, y] = [-y, x]; // 90° clockwise on screen
  return [x, y];
};
const CLOCKWISE = [0, 1, 2, 3].flatMap((q) => QUARTER.map((point) => turn(point, q)));
const LANE_RADIUS = [665, 571, 477, 383, 289]; // squares 2..6
const YARDS = [[367, 380], [1432, 380], [1432, 1445], [365, 1445]]; // red, blue, yellow, green

const toWorld = ([x, y]) => [x / PITCH, y / PITCH];

/** Cell id from rules.cellOf → [x, z]. */
export function cellPosition(id) {
  if (id >= 100) {
    const arm = (Math.floor((id - 100) / 10) + 1) % 4; // arms: left, top, right, bottom
    return toWorld(turn([-LANE_RADIUS[(id - 100) % 10 - 1], 0], arm));
  }
  return toWorld(CLOCKWISE[(15 - id + RING_SIZE) % RING_SIZE]); // ids count counter-clockwise from the top tip
}

export const yardSpot = (color, horse) => {
  const [x, y] = YARDS[color];
  return toWorld([x - CENTRE[0] + (horse % 2 ? 93 : -93), y - CENTRE[1] + (horse < 2 ? -90 : 90)]);
};

// image centre relative to the track centre, so the plane lines up with the cells
export const ART_OFFSET = toWorld([900 - CENTRE[0], 900 - CENTRE[1]]);
