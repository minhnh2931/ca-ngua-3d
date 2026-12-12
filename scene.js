// 3D table: board, horses, dice, dust, and the move / kick animations.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS, YARD, LAST, TIP, RING_SIZE, cellOf } from './rules.js';
import { BOARD_SIZE, TINT, ART_OFFSET, cellPosition, yardSpot, drawClassicBoard } from './board.js';

const UP = new THREE.Vector3(0, 1, 0);
const HEAD_H = 1.15;
const BASE_H = 0.34;
const PIVOT = 1.7;               // swing pivot above the base, so the base kicks like a foot
const PIECE = 1.35;              // overall size of a horse piece
const DIE = 0.95;
// face order of BoxGeometry: +x, -x, +y, -y, +z, -z
const FACE_VALUES = [2, 5, 1, 6, 3, 4];
const FACE_NORMALS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

const easeInOut = (t) => t * t * (3 - 2 * t);
const lerp = THREE.MathUtils.lerp;

export function createScene(canvas, { manual = false, classic = true } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: manual });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2b1d16');
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 200);
  const controls = new OrbitControls(camera, canvas);
  controls.enablePan = false;
  controls.minPolarAngle = 0.4;
  controls.maxPolarAngle = 1.15;
  controls.target.set(0, 0, 0.6);

  scene.add(new THREE.HemisphereLight('#fff4e0', '#4a3428', 1.7));
  const sun = new THREE.DirectionalLight('#fff0d6', 1.6);
  sun.position.set(-7, 18, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15 });
  scene.add(sun);

  const loader = new THREE.TextureLoader();
  const loading = [];
  const texture = (url) => {
    let done;
    loading.push(new Promise((resolve, reject) => { done = [resolve, reject]; }));
    const t = loader.load(url, done[0], undefined, done[1]);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  };

  // ---- table and board ----
  const table = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), new THREE.MeshStandardMaterial({ color: '#4a2f1f', roughness: 0.8 }));
  table.rotation.x = -Math.PI / 2;
  table.position.y = -0.62;
  table.receiveShadow = true;
  const slab = new THREE.Mesh(new RoundedBoxGeometry(BOARD_SIZE + 0.3, 0.6, BOARD_SIZE + 0.3, 3, 0.18), new THREE.MeshStandardMaterial({ color: '#7a5228', roughness: 0.5 }));
  slab.position.y = -0.32;
  slab.castShadow = slab.receiveShadow = true;
  const painted = new URL('./assets/board.jpg', import.meta.url).href;
  let art;
  if (classic) { // the traditional track is drawn over the art once it has loaded
    art = new THREE.CanvasTexture(document.createElement('canvas'));
    art.colorSpace = THREE.SRGBColorSpace;
    art.anisotropy = 8;
    loading.push(new THREE.ImageLoader().loadAsync(painted).then((image) => {
      art.image = drawClassicBoard(image);
      art.needsUpdate = true;
    }));
  } else {
    art = texture(painted);
  }
  const face = new THREE.Mesh(new THREE.PlaneGeometry(BOARD_SIZE, BOARD_SIZE), new THREE.MeshStandardMaterial({ map: art, roughness: 0.85 }));
  face.position.set(ART_OFFSET[0], 0, ART_OFFSET[1]);
  face.rotation.x = -Math.PI / 2;
  face.receiveShadow = true;
  scene.add(table, slab, face);

  // ---- horses ----
  const baseProfile = [[0, 0], [0.4, 0], [0.42, 0.08], [0.33, 0.12], [0.3, 0.2], [0.35, 0.26], [0.33, 0.32], [0.24, BASE_H], [0, BASE_H]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const baseGeometry = new THREE.LatheGeometry(baseProfile, 36);

  const horses = COLORS.map((name, color) => {
    const map = texture(new URL(`./assets/horse_${name}.png`, import.meta.url).href);
    const baseMat = new THREE.MeshStandardMaterial({ color: TINT[color], roughness: 0.28, metalness: 0.15, emissive: TINT[color], emissiveIntensity: 0.08 });
    const outer = new THREE.MeshBasicMaterial({ map, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false });
    const inner = outer.clone();
    inner.color.set('#777777');
    return [0, 1, 2, 3].map((index) => {
      const root = new THREE.Group();      // board position
      const swing = new THREE.Group();     // lean around a point above the piece
      const body = new THREE.Group();
      swing.position.y = PIVOT;
      body.position.y = -PIVOT;
      body.scale.setScalar(PIECE);
      const base = new THREE.Mesh(baseGeometry, baseMat);
      base.castShadow = true;
      const head = new THREE.Group();
      const geometry = new THREE.PlaneGeometry(1, HEAD_H);
      for (let i = 0; i < 7; i++) {        // stacked cut-outs give the head some thickness
        const layer = new THREE.Mesh(geometry, i === 0 || i === 6 ? outer : inner);
        layer.position.z = (i - 3) * 0.025;
        layer.castShadow = i === 3;
        head.add(layer);
      }
      head.position.y = BASE_H + HEAD_H / 2 - 0.02;
      body.add(base, head);
      swing.add(body);
      root.add(swing);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.08, 8, 40), new THREE.MeshBasicMaterial({ color: '#fff27a' }));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.05;
      ring.visible = false;
      root.add(ring);
      const [x, z] = yardSpot(color, index);
      root.position.set(x, 0, z);
      scene.add(root);
      root.traverse((o) => { o.userData.horse = { color, index }; });
      return { root, swing, head, ring, map, facing: 1 };
    });
  });

  COLORS.forEach((_, color) => {
    const [x, z] = cellPosition(cellOf(color, 0));
    const mark = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.07, 8, 40), new THREE.MeshBasicMaterial({ color: TINT[color] }));
    mark.rotation.x = Math.PI / 2;
    mark.position.set(x, 0.06, z);
    scene.add(mark);
  });

  // ---- dice ----
  const faceMats = FACE_VALUES.map((v) => new THREE.MeshStandardMaterial({ map: texture(new URL(`./assets/die_${v}.png`, import.meta.url).href), roughness: 0.35 }));
  const dice = [-0.75, 0.75].map((x) => {
    const die = new THREE.Mesh(new RoundedBoxGeometry(DIE, DIE, DIE, 4, 0.1), faceMats);
    die.position.set(x, DIE / 2, 0);
    die.castShadow = true;
    scene.add(die);
    return die;
  });

  // ---- dust ----
  const puffCanvas = document.createElement('canvas');
  puffCanvas.width = puffCanvas.height = 64;
  const pg = puffCanvas.getContext('2d');
  const soft = pg.createRadialGradient(32, 32, 2, 32, 32, 31);
  soft.addColorStop(0, 'rgba(255,255,255,1)');
  soft.addColorStop(0.6, 'rgba(255,255,255,0.7)');
  soft.addColorStop(1, 'rgba(255,255,255,0)');
  pg.fillStyle = soft;
  pg.fillRect(0, 0, 64, 64);
  const puffMap = new THREE.CanvasTexture(puffCanvas);
  const particles = [];

  function dust(position, power) {
    const count = Math.round(12 + 28 * power);
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.6;
      const speed = (0.8 + Math.random() * 1.7) * (0.5 + power * 0.7);
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
        map: puffMap, transparent: true, depthWrite: false,
        color: new THREE.Color('#9d8160').offsetHSL(0, 0, Math.random() * 0.12 - 0.04),
      }));
      sprite.position.set(position.x + Math.cos(a) * 0.55, 0.16, position.z + Math.sin(a) * 0.55);
      scene.add(sprite);
      particles.push({
        sprite, age: 0,
        life: 0.45 + Math.random() * 0.4 + power * 0.25,
        size: (0.34 + Math.random() * 0.36) * (0.75 + power * 0.8),
        vel: new THREE.Vector3(Math.cos(a) * speed, 0.25 + Math.random() * 0.9, Math.sin(a) * speed),
      });
    }
  }

  // ---- the rolled number bursting out above each die, readable at a glance ----
  const numbers = new THREE.Group();
  scene.add(numbers);
  const badgeMaps = new Map();
  function badgeMap(value, side) {
    const key = `${side}-${value}`;
    if (!badgeMaps.has(key)) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.arc(64, 64, 55, 0, Math.PI * 2);
      g.fillStyle = value === 6 ? '#ffd84a' : '#fffaf0'; // a 6 stands out: it brings a horse out
      g.fill();
      g.lineWidth = 14;
      g.strokeStyle = TINT[side];
      g.stroke();
      g.fillStyle = '#2b1d16';
      g.font = '900 86px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(value, 64, 69);
      const map = new THREE.CanvasTexture(c);
      map.colorSpace = THREE.SRGBColorSpace;
      badgeMaps.set(key, map);
    }
    return badgeMaps.get(key);
  }
  const badges = dice.map(() => {
    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false }));
    badge.renderOrder = 10;
    badge.visible = false;
    numbers.add(badge);
    return badge;
  });
  function popNumber(i, value, side) {
    const badge = badges[i];
    badge.material.map = badgeMap(value, side);
    badge.material.opacity = 1;
    badge.material.needsUpdate = true;
    const size = camera.aspect < 0.8 ? 1.9 : 1.45; // phones see the board from further away
    badge.position.set((i ? 1 : -1) * size * 0.56, DIE, dice[i].position.z); // side by side, never overlapping
    badge.visible = true;
    tween(0.4, (t) => {
      const k = 1 + 4 * (t - 1) ** 3 + 3 * (t - 1) ** 2; // overshoots, then settles
      badge.scale.setScalar(size * k);
      badge.position.y = lerp(DIE, 2.3, k);
    });
  }
  const spendNumber = (i) => { badges[i].material.opacity = 0.35; }; // this die is used up

  // ---- clock: every animation is advanced by step(), so tests can drive it ----
  let tweens = [];
  let shake = 0;
  const tween = (duration, update) => new Promise((resolve) => tweens.push({ t: 0, duration, update, resolve }));
  const wait = (duration) => tween(duration, () => {});

  function step(dt) {
    for (const tw of [...tweens]) {
      tw.t = Math.min(tw.duration, tw.t + dt);
      tw.update(tw.t / tw.duration);
      if (tw.t >= tw.duration) {
        tweens.splice(tweens.indexOf(tw), 1);
        tw.resolve();
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      const k = p.age / p.life;
      if (k >= 1) {
        scene.remove(p.sprite);
        p.sprite.material.dispose();
        particles.splice(i, 1);
        continue;
      }
      p.vel.multiplyScalar(Math.exp(-3.2 * dt));
      p.sprite.position.addScaledVector(p.vel, dt);
      p.sprite.scale.setScalar(p.size * (0.6 + k * 1.8));
      p.sprite.material.opacity = 0.92 * (1 - k) * Math.min(1, k * 12);
    }
    shake *= Math.exp(-9 * dt);
    controls.update();
  }

  function render() {
    for (const horse of horses.flat()) {
      const { head, root, map } = horse;
      head.rotation.y = Math.atan2(camera.position.x - root.position.x, camera.position.z - root.position.z);
      const img = map.image;
      if (img) head.scale.x = (HEAD_H * img.width / img.height) * horse.facing;
    }
    const offset = new THREE.Vector3((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, 0);
    camera.position.add(offset);
    renderer.render(scene, camera);
    camera.position.sub(offset);
  }

  function resize() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    // keep the whole board (and room for the panels) in view on any aspect ratio
    const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const distance = Math.max(10.7 / half, (camera.aspect < 0.8 ? 11.6 : 13.6) / (half * camera.aspect)) // phones: board edge to edge;
    camera.position.copy(controls.target).add(new THREE.Vector3(0, 0.83, 0.56).multiplyScalar(distance));
    controls.minDistance = 5;
    controls.maxDistance = distance * 1.4;
    controls.update();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---- piece motion ----
  const spotOf = (color, index, p) => {
    const [x, z] = p === YARD ? yardSpot(color, index) : cellPosition(cellOf(color, p));
    return new THREE.Vector3(x, 0, z);
  };

  function turnToward(horse, to) {
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const side = right.dot(to.clone().sub(horse.root.position));
    if (Math.abs(side) > 0.2) horse.facing = side > 0 ? -1 : 1; // the art faces left
  }

  // at rest a horse looks where the track takes it next; in the yard, toward the board
  function faceForward(color, index, p) {
    const horse = horses[color][index];
    if (p === YARD) { horse.facing = color === 0 || color === 3 ? -1 : 1; return; }
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const here = spotOf(color, index, p);
    for (let q = p + 1; q <= p + 12 && q <= LAST; q++) { // look past straight up/down stretches
      const side = right.dot(spotOf(color, index, q).sub(here));
      if (Math.abs(side) > 0.2) { horse.facing = side > 0 ? -1 : 1; return; }
    }
  }

  async function hop(horse, to, height, duration) {
    const from = horse.root.position.clone();
    turnToward(horse, to);
    await tween(duration, (t) => {
      horse.root.position.lerpVectors(from, to, easeInOut(t));
      horse.root.position.y = lerp(from.y, to.y, t) + Math.sin(Math.PI * t) * height;
    });
  }

  async function squash(horse, amount) {
    await tween(0.16, (t) => {
      const s = Math.sin(Math.PI * t) * amount;
      horse.swing.scale.set(1 + s * 0.6, 1 - s, 1 + s * 0.6);
    });
    horse.swing.scale.set(1, 1, 1);
  }

  async function land(horse, to, power) {
    await hop(horse, to, 0.5 + power * 0.9, 0.24 + power * 0.2);
    dust(to, power);
    shake = Math.max(shake, power * 0.12);
    await squash(horse, 0.1 + power * 0.14);
  }

  // lean angle > 0 pushes the base forward along `dir`
  function lean(horse, dir, angle) {
    horse.swing.quaternion.setFromAxisAngle(new THREE.Vector3().crossVectors(dir, UP).normalize(), angle);
  }

  async function swingTo(horse, dir, from, to, duration, ease = easeInOut) {
    await tween(duration, (t) => lean(horse, dir, lerp(from, to, ease(t))));
  }

  // close-up from the side, so the leg-like swing is seen in profile
  let savedView = null;
  async function moveCamera(position, look, duration) {
    const p0 = camera.position.clone(), l0 = controls.target.clone();
    await tween(duration, (t) => {
      camera.position.lerpVectors(p0, position, easeInOut(t));
      controls.target.lerpVectors(l0, look, easeInOut(t));
    });
  }

  function closeUp(target, dir) {
    savedView = { position: camera.position.clone(), look: controls.target.clone() };
    controls.enabled = false;
    const side = new THREE.Vector3().crossVectors(dir, UP).normalize();
    if (side.dot(camera.position.clone().sub(target)) < 0) side.negate();
    const look = target.clone().addScaledVector(dir, -0.6).setY(1.1);
    const position = look.clone().addScaledVector(side, 8.5).addScaledVector(UP, 5);
    // the art faces left: mirror it when the kick goes to the right of the new view
    const screenRight = new THREE.Vector3().crossVectors(side.clone().negate(), UP);
    return { position, look, facing: screenRight.dot(dir) > 0 ? -1 : 1 };
  }

  async function restoreView() {
    if (!savedView) return;
    await moveCamera(savedView.position, savedView.look, 0.6);
    savedView = null;
    controls.enabled = true;
  }

  async function kick(horse, victim, target, victimHome, dir) {
    const start = horse.root.position.clone();
    const windup = target.clone().addScaledVector(dir, -1.15);
    windup.y = 1.0;
    const view = closeUp(target, dir);
    await Promise.all([
      moveCamera(view.position, view.look, 0.6),
      hop(horse, windup, 0.35, 0.6),
    ]);
    horse.facing = view.facing;
    // waggle like a leg measuring its distance, then a deep back-swing
    await swingTo(horse, dir, 0, -0.35, 0.18);
    await swingTo(horse, dir, -0.35, 0.18, 0.18);
    await swingTo(horse, dir, 0.18, -0.55, 0.22);
    await swingTo(horse, dir, -0.55, 0.12, 0.18);
    await swingTo(horse, dir, 0.12, -1.05, 0.34);
    await wait(0.22);
    const lunge = target.clone().addScaledVector(dir, -0.75);
    lunge.y = 0.55;
    await Promise.all([
      swingTo(horse, dir, -1.05, 0.9, 0.12, (t) => t * t),
      tween(0.12, (t) => horse.root.position.lerpVectors(windup, lunge, t * t)),
    ]);

    // impact
    dust(target, 1);
    shake = 0.55;
    const axis = new THREE.Vector3().crossVectors(UP, dir).normalize();
    const flight = tween(1.05, (t) => {
      victim.root.position.lerpVectors(target, victimHome, t);
      victim.root.position.y = Math.sin(Math.PI * t) * 4.5;
      victim.swing.quaternion.setFromAxisAngle(axis, t * Math.PI * 4);
    }).then(() => {
      victim.swing.quaternion.identity();
      dust(victimHome, 0.7);
      return squash(victim, 0.22);
    });

    await wait(0.18);
    await swingTo(horse, dir, 0.9, 0, 0.3);
    await land(horse, target, 0.85);
    await Promise.all([flight, restoreView()]);
  }

  /** Animate one rules move; the caller updates the state afterwards. */
  async function playMove(move) {
    const { color, horse: index, from, to, path, kick: hit } = move;
    const horse = horses[color][index];
    const target = spotOf(color, index, to);
    const short = path[path.length - 2]; // a kicker stops one cell short to wind up
    for (const p of path.slice(0, -1)) {
      const next = spotOf(color, index, p);
      await hop(horse, next, 0.55, 0.22);
      faceForward(color, index, p);
      if (!hit || p !== short) { dust(next, 0.12); await squash(horse, 0.12); }
    }
    if (!hit) {
      await land(horse, target, from === YARD ? 0.8 : 0.55);
      faceForward(color, index, to);
      return;
    }
    // leaving the yard kicks in from the ring cell just behind the start
    const [bx, bz] = cellPosition((cellOf(color, 0) + RING_SIZE - 1) % RING_SIZE);
    const before = from === YARD ? new THREE.Vector3(bx, 0, bz) : spotOf(color, index, short ?? from);
    numbers.visible = false; // out of the way of the close-up
    const dir = target.clone().sub(before).setY(0).normalize();
    const victim = horses[hit.color][hit.horse];
    await kick(horse, victim, target, spotOf(hit.color, hit.horse, YARD), dir);
    numbers.visible = true;
    faceForward(color, index, to);
    faceForward(hit.color, hit.horse, YARD);
  }

  async function rollDice(values, side, which = [0, 1]) {
    const [sx, sz] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][side];
    await Promise.all(which.map((i, k) => {
      const die = dice[i];
      badges[i].visible = false;
      const faceIndex = FACE_VALUES.indexOf(values[k]);
      const upright = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...FACE_NORMALS[faceIndex]), UP);
      const yaw = new THREE.Quaternion().setFromAxisAngle(UP, (Math.random() - 0.5) * 0.9);
      const final = yaw.multiply(upright);
      const axis = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
      const turns = Math.PI * 2 * (3 + Math.random() * 2);
      const from = new THREE.Vector3(sx * 6 + i * 0.8, 2.5, sz * 6 + i * 0.5);
      const to = new THREE.Vector3(i ? 0.72 : -0.72, DIE / 2, (Math.random() - 0.5) * 0.8);
      const spin = new THREE.Quaternion();
      return tween(1.15 + i * 0.12, (t) => {
        const eased = 1 - (1 - t) ** 2;
        die.position.lerpVectors(from, to, eased);
        const bounce = t < 0.65 ? Math.sin((t / 0.65) * Math.PI) * 2.8 : Math.abs(Math.sin(((t - 0.65) / 0.35) * Math.PI * 2)) * 0.6 * (1 - t) / 0.35;
        die.position.y = lerp(from.y, to.y, Math.min(1, t / 0.65)) + bounce;
        die.quaternion.copy(final).premultiply(spin.setFromAxisAngle(axis, turns * (1 - eased)));
      }).then(() => {
        dust(to, 0.25);
        popNumber(i, values[k], side);
      });
    }));
  }

  const setRings = (color, indexes) => {
    horses.forEach((row, c) => row.forEach((h, i) => { h.ring.visible = c === color && indexes.includes(i); }));
  };

  // ring marking where the hovered choice would land
  const marker = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.5, 32), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85 }));
  marker.rotation.x = -Math.PI / 2;
  marker.visible = false;
  scene.add(marker);
  const setMarker = (move) => {
    marker.visible = !!move;
    if (move) marker.position.copy(spotOf(move.color, move.horse, move.to)).setY(0.04);
  };

  const ray = new THREE.Raycaster();
  function pickHorse(clientX, clientY) {
    ray.setFromCamera({ x: (clientX / window.innerWidth) * 2 - 1, y: -(clientY / window.innerHeight) * 2 + 1 }, camera);
    const hit = ray.intersectObjects(horses.flat().map((h) => h.root)).find((i) => i.object.visible && i.object.userData.horse);
    return hit ? hit.object.userData.horse : null;
  }

  function reset(state) {
    tweens = [];
    if (savedView) {
      camera.position.copy(savedView.position);
      controls.target.copy(savedView.look);
      controls.enabled = true;
      savedView = null;
    }
    horses.forEach((row, c) => row.forEach((h, i) => {
      h.root.position.copy(spotOf(c, i, state.pos[c][i]));
      h.swing.quaternion.identity();
      h.swing.scale.set(1, 1, 1);
      faceForward(c, i, state.pos[c][i]);
    }));
    setRings(0, []);
    setMarker(null);
    numbers.visible = true;
    badges.forEach((badge) => { badge.visible = false; });
  }

  const setActive = (color, on) => horses[color].forEach((h) => { h.root.visible = on; });

  return { ready: Promise.all(loading), step, render, playMove, rollDice, setRings, setMarker, setActive, pickHorse, reset, wait, spendNumber };
}
