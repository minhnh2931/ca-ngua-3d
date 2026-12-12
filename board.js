// Where every rules cell sits on the board art (assets/board.jpg).
// Coordinates are pixels of an 1800 px preview of the art; one world unit = one track cell.
import { RING_SIZE, START, tipCell } from './rules.js';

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

// traditional board: 14 cells a quarter. From a start cell it is 6 steps to the junction,
// 6 more after turning, then the single cell under the home lane: tip, 7 along the row, 6 up the column
const CLASSIC_STEPS = [0, 1, 2, 3, 4, 5, 6].map((i) => -760 + i * 97);
const CLASSIC_QUARTER = [[-760, 0], ...CLASSIC_STEPS.map((x) => [x, -178]), ...CLASSIC_STEPS.slice(0, 6).reverse().map((y) => [-178, y])];
const CLASSIC = [0, 1, 2, 3].flatMap((q) => CLASSIC_QUARTER.map((point) => turn(point, q)));
const CLASSIC_LANE = [660, 586, 512, 438, 364, 290]; // squares 1..6

/** Cell id from rules.cellOf → offset from the track centre in art pixels. */
function cellPixel(id) {
  const classic = RING_SIZE === 56;
  if (id >= 100) {
    const arm = (Math.floor((id - 100) / 10) + 1) % 4; // arms: left, top, right, bottom
    return turn([-(classic ? CLASSIC_LANE : LANE_RADIUS)[(id - 100) % 10 - 1], 0], arm);
  }
  // ids count counter-clockwise from the top tip; the tables run clockwise from the left tip
  return (classic ? CLASSIC : CLOCKWISE)[(RING_SIZE / 4 - id + RING_SIZE) % RING_SIZE];
}

export const cellPosition = (id) => toWorld(cellPixel(id));

/** The traditional board: yards, frame and compass from the art, the track drawn here. */
export function drawClassicBoard(art) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const g = canvas.getContext('2d');
  g.drawImage(art, 0, 0, 2048, 2048);
  g.scale(2048 / 1800, 2048 / 1800);
  g.translate(...CENTRE);

  // clear the painted track: the cross between the four yards, one tint per quarter
  const cross = new Path2D();
  cross.rect(-233, -808, 466, 1616);
  cross.rect(-808, -235, 1616, 470);
  g.save();
  g.clip(cross);
  ['#f3cfc0', '#cbe0f2', '#f7e3ac', '#cfe8cb'].forEach((tint, color) => {
    const [x, y] = turn([-1, -1], color);
    g.fillStyle = tint;
    g.fillRect(Math.min(0, x * 810), Math.min(0, y * 810), 810, 810);
  });
  g.restore();
  g.strokeStyle = '#b88a3e';
  g.lineWidth = 6;
  for (let q = 0; q < 4; q++) { // gold rim along the two sides of every arm
    g.beginPath();
    [[-806, -234], [-234, -234], [-234, -806]].forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...turn(p, q)));
    g.stroke();
  }

  // the compass goes back before the track, so the four junction cells stay whole
  g.save();
  g.beginPath();
  g.arc(0, 0, 236, 0, Math.PI * 2);
  g.clip();
  g.drawImage(art, -CENTRE[0], -CENTRE[1], 1800, 1800);
  g.restore();

  const circle = ([x, y], r, fill, stroke, width) => {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fillStyle = fill;
    g.fill();
    g.strokeStyle = stroke;
    g.lineWidth = width;
    g.stroke();
  };
  const text = (str, [x, y], size) => {
    g.font = `bold ${size}px "Segoe UI", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#fff3d0';
    g.fillText(str, x, y + 2);
  };

  g.strokeStyle = 'rgba(140,100,40,0.55)';
  g.lineWidth = 12;
  g.beginPath();
  for (let id = 0; id < RING_SIZE; id++) g[id ? 'lineTo' : 'moveTo'](...cellPixel(id));
  g.closePath();
  g.stroke();

  for (let id = 0; id < RING_SIZE; id++) {
    // a cell takes the colour of the yard beside it
    const [x, y] = cellPixel(id);
    const color = y < 0 ? (x < 0 ? 0 : 1) : (x < 0 ? 3 : 2);
    circle([x, y], 43, ['#fbe4da', '#e3f0fb', '#fcefc4', '#e4f4e0'][color], TINT[color], 7);
    circle([x, y], 31, 'rgba(255,255,255,0.35)', 'rgba(184,138,62,0.6)', 3);
  }

  for (let color = 0; color < 4; color++) {
    const start = cellPixel((tipCell(color) + START) % RING_SIZE);
    const next = cellPixel((tipCell(color) + START + 1) % RING_SIZE);
    circle(start, 46, TINT[color], '#d9b25f', 8);
    g.save();
    g.translate(...start);
    g.rotate(Math.atan2(next[1] - start[1], next[0] - start[0]));
    text('➤', [0, 0], 50);
    g.restore();
    circle(cellPixel(tipCell(color)), 46, TINT[color], '#d9b25f', 8);
    text('★', cellPixel(tipCell(color)), 54);
    for (let k = 1; k <= 6; k++) {
      const [x, y] = cellPixel(100 + color * 10 + k);
      g.fillStyle = TINT[color];
      g.strokeStyle = '#d9b25f';
      g.lineWidth = 6;
      g.beginPath();
      const [w, h] = (color + 1) % 2 ? [128, 68] : [68, 128]; // long side across the lane
      g.roundRect(x - w / 2, y - h / 2, w, h, 10);
      g.fill();
      g.stroke();
      text(String(k), [x, y], 52);
    }
  }

  return canvas;
}

export const yardSpot = (color, horse) => {
  const [x, y] = YARDS[color];
  return toWorld([x - CENTRE[0] + (horse % 2 ? 93 : -93), y - CENTRE[1] + (horse < 2 ? -90 : 90)]);
};

// image centre relative to the track centre, so the plane lines up with the cells
export const ART_OFFSET = toWorld([900 - CENTRE[0], 900 - CENTRE[1]]);
