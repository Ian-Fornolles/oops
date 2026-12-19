import * as THREE from "three";

/** White Noise's surfaces, drawn pixel by pixel when the world is built. */

const PIXELS_PER_METRE = 24;

export function picture(width: number, height: number, draw: (pen: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** The same numbers on every visit. */
export function randomFrom(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}

export const shade = (hex: number, by: number) => `#${new THREE.Color(hex).multiplyScalar(1 + by).getHexString()}`;

export function speckled(color: number, amount: number) {
  const random = randomFrom(7);
  return picture(PIXELS_PER_METRE, PIXELS_PER_METRE, (pen) => {
    for (let x = 0; x < PIXELS_PER_METRE; x++)
      for (let y = 0; y < PIXELS_PER_METRE; y++) {
        pen.fillStyle = shade(color, (Math.floor(random() * 3) - 1) * amount);
        pen.fillRect(x, y, 1, 1);
      }
  });
}

export function wooden(color: number, planks = 4) {
  const random = randomFrom(color);
  const size = PIXELS_PER_METRE;
  const plank = size / planks;
  return picture(size, size, (pen) => {
    for (let i = 0; i < planks; i++) {
      const tone = (random() - 0.5) * 0.2;
      for (let y = 0; y < size; y++) {
        pen.fillStyle = shade(color, tone + (random() - 0.5) * 0.1);
        pen.fillRect(i * plank, y, plank, 1);
      }
      pen.fillStyle = shade(color, -0.4);
      pen.fillRect(i * plank, 0, 1, size);
      pen.fillRect(i * plank, Math.floor(random() * size), plank, 1);
    }
  });
}

export const tiled = (color: number, line: number, tiles: number) =>
  picture(PIXELS_PER_METRE, PIXELS_PER_METRE, (pen) => {
    const size = PIXELS_PER_METRE / tiles;
    for (let x = 0; x < tiles; x++)
      for (let y = 0; y < tiles; y++) {
        pen.fillStyle = shade(line, 0);
        pen.fillRect(x * size, y * size, size, size);
        pen.fillStyle = shade(color, (x + y) % 2 ? -0.05 : 0);
        pen.fillRect(x * size + 1, y * size + 1, size - 1, size - 1);
      }
  });

export const matte = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map });
export const plain = (color: number) => new THREE.MeshLambertMaterial({ color });
