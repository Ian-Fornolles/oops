import * as THREE from "three";
import { floorAt, STAIRS_START, stepsAt, type Orb, type Score } from "../../../shared/whiteNoise.ts";
import { Walker } from "../places/walker.ts";
import { canStand, createWorld, EYE, isHidden, isOutside, LAPTOP, MIRROR_LAYER, SCREEN_HEIGHT, SCREEN_WIDTH } from "./world.ts";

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

interface Other {
  orb: Orb;
  body: THREE.Object3D;
  tag: HTMLElement;
  x: number;
  z: number;
  y: number;
}

/** Puts the whole page where `at` says, as if it were lying in the 3D scene. Without it, back where it belongs. */
function showPageAt(at: THREE.Matrix4 | null) {
  const { style } = document.body;
  if (!at) {
    for (const name of ["transform", "transform-origin"]) style.removeProperty(name);
    for (const name of ["overflow", "background"]) document.documentElement.style.removeProperty(name);
    return;
  }
  const m = at.elements.slice();
  [m[2], m[6], m[10], m[14]] = [0, 0, 1, 0]; // flat: only the perspective matters
  document.documentElement.style.overflow = "hidden";
  document.documentElement.style.background = "#0c0c0e"; // the rest of the laptop's glass
  style.transformOrigin = "0 0";
  style.transform = `matrix3d(${m.map((n) => n.toFixed(9)).join(",")})`;
}

const DIVE_MS = 2800;
const smooth = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

/** The exploring: the house, the stairs, and everybody else's orbs. */
export class Game extends Walker {
  private readonly options: Options;
  private readonly world = createWorld();
  private readonly others = new Map<string, Other>();
  private readonly orbShape = new THREE.SphereGeometry(0.32, 14, 10);
  private readonly orbSkin = new THREE.MeshLambertMaterial({ color: 0xffffff });
  private readonly orbEdge = new THREE.MeshBasicMaterial({ color: 0xa4a6ae, side: THREE.BackSide });
  private readonly self: THREE.Object3D;
  private y = 0;
  private lean = 0;
  private deepest = 0;
  private canUseLaptop = false;
  private diving: { start: number; from: THREE.Vector3; facing: THREE.Quaternion; done(): void } | null = null;

  constructor(options: Options) {
    super(options.canvas);
    this.options = options;
    // Not all on one spot.
    this.x = Math.random() * 2.4 - 1.2;
    this.z = 1.2 + Math.random() * 1.2;
    this.self = this.createOrb();
    this.self.traverse((part) => part.layers.set(MIRROR_LAYER));
    this.world.scene.add(this.self);
  }

  /** Leans in to the laptop until its screen, which by then shows the real page, fills the view. */
  dive() {
    this.paused = true;
    return new Promise<void>((done) => {
      this.diving = { start: performance.now(), from: this.camera.position.clone(), facing: this.camera.quaternion.clone(), done };
    });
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
    super.dispose();
    showPageAt(null);
    for (const [id, other] of this.others) this.remove(id, other);
    this.world.dispose();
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

  protected canStand(x: number, z: number) {
    return canStand(x, z);
  }

  protected use() {
    if (this.canUseLaptop) this.options.onLaptop();
    return this.canUseLaptop;
  }

  protected draw(now: number, seconds: number) {
    if (this.diving) return this.drawDive(now, this.diving);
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
  }

  private drawDive(now: number, { start, from, facing, done }: NonNullable<Game["diving"]>) {
    const { camera, world, canvas } = this;
    const t = Math.min(1, (now - start) / DIVE_MS);
    const { screen } = world;
    screen.updateWorldMatrix(true, false);
    // The part of the screen that has the shape of this window, and where to stand so that it fills the view.
    const tall = Math.min(SCREEN_HEIGHT, SCREEN_WIDTH / camera.aspect) * 0.98;
    const away = tall / 2 / Math.tan((camera.fov * Math.PI) / 360);
    const to = screen.localToWorld(new THREE.Vector3(0, 0, away));
    const ease = smooth(t);
    camera.position.lerpVectors(from, to, ease);
    // It looks at the screen well before it gets there.
    camera.quaternion.slerpQuaternions(facing, screen.getWorldQuaternion(new THREE.Quaternion()), smooth(Math.min(1, t * 1.5)));
    camera.updateMatrixWorld();

    // The painted screen gives way to a hole, and behind it waits the page.
    screen.material.opacity = 1 - smooth(Math.max(0, Math.min(1, (t - 0.3) / 0.4)));
    const { clientWidth: width, clientHeight: height } = canvas;
    const onScreen = new THREE.Matrix4().makeScale(tall / height, -tall / height, 1).setPosition((-tall * camera.aspect) / 2, tall / 2, 0);
    const toPixels = new THREE.Matrix4().makeScale(width / 2, -height / 2, 1).setPosition(width / 2, height / 2, 0);
    showPageAt(t === 1 ? null : toPixels.multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse).multiply(screen.matrixWorld).multiply(onScreen));
    this.self.visible = false;
    this.renderer.render(world.scene, camera);
    if (t < 1) return;
    this.diving = null;
    done();
  }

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
