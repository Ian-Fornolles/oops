import * as THREE from "three";
import { RUN_SPEED, WALK_SPEED } from "../../../shared/whiteNoise.ts";

/** Rows of pixels to aim for. Fewer look chunkier. */
const ROWS = 250;
const FOV = 72;
const MIN_FOV_ACROSS = 62;

const MOVES: Record<string, [number, number]> = {
  KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
};

/** Walking and looking around in a pixelated 3D place, with mouse and keys or with two thumbs. */
export abstract class Walker {
  /** From the on-screen stick, -1 to 1. */
  stick = { x: 0, z: 0 };
  paused = false;
  protected readonly canvas: HTMLCanvasElement;
  protected readonly renderer: THREE.WebGLRenderer;
  protected readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 400);
  protected x = 0;
  protected z = 0;
  protected yaw = 0;
  protected pitch = 0;
  private readonly keys = new Set<string>();
  private readonly stop = new AbortController();
  private readonly sizes: ResizeObserver;
  private drag: { id: number; x: number; y: number; moved: number } | null = null;
  private last = performance.now();
  private frame = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true });
    this.renderer.setPixelRatio(1);
    this.camera.rotation.order = "YXZ";
    this.sizes = new ResizeObserver(() => this.resize());
    this.sizes.observe(canvas);
    this.resize();
    this.listen();
    this.frame = requestAnimationFrame(this.tick);
  }

  protected abstract canStand(x: number, z: number): boolean;
  /** Draws a frame. */
  protected abstract draw(now: number, seconds: number): void;
  /** Whether there is something to use, pointed at from this spot on the screen (-1 to 1) or, without one, by the view itself. */
  protected abstract use(at?: THREE.Vector2): boolean;

  /** Lets the mouse turn the view. Refused right after Escape; dragging works then. */
  look() {
    // Some phones do lock a mouse they do not have, and then no finger can turn the view.
    if (matchMedia("(pointer: coarse)").matches) return;
    try {
      void Promise.resolve(this.canvas.requestPointerLock?.()).catch(() => {});
    } catch {
      // As above.
    }
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.stop.abort();
    this.sizes.disconnect();
    if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    this.renderer.dispose();
  }

  private tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const seconds = Math.max(0, Math.min(0.1, (now - this.last) / 1000));
    this.last = now;
    if (!this.paused) this.walk(seconds);
    this.draw(now, seconds);
  };

  private listen() {
    const { canvas } = this;
    const { signal } = this.stop;
    window.addEventListener("keydown", (event) => {
      if (this.paused || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target instanceof HTMLInputElement && event.code.startsWith("Arrow")) return; // a volume slider
      if (event.code in MOVES) event.preventDefault();
      if (event.code === "KeyE" && !event.repeat) this.use();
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
      const isLocked = document.pointerLockElement === canvas;
      const { left, top, width, height } = canvas.getBoundingClientRect();
      const at = new THREE.Vector2(((event.clientX - left) / width) * 2 - 1, 1 - ((event.clientY - top) / height) * 2);
      if (!this.use(isLocked ? undefined : at) && event.pointerType === "mouse" && !isLocked) this.look();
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
    const { clientWidth, clientHeight } = this.canvas;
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
    if (this.canStand(this.x + dx, this.z)) this.x += dx;
    if (this.canStand(this.x, this.z + dz)) this.z += dz;
  }
}
