import * as THREE from "three";
import { Walker } from "../places/walker.ts";
import { createDream, EDGE } from "./dreamWorld.ts";

const EYE = 1.6;
const NEAR = 4.6;

interface Events {
  /** The statue is close enough to touch, or no longer. */
  onNear(isNear: boolean): void;
  onStatue(): void;
}

/** Walking around the statue. */
export class DreamGame extends Walker {
  private readonly events: Events;
  private readonly world = createDream();
  private readonly ray = new THREE.Raycaster();
  private isNear = false;

  constructor(canvas: HTMLCanvasElement, events: Events) {
    super(canvas);
    this.events = events;
    this.z = 8.5;
    this.pitch = 0.1;
  }

  dispose() {
    super.dispose();
    this.world.dispose();
  }

  /** The ground looks endless, but this is as far as people get. */
  protected canStand(x: number, z: number) {
    return Math.hypot(x, z) < EDGE && !this.world.solids.some((solid) => Math.hypot(x - solid.x, z - solid.z) < solid.radius + 0.3);
  }

  protected use(at?: THREE.Vector2) {
    this.ray.setFromCamera(at ?? new THREE.Vector2(), this.camera);
    const isStatue = this.ray.intersectObject(this.world.statue, true).length > 0 || (!at && this.isNear);
    if (isStatue) this.events.onStatue();
    return isStatue;
  }

  protected draw(now: number, seconds: number) {
    const { camera, world } = this;
    camera.position.set(this.x, EYE, this.z);
    camera.rotation.set(this.pitch, this.yaw, 0);
    camera.updateMatrixWorld();
    const isNear = Math.hypot(this.x, this.z) < NEAR;
    if (isNear !== this.isNear) this.events.onNear((this.isNear = isNear));
    world.update(now / 1000, seconds, camera);
    this.renderer.render(world.scene, camera);
  }
}
