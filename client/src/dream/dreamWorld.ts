import * as THREE from "three";
import { disposeScene, loadModels } from "../places/models.ts";
import { picture, randomFrom } from "../whiteNoise/textures.ts";

/**
 * A marble head under a striped sun, on a neon grid without end. North (smaller z) is where the sun sets,
 * behind the statue for whoever arrives.
 */

/** How far from the statue people can walk. */
export const EDGE = 15;

const PINK = 0xff3ad6;
const CYAN = 0x3df2ff;

interface Solid {
  x: number;
  z: number;
  radius: number;
}

export interface DreamWorld {
  scene: THREE.Scene;
  statue: THREE.Object3D;
  solids: Solid[];
  update(time: number, seconds: number, camera: THREE.Camera): void;
  dispose(): void;
}

const VARYING_UV = "varying vec2 at; void main() { at = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

export function createDream(): DreamWorld {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b0c52);
  scene.fog = new THREE.Fog(0x4a1590, 22, 120);
  scene.add(new THREE.HemisphereLight(0xb48cff, 0xff4fd8, 2.1));
  const sunlight = new THREE.DirectionalLight(0xffb37a, 1.6);
  sunlight.position.set(-3, 5, 6);
  const rim = new THREE.DirectionalLight(CYAN, 1.5);
  rim.position.set(7, 3, -5);
  // Light from where visitors arrive, or they would see the statue's face in the dark.
  const front = new THREE.DirectionalLight(0xffe6fa, 2.4);
  front.position.set(2, 4, 9);
  scene.add(sunlight, rim, front);

  const random = randomFrom(1995);
  const between = (low: number, high: number) => low + random() * (high - low);
  const solids: Solid[] = [];
  const add = <T extends THREE.Object3D>(object: T, x: number, y: number, z: number, turn = 0, to: THREE.Object3D = scene) => {
    object.position.set(x, y, z);
    object.rotation.y = turn;
    to.add(object);
    return object;
  };
  const lit = (color: number, emissive = 0, flatShading = false) => new THREE.MeshLambertMaterial({ color, emissive, flatShading });
  const bright = (color: number) => new THREE.MeshBasicMaterial({ color, fog: false });

  // -------------------------------------------------------------- the sky, the sun and the ground
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(300, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: "varying vec3 at; void main() { at = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `varying vec3 at; void main() {
        vec3 c = mix(vec3(0.62, 0.10, 0.56), vec3(0.20, 0.07, 0.42), smoothstep(0.0, 0.16, at.y));
        gl_FragColor = vec4(mix(c, vec3(0.055, 0.03, 0.2), smoothstep(0.14, 0.7, at.y)), 1.0);
      }`,
    }),
  );
  sky.renderOrder = -2;
  scene.add(sky);
  const stars = Array.from({ length: 420 }, () => {
    const turn = between(0, 6.28);
    const up = between(0.1, 1.5);
    return new THREE.Vector3(Math.cos(turn) * Math.cos(up), Math.sin(up), Math.sin(turn) * Math.cos(up)).multiplyScalar(280);
  });
  scene.add(new THREE.Points(new THREE.BufferGeometry().setFromPoints(stars), new THREE.PointsMaterial({ color: 0xffffff, size: 1.4, sizeAttenuation: false, fog: false })));

  const sun = new THREE.Mesh(
    new THREE.CircleGeometry(66, 64),
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader: VARYING_UV,
      // Yellow to pink, with gaps that get wider towards the bottom.
      fragmentShader: `varying vec2 at; void main() {
        float low = 1.0 - at.y;
        float gap = low > 0.46 && fract(low * 13.0) < (low - 0.4) * 0.8 ? 0.0 : 1.0;
        vec3 c = mix(vec3(1.0, 0.88, 0.25), vec3(1.0, 0.56, 0.42), smoothstep(0.1, 0.55, low));
        gl_FragColor = vec4(mix(c, vec3(1.0, 0.22, 0.75), smoothstep(0.5, 1.0, low)), gap);
      }`,
    }),
  );
  add(sun, 0, 56, -230).renderOrder = -1;
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(300, 300),
    new THREE.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      map: picture(64, 64, (pen) => {
        const fade = pen.createRadialGradient(32, 32, 10, 32, 32, 32);
        fade.addColorStop(0, "#ff5fb388");
        fade.addColorStop(1, "#ff5fb300");
        pen.fillStyle = fade;
        pen.fillRect(0, 0, 64, 64);
      }),
    }),
  );
  add(glow, 0, 56, -232).renderOrder = -1;

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(600, 600),
    new THREE.ShaderMaterial({
      vertexShader: "varying vec3 at; varying vec3 away; void main() { vec4 w = modelMatrix * vec4(position, 1.0); at = w.xyz; vec4 v = viewMatrix * w; away = v.xyz; gl_Position = projectionMatrix * v; }",
      fragmentShader: `varying vec3 at; varying vec3 away; void main() {
        float far = length(away);
        vec2 cell = at.xz / 1.6;
        vec2 edge = abs(fract(cell - 0.5) - 0.5);
        vec2 wide = fwidth(cell);
        vec2 line = 1.0 - smoothstep(vec2(0.018), vec2(0.018) + wide * 1.3, edge);
        float lit = max(line.x, line.y);
        float halo = max(0.0, max(1.0 - edge.x * 5.0, 1.0 - edge.y * 5.0));
        vec3 c = vec3(0.07, 0.03, 0.24) + vec3(0.5, 0.05, 0.55) * halo * 0.45;
        c = mix(c, vec3(1.0, 0.20, 0.88), lit);
        // Far lines melt into one glowing horizon.
        gl_FragColor = vec4(mix(c, vec3(0.88, 0.12, 0.82), smoothstep(10.0, 110.0, far)), 1.0);
      }`,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  // ------------------------------------------------------------ mountains, on both sides of the sun
  const range = (x: number, z: number, wide: number, high: number, turn: number) => {
    const shape = new THREE.PlaneGeometry(wide, wide * 0.5, 11, 5);
    shape.rotateX(-Math.PI / 2);
    const points = shape.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const across = Math.max(0, 1 - Math.abs(points.getX(i) / (wide / 2)) * 1.02);
      const deep = Math.max(0, 1 - Math.abs(points.getZ(i) / (wide * 0.25)) * 1.02);
      points.setY(i, high * Math.sqrt(across * deep) * (0.75 + between(0, 0.45)));
    }
    const group = new THREE.Group();
    const lines = new THREE.LineSegments(new THREE.WireframeGeometry(shape), new THREE.LineBasicMaterial({ color: 0x2f9bff, fog: false }));
    lines.position.y = 0.15;
    group.add(new THREE.Mesh(shape, bright(0x1a0f78)), lines);
    add(group, x, -0.1, z, turn);
  };
  range(-112, -150, 130, 58, 0.25);
  range(-78, -118, 70, 26, 0.1);
  range(112, -150, 130, 52, -0.25);
  range(80, -120, 74, 30, -0.1);
  for (const [x, z, wide, high] of [[-170, -40, 120, 34], [170, -30, 120, 38], [-160, 80, 130, 30], [165, 90, 130, 34], [-50, 175, 140, 34], [70, 180, 120, 26]])
    range(x, z, wide, high, Math.atan2(x, z));

  // ------------------------------------------------------------------ the statue and its platform
  const checks = new THREE.MeshLambertMaterial({
    map: picture(64, 64, (pen) => {
      for (let x = 0; x < 8; x++)
        for (let y = 0; y < 8; y++) {
          pen.fillStyle = (x + y) % 2 ? "#fff4fd" : "#2a0f5e";
          pen.fillRect(x * 8, y * 8, 8, 8);
        }
    }),
  });
  const marble = lit(0xf6ecff);
  const disc = (radius: number, tall: number, y: number, top: THREE.Material, side: THREE.Material) =>
    add(new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, tall, 40), [side, top, side]), 0, y, 0);
  disc(3.1, 0.14, 0.07, checks, lit(CYAN, 0x1aa5b5));
  disc(2.2, 0.16, 0.22, marble, lit(PINK, 0xb01a90));
  const halo = add(new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.05, 6, 6), bright(CYAN)), 0, 3, -0.9);
  const statue = new THREE.Group();
  scene.add(statue);
  const outline = [[0.95, 0.3], [0.95, 0.42], [0.8, 0.46], [0.74, 0.56], [0.7, 0.62], [0.7, 1.15], [0.76, 1.2], [0.86, 1.28], [0.86, 1.38], [0, 1.38]];
  statue.add(new THREE.Mesh(new THREE.LatheGeometry(outline.map(([r, y]) => new THREE.Vector2(r, y)), 28), marble));
  solids.push({ x: 0, z: 0, radius: 2.2 });

  // --------------------------------------------------------------------------- columns and palms
  const stone = lit(0xf1e4ff, 0, true);
  const column = (x: number, z: number, tall: number, isBroken = false) => {
    const group = new THREE.Group();
    const shaft = new THREE.CylinderGeometry(0.36, 0.42, tall, 20, 1);
    const points = shaft.attributes.position;
    for (let i = 0; i < points.count; i++) {
      // Every other edge sits deeper, which makes the flutes.
      const turn = Math.round((Math.atan2(points.getZ(i), points.getX(i)) / (Math.PI * 2)) * 20);
      if (turn % 2) points.setXYZ(i, points.getX(i) * 0.86, points.getY(i), points.getZ(i) * 0.86);
      if (isBroken && points.getY(i) > 0) points.setY(i, points.getY(i) + Math.sin(turn * 1.7) * 0.22);
    }
    add(new THREE.Mesh(shaft, stone), 0, tall / 2 + 0.3, 0, 0, group);
    add(new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 1.15), stone), 0, 0.08, 0, 0, group);
    add(new THREE.Mesh(new THREE.CylinderGeometry(0.47, 0.54, 0.16, 20), stone), 0, 0.23, 0, 0, group);
    if (!isBroken) {
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.38, 0.2, 20), stone), 0, tall + 0.38, 0, 0, group);
      add(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 1.2), stone), 0, tall + 0.56, 0, 0, group);
      for (const side of [-0.5, 0.5]) add(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 1.16, 12).rotateX(Math.PI / 2), stone), side, tall + 0.4, 0, 0, group);
    }
    add(group, x, 0, z, between(0, 1));
    solids.push({ x, z, radius: 0.62 });
  };
  column(-5.6, -4.2, 4.4);
  column(5.6, -4.2, 4.4);
  column(-7.6, 1.4, 4.4);
  column(7.6, 1.4, 2.1, true);
  column(-5.2, 6.8, 1.3, true);

  const frond = lit(0x1fd6a6, 0x0a5a6a);
  frond.side = THREE.DoubleSide;
  const bark = lit(0x9b3f86, 0x2a0a40, true);
  const palm = (x: number, z: number, tall: number, lean: number) => {
    const group = new THREE.Group();
    for (let i = 0; i < 11; i++) {
      const up = i / 11;
      add(new THREE.Mesh(new THREE.CylinderGeometry(0.2 - up * 0.06, 0.14, tall / 10, 8), bark), lean * up * up, (up + 0.04) * tall, 0, i, group);
    }
    for (let i = 0; i < 11; i++) {
      const leaf = new THREE.PlaneGeometry(0.55, 2.7, 2, 7);
      leaf.translate(0, 1.35, 0);
      leaf.rotateX(Math.PI / 2);
      const points = leaf.attributes.position;
      for (let k = 0; k < points.count; k++) {
        const along = points.getZ(k) / 2.7;
        points.setX(k, points.getX(k) * Math.sin(Math.min(1, along + 0.12) * Math.PI) * 1.2);
        points.setY(k, Math.sin(along * 2.3) * 0.75 - along * along * 1.9 - Math.abs(points.getX(k)) * 0.6);
      }
      leaf.computeVertexNormals();
      add(new THREE.Mesh(leaf, frond), lean, tall * 0.98, 0, (i / 11) * 6.28, group).rotation.z = between(-0.1, 0.1);
    }
    add(group, x, 0, z, between(0, 6));
    solids.push({ x, z, radius: 0.3 });
  };
  palm(-9.8, -7.4, 6.2, 0.9);
  palm(9.6, -7.8, 5.6, -0.8);
  palm(-11.6, 4.6, 5, 0.6);
  palm(11.4, 5.4, 6, -0.7);
  palm(-3.8, 12.2, 5.4, 0.7);
  palm(5.2, 11.4, 4.8, 0.5);

  // ----------------------------------------------------------------------------- things in the air
  const floating: { object: THREE.Object3D; y: number; phase: number }[] = [];
  /** It bobs, and faces people who come from the south. */
  const float = <T extends THREE.Object3D>(object: T, x: number, y: number, z: number) => {
    add(object, x, y, z, Math.atan2(-x, 9 - z));
    floating.push({ object, y, phase: between(0, 6) });
    return object;
  };

  const FONT = "'Departure Mono', monospace";
  const grey = lit(0x8f88a8);
  const desktopWindow = (title: string, draw: (pen: CanvasRenderingContext2D) => void) => {
    const map = picture(160, 112, (pen) => {
      const fill = (colour: string | CanvasGradient, x: number, y: number, width: number, height: number) => {
        pen.fillStyle = colour;
        pen.fillRect(x, y, width, height);
      };
      fill("#4b4560", 0, 0, 160, 112);
      fill("#fff", 0, 0, 159, 111);
      fill("#c9c5d6", 1, 1, 158, 110);
      const bar = pen.createLinearGradient(0, 0, 160, 0);
      bar.addColorStop(0, "#1a0f9c");
      bar.addColorStop(1, "#ff5fd2");
      fill(bar, 3, 3, 154, 13);
      pen.fillStyle = "#fff";
      pen.font = `11px ${FONT}`;
      pen.fillText(title, 7, 13);
      fill("#c9c5d6", 144, 5, 11, 9);
      pen.fillStyle = "#000";
      pen.fillText("x", 146, 12);
      pen.beginPath();
      pen.rect(5, 19, 150, 88);
      pen.clip();
      fill("#fff", 5, 19, 150, 88);
      draw(pen);
    });
    const front = new THREE.MeshBasicMaterial({ map });
    return new THREE.Mesh(new THREE.BoxGeometry(3, 2.1, 0.05), [grey, grey, grey, grey, front, grey]);
  };
  float(desktopWindow("sunset.bmp", (pen) => {
    const fade = pen.createLinearGradient(0, 19, 0, 107);
    fade.addColorStop(0, "#1b0c52");
    fade.addColorStop(0.6, "#ff5fd2");
    pen.fillStyle = fade;
    pen.fillRect(5, 19, 150, 88);
    pen.fillStyle = "#ffd166";
    pen.beginPath();
    pen.arc(80, 72, 24, Math.PI, 0);
    pen.fill();
    pen.fillStyle = "#1fa8c9";
    pen.fillRect(5, 72, 150, 35);
    pen.fillStyle = "#ffb3ec";
    for (let i = 0; i < 6; i++) pen.fillRect(60 + i * 3, 76 + i * 5, 40 - i * 6, 2);
  }), -4.6, 3.9, -1.6);
  float(desktopWindow("untitled", (pen) => {
    pen.fillStyle = "#1a0f9c";
    pen.font = `33px ${FONT}`;
    pen.fillText("AESTH", 14, 58);
    pen.fillText("ETIC", 14, 94);
    pen.fillStyle = "#ff3ad6";
    pen.fillRect(104, 70, 14, 24);
  }), 4.8, 3.4, -1.2);
  float(desktopWindow("OOPs.exe", (pen) => {
    pen.fillStyle = "#c9c5d6";
    pen.fillRect(5, 19, 150, 88);
    pen.fillStyle = "#000";
    pen.font = `22px ${FONT}`;
    pen.textAlign = "center";
    pen.fillText("Reality", 80, 44);
    pen.fillText("not found", 80, 68);
    pen.strokeRect(50.5, 80.5, 60, 24);
    pen.fillText("OK", 80, 100);
  }), 8.2, 2.5, 4.6);
  float(desktopWindow("mall_1989.avi", (pen) => {
    pen.fillStyle = "#12043a";
    pen.fillRect(5, 19, 150, 88);
    for (let i = 0; i < 9; i++) {
      pen.strokeStyle = i % 2 ? "#3df2ff" : "#ff5fd2";
      pen.strokeRect(80.5 - i * 8, 62.5 - i * 5, i * 16, i * 10);
    }
    pen.fillStyle = "#fff";
    pen.font = `22px ${FONT}`;
    pen.fillText("PLAY", 10, 42);
  }), -8.4, 2.8, 6.2);

  /** A tube bent into a shape: a ring of three sides is a triangle, of four a square. */
  const neon = (sides: number, color: number, x: number, y: number, z: number) =>
    (float(new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.06, 6, sides), bright(color)), x, y, z).rotation.z = Math.PI / 2 - Math.PI / sides);
  neon(3, CYAN, -10.5, 3.4, -2.6);
  neon(4, 0xff5fd2, 11, 3.2, -2.2);
  const tumbling = Array.from({ length: 9 }, (_, i) => {
    const shape = [new THREE.BoxGeometry(0.6, 0.6, 0.6), new THREE.OctahedronGeometry(0.45), new THREE.TorusGeometry(0.34, 0.13, 8, 18)][i % 3];
    const turn = (i / 9) * 6.28 + 0.4;
    const skin = i % 3 ? lit([0, 0x3df2ff, 0xffd166][i % 3], 0x3a0d6a, true) : checks;
    return float(new THREE.Mesh(shape, skin), Math.cos(turn) * between(7, 12), between(1.4, 6), Math.sin(turn) * between(7, 12));
  });

  const dolphinSkin = new THREE.MeshBasicMaterial({
    alphaTest: 0.5,
    side: THREE.DoubleSide,
    fog: false,
    map: picture(96, 64, (pen) => {
      const back = pen.createLinearGradient(0, 8, 0, 52);
      back.addColorStop(0, "#4fd8ff");
      back.addColorStop(0.55, "#8f7bff");
      back.addColorStop(1, "#ffd6f5");
      pen.fillStyle = back;
      pen.fill(new Path2D("M4 44C10 22 34 8 58 12l6-9c4 3 5 8 3 12 8 4 13 10 16 16 5 1 9 3 9 5-4 3-10 3-15 2-6 4-14 5-22 4l-7 9c-3-2-4-6-3-10-14-1-26 2-33 10-2 5-1 9 1 12C8 60 2 55 1 50c0-3 1-5 3-6Z"));
      pen.fillStyle = "#12043a";
      pen.fillRect(73, 26, 3, 3);
    }),
  });
  const dolphins = [-1, 1].map((side) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 2.8), dolphinSkin);
    const path = new THREE.Group();
    path.add(mesh);
    add(path, side * 22, 0, -26, side * -0.2);
    return { mesh, way: -side, start: side > 0 ? 0.5 : 0 };
  });

  // --------------------------------------------------------------------- the scans, which arrive later
  let isGone = false;
  loadModels("dream").then(
    (models) => {
      if (isGone) return;
      const place = (name: string, x: number, y: number, z: number, turn: number, scale: number, to?: THREE.Object3D) => {
        const model = models[name].clone();
        model.scale.setScalar(scale);
        return add(model, x, y, z, turn, to);
      };
      // The scan is of grey, worn stone. This one was polished.
      place("marble_bust_01", 0, 1.38, 0, 0, 5.2, statue).traverse((part) => {
        if (part instanceof THREE.Mesh) (part.material as THREE.MeshLambertMaterial).color.setRGB(2, 1.9, 2.1);
      });
      for (const side of [-1, 1]) {
        add(new THREE.Mesh(new THREE.BoxGeometry(1.3, 1, 0.9), marble), side * 4.1, 0.5, 2.4, side * -0.3);
        place("horse_statue_01", side * 4.1, 1, 2.4, side * -0.3 + (side < 0 ? 0 : Math.PI), 7);
        solids.push({ x: side * 4.1, z: 2.4, radius: 0.85 });
      }
      // Televisions, stacked by nobody
      for (const [x, y, z, turn] of [[-9.4, 0, 0.9, 1.1], [-9.9, 0, 2.3, 1.4], [-9.6, 0.95, 1.5, 1.2]]) place("Television_01", x, y, z, turn, 2.05);
      solids.push({ x: -9.6, z: 1.6, radius: 1.3 });
      place("boombox", 6.5, 0, 6.2, -0.8, 2.6);
      solids.push({ x: 6.5, z: 6.2, radius: 0.8 });
      place("cassette_player", 2.7, 0.14, 4.6, 0.5, 4).rotation.x = -1.45;
      solids.push({ x: 2.7, z: 4.6, radius: 0.5 });
    },
    () => {}, // the rest stands without them, and the plinth still leads back
  );

  return {
    scene,
    statue,
    solids,
    update(time, seconds, camera) {
      sky.position.copy(camera.position);
      halo.rotation.z = time * 0.2;
      for (const { object, y, phase } of floating) object.position.y = y + Math.sin(time * 0.8 + phase) * 0.16;
      tumbling.forEach((mesh, i) => {
        mesh.rotation.x += seconds * (0.2 + i * 0.04);
        mesh.rotation.y += seconds * 0.35;
      });
      for (const { mesh, way, start } of dolphins) {
        // Out of the grid, over, and back in, as if it were water.
        const turn = ((time * 0.17 + start) % 1) * Math.PI;
        mesh.position.set(-Math.cos(turn) * 9 * way, Math.sin(turn) * 8 - 1.8, 0);
        mesh.rotation.z = Math.cos(turn) * 0.85 * way;
        mesh.scale.x = way;
      }
    },
    dispose() {
      isGone = true;
      disposeScene(scene);
    },
  };
}
