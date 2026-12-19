import * as THREE from "three";
import { floorAt, RUN_SPEED, STAIRS_START, stepsAt, WALK_SPEED, type Orb, type Score } from "../../../shared/whiteNoise.ts";
import { canStand, createWorld, EYE, isHidden, isOutside, LAPTOP, MIRROR_LAYER } from "./world.ts";

/** Rows of pixels to aim for. Fewer look chunkier. */
const ROWS = 250;
const FOV = 72;
const MIN_FOV_ACROSS = 62;
const REACH = 2.3;
const TAG_RANGE = 40;
const ORB_HEIGHT = 1.15;
/** On the stairs the view leans along the slope, or going down would show nothing but white. */
const LEAN = 0.32;

export interface View {
  steps: number;
  deepest: number;
  isOutside: boolean;
  canUseLaptop: boolean;
}

interface Options {
  canvas: HTMLCanvasElement;
  /** Name tags go here, over the canvas. */
  tags: HTMLElement;
  /** Called with every frame's numbers; cheap work only. */
  onFrame(view: View, x: number, z: number): void;
  onLaptop(): void;
}

const MOVES: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

interface Other {
  orb: Orb;
  body: THREE.Object3D;
  tag: HTMLElement;
  x: number;
  z: number;
  y: number;
}

/** The exploring: walking, looking, drawing, and everybody else's orbs. */
export class Game {
  /** From the on-screen stick, -1 to 1. */
  stick = { x: 0, z: 0 };
  paused = false;
  private readonly options: Options;
  private readonly world = createWorld();
  private readonly renderer: THREE.WebGLRenderer;
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 90);
  private readonly keys = new Set<string>();
  private readonly others = new Map<string, Other>();
  private readonly stop = new AbortController();
  private readonly sizes: ResizeObserver;
  private readonly orbShape = new THREE.SphereGeometry(0.32, 14, 10);
  private readonly orbSkin = new THREE.MeshLambertMaterial({ color: 0xffffff });
  private readonly orbEdge = new THREE.MeshBasicMaterial({ color: 0xa4a6ae, side: THREE.BackSide });
  private readonly self: THREE.Object3D;
  // Not all on one spot.
  private x = Math.random() * 2.4 - 1.2;
  private z = 1.2 + Math.random() * 1.2;
  private y = 0;
  private yaw = 0;
  private pitch = 0;
  private lean = 0;
  private deepest = 0;
  private canUseLaptop = false;
  private drag: { id: number; x: number; y: number; moved: number } | null = null;
  private last = performance.now();
  private frame = 0;

  constructor(options: Options) {
    this.options = options;
    const { canvas } = options;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    this.renderer.setPixelRatio(1);
    this.camera.rotation.order = "YXZ";
    this.self = this.createOrb();
    this.self.traverse((part) => part.layers.set(MIRROR_LAYER));
    this.world.scene.add(this.self);
    this.sizes = new ResizeObserver(() => this.resize());
    this.sizes.observe(canvas);
    this.resize();
    this.listen(canvas);
    this.frame = requestAnimationFrame(this.draw);
  }

  /** Lets the mouse turn the view. Refused right after Escape; dragging works then. */
  look() {
    // Some phones do lock a mouse they do not have, and then no finger can turn the view.
    if (matchMedia("(pointer: coarse)").matches) return;
    try {
      void Promise.resolve(this.options.canvas.requestPointerLock?.()).catch(() => {});
    } catch {
      // As above.
    }
  }

  showScores(scores: Score[]) {
    this.world.showScores(scores);
  }

  setOthers(orbs: Orb[]) {
    const here = new Set(orbs.map((orb) => orb.id));
    for (const [id, other] of this.others) if (!here.has(id)) this.remove(id, other);
    for (const orb of orbs) {
      const known = this.others.get(orb.id);
      if (known) {
        known.orb = orb;
        continue;
      }
      const tag = document.createElement("span");
      tag.className = "wn-tag";
      tag.textContent = orb.name;
      tag.hidden = true;
      this.options.tags.append(tag);
      const body = this.createOrb();
      this.world.scene.add(body);
      this.others.set(orb.id, { orb, body, tag, x: orb.x, z: orb.z, y: floorAt(orb.z) });
    }
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.stop.abort();
    this.sizes.disconnect();
    if (document.pointerLockElement === this.options.canvas) document.exitPointerLock();
    for (const [id, other] of this.others) this.remove(id, other);
    this.world.dispose();
    this.renderer.dispose();
  }

  private remove(id: string, { body, tag }: Other) {
    this.world.scene.remove(body);
    tag.remove();
    this.others.delete(id);
  }

  private createOrb() {
    const orb = new THREE.Group();
    // A white ball in a white world needs an outline.
    const edge = new THREE.Mesh(this.orbShape, this.orbEdge);
    edge.scale.setScalar(1.07);
    orb.add(new THREE.Mesh(this.orbShape, this.orbSkin), edge);
    return orb;
  }

  private listen(canvas: HTMLCanvasElement) {
    const { signal } = this.stop;
    window.addEventListener("keydown", (event) => {
      if (this.paused || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement && event.code.startsWith("Arrow")) return; // a volume slider
      if (event.code in MOVES) event.preventDefault();
      if (event.code === "KeyE" && !event.repeat && this.canUseLaptop) this.options.onLaptop();
      this.keys.add(event.code);
    }, { signal });
    window.addEventListener("keyup", (event) => void this.keys.delete(event.code), { signal });
    window.addEventListener("blur", () => this.keys.clear(), { signal });
    canvas.addEventListener("pointerdown", (event) => {
      if (this.paused || (this.drag && canvas.hasPointerCapture(this.drag.id))) return;
      this.drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: 0 };
      if (document.pointerLockElement !== canvas || event.pointerType !== "mouse") canvas.setPointerCapture(event.pointerId);
    }, { signal });
    canvas.addEventListener("pointermove", (event) => {
      if (this.paused) return;
      if (document.pointerLockElement === canvas && event.pointerType === "mouse") return this.turn(event.movementX * 0.0023, event.movementY * 0.0023);
      if (this.drag?.id !== event.pointerId) return;
      const dx = event.clientX - this.drag.x;
      const dy = event.clientY - this.drag.y;
      this.drag.x = event.clientX;
      this.drag.y = event.clientY;
      this.drag.moved += Math.abs(dx) + Math.abs(dy);
      // Dragging pulls the view along. A thumb has less room than a mouse.
      const speed = event.pointerType === "mouse" ? 0.005 : 0.009;
      this.turn(-dx * speed, -dy * speed);
    }, { signal });
    const release = (event: PointerEvent) => {
      if (this.drag?.id !== event.pointerId) return;
      const isClick = event.type === "pointerup" && this.drag.moved < 8;
      this.drag = null;
      if (!isClick || this.paused) return;
      if (this.canUseLaptop) this.options.onLaptop();
      else if (event.pointerType === "mouse" && document.pointerLockElement !== canvas) this.look();
    };
    canvas.addEventListener("pointerup", release, { signal });
    canvas.addEventListener("pointercancel", release, { signal });
    canvas.addEventListener("lostpointercapture", release, { signal });
  }

  private turn(right: number, down: number) {
    this.yaw -= right;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch - down));
  }

  private resize() {
    const { clientWidth, clientHeight } = this.options.canvas;
    if (!clientWidth || !clientHeight) return;
    const pixel = Math.max(2, Math.round(clientHeight / ROWS));
    this.renderer.setSize(Math.ceil(clientWidth / pixel), Math.ceil(clientHeight / pixel), false);
    this.camera.aspect = clientWidth / clientHeight;
    // A phone held upright would otherwise see through a narrow slot.
    const across = 2 * Math.atan(Math.tan((MIN_FOV_ACROSS * Math.PI) / 360) / this.camera.aspect) * (180 / Math.PI);
    this.camera.fov = Math.min(100, Math.max(FOV, across));
    this.camera.updateProjectionMatrix();
  }

  private walk(seconds: number) {
    let right = this.stick.x;
    let back = this.stick.z;
    for (const key of this.keys) {
      const move = MOVES[key];
      if (move) [right, back] = [right + move[0], back + move[1]];
    }
    const length = Math.hypot(right, back);
    if (length < 0.05) return;
    const isRunning = this.keys.has("ShiftLeft") || this.keys.has("ShiftRight") || Math.hypot(this.stick.x, this.stick.z) > 0.97;
    const distance = ((isRunning ? RUN_SPEED : WALK_SPEED) * seconds * Math.min(1, length)) / length;
    const dx = (right * Math.cos(this.yaw) + back * Math.sin(this.yaw)) * distance;
    const dz = (back * Math.cos(this.yaw) - right * Math.sin(this.yaw)) * distance;
    // One direction at a time, so people slide along walls.
    if (canStand(this.x + dx, this.z)) this.x += dx;
    if (canStand(this.x, this.z + dz)) this.z += dz;
  }

  private draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw);
    const seconds = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    if (!this.paused) this.walk(seconds);

    this.y += (floorAt(this.z) - this.y) * Math.min(1, seconds * 14); // steps are felt, but do not jolt
    const steps = stepsAt(this.z);
    this.deepest = Math.max(this.deepest, steps);
    const { camera, world } = this;
    camera.position.set(this.x, this.y + EYE, this.z);
    const slope = this.z < STAIRS_START + 1 ? -LEAN * Math.cos(this.yaw) : 0;
    this.lean += (slope - this.lean) * Math.min(1, seconds * 3);
    camera.rotation.set(Math.max(-1.5, Math.min(1.5, this.pitch + this.lean)), this.yaw, 0);
    camera.updateMatrixWorld();
    const toLaptop = LAPTOP.clone().sub(camera.position);
    this.canUseLaptop = toLaptop.length() < REACH && camera.getWorldDirection(new THREE.Vector3()).dot(toLaptop.normalize()) > 0.86;

    this.self.position.set(this.x, this.y + ORB_HEIGHT, this.z);
    for (const other of this.others.values()) this.showOther(other, now, seconds);
    world.update(this.x, this.z, seconds);
    this.renderer.render(world.scene, camera);
    this.options.onFrame({ steps, deepest: this.deepest, isOutside: isOutside(this.z), canUseLaptop: this.canUseLaptop }, this.x, this.z);
  };

  private showOther(other: Other, now: number, seconds: number) {
    const { orb, body, tag } = other;
    const ease = Math.min(1, seconds * 9);
    other.x += (orb.x - other.x) * ease;
    other.z += (orb.z - other.z) * ease;
    other.y += (floorAt(other.z) - other.y) * Math.min(1, seconds * 14);
    body.position.set(other.x, other.y + ORB_HEIGHT + Math.sin(now / 700 + orb.id.charCodeAt(0)) * 0.05, other.z);

    const { camera, options } = this;
    body.visible = body.position.distanceTo(camera.position) > 0.6; // not while standing inside it
    const at = body.position.clone().setY(body.position.y + 0.5);
    const distance = at.distanceTo(camera.position);
    const isBlocked = !body.visible || distance > TAG_RANGE || isHidden(camera.position, body.position);
    at.project(camera);
    tag.hidden = isBlocked || Math.abs(at.z) > 1;
    if (tag.hidden) return;
    const { clientWidth, clientHeight } = options.canvas;
    const left = Math.round(((at.x + 1) / 2) * clientWidth);
    const top = Math.round(((1 - at.y) / 2) * clientHeight);
    tag.style.transform = `translate(${left}px, ${top}px) translate(-50%, -100%)`;
    tag.style.opacity = String(Math.min(1, (TAG_RANGE - distance) / 15));
  }
}
