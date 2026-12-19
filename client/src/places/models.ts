import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

/**
 * Loads a set of models from client/public/models, by name. They are CC0 scans from Poly Haven, cut down to
 * what a pixelated picture can show. The README says how.
 */
export async function loadModels(set: "room" | "dream"): Promise<Record<string, THREE.Object3D>> {
  const { scene } = await new GLTFLoader().loadAsync(`/models/${set}/scene.gltf`);
  scene.traverse((part) => {
    if (!(part instanceof THREE.Mesh)) return;
    const { map, color, alphaTest, side } = part.material as THREE.MeshStandardMaterial;
    part.material = new THREE.MeshLambertMaterial({ map, color, alphaTest, side });
    if (!map) return;
    map.magFilter = THREE.NearestFilter;
    map.generateMipmaps = true;
    map.minFilter = THREE.NearestMipmapLinearFilter;
  });
  return Object.fromEntries(scene.children.map((model) => [model.name, model]));
}

/** Lets go of everything a scene holds on the graphics card. */
export function disposeScene(scene: THREE.Scene) {
  scene.traverse((part) => {
    if (!(part instanceof THREE.Mesh || part instanceof THREE.Points || part instanceof THREE.LineSegments)) return;
    part.geometry.dispose();
    for (const material of [part.material].flat() as THREE.MeshLambertMaterial[]) {
      material.map?.dispose();
      material.dispose();
    }
  });
}
