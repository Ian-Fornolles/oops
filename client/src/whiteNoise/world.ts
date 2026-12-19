import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { metres, STAIRS_HALF_WIDTH, STAIRS_START, STEP_RISE, STEP_RUN, type Score } from "../../../shared/whiteNoise.ts";
import { matte, picture, plain, randomFrom, shade, speckled, tiled, wooden } from "./textures.ts";

/**
 * The house and the stairs. The bedroom's middle is the origin, with the front door to the north
 * (smaller z), the bathroom to the east and nothing but white around it.
 */

export const BODY = 0.28;
export const EYE = 1.45;
/** Where things go that only a mirror shows: your own orb. */
export const MIRROR_LAYER = 1;
export const LAPTOP = new THREE.Vector3(-3.62, 0.95, -1.2);

const HEIGHT = 2.8;
const WALL = 0.16;
const DOOR_HEIGHT = 2.1;

type Range = [number, number];
interface Area {
  x: Range;
  z: Range;
}
interface Box extends Area {
  y: Range;
}

/** Where a body's centre may be, before furniture. The areas overlap in the doorways. */
const WALKABLE: Area[] = [
  { x: [-4 + BODY, 4 - BODY], z: [-3.5 + BODY, 3.5 - BODY] },
  { x: [-0.3, 0.3], z: [-4.1, -3] }, // the front door
  { x: [-STAIRS_HALF_WIDTH + BODY, STAIRS_HALF_WIDTH - BODY], z: [-Infinity, -3.5 - WALL - BODY] },
  { x: [3.5, 4.7], z: [-0.4, 0.2] }, // the bathroom door
  { x: [4.16 + BODY, 7.2 - BODY], z: [-2 + BODY, 1.2 - BODY] },
];
const FURNITURE: Area[] = [];
const WALLS: Box[] = [];
const CLOSED_DOORS = new Set<Box>();

const within = (value: number, [low, high]: Range, margin: number) => value > low - margin && value < high + margin;

export const canStand = (x: number, z: number) =>
  WALKABLE.some((area) => x >= area.x[0] && x <= area.x[1] && z >= area.z[0] && z <= area.z[1]) &&
  !FURNITURE.some((area) => within(x, area.x, BODY) && within(z, area.z, BODY));

export const isOutside = (z: number) => z < -3.5 - WALL;

/** Whether a wall stands between two points. */
export function isHidden(from: THREE.Vector3, to: THREE.Vector3) {
  return [...WALLS, ...CLOSED_DOORS].some((wall) => {
    let start = 0;
    let end = 1;
    for (const axis of ["x", "y", "z"] as const) {
      const step = to[axis] - from[axis];
      const [low, high] = wall[axis];
      if (Math.abs(step) < 1e-6) {
        if (from[axis] < low || from[axis] > high) return false;
        continue;
      }
      const a = (low - from[axis]) / step;
      const b = (high - from[axis]) / step;
      start = Math.max(start, Math.min(a, b));
      end = Math.min(end, Math.max(a, b));
    }
    return start < end;
  });
}

interface Hole {
  from: number;
  to: number;
  bottom: number;
  top: number;
}

export interface World {
  scene: THREE.Scene;
  /** Once per frame, with where the player is. */
  update(x: number, z: number, seconds: number): void;
  showScores(scores: Score[]): void;
  dispose(): void;
}

export function createWorld(): World {
  FURNITURE.length = WALLS.length = 0;
  CLOSED_DOORS.clear();
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xffffff);
  scene.fog = new THREE.Fog(0xffffff, 9, 46);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe2e2e8, 3));
  const sun = new THREE.DirectionalLight(0xffffff, 0.75);
  sun.position.set(3, 5, -4);
  scene.add(sun);

  const wall = matte(speckled(0xf0efec, 0.02));
  const wood = matte(wooden(0xa88c6c));
  const darkWood = matte(wooden(0x7d6450, 3));
  const floor = matte(wooden(0xc4b196, 6));
  const tile = matte(tiled(0xdfe8e8, 0xb3c0c0, 4));
  const wallTile = matte(tiled(0xeef3f2, 0xcfdada, 6));
  const ceramic = plain(0xf6f6f4);
  const metal = plain(0x9aa0a6);

  const box = (material: THREE.Material, size: [number, number, number], at: [number, number, number], to: THREE.Object3D = scene) => {
    const geometry = new THREE.BoxGeometry(...size);
    // One texture to a metre, so pixels are the same size on everything.
    const uv = geometry.attributes.uv;
    const [w, h, d] = size;
    [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]].forEach(([across, up], face) => {
      for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, uv.getX(i) * across, uv.getY(i) * up);
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    to.add(mesh);
    return mesh;
  };
  /** Nobody can walk through this. */
  const solid = (x: Range, z: Range) => FURNITURE.push({ x, z });

  box(floor, [8 + 2 * WALL, 0.2, 7 + 2 * WALL], [0, -0.1, 0]);
  box(tile, [3.2, 0.2, 3.2 + 2 * WALL], [5.76, -0.1, -0.4]);
  box(wall, [8 + 2 * WALL, 0.1, 7 + 2 * WALL], [0, HEIGHT + 0.05, 0]);
  box(wall, [3.2, 0.1, 3.2 + 2 * WALL], [5.76, HEIGHT + 0.05, -0.4]);

  /** A wall along one axis, with holes for doors (which start at the floor) and windows. */
  const buildWall = (along: "x" | "z", at: number, from: number, to: number, holes: Hole[] = [], material: THREE.Material = wall) => {
    const isX = along === "x";
    const bar = (what: THREE.Material, across: number, width: number, up: number, height: number, depth: number) =>
      box(what, isX ? [width, height, depth] : [depth, height, width], isX ? [across, up, at] : [at, up, across]);
    const piece = (a: number, b: number, low: number, high: number) => {
      if (b - a < 0.001 || high - low < 0.001) return;
      bar(material, (a + b) / 2, b - a, (low + high) / 2, high - low, WALL);
      const thick: Range = [at - WALL / 2, at + WALL / 2];
      WALLS.push({ x: isX ? [a, b] : thick, z: isX ? thick : [a, b], y: [low, high] });
    };
    let edge = from;
    for (const hole of holes) {
      piece(edge, hole.from, 0, HEIGHT);
      piece(hole.from, hole.to, 0, hole.bottom);
      piece(hole.from, hole.to, hole.top, HEIGHT);
      edge = hole.to;
      const width = hole.to - hole.from;
      const middle = (hole.from + hole.to) / 2;
      const tall = hole.top - hole.bottom;
      const centre = hole.bottom + tall / 2;
      const frame = WALL + 0.08;
      for (const side of [hole.from, hole.to]) bar(darkWood, side, 0.07, centre, tall, frame);
      bar(darkWood, middle, width + 0.07, hole.top, 0.07, frame);
      if (hole.bottom === 0) continue;
      bar(darkWood, middle, width + 0.2, hole.bottom, 0.07, frame + 0.06);
      bar(darkWood, middle, 0.04, centre, tall, 0.04);
      bar(darkWood, middle, width, centre, 0.04, 0.04);
    }
    piece(edge, to, 0, HEIGHT);
  };
  const half = WALL / 2;
  buildWall("x", -3.5 - half, -4 - WALL, 4 + WALL, [{ from: -0.5, to: 0.5, bottom: 0, top: DOOR_HEIGHT }]);
  buildWall("x", 3.5 + half, -4 - WALL, 4 + WALL, [{ from: 0.3, to: 1.9, bottom: 0.95, top: 2.1 }]);
  buildWall("z", -4 - half, -3.5, 3.5, [{ from: -2.1, to: -0.3, bottom: 1.2, top: 2.2 }, { from: 1.1, to: 2.4, bottom: 1.2, top: 2.2 }]);
  buildWall("z", 4 + half, -3.5, 3.5, [{ from: -0.6, to: 0.4, bottom: 0, top: DOOR_HEIGHT }]);
  buildWall("x", -2 - half, 4 + WALL, 7.2 + WALL, [], wallTile);
  buildWall("x", 1.2 + half, 4 + WALL, 7.2 + WALL, [], wallTile);
  buildWall("z", 7.2 + half, -2, 1.2, [{ from: -0.9, to: 0, bottom: 1.35, top: 2.1 }], wallTile);

  // The only two doors. They swing open for whoever comes near.
  const addDoor = (isX: boolean, x: number, z: number, open: number) => {
    const hinge = new THREE.Group();
    hinge.position.set(x, 0, z);
    const tall = DOOR_HEIGHT - 0.06;
    box(wood, isX ? [0.96, tall, 0.06] : [0.06, tall, 0.96], isX ? [0.48, tall / 2, 0] : [0, tall / 2, 0.48], hinge);
    box(metal, isX ? [0.07, 0.07, 0.2] : [0.2, 0.07, 0.07], isX ? [0.86, 1, 0] : [0, 1, 0.86], hinge);
    scene.add(hinge);
    const across = (from: number): Range => [from, from + 0.96];
    const thick = (middle: number): Range => [middle - 0.03, middle + 0.03];
    const leaf: Box = { x: isX ? across(x) : thick(x), z: isX ? thick(z) : across(z), y: [0, tall] };
    return { hinge, open, leaf, x: isX ? 0 : x, z: isX ? z : -0.1 };
  };
  const doors = [addDoor(true, -0.48, -3.5 - half, 1.5), addDoor(false, 4 + half, -0.58, 1.5)];

  // The bed
  box(darkWood, [1.6, 0.3, 2.1], [-2.95, 0.2, 2.4]);
  box(darkWood, [1.6, 1, 0.08], [-2.95, 0.5, 3.44]);
  box(matte(speckled(0xf1f0ee, 0.03)), [1.5, 0.2, 2], [-2.95, 0.42, 2.38]);
  box(matte(speckled(0x8798ac, 0.07)), [1.56, 0.22, 1.35], [-2.95, 0.43, 2.06]);
  for (const x of [-3.3, -2.6]) box(ceramic, [0.6, 0.13, 0.36], [x, 0.57, 3.12]);
  solid([-3.75, -2.15], [1.35, 3.5]);
  // The nightstand and its lamp
  box(wood, [0.5, 0.5, 0.45], [-1.8, 0.25, 3.25]);
  box(metal, [0.06, 0.25, 0.06], [-1.8, 0.62, 3.25]);
  box(plain(0xf4e3b8), [0.26, 0.2, 0.26], [-1.8, 0.82, 3.25]);
  solid([-2.05, -1.55], [3.02, 3.5]);
  // The wardrobe
  box(wood, [0.7, 2.2, 1.7], [3.64, 1.1, 2.4]);
  box(darkWood, [0.02, 2, 0.03], [3.285, 1.1, 2.4]);
  for (const z of [2.27, 2.53]) box(metal, [0.05, 0.22, 0.04], [3.27, 1.1, z]);
  solid([3.29, 4], [1.55, 3.25]);
  // The bookshelf
  box(darkWood, [1.2, 1.8, 0.04], [2.5, 0.9, -3.47]);
  for (const x of [1.9, 3.1]) box(darkWood, [0.05, 1.8, 0.34], [x, 0.9, -3.32]);
  const spines = [0x9c6b62, 0x6e8296, 0xb7a274, 0x7c8d72, 0xd8d3c8, 0x5f6470].map(plain);
  const random = randomFrom(42);
  for (let shelf = 0; shelf < 4; shelf++) {
    box(darkWood, [1.2, 0.05, 0.34], [2.5, 0.05 + shelf * 0.58, -3.32]);
    if (shelf === 3) break;
    for (let x = 1.99; x < 2.95 - shelf * 0.15; x += 0.08) {
      const tall = 0.28 + random() * 0.16;
      box(spines[Math.floor(random() * spines.length)], [0.065, tall, 0.22], [x, 0.08 + shelf * 0.58 + tall / 2, -3.3]);
    }
  }
  solid([1.87, 3.13], [-3.5, -3.15]);
  // The rug, the plant and the ceiling lamp
  box(matte(tiled(0xb9c0c8, 0x98a2ad, 3)), [2.4, 0.03, 1.8], [0, 0.015, 0.8]);
  box(plain(0xb58d74), [0.36, 0.36, 0.36], [-3.6, 0.18, -3.1]);
  for (let i = 0; i < 7; i++) {
    const leaf = box(plain(i % 2 ? 0x6f8f6a : 0x86a57e), [0.1, 0.8 - i * 0.05, 0.03], [-3.6, 0.65, -3.1]);
    leaf.rotation.set(Math.sin(i * 2.4) * 0.4, i, Math.cos(i * 2.4) * 0.4);
  }
  solid([-3.8, -3.4], [-3.3, -2.9]);
  box(metal, [0.04, 0.35, 0.04], [0, HEIGHT - 0.17, 0.4]);
  box(new THREE.MeshBasicMaterial({ color: 0xfffdf4 }), [0.5, 0.16, 0.5], [0, HEIGHT - 0.42, 0.4]);

  // The table, the chair and the laptop
  box(wood, [0.85, 0.06, 1.6], [-3.55, 0.75, -1.2]);
  for (const x of [-3.9, -3.2]) for (const z of [-1.93, -0.47]) box(darkWood, [0.07, 0.72, 0.07], [x, 0.36, z]);
  solid([-4, -3.12], [-2, -0.4]);
  box(wood, [0.45, 0.05, 0.45], [-2.65, 0.45, -1.75]);
  box(wood, [0.05, 0.5, 0.45], [-2.44, 0.75, -1.75]);
  for (const x of [-2.84, -2.46]) for (const z of [-1.94, -1.56]) box(darkWood, [0.05, 0.45, 0.05], [x, 0.22, z]);
  solid([-2.88, -2.4], [-1.98, -1.52]);
  box(metal, [0.36, 0.03, 0.5], [-3.46, 0.795, -1.2]);
  box(plain(0x3d4147), [0.22, 0.01, 0.42], [-3.5, 0.812, -1.2]);
  const lid = new THREE.Group();
  lid.position.set(-3.64, 0.8, -1.2);
  lid.rotation.z = 0.28;
  scene.add(lid);
  box(metal, [0.02, 0.36, 0.5], [0, 0.18, 0], lid);
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.31),
    new THREE.MeshBasicMaterial({
      map: picture(48, 32, (pen) => {
        pen.fillStyle = "#1b1e24";
        pen.fillRect(0, 0, 48, 32);
        pen.fillStyle = "#ffffff";
        pen.font = "11px 'Departure Mono', monospace";
        pen.textAlign = "center";
        pen.fillText("OOPs!", 24, 16);
        pen.fillStyle = "#8fb7ff";
        pen.fillRect(14, 22, 20, 3);
      }),
    }),
  );
  screen.position.set(0.012, 0.18, 0);
  screen.rotation.y = Math.PI / 2;
  lid.add(screen);

  // The bathroom: tub, toilet, sink and mirror
  box(ceramic, [2.2, 0.55, 0.8], [5.75, 0.275, -1.58]);
  box(plain(0xcfe3ea), [1.95, 0.02, 0.56], [5.75, 0.556, -1.58]);
  box(metal, [0.06, 0.2, 0.06], [4.8, 0.65, -1.58]);
  box(metal, [0.2, 0.05, 0.05], [4.88, 0.75, -1.58]);
  solid([4.6, 6.9], [-2, -1.18]);
  box(ceramic, [0.5, 0.42, 0.4], [6.65, 0.21, 0.55]);
  box(ceramic, [0.56, 0.05, 0.46], [6.63, 0.44, 0.55]);
  box(ceramic, [0.2, 0.42, 0.5], [7.06, 0.66, 0.55]);
  solid([6.35, 7.2], [0.3, 0.8]);
  box(ceramic, [0.75, 0.16, 0.46], [5.4, 0.82, 0.95]);
  box(plain(0xb9ccd2), [0.5, 0.01, 0.26], [5.4, 0.902, 0.93]);
  box(ceramic, [0.18, 0.75, 0.18], [5.4, 0.37, 1.02]);
  box(metal, [0.05, 0.16, 0.05], [5.4, 0.97, 1.12]);
  solid([5.02, 5.78], [0.72, 1.2]);
  box(matte(speckled(0xb9a6ad, 0.08)), [0.9, 0.03, 0.6], [5.4, 0.015, 0.3]);
  box(darkWood, [0.92, 1.02, 0.02], [5.4, 1.6, 1.19]);
  const mirror = new Reflector(new THREE.PlaneGeometry(0.82, 0.92), { textureWidth: 128, textureHeight: 144, color: 0xbcbcbc, clipBias: 0.001 });
  mirror.position.set(5.4, 1.6, 1.175);
  mirror.rotation.y = Math.PI;
  const cameraFor = mirror.getReflectionCamera;
  mirror.getReflectionCamera = (camera) => {
    const reflected = cameraFor.call(mirror, camera);
    reflected.layers.enable(MIRROR_LAYER);
    return reflected;
  };
  mirror.getRenderTarget().texture.magFilter = THREE.NearestFilter;
  scene.add(mirror);

  // The high scores, on the wall beside the front door
  const board = picture(168, 128, () => {});
  box(darkWood, [1.78, 1.38, 0.03], [-1.75, 1.6, -3.485]);
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(1.68, 1.28), new THREE.MeshBasicMaterial({ map: board }));
  boardFace.position.set(-1.75, 1.6, -3.465);
  scene.add(boardFace);
  const showScores = (scores: Score[]) => {
    const pen = (board.image as HTMLCanvasElement).getContext("2d")!;
    pen.fillStyle = "#fbfaf6";
    pen.fillRect(0, 0, 168, 128);
    pen.fillStyle = "#4a4a50";
    pen.font = "11px 'Departure Mono', monospace";
    pen.textAlign = "center";
    pen.fillText("DEEPEST", 84, 16);
    pen.fillRect(12, 22, 144, 1);
    if (!scores.length) pen.fillText("nobody yet", 84, 66);
    scores.slice(0, 7).forEach(({ name, steps }, i) => {
      const y = 38 + i * 13;
      pen.textAlign = "left";
      pen.fillText(`${i + 1} ${[...name].slice(0, 12).join("")}`, 12, y);
      pen.textAlign = "right";
      pen.fillText(`${Math.round(Number(metres(steps)))}m`, 157, y);
    });
    board.needsUpdate = true;
  };
  showScores([]);

  // The landing, and as many steps as the white lets you see
  const tread = (width: number, height: number, hasEdge: boolean) =>
    picture(width, height, (pen) => {
      const speck = randomFrom(width + height);
      for (let x = 0; x < width; x++)
        for (let y = 0; y < height; y++) {
          pen.fillStyle = shade(0xe4e4e6, (Math.floor(speck() * 3) - 1) * 0.02);
          pen.fillRect(x, y, 1, 1);
        }
      if (!hasEdge) return;
      pen.fillStyle = "#a9a9b0"; // without an edge, white steps would melt into each other
      pen.fillRect(0, 0, width, 1);
      pen.fillStyle = "#c9c9ce";
      pen.fillRect(0, 0, 1, height);
      pen.fillRect(width - 1, 0, 1, height);
    });
  const landing = -3.5 - WALL - STAIRS_START;
  box(matte(tread(24, 24, false)), [STAIRS_HALF_WIDTH * 2, 0.3, landing], [0, -0.15, STAIRS_START + landing / 2]);
  const side = plain(0xc4c4ca);
  const top = tread(62, 8, true);
  const riser = picture(62, 16, (pen) => {
    pen.fillStyle = "#cdcdd3";
    pen.fillRect(0, 0, 62, 16);
    pen.fillStyle = "#b3b3bb";
    pen.fillRect(0, 0, 62, 1);
    pen.fillRect(0, 7, 62, 9); // where it meets the step below
  });
  // Far away, where a line is thinner than a pixel, blend instead of flickering.
  for (const texture of [top, riser]) {
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
  }
  const STEPS_SHOWN = 240;
  const STEPS_BEHIND = 90;
  const steps = new THREE.InstancedMesh(
    new THREE.BoxGeometry(STAIRS_HALF_WIDTH * 2, STEP_RISE * 2, STEP_RUN),
    [side, side, matte(top), side, side, matte(riser)],
    STEPS_SHOWN,
  );
  const at = new THREE.Matrix4();
  for (let i = 0; i < STEPS_SHOWN; i++) steps.setMatrixAt(i, at.makeTranslation(0, -(i + 2) * STEP_RISE, -(i + 0.5) * STEP_RUN));
  steps.frustumCulled = false;
  scene.add(steps);

  return {
    scene,
    showScores,
    update(x, z, seconds) {
      // The same steps move along with the player, which is why they never end.
      const first = Math.max(0, Math.floor((STAIRS_START - z) / STEP_RUN) - STEPS_BEHIND);
      steps.position.set(0, -first * STEP_RISE, STAIRS_START - first * STEP_RUN);
      for (const door of doors) {
        const isNear = Math.hypot(x - door.x, z - door.z) < 1.7;
        door.hinge.rotation.y += ((isNear ? door.open : 0) - door.hinge.rotation.y) * Math.min(1, seconds * 5);
        if (door.hinge.rotation.y < 0.2) CLOSED_DOORS.add(door.leaf);
        else CLOSED_DOORS.delete(door.leaf);
      }
    },
    dispose() {
      mirror.dispose();
      steps.dispose();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        for (const material of [object.material].flat() as THREE.MeshLambertMaterial[]) {
          material.map?.dispose();
          material.dispose();
        }
      });
    },
  };
}
