import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { metres, STAIRS_HALF_WIDTH, STAIRS_START, STEP_RISE, STEP_RUN, type Score } from "../../../shared/whiteNoise.ts";
import { disposeScene, loadModels } from "../places/models.ts";
import { startPagePicture } from "./screen.ts";
import { matte, picture, plain, randomFrom, shade, speckled, tiled, wooden } from "./textures.ts";

/**
 * The house and the stairs. The bedroom's middle is the origin, with the front door to the north
 * (smaller z), the bathroom to the east and nothing but white around it.
 */

export const BODY = 0.28;
export const EYE = 1.45;
/** Where things go that only a mirror shows: your own orb. */
export const MIRROR_LAYER = 1;
export const LAPTOP = new THREE.Vector3(-3.5, 1.12, -1.2);
/** The glass of the laptop's screen, in metres. */
export const SCREEN_WIDTH = 0.4;
export const SCREEN_HEIGHT = 0.3;

const HEIGHT = 2.8;
/** How high the bookshelf's boards are. */
const SHELVES = [0.2, 0.52, 0.84, 1.16, 1.48, 1.8];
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
  /** The laptop's screen. Making it less opaque cuts a hole in the picture, for what is behind the canvas. */
  screen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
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
  const trim = plain(0xfbfaf7);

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
      // A skirting board and a moulding, so walls meet the floor and the ceiling as in a real house.
      if (low === 0) bar(trim, (a + b) / 2, b - a, 0.06, 0.12, WALL + 0.04);
      if (high === HEIGHT) bar(trim, (a + b) / 2, b - a, HEIGHT - 0.04, 0.08, WALL + 0.08);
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

  // The furniture. Its shapes arrive a moment later; where nobody can walk is known at once.
  solid([-3.95, -2.3], [1.35, 3.5]); // the bed
  solid([-2.24, -1.66], [2.95, 3.5]); // the nightstand
  solid([1.8, 3.2], [-3.5, -2.9]); // the bookshelf
  solid([3.32, 4], [1.65, 2.95]); // the cabinet, with the television
  solid([1.15, 2.1], [2.3, 3.4]); // the armchair
  solid([-3.95, -3.2], [-3.5, -2.75]); // the plant
  solid([-4, -3], [-2.25, -0.15]); // the desk
  solid([-2.95, -2.3], [-2.05, -1.55]); // its chair
  const shadow = new THREE.MeshBasicMaterial({
    map: picture(32, 32, (pen) => {
      const fade = pen.createRadialGradient(16, 16, 2, 16, 16, 16);
      fade.addColorStop(0, "#000a");
      fade.addColorStop(0.65, "#0006");
      fade.addColorStop(1, "#0000");
      pen.fillStyle = fade;
      pen.fillRect(0, 0, 32, 32);
    }),
    transparent: true,
    depthWrite: false,
  });
  /** Dark under furniture, or it seems to float. */
  const shadowAt = (x: number, z: number, width: number, depth: number) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width * 1.25, depth * 1.25), shadow);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.006, z);
    scene.add(mesh);
  };
  shadowAt(-3.1, 2.4, 2.1, 2.6);
  shadowAt(-1.95, 3.2, 0.8, 0.8);
  shadowAt(2.5, -3.2, 1.8, 1);
  shadowAt(3.7, 2.3, 1, 1.6);
  shadowAt(1.62, 2.85, 1.2, 1.3);
  shadowAt(-3.55, -3.1, 1, 1);
  shadowAt(-3.5, -1.2, 1.4, 2.5);
  shadowAt(-2.62, -1.8, 0.8, 0.8);

  // Books, in rows
  const spines = [0x9c4b42, 0x3f6286, 0xc49a4a, 0x55764b, 0xd8d3c8, 0x4b4f63, 0x7d4a78, 0x2f6f70].map(plain);
  const gold = plain(0xd8b45a);
  const random = randomFrom(42);
  SHELVES.forEach((height, shelf) => {
    const end = 3.02 - random() * 0.25;
    for (let x = 1.94; x < end; ) {
      const thick = 0.035 + random() * 0.035;
      const tall = 0.17 + random() * 0.07;
      if (random() < 0.06) x += 0.1; // a gap
      box(spines[Math.floor(random() * spines.length)], [thick, tall, 0.2], [x, height + tall / 2, -3.2]);
      if (random() < 0.5) box(gold, [thick + 0.002, 0.012, 0.202], [x, height + tall * (shelf % 2 ? 0.75 : 0.3), -3.2]);
      x += thick + 0.004;
    }
  });
  // The rug, with a border and a fringe
  box(matte(tiled(0x9db0c4, 0x7489a3, 6)), [2.6, 0.02, 1.9], [0, 0.01, 0.8]);
  box(matte(tiled(0xe9e4d8, 0xb9c6d4, 4)), [2.2, 0.024, 1.5], [0, 0.012, 0.8]);
  for (const x of [-1.34, 1.34]) for (let z = -0.1; z < 1.75; z += 0.1) box(trim, [0.08, 0.01, 0.03], [x, 0.006, z]);
  // Curtains, in folds
  const cloth = new THREE.MeshLambertMaterial({ color: 0xc9d3dd, side: THREE.DoubleSide });
  const curtain = (along: "x" | "z", at: number, middle: number, wide: number, low: number, high: number) => {
    const shape = new THREE.PlaneGeometry(wide, high - low, 24, 1);
    const points = shape.attributes.position;
    for (let i = 0; i < points.count; i++) points.setZ(i, Math.sin((points.getX(i) / wide) * 38) * 0.035);
    shape.computeVertexNormals();
    const mesh = new THREE.Mesh(shape, cloth);
    mesh.position.set(along === "x" ? middle : at, (low + high) / 2, along === "x" ? at : middle);
    if (along === "z") mesh.rotation.y = Math.PI / 2;
    scene.add(mesh);
  };
  for (const [from, to] of [[-2.1, -0.3], [1.1, 2.4]]) {
    box(darkWood, [0.04, 0.04, to - from + 0.7], [-3.9, 2.34, (from + to) / 2]);
    for (const z of [from - 0.1, to + 0.1]) curtain("z", -3.9, z, 0.38, 1, 2.33);
  }
  box(darkWood, [2.3, 0.04, 0.04], [1.1, 2.24, 3.4]);
  for (const x of [0.2, 2]) curtain("x", 3.4, x, 0.4, 0.75, 2.23);

  const faceEast = Math.PI / 2;
  /** A picture in a frame, with its back to a wall. */
  const hang = (x: number, z: number, turn: number, width: number, height: number, drawing: THREE.Texture) => {
    const group = new THREE.Group();
    const part = (w: number, h: number, d: number, px: number, py: number, pz: number, material: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
      mesh.position.set(px, py, pz);
      group.add(mesh);
    };
    part(width + 0.16, height + 0.16, 0.02, 0, 0, 0.01, trim);
    part(width, height, 0.01, 0, 0, 0.022, matte(drawing));
    for (const side of [-1, 1]) {
      part(0.05, height + 0.2, 0.05, side * (width / 2 + 0.08), 0, 0.025, darkWood);
      part(width + 0.2, 0.05, 0.05, 0, side * (height / 2 + 0.08), 0.025, darkWood);
    }
    group.position.set(x, 1.68, z);
    group.rotation.y = turn;
    scene.add(group);
  };
  // The stairs, seen from the first step
  hang(-0.75, 3.5, Math.PI, 0.5, 0.64, picture(50, 64, (pen) => {
    for (let i = 0; i < 12; i++) {
      pen.fillStyle = `hsl(220 8% ${94 - i * 7}%)`;
      pen.fillRect(i * 2, i * 2.6, 50 - i * 4, 64 - i * 3.2);
    }
    pen.fillStyle = "#fff";
    pen.fillRect(24, 33, 2, 2);
  }));
  // A quiet sea under a pale sun
  hang(4, -2.1, -faceEast, 0.95, 0.62, picture(76, 50, (pen) => {
    for (let y = 0; y < 50; y++) {
      pen.fillStyle = y < 28 ? `hsl(${32 + y} 45% ${88 - y * 0.5}%)` : `hsl(205 ${28 + (y % 3) * 5}% ${66 - y * 0.6}%)`;
      pen.fillRect(0, y, 76, 1);
    }
    pen.fillStyle = "#fff6dc";
    pen.beginPath();
    pen.arc(50, 18, 6, 0, 7);
    pen.fill();
    for (let i = 0; i < 9; i++) pen.fillRect(47 + (i % 3) * 2 - i / 2, 29 + i * 2, 6 + (i % 2) * 4, 1);
    pen.fillStyle = "#3c4a58";
    pen.fillRect(17, 25, 9, 2);
    pen.fillRect(21, 17, 1, 8);
    pen.fillStyle = "#f7f3ea";
    for (let i = 0; i < 6; i++) pen.fillRect(22, 18 + i, i, 1);
  }));
  const screen: World["screen"] = new THREE.Mesh(
    new THREE.PlaneGeometry(SCREEN_WIDTH, SCREEN_HEIGHT),
    new THREE.MeshBasicMaterial({ map: startPagePicture(), transparent: true, blending: THREE.NoBlending, premultipliedAlpha: true, fog: false }),
  );
  screen.position.copy(LAPTOP);
  screen.rotation.y = faceEast;
  screen.visible = false;
  scene.add(screen);
  /** Lays the picture over the model's own glass, whichever way that leans. */
  const fitScreen = (glass?: THREE.Object3D) => {
    const points: THREE.Vector3[] = [];
    glass?.traverse((part) => {
      if (!(part instanceof THREE.Mesh)) return;
      const { position } = part.geometry.attributes;
      for (let i = 0; i < position.count; i++) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(part.matrixWorld));
      part.visible = false;
    });
    if (!points.length) return;
    // It faces east and leans back: level from side to side, rising from its lower edge to its upper one.
    const bounds = new THREE.Box3().setFromPoints(points);
    const edge = (y: number) => {
      const near = points.filter((point) => Math.abs(point.y - y) < 0.012);
      return near.reduce((sum, point) => sum.add(point), new THREE.Vector3()).divideScalar(near.length);
    };
    const up = edge(bounds.max.y).sub(edge(bounds.min.y)).setZ(0);
    const right = new THREE.Vector3(0, 0, -1);
    const out = new THREE.Vector3().crossVectors(right, up).normalize();
    screen.scale.set((bounds.max.z - bounds.min.z) / SCREEN_WIDTH, up.length() / SCREEN_HEIGHT, 1);
    screen.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up.clone().normalize(), out));
    screen.position.copy(bounds.getCenter(new THREE.Vector3())).addScaledVector(out, 0.004);
  };

  let isGone = false;
  loadModels("room").then(
    (models) => {
      if (isGone) return;
      const place = (name: string, x: number, y: number, z: number, turn = 0, scale = 1) => {
        const model = models[name].clone();
        model.position.set(x, y, z);
        model.rotation.y = turn;
        model.scale.setScalar(scale);
        scene.add(model);
        model.updateWorldMatrix(true, true);
        return model;
      };
      place("GothicBed_01", -3.08, 0, 2.4, Math.PI);
      place("throw_pillows_01", -3.1, 0.62, 2.95, Math.PI, 0.8);
      place("painted_wooden_nightstand", -1.95, 0, 3.2, Math.PI);
      place("alarm_clock_01", -2.05, 0.62, 3.12, Math.PI + 0.3);
      place("ceramic_vase_01", -1.83, 0.62, 3.3, 0, 0.7);
      place("wooden_bookshelf_worn", 2.5, 0, -3.2);
      place("painted_wooden_cabinet", 3.68, 0, 2.3, -faceEast);
      place("television_02", 3.68, 1.18, 2.25, -faceEast, 1.15);
      place("modern_arm_chair_01", 1.62, 0, 2.85, Math.PI + 0.35);
      place("potted_plant_01", -3.5, 0, -3.02);
      place("modern_ceiling_lamp_01", 0, HEIGHT - 1.17, 0.8);
      place("metal_office_desk", -3.5, 0, -1.2, -faceEast);
      place("dining_chair_02", -2.62, 0, -1.8, -faceEast - 0.5);
      place("desk_lamp_arm_01", -3.72, 0.87, -1.98, faceEast + 0.6, 0.8);
      place("standing_picture_frame_02", -3.72, 0.79, -0.5, -0.5);
      place("potted_plant_04", -3.45, 0.79, -0.36);
      place("rubber_duck_toy", 5.3, 0.5, -1.6, 0.8, 0.45);
      const laptop = place("classic_laptop", -3.5, 0.79, -1.2, faceEast, 0.85);
      fitScreen(laptop.getObjectByName("classic_laptop_screen"));
      screen.visible = true;
    },
    () => void (screen.visible = !isGone), // even without furniture, there is a way back
  );

  // The bathroom: tub, toilet, sink and mirror
  const smoothCeramic = new THREE.MeshLambertMaterial({ color: 0xfbfbf9, side: THREE.DoubleSide });
  const pipe = new THREE.MeshLambertMaterial({ color: 0xb9c0c6, side: THREE.DoubleSide });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, at: [number, number, number]) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(...at);
    scene.add(mesh);
    return mesh;
  };
  /** Turned on a wheel: pairs of how wide and how high. */
  const turned = (outline: [number, number][], material: THREE.Material, at: [number, number, number], wide = 1, deep = 1) => {
    const mesh = add(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 20), material, at);
    mesh.scale.set(wide, 1, deep);
  };
  const rod = (from: [number, number, number], to: [number, number, number], radius = 0.02) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const mesh = add(new THREE.CylinderGeometry(radius, radius, a.distanceTo(b), 8), pipe, [0, 0, 0]);
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
  };
  const water = new THREE.MeshLambertMaterial({ color: 0xbfe0ea, side: THREE.DoubleSide });
  // A claw-foot tub, with its tap and a shower above
  turned([[0.3, 0.14], [0.42, 0.2], [0.47, 0.4], [0.49, 0.56], [0.53, 0.58], [0.53, 0.61], [0.47, 0.61], [0.45, 0.4], [0.38, 0.24], [0, 0.2]], smoothCeramic, [5.75, 0, -1.5], 1.95, 0.86);
  turned([[0.455, 0.5], [0, 0.5]], water, [5.75, 0, -1.5], 1.95, 0.86);
  for (const x of [5.05, 6.45]) for (const z of [-1.72, -1.28]) add(new THREE.SphereGeometry(0.06, 8, 6), pipe, [x, 0.08, z]).scale.y = 1.5;
  rod([6.82, 0.5, -1.62], [6.82, 2.2, -1.62]);
  rod([6.82, 0.82, -1.62], [6.5, 0.82, -1.56], 0.028);
  rod([6.82, 2.2, -1.62], [6.45, 2.2, -1.5]);
  turned([[0.02, 0.06], [0.13, 0], [0, 0]], pipe, [6.45, 2.13, -1.5]);
  solid([4.62, 6.95], [-2, -1]);
  box(darkWood, [2.3, 0.03, 0.03], [5.85, 2.3, -0.98]);
  curtain("x", -0.98, 4.95, 0.5, 0.5, 2.29);
  // The toilet, against the east wall
  turned([[0.13, 0], [0.11, 0.16], [0.15, 0.26], [0.22, 0.38], [0.22, 0.41], [0.16, 0.4], [0.1, 0.28], [0, 0.26]], smoothCeramic, [6.65, 0, 0.5], 1.2, 0.95);
  turned([[0.23, 0.41], [0.23, 0.45], [0, 0.455]], smoothCeramic, [6.65, 0, 0.5], 1.2, 0.95);
  box(ceramic, [0.2, 0.4, 0.46], [7.06, 0.62, 0.5]);
  box(trim, [0.23, 0.04, 0.5], [7.06, 0.84, 0.5]);
  rod([6.97, 0.75, 0.36], [6.9, 0.75, 0.36], 0.018);
  solid([6.35, 7.2], [0.2, 0.8]);
  // The basin on its foot
  turned([[0.15, 0], [0.09, 0.1], [0.08, 0.6], [0.12, 0.72]], smoothCeramic, [5.4, 0, 0.92]);
  turned([[0.1, 0.7], [0.27, 0.78], [0.33, 0.88], [0.33, 0.91], [0.28, 0.9], [0.2, 0.8], [0, 0.78]], smoothCeramic, [5.4, 0, 0.92], 1.15, 0.82);
  rod([5.4, 0.9, 1.14], [5.4, 1.06, 1.12], 0.018);
  rod([5.4, 1.06, 1.12], [5.4, 1.03, 0.98], 0.018);
  for (const x of [5.28, 5.52]) turned([[0.02, 0], [0.035, 0.03], [0, 0.06]], pipe, [x, 0.91, 1.1]);
  box(plain(0x9ed3c0), [0.09, 0.03, 0.06], [5.64, 0.925, 0.98]);
  solid([5, 5.8], [0.62, 1.2]);
  // A towel on its rail
  rod([6.1, 1.35, 1.12], [6.8, 1.35, 1.12]);
  box(matte(speckled(0x8fb3c9, 0.06)), [0.42, 0.62, 0.05], [6.42, 1.06, 1.12]);
  box(trim, [0.42, 0.05, 0.054], [6.42, 0.84, 1.12]);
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
    screen,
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
      isGone = true;
      mirror.dispose();
      steps.dispose();
      disposeScene(scene);
    },
  };
}
